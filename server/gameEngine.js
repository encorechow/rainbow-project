import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ELEMENT_LIST,
  GAME_MODES,
  HEROES,
  MAPS,
  PLAYER_RADIUS,
  computePlayerStats,
  getElementMultiplier,
} from '../shared/gameData.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function circleRectResolve(entity, rect) {
  const closestX = clamp(entity.x, rect.x, rect.x + rect.w);
  const closestY = clamp(entity.y, rect.y, rect.y + rect.h);
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const d2 = dx * dx + dy * dy;
  const r = entity.radius;
  if (d2 < r * r) {
    const d = Math.sqrt(d2);
    if (d > 0.0001) {
      const overlap = r - d;
      entity.x += (dx / d) * overlap;
      entity.y += (dy / d) * overlap;
    } else {
      // Inside rect center fallback: push along shallowest axis
      const left = entity.x - rect.x;
      const right = rect.x + rect.w - entity.x;
      const top = entity.y - rect.y;
      const bottom = rect.y + rect.h - entity.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) entity.x = rect.x - r;
      else if (m === right) entity.x = rect.x + rect.w + r;
      else if (m === top) entity.y = rect.y - r;
      else entity.y = rect.y + rect.h + r;
    }
    return true;
  }
  return false;
}

function pointInRect(x, y, r, rect) {
  const cx = clamp(x, rect.x, rect.x + rect.w);
  const cy = clamp(y, rect.y, rect.y + rect.h);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const QUEST_CONFIGS = {
  pve_forest: {
    waves: [
      [
        { kind: 'slime', element: 'earth', count: 3 },
        { kind: 'archer', element: 'wind', count: 2 },
      ],
      [
        { kind: 'slime', element: 'water', count: 3 },
        { kind: 'charger', element: 'earth', count: 2 },
        { kind: 'archer', element: 'wind', count: 2 },
      ],
      [
        { kind: 'elite', element: 'wind', count: 2 },
        { kind: 'mage', element: 'water', count: 2 },
        { kind: 'charger', element: 'earth', count: 2 },
      ],
    ],
    boss: {
      kind: 'boss_treant',
      name: '巨岩古树守卫',
      element: 'earth',
      hp: 1500,
      speed: 112,
      radius: 44,
      atk: 36,
    },
  },
  pve_flame: {
    waves: [
      [
        { kind: 'charger', element: 'fire', count: 3 },
        { kind: 'mage', element: 'fire', count: 2 },
      ],
      [
        { kind: 'slime', element: 'fire', count: 3 },
        { kind: 'archer', element: 'wind', count: 3 },
        { kind: 'elite', element: 'fire', count: 1 },
      ],
      [
        { kind: 'elite', element: 'fire', count: 2 },
        { kind: 'mage', element: 'fire', count: 3 },
        { kind: 'charger', element: 'earth', count: 2 },
      ],
    ],
    boss: {
      kind: 'boss_ifrit',
      name: '炎魔领主',
      element: 'fire',
      hp: 2100,
      speed: 145,
      radius: 46,
      atk: 44,
    },
  },
  pve_temple: {
    waves: [
      [
        { kind: 'archer', element: 'water', count: 2 },
        { kind: 'charger', element: 'fire', count: 2 },
        { kind: 'mage', element: 'wind', count: 2 },
      ],
      [
        { kind: 'elite', element: 'earth', count: 2 },
        { kind: 'elite', element: 'water', count: 2 },
        { kind: 'archer', element: 'wind', count: 2 },
      ],
      [
        { kind: 'elite', element: 'fire', count: 2 },
        { kind: 'elite', element: 'wind', count: 2 },
        { kind: 'mage', element: 'earth', count: 3 },
      ],
    ],
    boss: {
      kind: 'boss_dragon',
      name: '彩虹混沌巨龙',
      element: 'fire',
      hp: 2900,
      speed: 152,
      radius: 52,
      atk: 50,
    },
  },
};

const MOB_SPECS = {
  slime: { name: '元素史莱姆', hp: 135, speed: 125, radius: 18, atk: 20, ranged: false, cd: 1.1 },
  charger: { name: '狂暴冲锋者', hp: 185, speed: 178, radius: 20, atk: 27, ranged: false, cd: 0.95 },
  archer: { name: '元素弓手', hp: 130, speed: 135, radius: 18, atk: 22, ranged: true, cd: 1.45, range: 390 },
  mage: { name: '秘法术士', hp: 145, speed: 120, radius: 19, atk: 28, ranged: true, cd: 1.75, range: 430 },
  elite: { name: '元素守卫骑士', hp: 310, speed: 158, radius: 24, atk: 34, ranged: false, cd: 0.9 },
};

export class GameEngine {
  constructor(room, onBroadcast, onMatchEnd) {
    this.room = room;
    this.mode = GAME_MODES[room.modeId] || GAME_MODES.pvp_team;
    this.map = MAPS[room.mapId] || MAPS[this.mode.defaultMap] || MAPS.arena_meadow;
    this.onBroadcast = onBroadcast;
    this.onMatchEnd = onMatchEnd;

    this.tickRate = 30;
    this.dt = 1 / this.tickRate;
    this.elapsed = 0;
    this.timeLeft = this.mode.timeLimit || 240;
    this.finished = false;
    this.interval = null;

    this.entities = new Map(); // player/bot fighters keyed by id
    this.mobs = new Map(); // PvE monsters keyed by id
    this.projectiles = [];
    this.pickups = [];
    this.events = []; // per-tick VFX/SFX events sent to clients
    this.nextObjId = 1;

    // Destructible 2.5D crates / elemental barrels
    this.crates = (this.map.crates || []).map((c, idx) => ({
      id: `cr_${idx + 1}`,
      x: c.x,
      y: c.y,
      radius: 20,
      hp: 45,
      maxHp: 45,
      alive: true,
      respawnTimer: 0,
    }));

    // Mode-specific state
    this.teamKills = { red: 0, blue: 0 };
    this.duelRounds = { red: 0, blue: 0, currentRound: 1, intermission: 0 };
    this.symbolScore = { red: 0, blue: 0 };
    this.symbols = (this.mode.id === 'pvp_symbol' ? this.map.symbols : []).map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      owner: 'neutral', // 'neutral' | 'red' | 'blue'
      gauge: 0, // -100 (blue) .. +100 (red)
    }));

    // PvE Quest state
    this.isPve = this.mode.category === 'pve';
    this.questConfig = this.isPve ? QUEST_CONFIGS[this.mode.id] || QUEST_CONFIGS.pve_forest : null;
    this.waveIndex = 0;
    this.bossSpawned = false;
    this.waveDelay = 1.6;
    this.pickupTimer = 8;

    this.initFighters();
  }

  initFighters() {
    const members = this.room.members;
    let redIdx = 0;
    let blueIdx = 0;
    let ffaIdx = 0;

    for (const m of members) {
      const hero = HEROES[m.heroId] || HEROES.xyrho;
      const stats = computePlayerStats(hero.id, m.equippedCards);
      const team = this.isPve
        ? 'players'
        : this.mode.teamBased
        ? m.team || 'red'
        : `ffa_${ffaIdx++}`;

      const spawn = this.getSpawnPoint(team, team === 'red' ? redIdx++ : blueIdx++, members.length);

      const fighter = {
        id: m.id,
        name: m.name,
        isBot: !!m.isBot,
        botDifficulty: m.botDifficulty || 'normal',
        heroId: hero.id,
        element: hero.element,
        trait: hero.trait?.id || null,
        team,
        stats,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        angle: team === 'blue' ? Math.PI : 0,
        radius: PLAYER_RADIUS,

        hp: stats.hp,
        maxHp: stats.hp,
        mp: stats.mp,
        maxMp: stats.mp,
        bp: stats.bp,
        maxBp: stats.bp,

        alive: true,
        respawnTimer: 0,
        lives:
          this.mode.id === 'pvp_survival'
            ? this.mode.lives
            : this.isPve
            ? this.mode.lives
            : this.mode.id === 'pvp_duel'
            ? 1
            : 99,

        kills: 0,
        deaths: 0,
        damageDealt: 0,

        // Action states
        input: {
          up: false,
          down: false,
          left: false,
          right: false,
          sprint: false,
          melee: false,
          ranged: false,
          guard: false,
          magic: false,
        },
        sprinting: false,
        dashBurstCd: 0,
        petCd: 1.8,
        guarding: false,
        guardTime: 0,
        meleeCd: 0,
        rangedCd: 0,
        magicCd: 0,
        chantTimer: 0,
        chantMax: 0.42,
        stunTimer: 0,
        slowTimer: 0,
        burnTimer: 0,
        burnTick: 0,
        burnAttackerId: null,
        shieldBuffTimer: 0,
        speedBoostTimer: 0,
        speedPadCd: 0,
        powerBuffTimer: 0,
        lavaTick: 0,
        inWater: false,
        invulnTimer: 1.0,
        attackAnimTimer: 0,
        attackAnimType: '',
        meleeCombo: 0,
        comboResetTimer: 0,
        weaponStyle: hero.weaponStyle || 'sword',

        // AI memory
        aiStrafeDir: Math.random() < 0.5 ? 1 : -1,
        aiThinkTimer: 0,
        aiLastX: spawn.x,
        aiLastY: spawn.y,
        aiStuckTimer: 0,
      };
      this.entities.set(fighter.id, fighter);
    }
  }

  getSpawnPoint(team, index = 0, total = 4) {
    if (this.isPve) {
      return {
        x: 200 + (index % 2) * 65,
        y: 440 + index * 95,
      };
    }
    if (this.mode.teamBased) {
      if (this.mode.id === 'pvp_duel') {
        return {
          x: team === 'red' ? 280 : ARENA_WIDTH - 280,
          y: ARENA_HEIGHT / 2,
        };
      }
      if (team === 'red') {
        return {
          x: 190 + (index % 2) * 65,
          y: 320 + (index % 4) * 165,
        };
      }
      return {
        x: ARENA_WIDTH - 190 - (index % 2) * 65,
        y: 320 + (index % 4) * 165,
      };
    }
    // FFA ring spawns
    const angle = (index / Math.max(2, total)) * Math.PI * 2;
    const sx = ARENA_WIDTH / 2 + Math.cos(angle) * 620;
    const sy = ARENA_HEIGHT / 2 + Math.sin(angle) * 410;
    return {
      x: clamp(sx, 120, ARENA_WIDTH - 120),
      y: clamp(sy, 120, ARENA_HEIGHT - 120),
    };
  }

  start() {
    this.interval = setInterval(() => this.tick(), 1000 / this.tickRate);
    this.broadcastState();
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  setPlayerInput(playerId, input) {
    const f = this.entities.get(playerId);
    if (!f || f.isBot) return;
    f.input = {
      up: !!input.up,
      down: !!input.down,
      left: !!input.left,
      right: !!input.right,
      sprint: !!input.sprint,
      melee: !!input.melee,
      ranged: !!input.ranged,
      guard: !!input.guard,
      magic: !!input.magic,
    };
  }

  pushEvent(ev) {
    this.events.push(ev);
  }

  tick() {
    if (this.finished) return;
    const dt = this.dt;
    this.elapsed += dt;
    this.events = [];

    // Handle Duel round intermission
    if (this.mode.id === 'pvp_duel' && this.duelRounds.intermission > 0) {
      this.duelRounds.intermission -= dt;
      if (this.duelRounds.intermission <= 0) {
        this.resetDuelRound();
      }
      this.broadcastState();
      return;
    }

    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // Update bots AI inputs
    for (const f of this.entities.values()) {
      if (f.isBot && f.alive) {
        this.updateBotAI(f, dt);
      }
    }

    // Update all fighters
    for (const f of this.entities.values()) {
      this.updateFighter(f, dt);
    }

    // Update PvE waves & mobs
    if (this.isPve) {
      this.updatePvE(dt);
    }

    // Update projectiles
    this.updateProjectiles(dt);

    // Update Symbol Capture mode
    if (this.mode.id === 'pvp_symbol') {
      this.updateSymbols(dt);
    }

    // Update pickups
    this.updatePickups(dt);

    // Update destructible crate respawns
    for (const cr of this.crates) {
      if (!cr.alive && cr.respawnTimer > 0) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.alive = true;
          cr.hp = cr.maxHp;
        }
      }
    }

    // Check win/loss conditions
    this.checkMatchConditions();

    this.broadcastState();
  }

  updateFighter(f, dt) {
    if (!f.alive) {
      if (f.lives > 0 && this.mode.id !== 'pvp_duel') {
        f.respawnTimer -= dt;
        if (f.respawnTimer <= 0) {
          const sp = this.getSpawnPoint(f.team, Math.floor(Math.random() * 4), this.entities.size);
          f.x = sp.x;
          f.y = sp.y;
          f.vx = 0;
          f.vy = 0;
          f.hp = f.maxHp;
          f.mp = f.maxMp;
          f.bp = f.maxBp;
          f.alive = true;
          f.invulnTimer = 2.0;
          f.stunTimer = 0;
          f.slowTimer = 0;
          f.burnTimer = 0;
          f.chantTimer = 0;
          this.pushEvent({ type: 'respawn', x: f.x, y: f.y, element: f.element, id: f.id });
        }
      }
      return;
    }

    // Timers
    if (f.meleeCd > 0) f.meleeCd -= dt;
    if (f.rangedCd > 0) f.rangedCd -= dt;
    if (f.magicCd > 0) f.magicCd -= dt;
    if (f.dashBurstCd > 0) f.dashBurstCd -= dt;
    if (f.stunTimer > 0) f.stunTimer -= dt;
    if (f.slowTimer > 0) f.slowTimer -= dt;
    if (f.shieldBuffTimer > 0) f.shieldBuffTimer -= dt;
    if (f.speedBoostTimer > 0) f.speedBoostTimer -= dt;
    if (f.speedPadCd > 0) f.speedPadCd -= dt;
    if (f.powerBuffTimer > 0) f.powerBuffTimer -= dt;
    if (f.lavaTick > 0) f.lavaTick -= dt;
    if (f.invulnTimer > 0) f.invulnTimer -= dt;
    if (f.attackAnimTimer > 0) f.attackAnimTimer -= dt;
    if (f.comboResetTimer > 0) {
      f.comboResetTimer -= dt;
      if (f.comboResetTimer <= 0) f.meleeCombo = 0;
    }

    // Active Pet companion support skill
    this.updateFighterPet(f, dt);

    // Burn DOT
    if (f.burnTimer > 0) {
      f.burnTimer -= dt;
      f.burnTick -= dt;
      if (f.burnTick <= 0) {
        f.burnTick = 0.65;
        this.applyDirectDamage(f, 9, 'fire', f.burnAttackerId, false, true);
        if (!f.alive) return;
      }
    }

    // Natural regen
    f.hp = Math.min(f.maxHp, f.hp + f.stats.hpRegen * dt);
    f.mp = Math.min(f.maxMp, f.mp + f.stats.mpRegen * dt);

    // Map heal zones
    for (const hz of this.map.healZones || []) {
      if (dist(f.x, f.y, hz.x, hz.y) <= hz.r + f.radius * 0.5) {
        f.hp = Math.min(f.maxHp, f.hp + 16 * dt);
        f.mp = Math.min(f.maxMp, f.mp + 12 * dt);
      }
    }

    // Map speed pads
    if (f.speedPadCd <= 0) {
      for (const sp of this.map.speedPads || []) {
        if (dist(f.x, f.y, sp.x, sp.y) <= sp.r + f.radius * 0.4) {
          f.speedBoostTimer = 2.4;
          f.speedPadCd = 1.6;
          f.vx += Math.cos(sp.dir) * 280;
          f.vy += Math.sin(sp.dir) * 280;
          this.pushEvent({ type: 'speed_pad', x: sp.x, y: sp.y, angle: sp.dir, id: f.id });
          break;
        }
      }
    }

    // Interactive terrain zones (water / lava / ice)
    let terrainType = null;
    for (const tr of this.map.terrains || []) {
      if (f.x >= tr.x && f.x <= tr.x + tr.w && f.y >= tr.y && f.y <= tr.y + tr.h) {
        terrainType = tr.type;
        break;
      }
    }
    f.inWater = terrainType === 'water';
    if (terrainType === 'water' && f.element === 'water') {
      f.mp = Math.min(f.maxMp, f.mp + 6 * dt);
    } else if (terrainType === 'lava' && f.lavaTick <= 0 && f.invulnTimer <= 0) {
      f.lavaTick = 0.7;
      const lavaDmg = f.element === 'fire' ? 6 : 12;
      this.applyDirectDamage(f, lavaDmg, 'fire', null, false, true);
      if (!f.alive) return;
    }

    // Magic chant progression
    if (f.chantTimer > 0) {
      f.chantTimer -= dt;
      f.vx *= 0.82;
      f.vy *= 0.82;
      f.guarding = false;
      f.sprinting = false;
      if (f.chantTimer <= 0) {
        this.executeMagicUltimate(f);
      }
      this.integratePosition(f, dt);
      return;
    }

    const inp = f.input;

    // Guarding
    if (inp.guard && f.stunTimer <= 0) {
      if (!f.guarding) {
        f.guarding = true;
        f.guardTime = 0;
      } else {
        f.guardTime += dt;
      }
      f.sprinting = false;
      f.bp = Math.min(f.maxBp, f.bp + f.stats.bpRegen * 0.45 * dt);
      f.vx *= 0.78;
      f.vy *= 0.78;
      this.integratePosition(f, dt);
      return;
    } else {
      f.guarding = false;
      f.guardTime = 0;
    }

    // Movement
    let mx = 0;
    let my = 0;
    if (f.stunTimer <= 0) {
      if (inp.left) mx -= 1;
      if (inp.right) mx += 1;
      if (inp.up) my -= 1;
      if (inp.down) my += 1;
    }

    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      f.angle = Math.atan2(my, mx);
    }

    // Sprint (consumes BP) + Dash Burst impulse on sprint start!
    const wasSprinting = f.sprinting;
    if (moving && inp.sprint && f.bp > 4 && f.stunTimer <= 0) {
      f.sprinting = true;
      f.bp = Math.max(0, f.bp - 32 * dt);
      if (!wasSprinting && f.dashBurstCd <= 0 && f.bp >= 10) {
        f.dashBurstCd = 0.75;
        f.bp = Math.max(0, f.bp - 8);
        f.vx += mx * 340;
        f.vy += my * 340;
        this.pushEvent({
          type: 'dash',
          x: f.x,
          y: f.y,
          angle: f.angle,
          element: f.element,
          id: f.id,
        });
      }
    } else {
      f.sprinting = false;
      f.bp = Math.min(f.maxBp, f.bp + f.stats.bpRegen * dt);
    }

    let speed = f.stats.speed;
    if (f.sprinting) speed *= f.stats.sprintMult;
    if (f.speedBoostTimer > 0) speed *= 1.35;
    if (f.slowTimer > 0) speed *= 0.68;
    if (terrainType === 'water') speed *= f.element === 'water' ? 1.08 : 0.86;
    if (terrainType === 'ice') speed *= 1.12;

    if (f.stunTimer <= 0) {
      const targetVx = mx * speed;
      const targetVy = my * speed;
      const accelRate = terrainType === 'ice' ? 4.2 : 15;
      f.vx += (targetVx - f.vx) * Math.min(1, dt * accelRate);
      f.vy += (targetVy - f.vy) * Math.min(1, dt * accelRate);
    } else {
      f.vx *= 0.86;
      f.vy *= 0.86;
    }

    // Actions (Magic -> Melee -> Ranged)
    if (f.stunTimer <= 0) {
      if (inp.magic && f.magicCd <= 0 && f.mp >= f.stats.magicMpCost) {
        f.mp -= f.stats.magicMpCost;
        f.magicCd = f.stats.magicCooldown;
        f.chantTimer = f.chantMax;
        this.pushEvent({
          type: 'chant',
          x: f.x,
          y: f.y,
          element: f.stats.magicElement,
          id: f.id,
        });
      } else if (inp.melee && f.meleeCd <= 0 && f.mp >= 8) {
        this.performMelee(f);
      } else if (inp.ranged && f.rangedCd <= 0 && f.mp >= 12) {
        this.performRanged(f);
      }
    }

    this.integratePosition(f, dt);
  }

  integratePosition(entity, dt) {
    entity.x += entity.vx * dt;
    entity.y += entity.vy * dt;

    entity.x = clamp(entity.x, entity.radius + 16, ARENA_WIDTH - entity.radius - 16);
    entity.y = clamp(entity.y, entity.radius + 16, ARENA_HEIGHT - entity.radius - 16);

    for (const obs of this.map.obstacles) {
      circleRectResolve(entity, obs);
    }
  }

  isEnemy(attacker, target) {
    if (!attacker || !target || attacker.id === target.id) return false;
    if (this.isPve) {
      // Players vs Mobs
      return attacker.team !== target.team;
    }
    if (this.mode.teamBased) {
      return attacker.team !== target.team;
    }
    return true; // FFA
  }

  performMelee(f) {
    f.mp = Math.max(0, f.mp - 8);
    f.meleeCd = f.stats.meleeCooldown;
    f.attackAnimTimer = 0.24;
    f.attackAnimType = 'melee';
    const comboStep = f.meleeCombo || 0;
    f.meleeCombo = (comboStep + 1) % 3;
    f.comboResetTimer = 1.25;

    // Slight forward lunge for melee fighters (except radial self-peel casters)
    const isRadialPeel = f.heroId === 'shamoo' || f.heroId === 'shina';
    if (!isRadialPeel) {
      f.vx += Math.cos(f.angle) * (f.heroId === 'hawk' || f.heroId === 'avatar' ? 135 : 95);
      f.vy += Math.sin(f.angle) * (f.heroId === 'hawk' || f.heroId === 'avatar' ? 135 : 95);
    }

    this.pushEvent({
      type: 'slash',
      x: f.x,
      y: f.y,
      angle: f.angle,
      range: f.stats.meleeRange,
      arc: isRadialPeel ? Math.PI * 2 : f.stats.meleeArc,
      element: f.stats.weaponElement || f.element,
      heroId: f.heroId,
      comboStep,
      weaponStyle: f.weaponStyle,
      weaponLevel: f.stats.weaponLevel || 1,
      weaponRarity: f.stats.weaponRarity || 'common',
      id: f.id,
    });

    const halfArc = isRadialPeel ? Math.PI : f.stats.meleeArc / 2;
    const comboBonus = comboStep === 2 ? 1.14 : 1.0;
    const chargeMult = f.trait === 'charge_strike' && f.sprinting ? 1.25 : 1.0;
    const meleeDmg = f.stats.meleeAtk * chargeMult * comboBonus;

    // Check enemy fighters
    for (const target of this.entities.values()) {
      if (!target.alive || !this.isEnemy(f, target)) continue;
      const d = dist(f.x, f.y, target.x, target.y);
      if (d <= f.stats.meleeRange + target.radius) {
        const ang = Math.atan2(target.y - f.y, target.x - f.x);
        if (Math.abs(angleDiff(f.angle, ang)) <= halfArc || d < f.radius + target.radius + 6) {
          this.resolveHit(f, target, meleeDmg, f.element, 260 * f.stats.knockbackMult, 'melee');
        }
      }
    }

    // Check PvE mobs
    for (const mob of this.mobs.values()) {
      if (!mob.alive) continue;
      const d = dist(f.x, f.y, mob.x, mob.y);
      if (d <= f.stats.meleeRange + mob.radius) {
        const ang = Math.atan2(mob.y - f.y, mob.x - f.x);
        if (Math.abs(angleDiff(f.angle, ang)) <= halfArc || d < f.radius + mob.radius + 8) {
          this.resolveHitMob(f, mob, meleeDmg, f.element, 210 * f.stats.knockbackMult);
        }
      }
    }

    // Check Symbol capture hits
    if (this.mode.id === 'pvp_symbol') {
      for (const sym of this.symbols) {
        if (dist(f.x, f.y, sym.x, sym.y) <= f.stats.meleeRange + 32) {
          this.hitSymbol(sym, f.team, 22, f.element);
        }
      }
    }

    // Check Destructible Crate hits
    for (const cr of this.crates) {
      if (!cr.alive) continue;
      if (dist(f.x, f.y, cr.x, cr.y) <= f.stats.meleeRange + cr.radius) {
        this.damageCrate(cr, meleeDmg);
      }
    }
  }

  damageCrate(cr, dmg) {
    if (!cr.alive) return;
    cr.hp -= dmg;
    this.pushEvent({ type: 'spark', x: cr.x, y: cr.y, element: 'earth' });
    if (cr.hp <= 0) {
      cr.alive = false;
      cr.respawnTimer = 26;
      this.pushEvent({ type: 'crate_break', x: cr.x, y: cr.y });
      const roll = Math.random();
      const dropKind = roll < 0.38 ? 'hp' : roll < 0.72 ? 'mp' : 'power';
      this.spawnPickup(cr.x, cr.y, dropKind);
    }
  }

  performRanged(f) {
    f.mp = Math.max(0, f.mp - 12);
    f.rangedCd = f.stats.rangedCooldown;
    f.attackAnimTimer = 0.18;
    f.attackAnimType = 'ranged';

    const speed = f.stats.rangedSpeed;
    const style = f.weaponStyle;
    const wLevel = f.stats.weaponLevel || 1;
    const wRarity = f.stats.weaponRarity || 'common';
    const wElement = f.stats.weaponElement || f.element;

    // Distinct per-hero signature projectile kind!
    const heroProjKindMap = {
      xyrho: 'flame_wave',
      shamoo: 'fire_comet',
      cream: 'bullet',
      rayan: 'tide_wave',
      lucy: 'ice_prism',
      sven: 'scythe_wheel',
      shina: 'arrow',
      ken: 'wind_crescent',
      hawk: 'thunder_lance',
      lingyun: 'dual_wind_wave',
      roland: 'boulder_axe',
      hazel: 'shadow_bat',
      avatar: 'shuriken',
    };
    const kind = heroProjKindMap[f.heroId] || 'orb';
    const baseRadius = kind === 'bullet' ? 7 : kind === 'boulder_axe' || kind === 'scythe_wheel' ? 11 : 9;
    const tierRadiusBonus = wLevel >= 8 ? 3 : wLevel >= 5 ? 2 : wLevel >= 3 ? 1 : 0;

    const spawnProj = (angleOffset, lateralOffset = 0) => {
      const a = f.angle + angleOffset;
      const perpX = -Math.sin(f.angle) * lateralOffset;
      const perpY = Math.cos(f.angle) * lateralOffset;
      const proj = {
        id: `pr_${this.nextObjId++}`,
        ownerId: f.id,
        heroId: f.heroId,
        team: f.team,
        isMobProj: false,
        x: f.x + Math.cos(f.angle) * (f.radius + 10) + perpX,
        y: f.y + Math.sin(f.angle) * (f.radius + 10) + perpY,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        angle: a,
        radius: baseRadius + tierRadiusBonus,
        damage: f.stats.rangedAtk,
        element: f.element,
        weaponElement: wElement,
        weaponLevel: wLevel,
        weaponRarity: wRarity,
        knockback: (kind === 'bullet' ? 95 : 140) * f.stats.knockbackMult,
        life: f.stats.rangedRange / speed,
        pierce: false,
        wallPierce: f.trait === 'wall_pierce',
        kind,
        hitIds: new Set(),
      };
      this.projectiles.push(proj);
      return proj;
    };

    if (f.trait === 'twin_shot') {
      const p1 = spawnProj(-0.04, -8);
      const p2 = spawnProj(0.04, 8);
      this.pushEvent({
        type: 'shoot',
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2,
        angle: f.angle,
        element: wElement,
        heroId: f.heroId,
        kind,
        weaponStyle: style,
        weaponLevel: wLevel,
        weaponRarity: wRarity,
      });
    } else {
      const p = spawnProj(0, 0);
      this.pushEvent({
        type: 'shoot',
        x: p.x,
        y: p.y,
        angle: f.angle,
        element: wElement,
        heroId: f.heroId,
        kind,
        weaponStyle: style,
        weaponLevel: wLevel,
        weaponRarity: wRarity,
      });
    }
  }

  updateFighterPet(f, dt) {
    const pet = f.stats.pet;
    if (!pet || !pet.skill) return;
    f.petCd -= dt;
    if (f.petCd > 0) return;

    const sk = pet.skill;
    const petX = f.x - Math.cos(f.angle) * 28 - Math.sin(f.angle) * 18;
    const petY = f.y - Math.sin(f.angle) * 28 + Math.cos(f.angle) * 18;

    if (sk.kind === 'heal') {
      if (f.hp >= f.maxHp * 0.96 && f.mp >= f.maxMp * 0.92) {
        f.petCd = 0.8;
        return;
      }
      f.petCd = sk.interval;
      f.hp = Math.min(f.maxHp, f.hp + sk.power);
      f.mp = Math.min(f.maxMp, f.mp + (sk.mpRestore || 10));
      this.pushEvent({
        type: 'pet_skill',
        x: f.x,
        y: f.y,
        petX,
        petY,
        element: pet.element,
        kind: 'heal',
        text: `+${sk.power} HP`,
      });
      return;
    }

    if (sk.kind === 'shield') {
      f.petCd = sk.interval;
      f.shieldBuffTimer = Math.max(f.shieldBuffTimer, sk.duration || 2.2);
      this.pushEvent({
        type: 'pet_skill',
        x: f.x,
        y: f.y,
        petX,
        petY,
        element: pet.element,
        kind: 'shield',
        text: '护盾!',
      });
      return;
    }

    // Find nearest enemy target within pet range
    let target = null;
    let minD = sk.range || 380;
    if (this.isPve) {
      for (const m of this.mobs.values()) {
        if (!m.alive) continue;
        const d = dist(f.x, f.y, m.x, m.y);
        if (d < minD) {
          minD = d;
          target = m;
        }
      }
    } else {
      for (const other of this.entities.values()) {
        if (!other.alive || !this.isEnemy(f, other)) continue;
        const d = dist(f.x, f.y, other.x, other.y);
        if (d < minD) {
          minD = d;
          target = other;
        }
      }
    }

    if (!target) {
      f.petCd = 0.5;
      return;
    }

    f.petCd = sk.interval;
    const ang = Math.atan2(target.y - petY, target.x - petX);

    if (sk.kind === 'nova') {
      this.pushEvent({ type: 'explosion', x: f.x, y: f.y, radius: sk.range, element: pet.element });
      if (this.isPve) {
        for (const m of this.mobs.values()) {
          if (m.alive && dist(f.x, f.y, m.x, m.y) <= sk.range + m.radius) {
            this.resolveHitMob(f, m, sk.power, pet.element, 140);
          }
        }
      } else {
        for (const other of this.entities.values()) {
          if (other.alive && this.isEnemy(f, other) && dist(f.x, f.y, other.x, other.y) <= sk.range + other.radius) {
            this.resolveHit(f, other, sk.power, pet.element, 150, 'ranged');
            other.burnTimer = Math.max(other.burnTimer, 2.0);
            other.burnAttackerId = f.id;
          }
        }
      }
      return;
    }

    const firePetBolt = (angleOffset = 0) => {
      const a = ang + angleOffset;
      const spd = sk.speed || 540;
      this.projectiles.push({
        id: `pr_${this.nextObjId++}`,
        ownerId: f.id,
        team: f.team,
        isMobProj: false,
        x: petX,
        y: petY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        angle: a,
        radius: 7,
        damage: sk.power,
        element: pet.element,
        knockback: 90,
        life: (sk.range + 90) / spd,
        pierce: sk.effect === 'pierce',
        petEffect: sk.kind === 'drain' ? 'drain' : sk.effect || null,
        kind: 'pet_bolt',
        hitIds: new Set(),
      });
    };

    if (sk.kind === 'twin_attack') {
      firePetBolt(-0.12);
      firePetBolt(0.12);
    } else {
      firePetBolt(0);
    }

    this.pushEvent({
      type: 'pet_skill',
      x: petX,
      y: petY,
      petX,
      petY,
      element: pet.element,
      kind: 'attack',
    });
  }

  executeMagicUltimate(f) {
    const tplId = f.stats.magicTemplateId;
    const el = f.stats.magicElement;
    const power = f.stats.magicPower;

    this.pushEvent({
      type: 'magic_release',
      x: f.x,
      y: f.y,
      angle: f.angle,
      element: el,
      magicId: tplId,
      id: f.id,
    });

    if (tplId === 'magic_fire') {
      // High-speed exploding Fire Meteor
      const speed = 560;
      this.projectiles.push({
        id: `pr_${this.nextObjId++}`,
        ownerId: f.id,
        team: f.team,
        isMobProj: false,
        x: f.x + Math.cos(f.angle) * 28,
        y: f.y + Math.sin(f.angle) * 28,
        vx: Math.cos(f.angle) * speed,
        vy: Math.sin(f.angle) * speed,
        angle: f.angle,
        radius: 18,
        damage: power,
        element: 'fire',
        knockback: 320,
        life: 1.35,
        pierce: false,
        explodeRadius: 125,
        kind: 'meteor',
        hitIds: new Set(),
      });
    } else if (tplId === 'magic_water') {
      // Large Frost Nova ring around caster + self heal
      const radius = 195;
      f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.16));
      this.pushEvent({ type: 'explosion', x: f.x, y: f.y, radius, element: 'water' });
      for (const target of this.entities.values()) {
        if (!target.alive || !this.isEnemy(f, target)) continue;
        if (dist(f.x, f.y, target.x, target.y) <= radius + target.radius) {
          this.resolveHit(f, target, power, 'water', 240, 'magic');
          target.slowTimer = Math.max(target.slowTimer, 3.0);
        }
      }
      for (const mob of this.mobs.values()) {
        if (!mob.alive) continue;
        if (dist(f.x, f.y, mob.x, mob.y) <= radius + mob.radius) {
          this.resolveHitMob(f, mob, power, 'water', 220);
          mob.slowTimer = Math.max(mob.slowTimer, 3.2);
        }
      }
      if (this.mode.id === 'pvp_symbol') {
        for (const sym of this.symbols) {
          if (dist(f.x, f.y, sym.x, sym.y) <= radius + 28) {
            this.hitSymbol(sym, f.team, 35, 'water');
          }
        }
      }
    } else if (tplId === 'magic_wind') {
      // 5-blade piercing Wind Fan Volley
      const count = 5;
      const spread = 0.65;
      const speed = 720;
      for (let i = 0; i < count; i++) {
        const offset = ((i / (count - 1)) - 0.5) * spread;
        const a = f.angle + offset;
        this.projectiles.push({
          id: `pr_${this.nextObjId++}`,
          ownerId: f.id,
          team: f.team,
          isMobProj: false,
          x: f.x + Math.cos(a) * 24,
          y: f.y + Math.sin(a) * 24,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          angle: a,
          radius: 11,
          damage: power,
          element: 'wind',
          knockback: 180,
          life: 0.85,
          pierce: true,
          kind: 'gale',
          hitIds: new Set(),
        });
      }
    } else {
      // Earth Quake Slam: huge AoE knockback + 3.5s defensive shield buff
      const radius = 180;
      f.shieldBuffTimer = 3.5;
      this.pushEvent({ type: 'explosion', x: f.x, y: f.y, radius, element: 'earth' });
      for (const target of this.entities.values()) {
        if (!target.alive || !this.isEnemy(f, target)) continue;
        if (dist(f.x, f.y, target.x, target.y) <= radius + target.radius) {
          this.resolveHit(f, target, power, 'earth', 420, 'magic');
          target.stunTimer = Math.max(target.stunTimer, 0.45);
        }
      }
      for (const mob of this.mobs.values()) {
        if (!mob.alive) continue;
        if (dist(f.x, f.y, mob.x, mob.y) <= radius + mob.radius) {
          this.resolveHitMob(f, mob, power, 'earth', 340);
          mob.stunTimer = Math.max(mob.stunTimer, 0.55);
        }
      }
      if (this.mode.id === 'pvp_symbol') {
        for (const sym of this.symbols) {
          if (dist(f.x, f.y, sym.x, sym.y) <= radius + 28) {
            this.hitSymbol(sym, f.team, 40, 'earth');
          }
        }
      }
    }
  }

  resolveHit(attacker, target, baseDamage, atkElement, knockback, sourceType) {
    if (!target.alive || target.invulnTimer > 0) return;

    const { mult, relation } = getElementMultiplier(atkElement, target.element);
    let dmg = baseDamage * mult * (attacker?.powerBuffTimer > 0 ? 1.25 : 1.0);

    // Defense reduction
    const defFactor = 100 / (100 + target.stats.defense * 2.2);
    dmg *= defFactor;

    if (target.shieldBuffTimer > 0) {
      dmg *= 0.65;
    }

    // Check Guard & Perfect Parry!
    let hitLabel = relation === 'strong' ? 'WEAK!' : relation === 'weak' ? 'RESIST' : '';
    let kbScale = 1;

    if (target.guarding) {
      if (target.guardTime <= 0.22) {
        // PERFECT PARRY!
        dmg *= 0.05;
        kbScale = 0.15;
        hitLabel = 'PARRY!';
        target.mp = Math.min(target.maxMp, target.mp + 18);
        target.bp = Math.min(target.maxBp, target.bp + 25);
        // Reflect knockback & small counter damage to melee attacker
        if (attacker && attacker.alive && sourceType === 'melee') {
          const revAng = Math.atan2(attacker.y - target.y, attacker.x - target.x);
          attacker.vx += Math.cos(revAng) * 320;
          attacker.vy += Math.sin(revAng) * 320;
          attacker.stunTimer = Math.max(attacker.stunTimer, 0.35);
          this.applyDirectDamage(attacker, Math.round(baseDamage * 0.35), target.element, target.id, false, true);
        }
        this.pushEvent({ type: 'parry', x: target.x, y: target.y, element: target.element });
      } else {
        dmg *= 1 - target.stats.guardMitigation;
        kbScale = 0.35;
        hitLabel = 'GUARD';
      }
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    target.hp -= finalDmg;

    if (attacker && attacker.damageDealt !== undefined) {
      attacker.damageDealt += finalDmg;
      // Traits
      if (!target.guarding && attacker.trait === 'lifesteal') {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(finalDmg * 0.2));
        attacker.mp = Math.min(attacker.maxMp, attacker.mp + 4);
        this.pushEvent({ type: 'lifesteal', fromX: target.x, fromY: target.y, toX: attacker.x, toY: attacker.y });
      }
      if (!target.guarding && attacker.trait === 'burn' && sourceType === 'melee') {
        target.burnTimer = 2.6;
        target.burnTick = 0.6;
        target.burnAttackerId = attacker.id;
      }
      if (!target.guarding && attacker.trait === 'frost_slow') {
        target.slowTimer = Math.max(target.slowTimer, 1.5);
      }
    }

    // Apply knockback
    if (attacker) {
      const ang = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      target.vx += Math.cos(ang) * knockback * kbScale;
      target.vy += Math.sin(ang) * knockback * kbScale;
    }
    if (!target.guarding && sourceType === 'melee') {
      target.stunTimer = Math.max(target.stunTimer, 0.14);
    }

    this.pushEvent({
      type: 'hit',
      x: target.x,
      y: target.y,
      damage: finalDmg,
      element: atkElement,
      label: hitLabel,
      targetId: target.id,
    });

    if (target.hp <= 0) {
      this.handleFighterDeath(target, attacker ? attacker.id : null);
    }
  }

  applyDirectDamage(target, amount, element, attackerId, canGuard = false, isDot = false) {
    if (!target.alive) return;
    const dmg = Math.max(1, Math.round(amount));
    target.hp -= dmg;
    this.pushEvent({
      type: 'hit',
      x: target.x,
      y: target.y,
      damage: dmg,
      element,
      label: isDot ? 'BURN' : '',
      targetId: target.id,
    });
    if (target.hp <= 0) {
      this.handleFighterDeath(target, attackerId);
    }
  }

  handleFighterDeath(target, killerId) {
    target.hp = 0;
    target.alive = false;
    target.deaths += 1;
    target.chantTimer = 0;
    target.guarding = false;
    if (this.mode.id === 'pvp_survival' || this.isPve || this.mode.id === 'pvp_duel') {
      target.lives = Math.max(0, target.lives - 1);
    }
    target.respawnTimer = 3.2;

    const killer = killerId ? this.entities.get(killerId) : null;
    if (killer && killer.id !== target.id) {
      killer.kills += 1;
      if (this.mode.id === 'pvp_team') {
        if (killer.team === 'red' || killer.team === 'blue') {
          this.teamKills[killer.team] += 1;
        }
      }
    }

    // Drop a health/mp orb on PvP kill
    if (!this.isPve && Math.random() < 0.55) {
      this.spawnPickup(target.x, target.y, Math.random() < 0.6 ? 'hp' : 'mp');
    }

    this.pushEvent({
      type: 'kill',
      x: target.x,
      y: target.y,
      victimId: target.id,
      victimName: target.name,
      killerId: killer?.id || null,
      killerName: killer?.name || '魔物',
      element: target.element,
    });
  }

  resolveHitMob(attacker, mob, baseDamage, atkElement, knockback) {
    if (!mob.alive) return;
    const { mult, relation } = getElementMultiplier(atkElement, mob.element);
    const dmg = Math.max(1, Math.round(baseDamage * mult * (attacker?.powerBuffTimer > 0 ? 1.25 : 1.0)));
    mob.hp -= dmg;
    if (attacker && attacker.damageDealt !== undefined) {
      attacker.damageDealt += dmg;
      if (attacker.trait === 'lifesteal') {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * 0.2));
        attacker.mp = Math.min(attacker.maxMp, attacker.mp + 4);
        this.pushEvent({ type: 'lifesteal', fromX: mob.x, fromY: mob.y, toX: attacker.x, toY: attacker.y });
      }
      if (attacker.trait === 'frost_slow') {
        mob.slowTimer = Math.max(mob.slowTimer, 1.5);
      }
    }

    const kbResist = mob.isBoss ? 0.12 : 1.0;
    if (attacker) {
      const ang = Math.atan2(mob.y - attacker.y, mob.x - attacker.x);
      mob.vx += Math.cos(ang) * knockback * kbResist;
      mob.vy += Math.sin(ang) * knockback * kbResist;
    }

    this.pushEvent({
      type: 'hit',
      x: mob.x,
      y: mob.y,
      damage: dmg,
      element: atkElement,
      label: relation === 'strong' ? 'WEAK!' : relation === 'weak' ? 'RESIST' : '',
      targetId: mob.id,
    });

    if (mob.hp <= 0) {
      mob.hp = 0;
      mob.alive = false;
      if (attacker) attacker.kills += 1;
      this.pushEvent({
        type: 'mob_die',
        x: mob.x,
        y: mob.y,
        element: mob.element,
        isBoss: mob.isBoss,
        name: mob.name,
      });
      if (mob.isBoss || Math.random() < 0.35) {
        this.spawnPickup(mob.x, mob.y, Math.random() < 0.65 ? 'hp' : 'mp');
      }
      this.mobs.delete(mob.id);
    }
  }

  updateProjectiles(dt) {
    const remaining = [];
    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0 || p.x < 16 || p.x > ARENA_WIDTH - 16 || p.y < 16 || p.y > ARENA_HEIGHT - 16) {
        if (p.explodeRadius) this.triggerProjectileExplosion(p);
        continue;
      }

      // Check obstacle hit (unless projectile has wallPierce, e.g., Lingyun's classic wind wave!)
      let hitObs = false;
      if (!p.wallPierce) {
        for (const obs of this.map.obstacles) {
          if (pointInRect(p.x, p.y, p.radius, obs)) {
            hitObs = true;
            break;
          }
        }
      }
      if (hitObs) {
        if (p.explodeRadius) this.triggerProjectileExplosion(p);
        else this.pushEvent({ type: 'spark', x: p.x, y: p.y, element: p.element });
        continue;
      }

      let consumed = false;
      const attacker = p.isMobProj ? null : this.entities.get(p.ownerId);

      // Symbol hits
      if (!p.isMobProj && this.mode.id === 'pvp_symbol') {
        for (const sym of this.symbols) {
          if (dist(p.x, p.y, sym.x, sym.y) <= p.radius + 26) {
            this.hitSymbol(sym, p.team, 14, p.element);
            if (!p.pierce) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          if (p.explodeRadius) this.triggerProjectileExplosion(p);
          continue;
        }
      }

      // Destructible crate hits
      if (!p.isMobProj) {
        for (const cr of this.crates) {
          if (!cr.alive || p.hitIds.has(cr.id)) continue;
          if (dist(p.x, p.y, cr.x, cr.y) <= p.radius + cr.radius) {
            p.hitIds.add(cr.id);
            this.damageCrate(cr, p.damage);
            if (!p.pierce) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) continue;
      }

      // Fighter hits
      for (const target of this.entities.values()) {
        if (!target.alive || p.hitIds.has(target.id)) continue;
        if (!p.isMobProj && (!attacker || !this.isEnemy(attacker, target))) continue;
        if (p.isMobProj && target.team !== 'players') continue;

        if (dist(p.x, p.y, target.x, target.y) <= p.radius + target.radius) {
          p.hitIds.add(target.id);
          if (p.explodeRadius) {
            this.triggerProjectileExplosion(p);
            consumed = true;
            break;
          }
          const fakeAttacker = attacker || { x: p.x - p.vx * 0.05, y: p.y - p.vy * 0.05, id: null };
          this.resolveHit(fakeAttacker, target, p.damage, p.element, p.knockback, 'ranged');
          if (p.petEffect === 'slow') target.slowTimer = Math.max(target.slowTimer, 1.8);
          if (p.petEffect === 'burn') {
            target.burnTimer = Math.max(target.burnTimer, 2.2);
            target.burnAttackerId = attacker?.id || null;
          }
          if (p.petEffect === 'drain' && attacker && attacker.alive) {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(p.damage * 0.6));
          }
          if (!p.pierce) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Mob hits (player projectiles)
      if (!p.isMobProj) {
        for (const mob of this.mobs.values()) {
          if (!mob.alive || p.hitIds.has(mob.id)) continue;
          if (dist(p.x, p.y, mob.x, mob.y) <= p.radius + mob.radius) {
            p.hitIds.add(mob.id);
            if (p.explodeRadius) {
              this.triggerProjectileExplosion(p);
              consumed = true;
              break;
            }
            this.resolveHitMob(attacker, mob, p.damage, p.element, p.knockback);
            if (p.petEffect === 'slow') mob.slowTimer = Math.max(mob.slowTimer, 2.0);
            if (p.petEffect === 'drain' && attacker && attacker.alive) {
              attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(p.damage * 0.6));
            }
            if (!p.pierce) {
              consumed = true;
              break;
            }
          }
        }
      }
      if (!consumed) remaining.push(p);
    }
    this.projectiles = remaining;
  }

  triggerProjectileExplosion(p) {
    const r = p.explodeRadius || 110;
    const attacker = p.isMobProj ? null : this.entities.get(p.ownerId);
    this.pushEvent({ type: 'explosion', x: p.x, y: p.y, radius: r, element: p.element });

    for (const target of this.entities.values()) {
      if (!target.alive) continue;
      if (!p.isMobProj && (!attacker || !this.isEnemy(attacker, target))) continue;
      if (p.isMobProj && target.team !== 'players') continue;
      if (dist(p.x, p.y, target.x, target.y) <= r + target.radius) {
        const src = attacker || { x: p.x, y: p.y, id: null };
        this.resolveHit(src, target, p.damage, p.element, p.knockback, 'magic');
        if (p.element === 'fire') {
          target.burnTimer = 2.5;
          target.burnTick = 0.6;
          target.burnAttackerId = attacker?.id || null;
        }
      }
    }
    if (!p.isMobProj) {
      for (const mob of this.mobs.values()) {
        if (!mob.alive) continue;
        if (dist(p.x, p.y, mob.x, mob.y) <= r + mob.radius) {
          this.resolveHitMob(attacker, mob, p.damage, p.element, p.knockback);
        }
      }
    }
  }

  // ==================== SYMBOL CAPTURE MODE ====================
  hitSymbol(sym, team, amount, element) {
    if (team !== 'red' && team !== 'blue') return;
    const prevOwner = sym.owner;
    if (team === 'red') {
      sym.gauge = clamp(sym.gauge + amount, -100, 100);
      if (sym.gauge >= 100) sym.owner = 'red';
      else if (sym.gauge > 0 && sym.owner === 'blue') sym.owner = 'neutral';
    } else {
      sym.gauge = clamp(sym.gauge - amount, -100, 100);
      if (sym.gauge <= -100) sym.owner = 'blue';
      else if (sym.gauge < 0 && sym.owner === 'red') sym.owner = 'neutral';
    }
    this.pushEvent({ type: 'spark', x: sym.x, y: sym.y, element });
    if (sym.owner !== prevOwner && sym.owner !== 'neutral') {
      this.pushEvent({ type: 'symbol_cap', x: sym.x, y: sym.y, team: sym.owner, symbolId: sym.id });
    }
  }

  updateSymbols(dt) {
    for (const sym of this.symbols) {
      if (sym.owner === 'red') this.symbolScore.red += 2.6 * dt;
      else if (sym.owner === 'blue') this.symbolScore.blue += 2.6 * dt;
    }
  }

  // ==================== PICKUPS ====================
  spawnPickup(x, y, kind) {
    if (this.pickups.length >= 10) return;
    this.pickups.push({
      id: `pk_${this.nextObjId++}`,
      x: clamp(x, 60, ARENA_WIDTH - 60),
      y: clamp(y, 60, ARENA_HEIGHT - 60),
      kind, // 'hp' | 'mp'
      life: 16,
    });
  }

  updatePickups(dt) {
    if (!this.isPve) {
      this.pickupTimer -= dt;
      if (this.pickupTimer <= 0) {
        this.pickupTimer = 11;
        this.spawnPickup(
          260 + Math.random() * (ARENA_WIDTH - 520),
          160 + Math.random() * (ARENA_HEIGHT - 320),
          Math.random() < 0.55 ? 'hp' : 'mp'
        );
      }
    }

    const kept = [];
    for (const pk of this.pickups) {
      pk.life -= dt;
      if (pk.life <= 0) continue;
      let picked = false;
      for (const f of this.entities.values()) {
        if (!f.alive) continue;
        if (dist(f.x, f.y, pk.x, pk.y) <= f.radius + 18) {
          if (pk.kind === 'hp') {
            f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.28));
          } else if (pk.kind === 'power') {
            f.powerBuffTimer = 8.0;
          } else {
            f.mp = Math.min(f.maxMp, f.mp + Math.round(f.maxMp * 0.45));
            f.bp = Math.min(f.maxBp, f.bp + Math.round(f.maxBp * 0.5));
          }
          this.pushEvent({ type: 'pickup', x: pk.x, y: pk.y, kind: pk.kind });
          picked = true;
          break;
        }
      }
      if (!picked) kept.push(pk);
    }
    this.pickups = kept;
  }

  // ==================== PvE QUEST SYSTEM ====================
  updatePvE(dt) {
    const aliveMobs = this.mobs.size;
    if (aliveMobs === 0) {
      if (this.bossSpawned) {
        // Boss defeated -> Victory!
        this.finishMatch({
          winner: 'players',
          reason: `成功讨伐「${this.questConfig.boss.name}」！任务通关！`,
        });
        return;
      }
      this.waveDelay -= dt;
      if (this.waveDelay <= 0) {
        if (this.waveIndex < this.questConfig.waves.length) {
          this.spawnQuestWave(this.waveIndex);
          this.waveIndex += 1;
          this.waveDelay = 2.4;
        } else {
          this.spawnQuestBoss();
          this.bossSpawned = true;
        }
      }
    }

    // Update each mob
    const alivePlayers = [...this.entities.values()].filter((f) => f.alive);
    for (const mob of this.mobs.values()) {
      if (!mob.alive) continue;
      if (mob.stunTimer > 0) mob.stunTimer -= dt;
      if (mob.slowTimer > 0) mob.slowTimer -= dt;
      if (mob.atkCd > 0) mob.atkCd -= dt;
      if (mob.specialCd > 0) mob.specialCd -= dt;

      // Boss element shift for Rainbow Chaos Dragon
      if (mob.kind === 'boss_dragon') {
        mob.shiftTimer -= dt;
        if (mob.shiftTimer <= 0) {
          mob.shiftTimer = 11.5;
          const nextIdx = (ELEMENT_LIST.indexOf(mob.element) + 1) % ELEMENT_LIST.length;
          mob.element = ELEMENT_LIST[nextIdx];
          this.pushEvent({
            type: 'boss_shift',
            x: mob.x,
            y: mob.y,
            element: mob.element,
            name: mob.name,
          });
        }
      }

      if (alivePlayers.length === 0 || mob.stunTimer > 0) {
        mob.vx *= 0.85;
        mob.vy *= 0.85;
        this.integratePosition(mob, dt);
        continue;
      }

      // Find nearest alive player
      let target = alivePlayers[0];
      let minD = dist(mob.x, mob.y, target.x, target.y);
      for (const p of alivePlayers) {
        const d = dist(mob.x, mob.y, p.x, p.y);
        if (d < minD) {
          minD = d;
          target = p;
        }
      }

      const ang = Math.atan2(target.y - mob.y, target.x - mob.x);
      mob.angle = ang;

      const spd = mob.speed * (mob.slowTimer > 0 ? 0.65 : 1.0);

      if (mob.isBoss) {
        this.updateBossBehavior(mob, target, minD, ang, spd, dt);
      } else if (mob.ranged) {
        const desiredDist = mob.range * 0.72;
        let moveFactor = 1;
        if (minD < desiredDist - 60) moveFactor = -0.6;
        else if (minD < desiredDist + 40) moveFactor = 0;

        mob.vx += (Math.cos(ang) * spd * moveFactor - mob.vx) * Math.min(1, dt * 8);
        mob.vy += (Math.sin(ang) * spd * moveFactor - mob.vy) * Math.min(1, dt * 8);

        if (minD <= mob.range && mob.atkCd <= 0) {
          mob.atkCd = mob.cd;
          this.fireMobProjectile(mob, ang, 430, mob.atk, 9);
        }
      } else {
        mob.vx += (Math.cos(ang) * spd - mob.vx) * Math.min(1, dt * 8);
        mob.vy += (Math.sin(ang) * spd - mob.vy) * Math.min(1, dt * 8);
        if (minD <= mob.radius + target.radius + 16 && mob.atkCd <= 0) {
          mob.atkCd = mob.cd;
          this.pushEvent({
            type: 'slash',
            x: mob.x,
            y: mob.y,
            angle: ang,
            range: mob.radius + 28,
            arc: 1.5,
            element: mob.element,
            id: mob.id,
          });
          this.resolveHit({ x: mob.x, y: mob.y, id: null }, target, mob.atk, mob.element, 210, 'melee');
        }
      }

      this.integratePosition(mob, dt);
    }
  }

  updateBossBehavior(boss, target, minD, ang, spd, dt) {
    boss.vx += (Math.cos(ang) * spd - boss.vx) * Math.min(1, dt * 6);
    boss.vy += (Math.sin(ang) * spd - boss.vy) * Math.min(1, dt * 6);

    // Basic melee cleave if close
    if (minD <= boss.radius + target.radius + 26 && boss.atkCd <= 0) {
      boss.atkCd = 1.05;
      this.pushEvent({
        type: 'slash',
        x: boss.x,
        y: boss.y,
        angle: ang,
        range: boss.radius + 45,
        arc: 2.2,
        element: boss.element,
        id: boss.id,
      });
      for (const p of this.entities.values()) {
        if (!p.alive) continue;
        if (dist(boss.x, boss.y, p.x, p.y) <= boss.radius + p.radius + 36) {
          this.resolveHit({ x: boss.x, y: boss.y, id: null }, p, boss.atk, boss.element, 340, 'melee');
        }
      }
    }

    // Special Boss patterns
    if (boss.specialCd <= 0) {
      if (boss.kind === 'boss_treant') {
        boss.specialCd = 3.6;
        // 8-way radial rock ring
        for (let i = 0; i < 8; i++) {
          const a = ang + (i / 8) * Math.PI * 2;
          this.fireMobProjectile(boss, a, 380, boss.atk * 0.8, 13);
        }
        this.pushEvent({ type: 'explosion', x: boss.x, y: boss.y, radius: 130, element: 'earth' });
      } else if (boss.kind === 'boss_ifrit') {
        boss.specialCd = 3.0;
        // Dash toward player + 5-way flame spread
        boss.vx += Math.cos(ang) * 420;
        boss.vy += Math.sin(ang) * 420;
        for (let i = -2; i <= 2; i++) {
          this.fireMobProjectile(boss, ang + i * 0.24, 470, boss.atk * 0.85, 12);
        }
        this.pushEvent({ type: 'explosion', x: boss.x, y: boss.y, radius: 120, element: 'fire' });
      } else {
        // Rainbow Chaos Dragon: 7-way elemental fan + Nova
        boss.specialCd = 2.8;
        for (let i = -3; i <= 3; i++) {
          this.fireMobProjectile(boss, ang + i * 0.22, 500, boss.atk * 0.85, 13);
        }
        this.pushEvent({ type: 'explosion', x: boss.x, y: boss.y, radius: 150, element: boss.element });
      }
    }
  }

  fireMobProjectile(mob, angle, speed, damage, radius = 10) {
    this.projectiles.push({
      id: `pr_${this.nextObjId++}`,
      ownerId: mob.id,
      team: 'mobs',
      isMobProj: true,
      x: mob.x + Math.cos(angle) * (mob.radius + 8),
      y: mob.y + Math.sin(angle) * (mob.radius + 8),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      radius,
      damage,
      element: mob.element,
      knockback: 180,
      life: 1.8,
      pierce: false,
      kind: 'mob_orb',
      hitIds: new Set(),
    });
  }

  spawnQuestWave(idx) {
    const wave = this.questConfig.waves[idx];
    const playerCount = Math.max(1, this.entities.size);
    const hpScale = 0.8 + playerCount * 0.28;

    this.pushEvent({
      type: 'wave',
      wave: idx + 1,
      totalWaves: this.questConfig.waves.length,
      text: `第 ${idx + 1} 波魔物来袭！`,
    });

    for (const group of wave) {
      const spec = MOB_SPECS[group.kind] || MOB_SPECS.slime;
      for (let i = 0; i < group.count; i++) {
        const id = `mob_${this.nextObjId++}`;
        const x = ARENA_WIDTH - 140 - Math.random() * 260;
        const y = 130 + Math.random() * (ARENA_HEIGHT - 260);
        const maxHp = Math.round(spec.hp * hpScale);
        this.mobs.set(id, {
          id,
          kind: group.kind,
          name: spec.name,
          element: group.element,
          isBoss: false,
          x,
          y,
          vx: 0,
          vy: 0,
          angle: Math.PI,
          radius: spec.radius,
          hp: maxHp,
          maxHp,
          speed: spec.speed,
          atk: spec.atk,
          ranged: !!spec.ranged,
          range: spec.range || 70,
          cd: spec.cd,
          atkCd: 0.6 + Math.random() * 0.6,
          specialCd: 0,
          stunTimer: 0,
          slowTimer: 0,
          alive: true,
        });
      }
    }
  }

  spawnQuestBoss() {
    const b = this.questConfig.boss;
    const playerCount = Math.max(1, this.entities.size);
    const maxHp = Math.round(b.hp * (0.75 + playerCount * 0.3));
    const id = `boss_${this.nextObjId++}`;
    this.mobs.set(id, {
      id,
      kind: b.kind,
      name: b.name,
      element: b.element,
      isBoss: true,
      x: ARENA_WIDTH - 220,
      y: ARENA_HEIGHT / 2,
      vx: 0,
      vy: 0,
      angle: Math.PI,
      radius: b.radius,
      hp: maxHp,
      maxHp,
      speed: b.speed,
      atk: b.atk,
      ranged: false,
      cd: 1.0,
      atkCd: 1.0,
      specialCd: 2.5,
      shiftTimer: 11.5,
      stunTimer: 0,
      slowTimer: 0,
      alive: true,
    });
    this.pushEvent({
      type: 'wave',
      wave: this.questConfig.waves.length + 1,
      totalWaves: this.questConfig.waves.length + 1,
      isBoss: true,
      text: `警告！关底 BOSS「${b.name}」降临！`,
    });
  }

  // ==================== SMART AI BOTS ====================
  updateBotAI(bot, dt) {
    bot.aiThinkTimer -= dt;
    if (bot.aiThinkTimer <= 0) {
      bot.aiThinkTimer = 0.5 + Math.random() * 0.7;
      if (Math.random() < 0.45) bot.aiStrafeDir *= -1;
    }

    const diffMult = bot.botDifficulty === 'hard' ? 1.0 : bot.botDifficulty === 'easy' ? 0.45 : 0.75;
    const inp = {
      up: false,
      down: false,
      left: false,
      right: false,
      sprint: false,
      melee: false,
      ranged: false,
      guard: false,
      magic: false,
    };

    // React to incoming enemy projectiles by guarding!
    let incomingThreat = false;
    for (const p of this.projectiles) {
      if (p.ownerId === bot.id) continue;
      if (!p.isMobProj && !this.isEnemy(bot, { id: p.ownerId, team: p.team })) continue;
      if (p.isMobProj && bot.team !== 'players') continue;
      const d = dist(bot.x, bot.y, p.x, p.y);
      if (d < 95) {
        incomingThreat = true;
        break;
      }
    }
    if (incomingThreat && Math.random() < 0.35 * diffMult) {
      inp.guard = true;
      bot.input = inp;
      return;
    }

    // Choose target: enemy fighter, mob, or unowned symbol
    let target = null;
    let targetDist = Infinity;

    if (this.isPve) {
      for (const m of this.mobs.values()) {
        if (!m.alive) continue;
        const d = dist(bot.x, bot.y, m.x, m.y);
        if (d < targetDist) {
          targetDist = d;
          target = m;
        }
      }
    } else {
      for (const other of this.entities.values()) {
        if (!other.alive || !this.isEnemy(bot, other)) continue;
        const d = dist(bot.x, bot.y, other.x, other.y);
        if (d < targetDist) {
          targetDist = d;
          target = other;
        }
      }
      // In Symbol mode, prioritize nearby unowned symbol
      if (this.mode.id === 'pvp_symbol' && (!target || targetDist > 260)) {
        for (const sym of this.symbols) {
          if (sym.owner === bot.team) continue;
          const d = dist(bot.x, bot.y, sym.x, sym.y);
          if (d < targetDist * 1.2) {
            targetDist = d;
            target = { x: sym.x, y: sym.y, radius: 28, isSymbol: true };
          }
        }
      }
    }

    if (!target) {
      bot.input = inp;
      return;
    }

    const prefersRanged = bot.stats.rangedAtk > bot.stats.meleeAtk;
    const idealDist = target.isSymbol ? 50 : prefersRanged ? 240 : 52;

    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    const ang = Math.atan2(dy, dx);

    let moveX = 0;
    let moveY = 0;
    if (targetDist > idealDist + 25) {
      moveX = Math.cos(ang);
      moveY = Math.sin(ang);
      if (targetDist > 220 && bot.bp > bot.maxBp * 0.45) inp.sprint = true;
    } else if (targetDist < idealDist - 40 && prefersRanged) {
      moveX = -Math.cos(ang);
      moveY = -Math.sin(ang);
    } else {
      // Strafe around target
      const perp = ang + (Math.PI / 2) * bot.aiStrafeDir;
      moveX = Math.cos(perp) * 0.7 + Math.cos(ang) * 0.3;
      moveY = Math.sin(perp) * 0.7 + Math.sin(ang) * 0.3;
    }

    // Obstacle stuck detection & slide steering
    const moved = dist(bot.x, bot.y, bot.aiLastX || bot.x, bot.aiLastY || bot.y);
    bot.aiLastX = bot.x;
    bot.aiLastY = bot.y;
    if (moved < 2.2 && targetDist > idealDist) {
      bot.aiStuckTimer = (bot.aiStuckTimer || 0) + dt;
      if (bot.aiStuckTimer > 0.25) {
        const perp = ang + (Math.PI / 2) * bot.aiStrafeDir;
        moveX = Math.cos(perp);
        moveY = Math.sin(perp);
      }
    } else {
      bot.aiStuckTimer = Math.max(0, (bot.aiStuckTimer || 0) - dt * 2);
    }

    // Wall / obstacle gentle avoidance
    if (bot.x < 90) moveX += 0.9;
    if (bot.x > ARENA_WIDTH - 90) moveX -= 0.9;
    if (bot.y < 90) moveY += 0.9;
    if (bot.y > ARENA_HEIGHT - 90) moveY -= 0.9;

    if (moveX > 0.25) inp.right = true;
    if (moveX < -0.25) inp.left = true;
    if (moveY > 0.25) inp.down = true;
    if (moveY < -0.25) inp.up = true;

    // Face target when attacking
    if (targetDist <= bot.stats.meleeRange + (target.radius || 20) + 12) {
      bot.angle = ang;
      if (Math.random() < 0.75 * diffMult) inp.melee = true;
    } else if (targetDist <= bot.stats.rangedRange * 0.85) {
      if (Math.random() < 0.35 * diffMult) {
        bot.angle = ang;
        inp.ranged = true;
      }
    }

    // Cast magic ultimate when ready and target is in good range
    if (
      !target.isSymbol &&
      bot.magicCd <= 0 &&
      bot.mp >= bot.stats.magicMpCost &&
      targetDist < 280 &&
      Math.random() < 0.12 * diffMult
    ) {
      bot.angle = ang;
      inp.magic = true;
    }

    bot.input = inp;
  }

  // ==================== WIN / LOSS CONDITIONS ====================
  resetDuelRound() {
    this.duelRounds.currentRound += 1;
    this.projectiles = [];
    this.pickups = [];
    let rIdx = 0;
    let bIdx = 0;
    for (const f of this.entities.values()) {
      const sp = this.getSpawnPoint(f.team, f.team === 'red' ? rIdx++ : bIdx++, 2);
      f.x = sp.x;
      f.y = sp.y;
      f.vx = 0;
      f.vy = 0;
      f.angle = f.team === 'blue' ? Math.PI : 0;
      f.hp = f.maxHp;
      f.mp = f.maxMp;
      f.bp = f.maxBp;
      f.alive = true;
      f.lives = 1;
      f.stunTimer = 0;
      f.slowTimer = 0;
      f.burnTimer = 0;
      f.chantTimer = 0;
      f.invulnTimer = 1.0;
    }
    this.pushEvent({
      type: 'wave',
      text: `第 ${this.duelRounds.currentRound} 回合开始！`,
    });
  }

  checkMatchConditions() {
    if (this.finished) return;

    if (this.isPve) {
      const anyAliveOrRespawning = [...this.entities.values()].some((f) => f.alive || f.lives > 0);
      if (!anyAliveOrRespawning) {
        this.finishMatch({ winner: 'mobs', reason: '全员阵亡，任务失败！' });
      } else if (this.timeLeft <= 0) {
        this.finishMatch({ winner: 'mobs', reason: '任务超时，挑战失败！' });
      }
      return;
    }

    if (this.mode.id === 'pvp_duel') {
      const redAlive = [...this.entities.values()].some((f) => f.team === 'red' && f.alive);
      const blueAlive = [...this.entities.values()].some((f) => f.team === 'blue' && f.alive);
      if (!redAlive || !blueAlive) {
        const roundWinner = redAlive ? 'red' : blueAlive ? 'blue' : 'draw';
        if (roundWinner === 'red') this.duelRounds.red += 1;
        else if (roundWinner === 'blue') this.duelRounds.blue += 1;

        this.pushEvent({
          type: 'round_end',
          roundWinner,
          red: this.duelRounds.red,
          blue: this.duelRounds.blue,
        });

        if (this.duelRounds.red >= this.mode.roundsToWin) {
          this.finishMatch({ winner: 'red', reason: '红方率先赢得 2 局，决斗获胜！' });
        } else if (this.duelRounds.blue >= this.mode.roundsToWin) {
          this.finishMatch({ winner: 'blue', reason: '蓝方率先赢得 2 局，决斗获胜！' });
        } else {
          this.duelRounds.intermission = 2.4;
        }
      } else if (this.timeLeft <= 0) {
        const w =
          this.duelRounds.red > this.duelRounds.blue
            ? 'red'
            : this.duelRounds.blue > this.duelRounds.red
            ? 'blue'
            : 'draw';
        this.finishMatch({ winner: w, reason: '时间到！根据胜局判定胜负。' });
      }
      return;
    }

    if (this.mode.id === 'pvp_team') {
      const target = this.mode.targetKills || 12;
      if (this.teamKills.red >= target) {
        this.finishMatch({ winner: 'red', reason: `红队率先达成 ${target} 击杀！` });
      } else if (this.teamKills.blue >= target) {
        this.finishMatch({ winner: 'blue', reason: `蓝队率先达成 ${target} 击杀！` });
      } else if (this.timeLeft <= 0) {
        const w =
          this.teamKills.red > this.teamKills.blue
            ? 'red'
            : this.teamKills.blue > this.teamKills.red
            ? 'blue'
            : 'draw';
        this.finishMatch({ winner: w, reason: '时间结束！' });
      }
      return;
    }

    if (this.mode.id === 'pvp_symbol') {
      const target = this.mode.targetScore || 100;
      if (this.symbolScore.red >= target) {
        this.finishMatch({ winner: 'red', reason: `红队掌控元素符石达到 ${target} 分！` });
      } else if (this.symbolScore.blue >= target) {
        this.finishMatch({ winner: 'blue', reason: `蓝队掌控元素符石达到 ${target} 分！` });
      } else if (this.timeLeft <= 0) {
        const w =
          this.symbolScore.red > this.symbolScore.blue
            ? 'red'
            : this.symbolScore.blue > this.symbolScore.red
            ? 'blue'
            : 'draw';
        this.finishMatch({ winner: w, reason: '时间结束，以符石积分判定胜负！' });
      }
      return;
    }

    if (this.mode.id === 'pvp_survival') {
      const contenders = [...this.entities.values()].filter((f) => f.alive || f.lives > 0);
      if (contenders.length <= 1 || this.timeLeft <= 0) {
        const sorted = [...this.entities.values()].sort(
          (a, b) => (b.lives - a.lives) * 100 + (b.kills - a.kills) * 10 + (b.damageDealt - a.damageDealt) * 0.01
        );
        const champ = sorted[0];
        this.finishMatch({
          winner: champ ? champ.id : 'draw',
          winnerName: champ?.name || '平局',
          reason: champ ? `「${champ.name}」称霸生存大乱斗！` : '比赛结束！',
        });
      }
    }
  }

  finishMatch(result) {
    if (this.finished) return;
    this.finished = true;
    this.stop();

    const scoreboard = [...this.entities.values()]
      .map((f) => ({
        id: f.id,
        name: f.name,
        isBot: f.isBot,
        heroId: f.heroId,
        element: f.element,
        team: f.team,
        kills: f.kills,
        deaths: f.deaths,
        damageDealt: Math.round(f.damageDealt),
        lives: f.lives,
        won: this.didFighterWin(f, result.winner),
      }))
      .sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);

    this.onMatchEnd({
      ...result,
      modeId: this.mode.id,
      isPve: this.isPve,
      rewardMult: this.mode.rewardMult || 1.0,
      scoreboard,
    });
  }

  didFighterWin(f, winner) {
    if (winner === 'draw') return false;
    if (this.isPve) return winner === 'players';
    if (this.mode.teamBased) return f.team === winner;
    return f.id === winner;
  }

  buildSnapshot() {
    const fighters = [];
    for (const f of this.entities.values()) {
      fighters.push({
        id: f.id,
        name: f.name,
        isBot: f.isBot,
        heroId: f.heroId,
        element: f.element,
        team: f.team,
        x: Math.round(f.x),
        y: Math.round(f.y),
        angle: Number(f.angle.toFixed(2)),
        hp: Math.round(f.hp),
        maxHp: f.maxHp,
        mp: Math.round(f.mp),
        maxMp: f.maxMp,
        bp: Math.round(f.bp),
        maxBp: f.maxBp,
        alive: f.alive,
        lives: f.lives,
        respawnTimer: Number(Math.max(0, f.respawnTimer).toFixed(1)),
        kills: f.kills,
        deaths: f.deaths,
        sprinting: f.sprinting,
        guarding: f.guarding,
        chantPct: f.chantTimer > 0 ? Number((1 - f.chantTimer / f.chantMax).toFixed(2)) : 0,
        magicCd: Number(Math.max(0, f.magicCd).toFixed(1)),
        magicElement: f.stats.magicElement,
        slowed: f.slowTimer > 0,
        burning: f.burnTimer > 0,
        shielded: f.shieldBuffTimer > 0,
        hasted: f.speedBoostTimer > 0,
        powered: f.powerBuffTimer > 0,
        inWater: !!f.inWater,
        invuln: f.invulnTimer > 0,
        attackAnim: f.attackAnimTimer > 0 ? f.attackAnimType : '',
        weaponStyle: f.weaponStyle,
        weaponElement: f.stats.weaponElement || f.element,
        weaponLevel: f.stats.weaponLevel || 1,
        weaponRarity: f.stats.weaponRarity || 'common',
        pet: f.stats.pet
          ? {
              sprite: f.stats.pet.sprite,
              element: f.stats.pet.element,
              name: f.stats.pet.name,
              level: f.stats.pet.level,
            }
          : null,
      });
    }

    const mobs = [];
    for (const m of this.mobs.values()) {
      mobs.push({
        id: m.id,
        kind: m.kind,
        name: m.name,
        element: m.element,
        isBoss: m.isBoss,
        x: Math.round(m.x),
        y: Math.round(m.y),
        angle: Number(m.angle.toFixed(2)),
        radius: m.radius,
        hp: Math.round(m.hp),
        maxHp: m.maxHp,
        slowed: m.slowTimer > 0,
      });
    }

    const projectiles = this.projectiles.map((p) => ({
      id: p.id,
      x: Math.round(p.x),
      y: Math.round(p.y),
      angle: Number(p.angle.toFixed(2)),
      radius: p.radius,
      element: p.element,
      weaponElement: p.weaponElement || p.element,
      weaponLevel: p.weaponLevel || 1,
      weaponRarity: p.weaponRarity || 'common',
      kind: p.kind,
    }));

    return {
      modeId: this.mode.id,
      mapId: this.map.id,
      timeLeft: Math.ceil(this.timeLeft),
      teamKills: this.teamKills,
      duelRounds: this.duelRounds,
      symbolScore: {
        red: Math.floor(this.symbolScore.red),
        blue: Math.floor(this.symbolScore.blue),
      },
      symbols: this.symbols,
      wave: this.isPve
        ? {
            current: this.bossSpawned ? this.questConfig.waves.length + 1 : this.waveIndex,
            total: this.questConfig.waves.length + 1,
            bossSpawned: this.bossSpawned,
          }
        : null,
      fighters,
      mobs,
      projectiles,
      crates: this.crates.filter((c) => c.alive).map((c) => ({ id: c.id, x: c.x, y: c.y, hp: c.hp, maxHp: c.maxHp })),
      pickups: this.pickups.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), kind: p.kind })),
      events: this.events,
    };
  }

  broadcastState() {
    this.onBroadcast(this.buildSnapshot());
  }
}
