import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import {
  CARD_TEMPLATES,
  GAME_MODES,
  HEROES,
  HERO_LIST,
  MAPS,
} from '../shared/gameData.js';
import { GameEngine } from './gameEngine.js';
import { profileStore } from './profileStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Runtime State
const clients = new Map(); // ws -> { playerId, roomId }
const playerSockets = new Map(); // playerId -> ws
const rooms = new Map(); // roomId -> Room
const lobbyChatHistory = [];
let nextRoomSeq = 101;
let nextBotSeq = 1;

const BOT_NAMES = ['烈焰AI', '寒冰AI', '疾风AI', '磐石AI', '彩虹骑士', '星辉剑客', '银月游侠', '影刃刺客'];

function send(ws, type, payload = {}) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type, ...payload }));
  }
}

function broadcastAll(type, payload = {}) {
  const msg = JSON.stringify({ type, ...payload });
  for (const ws of clients.keys()) {
    if (ws.readyState === 1) ws.send(msg);
  }
}

function broadcastRoom(room, type, payload = {}) {
  const msg = JSON.stringify({ type, ...payload });
  for (const m of room.members) {
    if (m.isBot) continue;
    const ws = playerSockets.get(m.id);
    if (ws && ws.readyState === 1) ws.send(msg);
  }
}

function serializeRoomSummary(r) {
  const mode = GAME_MODES[r.modeId] || GAME_MODES.pvp_team;
  return {
    id: r.id,
    title: r.title,
    hostName: r.members.find((m) => m.id === r.hostId)?.name || '未知',
    category: mode.category,
    modeId: r.modeId,
    modeName: mode.name,
    mapId: r.mapId,
    mapName: MAPS[r.mapId]?.name || r.mapId,
    status: r.status, // 'waiting' | 'playing'
    playerCount: r.members.length,
    humanCount: r.members.filter((m) => !m.isBot).length,
    maxPlayers: mode.maxPlayers,
  };
}

function serializeRoomDetail(r) {
  return {
    id: r.id,
    title: r.title,
    hostId: r.hostId,
    modeId: r.modeId,
    mapId: r.mapId,
    status: r.status,
    chat: r.chat.slice(-40),
    members: r.members.map((m) => ({
      id: m.id,
      name: m.name,
      isBot: !!m.isBot,
      botDifficulty: m.botDifficulty || 'normal',
      heroId: m.heroId,
      team: m.team,
      ready: !!m.ready,
      level: m.level || 1,
      equippedCards: m.equippedCards || {},
    })),
  };
}

function broadcastLobbyState() {
  const roomList = [...rooms.values()].map(serializeRoomSummary);
  broadcastAll('lobby_state', {
    onlineCount: playerSockets.size,
    rooms: roomList,
  });
}

function buildBotEquippedCards(heroId, difficulty) {
  const hero = HEROES[heroId] || HEROES.xyrho;
  const el = hero.element;
  const level = difficulty === 'hard' ? 4 : difficulty === 'easy' ? 1 : 2;
  const rarity = difficulty === 'hard' ? 'rare' : 'common';
  const weaponSubMap = {
    sword: 'sword',
    katana: 'sword',
    dual_blade: 'sword',
    axe: 'axe',
    scythe: 'axe',
    spear: 'sword',
    bow: 'bow',
    dual_gun: 'bow',
    staff: 'staff',
  };
  const weaponSub = weaponSubMap[hero.weaponStyle] || 'sword';
  const armorSub =
    hero.role.includes('坦克') || hero.role.includes('防反')
      ? 'shield'
      : hero.role.includes('射手') || hero.role.includes('突袭') || hero.role.includes('枪')
      ? 'boots'
      : 'armor';
  const petByEl = {
    fire: 'pet_drake_fire',
    water: 'pet_bubble_water',
    wind: 'pet_bird_wind',
    earth: 'pet_golem_earth',
  };

  return {
    weapon: { uid: `bot_w_${el}`, templateId: `weapon_${weaponSub}_${el}`, rarity, level },
    armor: { uid: `bot_a_${el}`, templateId: `armor_${armorSub}_${el}`, rarity, level },
    magic: { uid: `bot_m_${el}`, templateId: `magic_${el}`, rarity, level },
    pet: { uid: `bot_p_${el}`, templateId: petByEl[el] || 'pet_drake_fire', rarity, level },
  };
}

function pickBalancedTeam(room) {
  const red = room.members.filter((m) => m.team === 'red').length;
  const blue = room.members.filter((m) => m.team === 'blue').length;
  return red <= blue ? 'red' : 'blue';
}

function syncMemberCardsFromProfile(member, profile) {
  if (!member || !profile) return;
  member.heroId = profile.heroId || 'xyrho';
  member.level = profile.level || 1;
  member.equippedCards = profileStore.getEquippedCardObjects(profile);
}

function leaveCurrentRoom(ws, silent = false) {
  const info = clients.get(ws);
  if (!info || !info.roomId) return;
  const room = rooms.get(info.roomId);
  info.roomId = null;
  if (!room) return;

  room.members = room.members.filter((m) => m.id !== info.playerId);

  const remainingHumans = room.members.filter((m) => !m.isBot);
  if (remainingHumans.length === 0) {
    if (room.engine) {
      room.engine.stop();
      room.engine = null;
    }
    rooms.delete(room.id);
  } else {
    if (room.hostId === info.playerId) {
      room.hostId = remainingHumans[0].id;
      remainingHumans[0].ready = true;
    }
    broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
  }

  if (!silent) {
    send(ws, 'left_room', {});
  }
  broadcastLobbyState();
}

function startRoomMatch(room) {
  const mode = GAME_MODES[room.modeId] || GAME_MODES.pvp_team;

  // Validate start conditions & auto-fill if needed for instant fun
  if (mode.category === 'pvp') {
    if (room.members.length < 2) {
      return { ok: false, error: 'PvP 至少需要 2 名参战者（可点击「+ 添加 AI」快速开打！）' };
    }
    if (mode.teamBased) {
      const redCount = room.members.filter((m) => m.team === 'red').length;
      const blueCount = room.members.filter((m) => m.team === 'blue').length;
      if (redCount === 0 || blueCount === 0) {
        return { ok: false, error: '团队/决斗模式需要红蓝双方各有至少 1 名成员' };
      }
    }
  }

  // Refresh latest equipped cards for all human players
  for (const m of room.members) {
    if (!m.isBot) {
      const prof = profileStore.get(m.id);
      if (prof) syncMemberCardsFromProfile(m, prof);
    }
  }

  room.status = 'playing';
  broadcastLobbyState();
  broadcastRoom(room, 'match_start', {
    modeId: room.modeId,
    mapId: room.mapId,
    room: serializeRoomDetail(room),
  });

  room.engine = new GameEngine(
    room,
    (snapshot) => {
      broadcastRoom(room, 'game_state', { state: snapshot });
    },
    (result) => {
      room.engine = null;
      room.status = 'waiting';
      // Reset non-host ready flags
      for (const m of room.members) {
        m.ready = m.isBot || m.id === room.hostId;
      }

      // Award individual rewards to human players
      for (const m of room.members) {
        if (m.isBot) continue;
        const entry = result.scoreboard.find((s) => s.id === m.id);
        const reward = profileStore.awardMatchReward(m.id, {
          won: !!entry?.won,
          isPve: result.isPve,
          kills: entry?.kills || 0,
          rewardMult: result.rewardMult || 1.0,
        });
        const ws = playerSockets.get(m.id);
        if (ws && reward) {
          send(ws, 'match_end', { result, reward });
          send(ws, 'profile_update', { profile: reward.profile });
        }
      }

      broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
      broadcastLobbyState();
    }
  );
  room.engine.start();
  return { ok: true };
}

wss.on('connection', (ws) => {
  clients.set(ws, { playerId: null, roomId: null });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const info = clients.get(ws);
    if (!info) return;

    // 1. Auth / Profile init
    if (msg.type === 'auth') {
      const profile = profileStore.getOrCreate(msg.playerId, msg.nickname);
      // Kick old duplicate socket if same playerId reconnects
      const existing = playerSockets.get(profile.id);
      if (existing && existing !== ws) {
        leaveCurrentRoom(existing, true);
        existing.close();
      }
      info.playerId = profile.id;
      playerSockets.set(profile.id, ws);

      send(ws, 'auth_ok', {
        profile,
        lobbyChat: lobbyChatHistory.slice(-40),
      });
      broadcastLobbyState();
      return;
    }

    if (!info.playerId) {
      send(ws, 'error_toast', { message: '请先输入冒险者昵称登录大厅' });
      return;
    }

    const profile = profileStore.get(info.playerId);

    switch (msg.type) {
      case 'lobby_chat': {
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        const entry = {
          sender: profile.nickname,
          level: profile.level,
          text,
          ts: Date.now(),
        };
        lobbyChatHistory.push(entry);
        if (lobbyChatHistory.length > 80) lobbyChatHistory.shift();
        broadcastAll('lobby_chat', { entry });
        break;
      }

      case 'create_room': {
        leaveCurrentRoom(ws, true);
        const modeId = GAME_MODES[msg.modeId] ? msg.modeId : 'pvp_team';
        const mode = GAME_MODES[modeId];
        const mapId = MAPS[msg.mapId] ? msg.mapId : mode.defaultMap;
        const title = String(msg.title || `${profile.nickname}的${mode.shortName}房`).trim().slice(0, 24);

        const roomId = `R${nextRoomSeq++}`;
        const hostMember = {
          id: profile.id,
          name: profile.nickname,
          isBot: false,
          heroId: profile.heroId || 'xyrho',
          team: 'red',
          ready: true,
          level: profile.level,
          equippedCards: profileStore.getEquippedCardObjects(profile),
        };

        const room = {
          id: roomId,
          title,
          hostId: profile.id,
          modeId,
          mapId,
          status: 'waiting',
          members: [hostMember],
          chat: [{ sender: '系统', text: `房间 [${roomId}] 已创建！模式：${mode.name}`, ts: Date.now() }],
          engine: null,
        };

        rooms.set(roomId, room);
        info.roomId = roomId;

        send(ws, 'joined_room', { room: serializeRoomDetail(room) });
        broadcastLobbyState();
        break;
      }

      case 'join_room': {
        const room = rooms.get(msg.roomId);
        if (!room) {
          send(ws, 'error_toast', { message: '该房间已解散或不存在' });
          return;
        }
        if (room.status === 'playing') {
          send(ws, 'error_toast', { message: '房间正在战斗中，请等待本局结束或创建新房' });
          return;
        }
        const mode = GAME_MODES[room.modeId];
        if (room.members.length >= mode.maxPlayers) {
          send(ws, 'error_toast', { message: '该房间已满员' });
          return;
        }

        leaveCurrentRoom(ws, true);
        const member = {
          id: profile.id,
          name: profile.nickname,
          isBot: false,
          heroId: profile.heroId || 'xyrho',
          team: pickBalancedTeam(room),
          ready: false,
          level: profile.level,
          equippedCards: profileStore.getEquippedCardObjects(profile),
        };
        room.members.push(member);
        info.roomId = room.id;
        room.chat.push({ sender: '系统', text: `${profile.nickname} 加入了房间`, ts: Date.now() });

        send(ws, 'joined_room', { room: serializeRoomDetail(room) });
        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        broadcastLobbyState();
        break;
      }

      case 'leave_room': {
        leaveCurrentRoom(ws, false);
        break;
      }

      case 'update_room': {
        const room = rooms.get(info.roomId);
        if (!room || room.hostId !== profile.id || room.status === 'playing') return;
        if (msg.modeId && GAME_MODES[msg.modeId]) {
          const prevMode = GAME_MODES[room.modeId];
          room.modeId = msg.modeId;
          const mode = GAME_MODES[room.modeId];
          room.mapId = MAPS[msg.mapId] ? msg.mapId : mode.defaultMap;
          // Auto-update default room title when host switches mode
          if (
            prevMode &&
            (room.title.includes(prevMode.shortName) ||
              room.title.includes(prevMode.name) ||
              room.title.endsWith('决斗房') ||
              room.title.endsWith('副本'))
          ) {
            const hostName = room.members.find((m) => m.id === room.hostId)?.name || '房主';
            room.title = `${hostName}的${mode.shortName}房`;
          }
          // Trim excess bots if switching to smaller mode (e.g., 1v1 duel)
          while (room.members.length > mode.maxPlayers) {
            const botIdx = room.members.findIndex((m) => m.isBot);
            if (botIdx !== -1) room.members.splice(botIdx, 1);
            else break;
          }
          // Rebalance teams for duel
          if (room.modeId === 'pvp_duel' && room.members.length >= 2) {
            room.members[0].team = 'red';
            room.members[1].team = 'blue';
          }
        } else if (msg.mapId && MAPS[msg.mapId]) {
          room.mapId = msg.mapId;
        }
        if (msg.title) {
          room.title = String(msg.title).trim().slice(0, 24) || room.title;
        }
        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        broadcastLobbyState();
        break;
      }

      case 'select_hero': {
        if (!HEROES[msg.heroId]) return;
        const updated = profileStore.setHero(profile.id, msg.heroId);
        send(ws, 'profile_update', { profile: updated });

        const room = rooms.get(info.roomId);
        if (room && room.status === 'waiting') {
          const member = room.members.find((m) => m.id === profile.id);
          if (member) {
            syncMemberCardsFromProfile(member, updated);
            broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
          }
        }
        break;
      }

      case 'switch_team': {
        const room = rooms.get(info.roomId);
        if (!room || room.status === 'playing') return;
        const member = room.members.find((m) => m.id === profile.id);
        if (!member) return;
        member.team = member.team === 'red' ? 'blue' : 'red';
        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        break;
      }

      case 'toggle_ready': {
        const room = rooms.get(info.roomId);
        if (!room || room.status === 'playing') return;
        const member = room.members.find((m) => m.id === profile.id);
        if (!member || member.id === room.hostId) return;
        member.ready = !member.ready;
        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        break;
      }

      case 'add_bot': {
        const room = rooms.get(info.roomId);
        if (!room || room.hostId !== profile.id || room.status === 'playing') return;
        const mode = GAME_MODES[room.modeId];
        if (room.members.length >= mode.maxPlayers) {
          send(ws, 'error_toast', { message: `当前模式最多 ${mode.maxPlayers} 人` });
          return;
        }
        const diff = ['easy', 'normal', 'hard'].includes(msg.difficulty) ? msg.difficulty : 'normal';
        const hero = HERO_LIST[Math.floor(Math.random() * HERO_LIST.length)];
        const botId = `bot_${nextBotSeq++}`;
        const botName = `${BOT_NAMES[nextBotSeq % BOT_NAMES.length]}#${nextBotSeq % 10}`;
        const team = msg.team === 'red' || msg.team === 'blue' ? msg.team : pickBalancedTeam(room);

        room.members.push({
          id: botId,
          name: botName,
          isBot: true,
          botDifficulty: diff,
          heroId: hero.id,
          team,
          ready: true,
          level: diff === 'hard' ? 7 : diff === 'easy' ? 2 : 4,
          equippedCards: buildBotEquippedCards(hero.id, diff),
        });

        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        broadcastLobbyState();
        break;
      }

      case 'remove_bot': {
        const room = rooms.get(info.roomId);
        if (!room || room.hostId !== profile.id || room.status === 'playing') return;
        room.members = room.members.filter((m) => !(m.isBot && m.id === msg.botId));
        broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
        broadcastLobbyState();
        break;
      }

      case 'room_chat': {
        const room = rooms.get(info.roomId);
        if (!room) return;
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        const entry = { sender: profile.nickname, text, ts: Date.now() };
        room.chat.push(entry);
        if (room.chat.length > 60) room.chat.shift();
        broadcastRoom(room, 'room_chat', { entry });
        break;
      }

      case 'start_match': {
        const room = rooms.get(info.roomId);
        if (!room || room.hostId !== profile.id || room.status === 'playing') return;
        const unready = room.members.some((m) => !m.isBot && m.id !== room.hostId && !m.ready);
        if (unready) {
          send(ws, 'error_toast', { message: '还有玩家未准备就绪！' });
          return;
        }
        const res = startRoomMatch(room);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
        }
        break;
      }

      case 'abort_match': {
        const room = rooms.get(info.roomId);
        if (!room || room.hostId !== profile.id || !room.engine) return;
        room.engine.finishMatch({ winner: 'draw', reason: '房主提前结束了本局对战。' });
        break;
      }

      case 'input': {
        const room = rooms.get(info.roomId);
        if (!room || !room.engine) return;
        room.engine.setPlayerInput(profile.id, msg.input || {});
        break;
      }

      // ==================== CARD WORKSHOP & SHOP ====================
      case 'equip_card': {
        const res = profileStore.equipCard(profile.id, msg.cardUid);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
          return;
        }
        send(ws, 'profile_update', { profile: res.profile });
        const room = rooms.get(info.roomId);
        if (room && room.status === 'waiting') {
          const member = room.members.find((m) => m.id === profile.id);
          if (member) {
            syncMemberCardsFromProfile(member, res.profile);
            broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
          }
        }
        break;
      }

      case 'upgrade_card': {
        const res = profileStore.upgradeCard(profile.id, msg.cardUid);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
          return;
        }
        send(ws, 'upgrade_result', {
          success: res.success,
          newLevel: res.newLevel,
          card: res.card,
          pityBonus: res.pityBonus,
        });
        send(ws, 'profile_update', { profile: res.profile });
        const room = rooms.get(info.roomId);
        if (room && room.status === 'waiting') {
          const member = room.members.find((m) => m.id === profile.id);
          if (member) {
            syncMemberCardsFromProfile(member, res.profile);
            broadcastRoom(room, 'room_state', { room: serializeRoomDetail(room) });
          }
        }
        break;
      }

      case 'draw_pack': {
        const res = profileStore.drawCardPack(profile.id, msg.packType);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
          return;
        }
        send(ws, 'draw_result', { drawn: res.drawn });
        send(ws, 'profile_update', { profile: res.profile });
        break;
      }

      case 'buy_stones': {
        const res = profileStore.buyElementStones(profile.id, msg.element);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
          return;
        }
        send(ws, 'profile_update', { profile: res.profile });
        send(ws, 'info_toast', { message: '成功购买 5 颗元素石！' });
        break;
      }

      case 'dismantle_card': {
        const res = profileStore.dismantleCard(profile.id, msg.cardUid);
        if (!res.ok) {
          send(ws, 'error_toast', { message: res.error });
          return;
        }
        send(ws, 'profile_update', { profile: res.profile });
        send(ws, 'info_toast', {
          message: `分解成功！获得 ${res.codeGain} Code 与 ${res.stoneGain} 颗元素石`,
        });
        break;
      }
    }
  });

  ws.on('close', () => {
    const info = clients.get(ws);
    if (info) {
      leaveCurrentRoom(ws, true);
      if (info.playerId && playerSockets.get(info.playerId) === ws) {
        playerSockets.delete(info.playerId);
      }
    }
    clients.delete(ws);
    broadcastLobbyState();
  });
});

function getLocalIPv4() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLocalIPv4();
  console.log(`\n🌈 Rainbow Project (彩虹冒险复刻版) 服务器已启动！`);
  console.log(`   本机游玩:   http://localhost:${PORT}`);
  console.log(`   局域网联机: http://${lanIp}:${PORT}\n`);
});
