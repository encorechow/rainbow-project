import {
  CARD_RARITIES,
  CARD_TEMPLATES,
  ELEMENTS,
  GAME_MODES,
  HEROES,
  HERO_LIST,
  MAPS,
  UPGRADE_TABLE,
  computePlayerStats,
  isCardResonant,
} from '/shared/gameData.js';
import { getWeaponTierInfo } from './attackVfx.js';
import { getHeroPortraitUrl } from './pixelSprites.js';
import { ArenaRenderer } from './renderer.js';
import { soundFX } from './sound.js';

// ==================== CLIENT STATE ====================
const state = {
  ws: null,
  connected: false,
  profile: null,
  rooms: [],
  onlineCount: 1,
  lobbyFilter: 'all',
  currentRoom: null,
  inBattle: false,
  latestGameState: null,

  // UI selections
  createModeId: 'pvp_team',
  wsFilterSlot: 'all',
  selectedCardUid: null,
  keyPreset: localStorage.getItem('rp_keyPreset') || 'modern',
};

const keysPressed = new Set();
const actionPulse = { melee: false, ranged: false, magic: false };
let lastInputJSON = '';
let inputLoopId = null;
let renderLoopId = null;
let lastFrameTs = performance.now();
let bannerTimer = null;

// ==================== DOM HELPERS ====================
const $ = (id) => document.getElementById(id);

function showToast(message, variant = 'info') {
  const box = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${variant}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sendWS(type, payload = {}) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify({ type, ...payload }));
  }
}

// ==================== RENDERER ====================
const renderer = new ArenaRenderer($('game-canvas'), $('minimap-canvas'));

renderer.onAnnouncement = (text) => {
  const b = $('battle-banner');
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('hidden'), 2800);
};

renderer.onKillFeed = (text) => {
  const feed = $('kill-feed');
  const item = document.createElement('div');
  item.className = 'kill-feed-item';
  item.textContent = text;
  feed.prepend(item);
  while (feed.children.length > 5) feed.lastChild.remove();
  setTimeout(() => item.remove(), 5500);
};

// ==================== WEBSOCKET ====================
function connectAndAuth(playerId, nickname) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);
  state.ws = ws;

  ws.onopen = () => {
    state.connected = true;
    sendWS('auth', { playerId, nickname });
  };

  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    handleServerMessage(msg);
  };

  ws.onclose = () => {
    state.connected = false;
    if (state.profile) {
      showToast('与服务器断开连接，正在尝试重连...', 'error');
      setTimeout(() => {
        if (!state.connected && state.profile) {
          connectAndAuth(state.profile.id, state.profile.nickname);
        }
      }, 2000);
    }
  };
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'auth_ok':
      state.profile = msg.profile;
      localStorage.setItem('rp_playerId', msg.profile.id);
      localStorage.setItem('rp_nickname', msg.profile.nickname);
      $('login-screen').classList.add('hidden');
      $('app-shell').classList.remove('hidden');
      renderProfileHeader();
      renderLobbyChatLog(msg.lobbyChat || []);
      switchView('lobby');
      break;

    case 'profile_update':
      state.profile = msg.profile;
      renderProfileHeader();
      if (state.currentRoom && !state.inBattle) renderRoomView();
      if (!$('modal-workshop').classList.contains('hidden')) renderWorkshop();
      break;

    case 'lobby_state':
      state.onlineCount = msg.onlineCount || 1;
      state.rooms = msg.rooms || [];
      $('online-count').textContent = state.onlineCount;
      renderLobbyRooms();
      break;

    case 'lobby_chat':
      appendChatLine($('lobby-chat-log'), msg.entry);
      break;

    case 'joined_room':
      state.currentRoom = msg.room;
      state.inBattle = false;
      switchView('room');
      renderRoomView();
      renderRoomChatLog(msg.room.chat || []);
      break;

    case 'room_state':
      state.currentRoom = msg.room;
      if (!state.inBattle) renderRoomView();
      break;

    case 'room_chat':
      appendChatLine($('room-chat-log'), msg.entry);
      break;

    case 'left_room':
      stopBattleLoops();
      state.currentRoom = null;
      state.inBattle = false;
      $('modal-result').classList.add('hidden');
      switchView('lobby');
      break;

    case 'match_start':
      state.currentRoom = msg.room;
      state.inBattle = true;
      state.latestGameState = null;
      document.activeElement?.blur?.();
      $('modal-workshop').classList.add('hidden');
      $('modal-result').classList.add('hidden');
      $('kill-feed').innerHTML = '';
      renderer.reset(state.profile.id);
      switchView('battle');
      requestAnimationFrame(() => renderer.resizeToContainer());
      startBattleLoops();
      renderSkillBar();
      break;

    case 'game_state':
      state.latestGameState = msg.state;
      renderer.pushSnapshot(msg.state);
      updateBattleHUD(msg.state);
      break;

    case 'match_end':
      stopBattleLoops();
      state.inBattle = false;
      showMatchResultModal(msg.result, msg.reward);
      break;

    case 'upgrade_result':
      soundFX.playUpgrade(msg.success);
      if (msg.success) {
        showToast(`强化成功！卡牌升至 Lv.${msg.newLevel} ✨`, 'success');
      } else {
        showToast(
          `强化未成功（卡牌完好无损，下次成功率 +${Math.round(msg.pityBonus * 100)}%）`,
          'error'
        );
      }
      break;

    case 'draw_result':
      soundFX.playUpgrade(true);
      renderDrawResult(msg.drawn || []);
      break;

    case 'error_toast':
      showToast(msg.message, 'error');
      break;

    case 'info_toast':
      showToast(msg.message, 'success');
      break;
  }
}

// ==================== VIEW SWITCHING ====================
function switchView(view) {
  $('view-lobby').classList.toggle('hidden', view !== 'lobby');
  $('view-room').classList.toggle('hidden', view !== 'room');
  $('view-battle').classList.toggle('hidden', view !== 'battle');
}

// ==================== HEADER & PROFILE ====================
function renderProfileHeader() {
  const p = state.profile;
  if (!p) return;
  $('hdr-level').textContent = `Lv.${p.level}`;
  $('hdr-name').textContent = p.nickname;
  $('hdr-code').textContent = p.code;
  $('hdr-stone-fire').textContent = p.stones.fire || 0;
  $('hdr-stone-water').textContent = p.stones.water || 0;
  $('hdr-stone-wind').textContent = p.stones.wind || 0;
  $('hdr-stone-earth').textContent = p.stones.earth || 0;
}

// ==================== LOBBY VIEW ====================
function renderLobbyRooms() {
  const container = $('room-list');
  const filtered = state.rooms.filter((r) => {
    if (state.lobbyFilter === 'all') return true;
    return r.category === state.lobbyFilter;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-rooms-box">
        <h3>当前还没有活跃房间</h3>
        <p>点击右上角「快速开 PvP 房」「快速开 PvE 副本」或「自定义开房」立即创建！<br/>支持添加 AI 机器人单人畅玩，或开多个窗口 / 局域网与朋友联机。</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((r) => {
      const playing = r.status === 'playing';
      const full = r.playerCount >= r.maxPlayers;
      return `
        <div class="room-card">
          <div class="room-card-top">
            <span class="room-code-badge">${escapeHtml(r.id)}</span>
            <span class="mode-badge ${r.category}">${r.category === 'pvp' ? '⚔️ PvP' : '🐉 PvE'} · ${escapeHtml(r.modeName)}</span>
          </div>
          <div class="room-card-title">${escapeHtml(r.title)}</div>
          <div class="room-card-meta">
            <span>🗺️ ${escapeHtml(r.mapName)}</span>
            <span>👑 ${escapeHtml(r.hostName)}</span>
          </div>
          <div class="room-card-footer">
            <span class="muted">人数 <b>${r.playerCount}/${r.maxPlayers}</b> · ${playing ? '🔥 战斗中' : '🟢 等待中'}</span>
            <button class="btn btn-sm ${playing || full ? 'btn-ghost' : 'btn-primary'}"
              data-join-room="${escapeHtml(r.id)}" ${playing || full ? 'disabled' : ''}>
              ${playing ? '战斗中' : full ? '已满员' : '加入房间'}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-join-room]').forEach((btn) => {
    btn.addEventListener('click', () => sendWS('join_room', { roomId: btn.dataset.joinRoom }));
  });
}

function renderLobbyChatLog(entries) {
  const log = $('lobby-chat-log');
  log.innerHTML = '';
  entries.forEach((e) => appendChatLine(log, e));
}

function renderRoomChatLog(entries) {
  const log = $('room-chat-log');
  log.innerHTML = '';
  entries.forEach((e) => appendChatLine(log, e));
}

function appendChatLine(container, entry) {
  if (!entry) return;
  const div = document.createElement('div');
  div.className = 'chat-line';
  const isSys = entry.sender === '系统';
  div.innerHTML = `<span class="chat-sender ${isSys ? 'sys' : ''}">[${escapeHtml(entry.sender)}]</span>${escapeHtml(entry.text)}`;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

// ==================== ROOM VIEW ====================
function renderRoomView() {
  const room = state.currentRoom;
  const p = state.profile;
  if (!room || !p) return;

  const mode = GAME_MODES[room.modeId] || GAME_MODES.pvp_team;
  const isHost = room.hostId === p.id;

  $('room-id-badge').textContent = room.id;
  const catBadge = $('room-category-badge');
  catBadge.textContent = mode.category === 'pvp' ? '⚔️ PvP 竞技' : '🐉 PvE 副本';
  catBadge.className = `mode-badge ${mode.category}`;
  $('room-title-display').textContent = room.title;
  $('room-mode-desc').textContent = mode.desc;

  // Populate Mode Select
  const modeSel = $('room-mode-select');
  modeSel.innerHTML = Object.values(GAME_MODES)
    .map(
      (m) =>
        `<option value="${m.id}" ${m.id === room.modeId ? 'selected' : ''}>[${m.category.toUpperCase()}] ${m.name}${m.difficulty ? ` (${m.difficulty})` : ''}</option>`
    )
    .join('');
  modeSel.disabled = !isHost;

  // Populate Map Select
  const mapSel = $('room-map-select');
  const mapEntries = Object.values(MAPS).filter((mp) =>
    mode.category === 'pve' ? mp.id.startsWith('quest_') : mp.id.startsWith('arena_')
  );
  mapSel.innerHTML = mapEntries
    .map((mp) => `<option value="${mp.id}" ${mp.id === room.mapId ? 'selected' : ''}>${mp.name}</option>`)
    .join('');
  mapSel.disabled = !isHost;

  $('host-bot-controls').classList.toggle('hidden', !isHost);
  $('btn-switch-team').classList.toggle('hidden', !mode.teamBased);
  $('room-member-count').textContent = `${room.members.length}/${mode.maxPlayers}`;

  // Render Members Grid
  const grid = $('room-members-grid');
  grid.innerHTML = room.members
    .map((m) => {
      const hero = HEROES[m.heroId] || HEROES.xyrho;
      const el = ELEMENTS[hero.element];
      const teamClass =
        mode.category === 'pve'
          ? 'team-pve'
          : mode.teamBased
          ? m.team === 'red'
            ? 'team-red'
            : 'team-blue'
          : '';
      const teamText =
        mode.category === 'pve'
          ? '冒险小队'
          : mode.teamBased
          ? m.team === 'red'
            ? '🔴 红队'
            : '🔵 蓝队'
          : '⚔️ 乱斗';

      const wCard = m.equippedCards?.weapon ? CARD_TEMPLATES[m.equippedCards.weapon.templateId] : null;
      const aCard = m.equippedCards?.armor ? CARD_TEMPLATES[m.equippedCards.armor.templateId] : null;
      const mCard = m.equippedCards?.magic ? CARD_TEMPLATES[m.equippedCards.magic.templateId] : null;
      const pCard = m.equippedCards?.pet ? CARD_TEMPLATES[m.equippedCards.pet.templateId] : null;

      return `
        <div class="member-card ${teamClass} ${m.id === p.id ? 'is-self' : ''}">
          <div class="member-top">
            <div class="member-name">
              ${escapeHtml(m.name)}
              ${m.id === room.hostId ? '<span class="tag-host">房主</span>' : ''}
              ${m.isBot ? `<span class="tag-bot">AI·${m.botDifficulty === 'hard' ? '高' : m.botDifficulty === 'easy' ? '新' : '普'}</span>` : ''}
            </div>
            ${
              isHost && m.isBot
                ? `<button class="btn btn-danger-ghost btn-xs" data-remove-bot="${m.id}">移除</button>`
                : `<span class="${m.ready ? 'tag-ready' : 'tag-wait'}">${m.ready ? '✔ 已就绪' : '准备中...'}</span>`
            }
          </div>
          <div class="member-hero-row">
            <span>${el.icon} <b>${hero.name}</b> · ${hero.title}</span>
            <span>${teamText}</span>
          </div>
          <div class="member-cards-mini">
            ${wCard ? `<span class="mini-card-chip">${wCard.icon}${wCard.name}+${m.equippedCards.weapon.level}</span>` : ''}
            ${aCard ? `<span class="mini-card-chip">${aCard.icon}${aCard.name}+${m.equippedCards.armor.level}</span>` : ''}
            ${mCard ? `<span class="mini-card-chip">${mCard.icon}${mCard.name}+${m.equippedCards.magic.level}</span>` : ''}
            ${pCard ? `<span class="mini-card-chip">${pCard.icon}${pCard.name}+${m.equippedCards.pet.level}</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-remove-bot]').forEach((btn) => {
    btn.addEventListener('click', () => sendWS('remove_bot', { botId: btn.dataset.removeBot }));
  });

  // Render Hero Grid (12 Heroes with Crisp Pixel Portraits!)
  const curHero = HEROES[p.heroId] || HEROES.xyrho;
  $('selected-hero-trait').textContent = curHero.trait?.label || '';
  $('hero-grid').innerHTML = HERO_LIST.map((h) => {
    const el = ELEMENTS[h.element];
    return `
      <div class="hero-tile ${h.id === p.heroId ? 'selected' : ''}" data-select-hero="${h.id}" title="${escapeHtml(h.desc)}">
        <div class="hero-avatar-dot" style="border-color:${el.color}">
          <img class="pixel-avatar" src="${getHeroPortraitUrl(h.id)}" alt="${h.name}" />
          <span class="hero-el-corner">${el.icon}</span>
        </div>
        <div class="hero-tile-name">${h.name}</div>
        <div class="hero-tile-role">${h.role}</div>
      </div>
    `;
  }).join('');

  $('hero-grid').querySelectorAll('[data-select-hero]').forEach((tile) => {
    tile.addEventListener('click', () => sendWS('select_hero', { heroId: tile.dataset.selectHero }));
  });

  // Render Equipped Mini Slots (4 Slots including Pet!) & Live Stats
  const eqObjs = getEquippedObjects(p);
  const slotLabels = [
    { key: 'weapon', label: '武器' },
    { key: 'armor', label: '防具' },
    { key: 'magic', label: '魔法' },
    { key: 'pet', label: '宠物' },
  ];
  $('room-equipped-slots').innerHTML = slotLabels
    .map(({ key, label }) => {
      const c = eqObjs[key];
      const tpl = c ? CARD_TEMPLATES[c.templateId] : null;
      const el = tpl ? ELEMENTS[tpl.element] : null;
      const resonant = isCardResonant(tpl, curHero);
      return `
        <div class="eq-slot-box ${c ? `rarity-${c.rarity}` : ''}">
          <div class="muted">${label}</div>
          <div class="eq-slot-title" title="${tpl ? escapeHtml(tpl.name) : ''}">${tpl ? `${tpl.icon}${tpl.name}` : '未装'}</div>
          <div class="eq-slot-lv">${c ? `Lv.${c.level}${el.icon}${resonant ? '✨' : ''}` : '-'}</div>
        </div>
      `;
    })
    .join('');

  const stats = computePlayerStats(curHero.id, eqObjs);
  $('room-stats-preview').innerHTML = `
    <div class="stat-cell"><span>生命 HP</span><b>${stats.hp}</b></div>
    <div class="stat-cell"><span>魔力 MP</span><b>${stats.mp}</b></div>
    <div class="stat-cell"><span>精力 BP</span><b>${stats.bp}</b></div>
    <div class="stat-cell"><span>近战攻</span><b>${stats.meleeAtk}</b></div>
    <div class="stat-cell"><span>远程攻</span><b>${stats.rangedAtk}</b></div>
    <div class="stat-cell"><span>魔法威力</span><b>${stats.magicPower}</b></div>
    <div class="stat-cell"><span>移速</span><b>${stats.speed}</b></div>
    <div class="stat-cell"><span>护甲</span><b>${stats.defense}</b></div>
    <div class="stat-cell"><span>元素共鸣</span><b>${stats.resonanceCount}/4</b></div>
  `;

  // Start / Ready button
  const btn = $('btn-start-or-ready');
  if (isHost) {
    btn.textContent = mode.category === 'pvp' ? '⚔️ 开始 PvP 对战！' : '🐉 开启 PvE 副本！';
    btn.className = `btn btn-xl full-width ${mode.category === 'pvp' ? 'btn-pvp' : 'btn-pve'}`;
  } else {
    const selfMember = room.members.find((m) => m.id === p.id);
    btn.textContent = selfMember?.ready ? '取消准备' : '✔ 准备就绪';
    btn.className = `btn btn-xl full-width ${selfMember?.ready ? 'btn-ghost' : 'btn-primary'}`;
  }
}

function getEquippedObjects(profile) {
  const find = (uid) => profile.cards.find((c) => c.uid === uid) || null;
  return {
    weapon: find(profile.equipped?.weapon),
    armor: find(profile.equipped?.armor),
    magic: find(profile.equipped?.magic),
    pet: find(profile.equipped?.pet),
  };
}

// ==================== CARD WORKSHOP & SHOP ====================
function openWorkshopModal(tab = 'workshop') {
  $('modal-workshop').classList.remove('hidden');
  switchWorkshopTab(tab);
  renderWorkshop();
}

function switchWorkshopTab(tab) {
  document.querySelectorAll('.modal-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  $('tab-workshop').classList.toggle('hidden', tab !== 'workshop');
  $('tab-shop').classList.toggle('hidden', tab !== 'shop');
}

function renderWorkshop() {
  const p = state.profile;
  if (!p) return;
  const hero = HEROES[p.heroId] || HEROES.xyrho;
  const eqObjs = getEquippedObjects(p);

  // Equipped row (4 slots)
  const slots = [
    { key: 'weapon', name: '⚔️ 武器槽' },
    { key: 'armor', name: '🛡️ 防具槽' },
    { key: 'magic', name: '✨ 魔法槽' },
    { key: 'pet', name: '🐾 宠物槽' },
  ];
  $('ws-equipped-row').innerHTML = slots
    .map(({ key, name }) => {
      const c = eqObjs[key];
      const tpl = c ? CARD_TEMPLATES[c.templateId] : null;
      const el = tpl ? ELEMENTS[tpl.element] : null;
      return `
        <div class="eq-slot-box ${c ? `rarity-${c.rarity}` : ''}" data-inspect="${c ? c.uid : ''}" style="cursor:pointer">
          <div class="muted">${name}</div>
          <div class="eq-slot-title">${tpl ? `${tpl.icon} ${tpl.name}` : '空'}</div>
          <div class="eq-slot-lv">${c ? `${CARD_RARITIES[c.rarity].name} · Lv.${c.level} ${el.icon}` : '-'}</div>
        </div>
      `;
    })
    .join('');

  // Filtered Cards Grid
  const cards = p.cards.filter((c) => {
    const tpl = CARD_TEMPLATES[c.templateId];
    if (!tpl) return false;
    return state.wsFilterSlot === 'all' || tpl.slot === state.wsFilterSlot;
  });

  if (!state.selectedCardUid && cards.length) {
    state.selectedCardUid = cards[0].uid;
  }

  $('ws-card-grid').innerHTML = cards
    .map((c) => {
      const tpl = CARD_TEMPLATES[c.templateId];
      const el = ELEMENTS[tpl.element];
      const rar = CARD_RARITIES[c.rarity] || CARD_RARITIES.common;
      const isEq =
        p.equipped.weapon === c.uid ||
        p.equipped.armor === c.uid ||
        p.equipped.magic === c.uid ||
        p.equipped.pet === c.uid;
      return `
        <div class="game-card-item rarity-${c.rarity} ${state.selectedCardUid === c.uid ? 'selected' : ''}" data-inspect="${c.uid}">
          ${isEq ? '<span class="card-eq-ribbon">已装备</span>' : ''}
          <div class="card-item-icon">${tpl.icon}</div>
          <div class="card-item-name">${tpl.name}</div>
          <div class="card-item-meta">
            <span style="color:${el.color}">${el.icon}${el.name}</span>
            <span style="color:${rar.color}">${rar.name} Lv.${c.level}</span>
          </div>
        </div>
      `;
    })
    .join('');

  $('modal-workshop')
    .querySelectorAll('[data-inspect]')
    .forEach((node) => {
      node.addEventListener('click', () => {
        if (!node.dataset.inspect) return;
        state.selectedCardUid = node.dataset.inspect;
        renderWorkshop();
      });
    });

  // Inspector Panel
  const inspector = $('ws-inspector');
  const card = p.cards.find((c) => c.uid === state.selectedCardUid);
  if (!card) {
    inspector.innerHTML = '<div class="inspector-empty">点击左侧任意卡牌查看属性、装备或强化</div>';
    return;
  }

  const tpl = CARD_TEMPLATES[card.templateId];
  const el = ELEMENTS[tpl.element];
  const rar = CARD_RARITIES[card.rarity] || CARD_RARITIES.common;
  const isEq =
    p.equipped.weapon === card.uid ||
    p.equipped.armor === card.uid ||
    p.equipped.magic === card.uid ||
    p.equipped.pet === card.uid;
  const resonant = isCardResonant(tpl, hero);
  const req = UPGRADE_TABLE[card.level];
  const effectiveRate = req ? Math.min(100, Math.round((req.successRate + (p.pityBonus || 0)) * 100)) : 0;
  const vfxTier = tpl.slot === 'weapon' ? getWeaponTierInfo(card.level, card.rarity) : null;
  const nextVfxTier =
    tpl.slot === 'weapon' && card.level < 9 ? getWeaponTierInfo(card.level + 1, card.rarity) : null;

  inspector.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="font-size:2.2rem;">${tpl.icon}</div>
      <div>
        <div style="font-size:1.08rem;font-weight:800;">${tpl.name}</div>
        <div style="font-size:0.8rem;color:${rar.color};">${rar.name} · ${tpl.subLabel} · Lv.${card.level}/9</div>
      </div>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <span class="el-pill el-${el.id}">${el.icon} ${el.label}</span>
      ${resonant ? '<span class="el-pill" style="background:rgba(251,191,36,0.2);color:#fde047;">✨ 与当前角色共鸣 +15%</span>' : ''}
    </div>
    <p class="muted" style="line-height:1.5;">${tpl.desc}</p>
    ${
      vfxTier
        ? `<div class="upgrade-box" style="border-color:${vfxTier.color}55;">
            <div style="color:${vfxTier.color};font-weight:800;">✨ 武器动效境界：${vfxTier.name}</div>
            <div class="muted" style="font-size:0.75rem;">${vfxTier.desc}</div>
            ${
              nextVfxTier && nextVfxTier.tier > vfxTier.tier
                ? `<div style="color:#fde047;font-size:0.76rem;font-weight:700;">🔥 下一级将进化为：${nextVfxTier.name}！</div>`
                : ''
            }
          </div>`
        : ''
    }

    <div style="display:flex;gap:8px;">
      <button id="btn-ws-equip" class="btn ${isEq ? 'btn-ghost' : 'btn-primary'} full-width" ${isEq ? 'disabled' : ''}>
        ${isEq ? '✔ 当前已装备' : '装备此卡'}
      </button>
    </div>

    <div class="upgrade-box">
      <b>⚒️ 卡牌强化（Lv.${card.level} → Lv.${Math.min(9, card.level + 1)}）</b>
      ${
        req
          ? `
            <div>消耗：💎 <b>${req.codeCost}</b> Code + ${el.icon} <b>${req.stoneCost}</b> ${el.name}元素石</div>
            <div>成功率：<b style="color:#4ade80;">${effectiveRate}%</b> ${p.pityBonus > 0 ? `(含祝福 +${Math.round(p.pityBonus * 100)}%)` : ''}</div>
            <div class="muted" style="font-size:0.74rem;">强化失败不碎卡，并累积 +10% 祝福成功率！</div>
            <button id="btn-ws-upgrade" class="btn btn-gold full-width" style="margin-top:6px;">立即强化升级</button>
          `
          : '<div style="color:#fbbf24;">🏆 已达最高等级 Lv.9！</div>'
      }
    </div>

    ${
      !isEq
        ? `<button id="btn-ws-dismantle" class="btn btn-danger-ghost btn-sm full-width">♻️ 分解卡牌（换取 Code + 元素石）</button>`
        : ''
    }
  `;

  $('btn-ws-equip')?.addEventListener('click', () => sendWS('equip_card', { cardUid: card.uid }));
  $('btn-ws-upgrade')?.addEventListener('click', () => sendWS('upgrade_card', { cardUid: card.uid }));
  $('btn-ws-dismantle')?.addEventListener('click', () => {
    sendWS('dismantle_card', { cardUid: card.uid });
    state.selectedCardUid = null;
  });
}

function renderDrawResult(drawn) {
  const stage = $('shop-draw-result');
  stage.classList.remove('hidden');
  stage.innerHTML = `
    <h4>🎉 恭喜获得新元素卡牌！</h4>
    <div class="drawn-cards-row">
      ${drawn
        .map((c) => {
          const tpl = CARD_TEMPLATES[c.templateId];
          const el = ELEMENTS[tpl.element];
          const rar = CARD_RARITIES[c.rarity] || CARD_RARITIES.common;
          return `
            <div class="game-card-item rarity-${c.rarity}" style="width:150px;text-align:center;">
              <div class="card-item-icon">${tpl.icon}</div>
              <div class="card-item-name">${tpl.name}</div>
              <div class="card-item-meta" style="justify-content:center;gap:8px;">
                <span style="color:${el.color}">${el.icon}${el.name}</span>
                <span style="color:${rar.color}">${rar.name}</span>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

// ==================== BATTLE INPUTS & LOOPS ====================
function buildCurrentInput(consumePulses = false) {
  let inp;
  if (state.keyPreset === 'classic') {
    inp = {
      up: keysPressed.has('ArrowUp'),
      down: keysPressed.has('ArrowDown'),
      left: keysPressed.has('ArrowLeft'),
      right: keysPressed.has('ArrowRight'),
      sprint: keysPressed.has('KeyA'),
      melee: keysPressed.has('KeyS') || actionPulse.melee,
      ranged: keysPressed.has('KeyD') || actionPulse.ranged,
      magic: keysPressed.has('KeyR') || actionPulse.magic,
      guard: keysPressed.has('Space'),
    };
  } else {
    inp = {
      up: keysPressed.has('KeyW') || keysPressed.has('ArrowUp'),
      down: keysPressed.has('KeyS') || keysPressed.has('ArrowDown'),
      left: keysPressed.has('KeyA') || keysPressed.has('ArrowLeft'),
      right: keysPressed.has('KeyD') || keysPressed.has('ArrowRight'),
      sprint: keysPressed.has('ShiftLeft') || keysPressed.has('ShiftRight'),
      melee: keysPressed.has('KeyJ') || actionPulse.melee,
      ranged: keysPressed.has('KeyK') || actionPulse.ranged,
      magic: keysPressed.has('KeyL') || actionPulse.magic,
      guard: keysPressed.has('Space'),
    };
  }
  if (consumePulses) {
    actionPulse.melee = false;
    actionPulse.ranged = false;
    actionPulse.magic = false;
  }
  return inp;
}

function flushInputNow() {
  if (!state.inBattle) return;
  const inp = buildCurrentInput(true);
  const json = JSON.stringify(inp);
  if (json !== lastInputJSON) {
    lastInputJSON = json;
    sendWS('input', { input: inp });
  }
}

function startBattleLoops() {
  stopBattleLoops();
  lastInputJSON = '';

  // Input sync loop (30Hz)
  inputLoopId = setInterval(flushInputNow, 1000 / 30);

  // Smooth 60fps Canvas render loop
  lastFrameTs = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - lastFrameTs) / 1000);
    lastFrameTs = now;
    renderer.render(dt);
    renderLoopId = requestAnimationFrame(frame);
  };
  renderLoopId = requestAnimationFrame(frame);
}

function stopBattleLoops() {
  if (inputLoopId) {
    clearInterval(inputLoopId);
    inputLoopId = null;
  }
  if (renderLoopId) {
    cancelAnimationFrame(renderLoopId);
    renderLoopId = null;
  }
  keysPressed.clear();
}

function renderSkillBar(selfFighter = null) {
  const isClassic = state.keyPreset === 'classic';
  const eq = state.profile ? getEquippedObjects(state.profile) : {};
  const magicTpl = eq.magic ? CARD_TEMPLATES[eq.magic.templateId] : null;
  const cd = selfFighter?.magicCd || 0;

  $('skill-hud-bar').innerHTML = `
    <div class="skill-box"><b>${isClassic ? 'A' : 'Shift'}</b>冲刺</div>
    <div class="skill-box"><b>${isClassic ? 'S' : 'J'}</b>近战</div>
    <div class="skill-box"><b>${isClassic ? 'D' : 'K'}</b>远程</div>
    <div class="skill-box"><b>Space</b>格挡</div>
    <div class="skill-box ${cd > 0 ? 'cooling' : 'ready'}">
      <b>${isClassic ? 'R' : 'L'} ${cd > 0 ? `${cd}s` : '就绪'}</b>
      ${magicTpl ? `${magicTpl.icon}${magicTpl.name.slice(0, 4)}` : '魔法'}
    </div>
  `;
}

function updateBattleHUD(gs) {
  const mode = GAME_MODES[gs.modeId] || GAME_MODES.pvp_team;
  const mapObj = MAPS[gs.mapId];
  $('hud-mode-name').textContent = mode.name;
  if (mapObj && $('minimap-map-name')) {
    $('minimap-map-name').textContent = mapObj.name;
  }

  const mins = String(Math.floor(gs.timeLeft / 60)).padStart(2, '0');
  const secs = String(gs.timeLeft % 60).padStart(2, '0');
  $('hud-timer').textContent = `${mins}:${secs}`;

  // Host abort button visibility
  const isHost = state.currentRoom && state.profile && state.currentRoom.hostId === state.profile.id;
  $('btn-abort-match').classList.toggle('hidden', !isHost);

  // Mode score center
  const center = $('hud-score-center');
  if (gs.modeId === 'pvp_duel') {
    center.innerHTML = `<span class="score-pill-red">红方 ${gs.duelRounds.red}</span> <span>BO3 · 第 ${gs.duelRounds.currentRound} 局</span> <span class="score-pill-blue">${gs.duelRounds.blue} 蓝方</span>`;
  } else if (gs.modeId === 'pvp_team') {
    center.innerHTML = `<span class="score-pill-red">红队 ${gs.teamKills.red}</span> <span>目标 ${mode.targetKills} 杀</span> <span class="score-pill-blue">${gs.teamKills.blue} 蓝队</span>`;
  } else if (gs.modeId === 'pvp_symbol') {
    center.innerHTML = `<span class="score-pill-red">红队 ${gs.symbolScore.red}</span> <span>符石争夺 / ${mode.targetScore}</span> <span class="score-pill-blue">${gs.symbolScore.blue} 蓝队</span>`;
  } else if (gs.wave) {
    center.innerHTML = `<span class="score-pill-pve">🐉 进度：第 ${gs.wave.current}/${gs.wave.total} 波 · 剩余魔物 ${gs.mobs.length}</span>`;
  } else {
    const aliveCnt = gs.fighters.filter((f) => f.alive || f.lives > 0).length;
    center.innerHTML = `<span class="score-pill-pve">生存混战 · 存活选手 ${aliveCnt} 人</span>`;
  }

  // Boss HP Bar
  const boss = (gs.mobs || []).find((m) => m.isBoss);
  if (boss) {
    const bel = ELEMENTS[boss.element] || ELEMENTS.fire;
    $('boss-hud').classList.remove('hidden');
    $('boss-hud-name').textContent = `👑 ${boss.name} (${boss.hp} / ${boss.maxHp})`;
    const elNode = $('boss-hud-el');
    elNode.textContent = `${bel.icon} ${bel.label}`;
    elNode.className = `el-pill el-${bel.id}`;
    $('boss-bar-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  } else {
    $('boss-hud').classList.add('hidden');
  }

  // Self HP / MP / BP Bars
  const self = gs.fighters.find((f) => f.id === state.profile?.id);
  if (self) {
    const hero = HEROES[self.heroId] || HEROES.xyrho;
    const badge = $('hud-hero-badge');
    if (badge.dataset.heroId !== hero.id) {
      badge.dataset.heroId = hero.id;
      badge.innerHTML = `<img class="pixel-avatar" style="width:34px;height:34px;" src="${getHeroPortraitUrl(hero.id)}" alt="${hero.name}" />`;
    }
    $('hud-hero-name').textContent = `${hero.name}${self.pet ? ` · 🐾${self.pet.name}` : ''} · ${self.kills}杀`;
    $('hud-hero-lives').textContent = !self.alive
      ? self.lives > 0
        ? `⏳ 复活中 ${self.respawnTimer}s`
        : '💀 已淘汰'
      : self.lives < 50
      ? `❤️ 剩余 ${self.lives} 命`
      : '⚔️ 激战中';

    $('bar-hp').style.width = `${Math.max(0, (self.hp / self.maxHp) * 100)}%`;
    $('txt-hp').textContent = `${self.hp} / ${self.maxHp}`;
    $('bar-mp').style.width = `${Math.max(0, (self.mp / self.maxMp) * 100)}%`;
    $('txt-mp').textContent = `${self.mp} / ${self.maxMp}`;
    $('bar-bp').style.width = `${Math.max(0, (self.bp / self.maxBp) * 100)}%`;
    $('txt-bp').textContent = `${self.bp} / ${self.maxBp}`;
    renderSkillBar(self);

    // Update right dock active buffs display
    const buffsBox = $('battle-buffs-box');
    if (buffsBox) {
      const chips = [];
      if (self.powered) chips.push('<span class="buff-chip power">⚡ 狂暴 攻击+25%</span>');
      if (self.hasted) chips.push('<span class="buff-chip haste">💨 极速 移速+35%</span>');
      if (self.shielded) chips.push('<span class="buff-chip shield">🛡️ 护盾 减伤35%</span>');
      if (self.inWater) chips.push('<span class="buff-chip">🌊 浅水地形</span>');
      if (self.slowed) chips.push('<span class="buff-chip" style="border-color:#38bdf8;">❄️ 冰冻减速</span>');
      if (self.burning) chips.push('<span class="buff-chip" style="border-color:#f97316;color:#fed7aa;">🔥 灼烧中</span>');
      buffsBox.innerHTML = chips.length
        ? chips.join('')
        : '<span class="muted" style="font-size:0.74rem;">正常战斗状态</span>';
    }
  }
}

function showMatchResultModal(result, reward) {
  const selfEntry = result.scoreboard.find((s) => s.id === state.profile?.id);
  const won = !!selfEntry?.won;
  if (won) soundFX.playVictory();

  const header = $('result-header');
  header.className = `result-hero-header ${won ? '' : 'defeat'}`;
  $('result-title').textContent = won ? '🏆 VICTORY · 胜利！' : '💥 DEFEAT · 再接再厉';
  $('result-reason').textContent = result.reason || '';

  const rewardsBox = $('result-rewards');
  const stoneEl = ELEMENTS[reward.stoneEl] || ELEMENTS.fire;
  let rewardHtml = `
    <div class="reward-chip">💎 +${reward.codeGain} Code</div>
    <div class="reward-chip">⭐ +${reward.xpGain} XP ${reward.leveledUp ? `(升级至 Lv.${reward.newLevel}!)` : ''}</div>
    <div class="reward-chip">${stoneEl.icon} +${reward.stoneGain} ${stoneEl.name}元素石</div>
  `;
  if (reward.droppedCard) {
    const tpl = CARD_TEMPLATES[reward.droppedCard.templateId];
    const rar = CARD_RARITIES[reward.droppedCard.rarity];
    rewardHtml += `<div class="reward-chip" style="border-color:${rar.color};color:${rar.color};">🎁 掉落新卡：${tpl.icon}${tpl.name} (${rar.name})</div>`;
  }
  rewardsBox.innerHTML = rewardHtml;

  $('result-scoreboard').innerHTML = result.scoreboard
    .map((s) => {
      const hero = HEROES[s.heroId] || HEROES.xyrho;
      const el = ELEMENTS[s.element];
      const teamLabel =
        s.team === 'red' ? '红队' : s.team === 'blue' ? '蓝队' : s.team === 'players' ? '小队' : '个人';
      return `
        <tr style="${s.id === state.profile?.id ? 'background:rgba(99,102,241,0.18);font-weight:700;' : ''}">
          <td>${escapeHtml(s.name)} ${s.isBot ? '<small class="muted">(AI)</small>' : ''}</td>
          <td>${el.icon} ${hero.name}</td>
          <td>${teamLabel}</td>
          <td>${s.kills}</td>
          <td>${s.deaths}</td>
          <td>${s.damageDealt}</td>
        </tr>
      `;
    })
    .join('');

  $('modal-result').classList.remove('hidden');
}

// ==================== CREATE ROOM MODAL ====================
function openCreateRoomModal() {
  $('create-room-title').value = `${state.profile?.nickname || '冒险者'}的竞技房`;
  const grid = $('create-mode-cards');
  grid.innerHTML = Object.values(GAME_MODES)
    .map(
      (m) => `
      <div class="mode-pick-card ${m.id === state.createModeId ? 'selected' : ''}" data-pick-mode="${m.id}">
        <span class="mode-badge ${m.category}">${m.category === 'pvp' ? '⚔️ PvP' : '🐉 PvE'}</span>
        <h4>${m.name} ${m.difficulty ? `· ${m.difficulty}` : ''}</h4>
        <p>${m.desc}</p>
      </div>
    `
    )
    .join('');

  grid.querySelectorAll('[data-pick-mode]').forEach((card) => {
    card.addEventListener('click', () => {
      state.createModeId = card.dataset.pickMode;
      grid.querySelectorAll('.mode-pick-card').forEach((c) => c.classList.toggle('selected', c === card));
    });
  });

  $('modal-create-room').classList.remove('hidden');
}

// ==================== KEYBIND MODAL ====================
function openKeybindModal() {
  document.querySelectorAll('.key-preset-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.preset === state.keyPreset);
  });
  $('modal-keys').classList.remove('hidden');
}

// ==================== EVENT WIRING ====================
function bindEvents() {
  // Login
  const savedName = localStorage.getItem('rp_nickname') || '';
  $('nickname-input').value = savedName;

  $('btn-login').addEventListener('click', () => {
    const nick = $('nickname-input').value.trim() || `冒险者${Math.floor(100 + Math.random() * 900)}`;
    const pid = localStorage.getItem('rp_playerId') || null;
    connectAndAuth(pid, nick);
  });

  $('btn-new-account').addEventListener('click', () => {
    const nick = $('nickname-input').value.trim() || `小号${Math.floor(100 + Math.random() * 900)}`;
    const freshId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    connectAndAuth(freshId, nick);
  });

  $('nickname-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-login').click();
  });

  // Topbar
  $('btn-open-workshop').addEventListener('click', () => openWorkshopModal('workshop'));
  $('btn-open-shop').addEventListener('click', () => openWorkshopModal('shop'));
  $('btn-open-keys').addEventListener('click', openKeybindModal);
  $('btn-toggle-sound').addEventListener('click', () => {
    const on = soundFX.toggle();
    $('btn-toggle-sound').textContent = on ? '🔊' : '🔇';
    showToast(on ? '音效已开启' : '音效已静音');
  });

  // Lobby actions
  $('btn-create-room-modal').addEventListener('click', openCreateRoomModal);
  $('btn-quick-pvp').addEventListener('click', () => {
    sendWS('create_room', {
      modeId: 'pvp_duel',
      title: `${state.profile.nickname}的1v1决斗房`,
    });
  });
  $('btn-quick-pve').addEventListener('click', () => {
    sendWS('create_room', {
      modeId: 'pve_forest',
      title: `${state.profile.nickname}的森林副本`,
    });
  });

  $('btn-confirm-create-room').addEventListener('click', () => {
    sendWS('create_room', {
      modeId: state.createModeId,
      title: $('create-room-title').value.trim(),
    });
    $('modal-create-room').classList.add('hidden');
  });

  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.lobbyFilter = tab.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach((t) => t.classList.toggle('active', t === tab));
      renderLobbyRooms();
    });
  });

  $('lobby-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('lobby-chat-input');
    if (inp.value.trim()) {
      sendWS('lobby_chat', { text: inp.value.trim() });
      inp.value = '';
    }
  });

  // Room actions
  $('btn-leave-room').addEventListener('click', () => sendWS('leave_room'));
  $('room-mode-select').addEventListener('change', (e) => {
    sendWS('update_room', { modeId: e.target.value });
  });
  $('room-map-select').addEventListener('change', (e) => {
    sendWS('update_room', { mapId: e.target.value });
  });
  $('btn-add-bot').addEventListener('click', () => {
    sendWS('add_bot', { difficulty: $('bot-diff-select').value });
  });
  $('btn-switch-team').addEventListener('click', () => sendWS('switch_team'));
  $('btn-room-workshop').addEventListener('click', () => openWorkshopModal('workshop'));

  $('room-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('room-chat-input');
    if (inp.value.trim()) {
      sendWS('room_chat', { text: inp.value.trim() });
      inp.value = '';
    }
  });

  $('btn-start-or-ready').addEventListener('click', () => {
    if (!state.currentRoom || !state.profile) return;
    if (state.currentRoom.hostId === state.profile.id) {
      sendWS('start_match');
    } else {
      sendWS('toggle_ready');
    }
  });

  // Workshop & Shop
  document.querySelectorAll('.modal-tab').forEach((t) => {
    t.addEventListener('click', () => switchWorkshopTab(t.dataset.tab));
  });
  document.querySelectorAll('.ws-filter').forEach((f) => {
    f.addEventListener('click', () => {
      state.wsFilterSlot = f.dataset.slot;
      document.querySelectorAll('.ws-filter').forEach((x) => x.classList.toggle('active', x === f));
      renderWorkshop();
    });
  });

  $('btn-draw-standard').addEventListener('click', () => sendWS('draw_pack', { packType: 'standard' }));
  $('btn-draw-premium').addEventListener('click', () => sendWS('draw_pack', { packType: 'premium' }));
  document.querySelectorAll('[data-stone]').forEach((btn) => {
    btn.addEventListener('click', () => sendWS('buy_stones', { element: btn.dataset.stone }));
  });

  // Keybind presets
  document.querySelectorAll('.key-preset-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.keyPreset = card.dataset.preset;
      localStorage.setItem('rp_keyPreset', state.keyPreset);
      document.querySelectorAll('.key-preset-card').forEach((c) => c.classList.toggle('selected', c === card));
      if (state.inBattle) renderSkillBar();
      showToast(`已切换为「${state.keyPreset === 'classic' ? 'SP 经典原版键位' : '现代动作键位'}」`, 'success');
    });
  });

  // Battle top controls
  const zoomLabels = { standard: '🔍 标准', wide: '🔍 宽景', close: '🔍 近景' };
  $('btn-cam-zoom').textContent = zoomLabels[renderer.zoomMode] || '🔍 标准';
  $('btn-cam-zoom').addEventListener('click', () => {
    const mode = renderer.toggleZoom();
    $('btn-cam-zoom').textContent = zoomLabels[mode] || '🔍 标准';
  });
  window.addEventListener('resize', () => {
    if (state.inBattle) renderer.resizeToContainer();
  });
  $('btn-battle-keys').addEventListener('click', openKeybindModal);
  $('btn-abort-match').addEventListener('click', () => sendWS('abort_match'));
  $('btn-quit-battle').addEventListener('click', () => sendWS('leave_room'));
  $('btn-result-return').addEventListener('click', () => {
    $('modal-result').classList.add('hidden');
    switchView('room');
    renderRoomView();
  });

  // Modal close buttons
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
  });

  // Keyboard listeners for battle
  window.addEventListener('keydown', (e) => {
    if (!state.inBattle) return;
    if (document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyV') {
      $('btn-cam-zoom').click();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keysPressed.add(e.code);
    if (state.keyPreset === 'classic') {
      if (e.code === 'KeyS') actionPulse.melee = true;
      if (e.code === 'KeyD') actionPulse.ranged = true;
      if (e.code === 'KeyR') actionPulse.magic = true;
    } else {
      if (e.code === 'KeyJ') actionPulse.melee = true;
      if (e.code === 'KeyK') actionPulse.ranged = true;
      if (e.code === 'KeyL') actionPulse.magic = true;
    }
    flushInputNow();
  });

  window.addEventListener('keyup', (e) => {
    keysPressed.delete(e.code);
    if (state.inBattle) flushInputNow();
  });

  window.addEventListener('blur', () => {
    keysPressed.clear();
    actionPulse.melee = false;
    actionPulse.ranged = false;
    actionPulse.magic = false;
  });
}

bindEvents();
