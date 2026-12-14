import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ELEMENTS,
  HEROES,
  MAPS,
} from '/shared/gameData.js';
import {
  drawHeldWeaponAura,
  drawHeroMeleeAttack,
  drawHeroProjectile,
  getWeaponTier,
} from './attackVfx.js';
import {
  getHeroSprite,
  getMobSprite,
  getPetSprite,
  getPickupSprite,
  getWeaponSprite,
} from './pixelSprites.js';
import { soundFX } from './sound.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic pseudo-random for consistent per-map floor decorations
function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class ArenaRenderer {
  constructor(canvas, minimapCanvas = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.selfId = null;
    this.prevState = null;
    this.currState = null;
    this.stateTime = 0;

    // Follow-camera viewport state (balanced SP local FOV with 3 saved presets!)
    this.camX = ARENA_WIDTH / 2;
    this.camY = ARENA_HEIGHT / 2;
    this.zoomMode = localStorage.getItem('rp_zoomMode') || 'standard'; // 'standard' | 'wide' | 'close'
    this.camZoom = 1.25;
    this.camInitialized = false;

    this.slashes = [];
    this.rings = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.speedLines = [];
    this.muzzleFlashes = [];
    this.soulOrbs = [];
    this.ambientParticles = [];
    this.decorCache = new Map();
    this.lastAfterimageMap = new Map();
    this.shake = 0;
    this.time = 0;

    this.onAnnouncement = null;
    this.onKillFeed = null;
  }

  reset(selfId) {
    this.selfId = selfId;
    this.prevState = null;
    this.currState = null;
    this.slashes = [];
    this.rings = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.speedLines = [];
    this.muzzleFlashes = [];
    this.soulOrbs = [];
    this.ambientParticles = [];
    this.lastAfterimageMap.clear();
    this.shake = 0;
    this.camInitialized = false;
  }

  toggleZoom() {
    const order = ['standard', 'wide', 'close'];
    const idx = order.indexOf(this.zoomMode);
    this.zoomMode = order[(idx + 1) % order.length];
    localStorage.setItem('rp_zoomMode', this.zoomMode);
    return this.zoomMode;
  }

  computeActiveZoom(cw, ch) {
    // Fair equal-area local FOV across all window aspect ratios:
    // standard (~22.5% of 1800x1200 map), wide (~35%), close (~15%)
    const areaMap = {
      close: 680 * 470,
      standard: 840 * 580,
      wide: 1040 * 720,
    };
    const targetArea = areaMap[this.zoomMode] || areaMap.standard;
    const z = Math.sqrt((cw * ch) / targetArea);
    return Math.max(0.65, Math.min(2.2, z));
  }

  resizeToContainer() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(480, Math.round(rect.width));
    const h = Math.max(360, Math.round(rect.height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  getMapDecor(mapId) {
    if (this.decorCache.has(mapId)) return this.decorCache.get(mapId);
    let hash = 1337;
    for (let i = 0; i < mapId.length; i++) hash = (hash * 31 + mapId.charCodeAt(i)) % 999983;
    const rng = seededRandom(hash);

    const patches = [];
    for (let i = 0; i < 65; i++) {
      patches.push({
        x: 60 + rng() * (ARENA_WIDTH - 120),
        y: 65 + rng() * (ARENA_HEIGHT - 135),
        size: 6 + Math.floor(rng() * 14),
        kind: rng(),
      });
    }
    const clouds = [];
    for (let i = 0; i < 12; i++) {
      clouds.push({
        x: rng() * ARENA_WIDTH,
        y: rng() * ARENA_HEIGHT,
        w: 90 + rng() * 140,
        h: 34 + rng() * 34,
        speed: 12 + rng() * 18,
      });
    }
    const decor = { patches, clouds };
    this.decorCache.set(mapId, decor);
    return decor;
  }

  ensureAmbientParticles(ambientType) {
    if (!ambientType) return;
    const targetCount = ambientType === 'snow' ? 42 : 28;
    while (this.ambientParticles.length < targetCount) {
      this.ambientParticles.push({
        x: Math.random() * ARENA_WIDTH,
        y: Math.random() * ARENA_HEIGHT,
        size: 2.5 + Math.random() * 3.5,
        speedX: ambientType === 'leaves' ? 18 + Math.random() * 20 : (Math.random() - 0.5) * 18,
        speedY:
          ambientType === 'embers'
            ? -(22 + Math.random() * 30)
            : ambientType === 'snow'
            ? 22 + Math.random() * 26
            : ambientType === 'leaves'
            ? 12 + Math.random() * 18
            : -(8 + Math.random() * 14),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  pushSnapshot(state) {
    this.prevState = this.currState || state;
    this.currState = state;
    this.stateTime = performance.now();

    if (state.events && state.events.length) {
      for (const ev of state.events) {
        this.processEvent(ev);
      }
    }
  }

  processEvent(ev) {
    const el = ELEMENTS[ev.element] || ELEMENTS.fire;
    const elColor = el.color;

    switch (ev.type) {
      case 'dash': {
        this.rings.push({ x: ev.x, y: ev.y, maxR: 46, color: el.glow, life: 0.24, maxLife: 0.24 });
        this.spawnParticles(ev.x, ev.y, el.glow, 14, 210);
        for (let i = -2; i <= 2; i++) {
          const perpX = -Math.sin(ev.angle) * i * 8;
          const perpY = Math.cos(ev.angle) * i * 8;
          this.speedLines.push({
            x: ev.x + perpX,
            y: ev.y + perpY,
            angle: ev.angle,
            len: 32 + Math.random() * 24,
            color: i === 0 ? '#ffffff' : el.glow,
            life: 0.22,
            maxLife: 0.22,
          });
        }
        if (ev.id === this.selfId) soundFX.playDash();
        break;
      }

      case 'speed_pad': {
        this.rings.push({ x: ev.x, y: ev.y, maxR: 54, color: '#2ee59d', life: 0.3, maxLife: 0.3 });
        this.spawnParticles(ev.x, ev.y, '#8bf5cb', 14, 200);
        this.floatingTexts.push({
          x: ev.x,
          y: ev.y - 24,
          text: '⚡ 加速!',
          color: '#6ee7b7',
          scale: 1.05,
          life: 0.8,
          maxLife: 0.8,
        });
        if (ev.id === this.selfId) soundFX.playDash();
        break;
      }

      case 'crate_break': {
        this.spawnParticles(ev.x, ev.y, '#c28547', 16, 190);
        this.spawnParticles(ev.x, ev.y, '#fde047', 8, 150);
        this.rings.push({ x: ev.x, y: ev.y, maxR: 40, color: '#e6b44c', life: 0.24, maxLife: 0.24 });
        soundFX.playHit(true);
        break;
      }

      case 'slash': {
        const style = ev.weaponStyle || 'sword';
        const tier = getWeaponTier(ev.weaponLevel || 1, ev.weaponRarity || 'common');
        const levelBoost = 1 + (tier - 1) * 0.08 + Math.min(8, (ev.weaponLevel || 1) - 1) * 0.025;
        const dur = style === 'scythe' || style === 'axe' || ev.heroId === 'roland' ? 0.28 : 0.22;
        this.slashes.push({
          x: ev.x,
          y: ev.y,
          angle: ev.angle,
          range: (ev.range || 64) * levelBoost,
          arc: ev.arc || 1.8,
          color: elColor,
          glow: el.glow,
          heroId: ev.heroId || 'xyrho',
          comboStep: ev.comboStep || 0,
          style,
          weaponLevel: ev.weaponLevel || 1,
          weaponRarity: ev.weaponRarity || 'common',
          life: dur,
          maxLife: dur,
        });
        const tipX = ev.x + Math.cos(ev.angle) * (ev.range || 60) * 0.85;
        const tipY = ev.y + Math.sin(ev.angle) * (ev.range || 60) * 0.85;
        const pCount = (style === 'axe' || style === 'scythe' ? 11 : 6) + (tier - 1) * 4;
        this.spawnParticles(tipX, tipY, tier >= 4 ? '#fde047' : el.glow, pCount, 150 + tier * 24);
        if (ev.heroId === 'roland' || style === 'axe' || tier >= 3) {
          this.rings.push({
            x: tipX,
            y: tipY,
            maxR: 34 + tier * 10,
            color: tier >= 4 ? '#fbbf24' : elColor,
            life: 0.24,
            maxLife: 0.24,
          });
        }
        if (tier >= 3 && ev.id === this.selfId) {
          this.shake = Math.max(this.shake, tier >= 4 ? 4.5 : 2.5);
        }
        if (ev.id === this.selfId) soundFX.playSlash();
        break;
      }

      case 'shoot': {
        const tier = getWeaponTier(ev.weaponLevel || 1, ev.weaponRarity || 'common');
        this.muzzleFlashes.push({
          x: ev.x,
          y: ev.y,
          angle: ev.angle || 0,
          color: tier >= 4 ? '#fde047' : el.glow,
          style: ev.weaponStyle || 'bow',
          tier,
          life: 0.16,
          maxLife: 0.16,
        });
        this.spawnParticles(ev.x, ev.y, tier >= 4 ? '#fde047' : el.glow, 5 + tier * 2, 115 + tier * 20);
        if (tier >= 3) {
          this.rings.push({ x: ev.x, y: ev.y, maxR: 22 + tier * 5, color: tier >= 4 ? '#fde047' : el.glow, life: 0.18, maxLife: 0.18 });
        }
        soundFX.playShoot();
        break;
      }

      case 'lifesteal': {
        for (let i = 0; i < 3; i++) {
          this.soulOrbs.push({
            x: ev.fromX + (Math.random() - 0.5) * 16,
            y: ev.fromY + (Math.random() - 0.5) * 16,
            toX: ev.toX,
            toY: ev.toY,
            life: 0.35 + i * 0.06,
            maxLife: 0.35 + i * 0.06,
          });
        }
        break;
      }

      case 'pet_skill': {
        this.rings.push({
          x: ev.petX || ev.x,
          y: ev.petY || ev.y,
          maxR: ev.kind === 'heal' || ev.kind === 'shield' ? 42 : 24,
          color: el.glow,
          life: 0.3,
          maxLife: 0.3,
        });
        this.spawnParticles(ev.petX || ev.x, ev.petY || ev.y, el.glow, 9, 110);
        if (ev.text) {
          this.floatingTexts.push({
            x: ev.x,
            y: ev.y - 34,
            text: `🐾 ${ev.text}`,
            color: ev.kind === 'heal' ? '#6ee7b7' : '#fde047',
            scale: 1.0,
            life: 0.9,
            maxLife: 0.9,
          });
        }
        if (ev.kind === 'heal' || ev.kind === 'shield') soundFX.playPet();
        break;
      }

      case 'chant':
        this.rings.push({ x: ev.x, y: ev.y, maxR: 54, color: elColor, life: 0.42, maxLife: 0.42 });
        soundFX.playChant();
        break;

      case 'magic_release':
        this.rings.push({ x: ev.x, y: ev.y, maxR: 92, color: elColor, life: 0.36, maxLife: 0.36 });
        this.spawnParticles(ev.x, ev.y, elColor, 22, 240);
        this.shake = Math.max(this.shake, 7);
        break;

      case 'explosion':
        this.rings.push({ x: ev.x, y: ev.y, maxR: ev.radius || 130, color: elColor, life: 0.45, maxLife: 0.45, filled: true });
        this.spawnParticles(ev.x, ev.y, elColor, 28, 290);
        this.shake = Math.max(this.shake, 11);
        soundFX.playExplosion();
        break;

      case 'parry':
        this.rings.push({ x: ev.x, y: ev.y, maxR: 76, color: '#fde047', life: 0.34, maxLife: 0.34 });
        this.spawnParticles(ev.x, ev.y, '#fef08a', 22, 250);
        this.shake = Math.max(this.shake, 6);
        soundFX.playParry();
        break;

      case 'hit': {
        const isWeak = ev.label === 'WEAK!';
        const isParry = ev.label === 'PARRY!';
        this.spawnParticles(ev.x, ev.y, isParry ? '#fde047' : elColor, isWeak ? 13 : 7, 170);
        const text = ev.label ? `${ev.label} -${ev.damage}` : `-${ev.damage}`;
        this.floatingTexts.push({
          x: ev.x + (Math.random() - 0.5) * 20,
          y: ev.y - 28,
          text,
          color: isParry ? '#fde047' : isWeak ? '#fb7185' : ev.label === 'GUARD' ? '#93c5fd' : '#ffffff',
          scale: isWeak || isParry ? 1.25 : 1.0,
          life: 0.85,
          maxLife: 0.85,
        });
        if (ev.targetId === this.selfId) this.shake = Math.max(this.shake, 5);
        if (!isParry) soundFX.playHit(isWeak);
        break;
      }

      case 'spark':
        this.spawnParticles(ev.x, ev.y, elColor, 6, 110);
        break;

      case 'pickup': {
        const isHp = ev.kind === 'hp';
        const isPower = ev.kind === 'power';
        this.spawnParticles(ev.x, ev.y, isHp ? '#fb7185' : isPower ? '#fbbf24' : '#38bdf8', 14, 140);
        this.floatingTexts.push({
          x: ev.x,
          y: ev.y - 22,
          text: isHp ? '+HP' : isPower ? '⚡ 攻击+25%!' : '+MP/BP',
          color: isHp ? '#fda4af' : isPower ? '#fde047' : '#7dd3fc',
          scale: isPower ? 1.15 : 1.05,
          life: 1.0,
          maxLife: 1.0,
        });
        soundFX.playPickup();
        break;
      }

      case 'kill':
        this.spawnParticles(ev.x, ev.y, elColor, 28, 270);
        this.shake = Math.max(this.shake, 9);
        if (this.onKillFeed) {
          this.onKillFeed(`${ev.killerName} 击败了 ${ev.victimName}`);
        }
        break;

      case 'mob_die':
        this.spawnParticles(ev.x, ev.y, elColor, ev.isBoss ? 60 : 18, ev.isBoss ? 360 : 190);
        if (ev.isBoss) {
          this.shake = 18;
          soundFX.playVictory();
        }
        break;

      case 'wave':
        if (this.onAnnouncement) this.onAnnouncement(ev.text);
        break;

      case 'boss_shift':
        this.rings.push({ x: ev.x, y: ev.y, maxR: 135, color: elColor, life: 0.6, maxLife: 0.6 });
        if (this.onAnnouncement) {
          this.onAnnouncement(`${ev.name} 切换为「${el.label}」！`);
        }
        break;

      case 'symbol_cap':
        this.rings.push({
          x: ev.x,
          y: ev.y,
          maxR: 95,
          color: ev.team === 'red' ? '#f43f5e' : '#38bdf8',
          life: 0.5,
          maxLife: 0.5,
        });
        if (this.onKillFeed) {
          this.onKillFeed(`${ev.team === 'red' ? '红队' : '蓝队'} 占领了一座元素符石！`);
        }
        break;

      case 'round_end':
        if (this.onAnnouncement) {
          const w = ev.roundWinner === 'red' ? '红方' : ev.roundWinner === 'blue' ? '蓝方' : '平局';
          this.onAnnouncement(`回合结束！${w} 胜出 (${ev.red} : ${ev.blue})`);
        }
        break;
    }
  }

  spawnParticles(x, y, color, count, maxSpeed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 4,
        color,
        life: 0.24 + Math.random() * 0.32,
        maxLife: 0.56,
      });
    }
  }

  render(dt) {
    this.time += dt;
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    const state = this.currState;
    if (!state) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, cw, ch);
      return;
    }

    const map = MAPS[state.mapId] || MAPS.arena_meadow;
    const alpha = Math.min(1, (performance.now() - this.stateTime) / (1000 / 30));

    // Precompute interpolated fighter positions so camera tracks smoothly at 60fps
    const prevFighters = new Map((this.prevState?.fighters || []).map((f) => [f.id, f]));
    const prevMobs = new Map((this.prevState?.mobs || []).map((m) => [m.id, m]));
    const interpFighters = [];
    let focusFighter = null;

    for (const f of state.fighters || []) {
      const pf = prevFighters.get(f.id) || f;
      const dx = Math.abs(f.x - pf.x);
      const dy = Math.abs(f.y - pf.y);
      const x = dx > 140 ? f.x : lerp(pf.x, f.x, alpha);
      const y = dy > 140 ? f.y : lerp(pf.y, f.y, alpha);
      const isMoving = dx > 0.6 || dy > 0.6;
      const entry = { f, x, y, isMoving };
      interpFighters.push(entry);
      if (f.id === this.selfId) focusFighter = entry;
    }

    // Lock camera directly on the player so the hero stays dead-center at all times!
    this.camZoom = this.computeActiveZoom(cw, ch);
    const viewW = cw / this.camZoom;
    const viewH = ch / this.camZoom;

    if (focusFighter && (focusFighter.f.alive || !this.camInitialized)) {
      this.camX = focusFighter.x;
      this.camY = focusFighter.y;
      this.camInitialized = true;
    } else if (!focusFighter && interpFighters.length > 0) {
      this.camX = interpFighters[0].x;
      this.camY = interpFighters[0].y;
      this.camInitialized = true;
    }

    // Clear canvas with biome-matched outer void / sky backdrop (visible nicely when hero stands near edges)
    if (map.theme === 'sky') {
      const bg = ctx.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, '#1e3a5f');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = '#070b14';
    }
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    // Apply Camera Viewport Transform + Screen Shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shake > 0) {
      shakeX = (Math.random() - 0.5) * this.shake * 1.6;
      shakeY = (Math.random() - 0.5) * this.shake * 1.6;
      this.shake = Math.max(0, this.shake - dt * 28);
    }
    ctx.translate(cw / 2 + shakeX, ch / 2 + shakeY);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    // 1. 2.5D Platform Floor, Biome Details, Paths & Recessed Terrains
    this.drawArenaFloor25D(ctx, map);
    this.drawTerrains(ctx, map);
    this.drawSpeedPads(ctx, map);
    this.drawHealZones(ctx, map);
    this.drawTorchGroundGlow(ctx, map);

    // 2. Cast Shadows for all 2.5D obstacles & props on ground layer
    this.drawObstacleShadows(ctx, map);

    // 3. Pickups & Sprint Afterimages
    this.drawPickups(ctx, state.pickups || []);
    this.updateAndDrawAfterimages(ctx, dt);

    // 4. TRUE 2.5D Y-SORTED DRAW QUEUE (Obstacles, Crates, Torches, Symbols, Fighters, Mobs!)
    const drawQueue = [];

    for (const obs of map.obstacles || []) {
      drawQueue.push({ sortY: obs.y + obs.h, type: 'obstacle', data: obs });
    }
    for (const cr of state.crates || []) {
      drawQueue.push({ sortY: cr.y + 18, type: 'crate', data: cr });
    }
    for (const t of map.torches || []) {
      drawQueue.push({ sortY: t.y + 10, type: 'torch', data: t });
    }
    for (const sym of state.symbols || []) {
      drawQueue.push({ sortY: sym.y + 20, type: 'symbol', data: sym });
    }
    for (const entry of interpFighters) {
      drawQueue.push({
        sortY: entry.y + 16,
        type: 'fighter',
        data: entry.f,
        x: entry.x,
        y: entry.y,
        isMoving: entry.isMoving,
      });
    }
    for (const m of state.mobs || []) {
      const pm = prevMobs.get(m.id) || m;
      const x = lerp(pm.x, m.x, alpha);
      const y = lerp(pm.y, m.y, alpha);
      drawQueue.push({ sortY: y + (m.radius || 20) * 0.72, type: 'mob', data: m, x, y });
    }

    drawQueue.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawQueue) {
      switch (item.type) {
        case 'obstacle':
          this.drawObstacle25D(ctx, item.data, map);
          break;
        case 'crate':
          this.drawCrate25D(ctx, item.data);
          break;
        case 'torch':
          this.drawTorch25D(ctx, item.data, map);
          break;
        case 'symbol':
          this.drawSymbol25D(ctx, item.data);
          break;
        case 'fighter':
          this.drawFighter(ctx, item.data, item.x, item.y, item.isMoving);
          break;
        case 'mob':
          this.drawMob(ctx, item.data, item.x, item.y);
          break;
      }
    }

    // 5. Projectiles, Combat VFX & Front Parapet Rim
    this.drawProjectiles(ctx, state.projectiles || []);
    this.drawFrontCliffEdge(ctx, map);
    this.updateAndDrawVFX(ctx, dt);
    this.updateAndDrawAmbient(ctx, map, dt);

    ctx.restore();

    // 6. Screen-space Local-Vision Vignette & Off-Screen Edge Indicators
    this.drawLocalVisionVignette(ctx, cw, ch);
    this.drawOffscreenIndicators(ctx, cw, ch, state, focusFighter, viewW, viewH);

    // 7. Real-Time Tactical Minimap Radar
    this.renderMinimap(state, map, interpFighters, viewW, viewH);
  }

  drawLocalVisionVignette(ctx, cw, ch) {
    ctx.save();
    const g = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.34, cw / 2, ch / 2, cw * 0.64);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(5, 8, 18, 0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    ctx.restore();
  }

  drawOffscreenIndicators(ctx, cw, ch, state, focusFighter, viewW, viewH) {
    const self = focusFighter?.f;
    const halfW = viewW / 2 - 25;
    const halfH = viewH / 2 - 25;

    const markers = [];
    // Always point toward PvE Boss if off-screen
    for (const m of state.mobs || []) {
      if (!m.isBoss) continue;
      if (Math.abs(m.x - this.camX) > halfW || Math.abs(m.y - this.camY) > halfH) {
        markers.push({ x: m.x, y: m.y, color: '#fbbf24', label: '👑 BOSS' });
      }
    }
    // Point toward nearest off-screen enemy fighter in PvP
    if (self && (!state.mobs || state.mobs.length === 0)) {
      let nearest = null;
      let minD = Infinity;
      for (const f of state.fighters || []) {
        if (!f.alive || f.id === self.id) continue;
        if (self.team !== 'players' && f.team === self.team && (self.team === 'red' || self.team === 'blue')) {
          continue;
        }
        const d = Math.hypot(f.x - this.camX, f.y - this.camY);
        if (d < minD) {
          minD = d;
          nearest = f;
        }
      }
      if (nearest && (Math.abs(nearest.x - this.camX) > halfW || Math.abs(nearest.y - this.camY) > halfH)) {
        markers.push({ x: nearest.x, y: nearest.y, color: '#f43f5e', label: '⚔️ 敌方' });
      }
    }

    for (const mk of markers) {
      const ang = Math.atan2(mk.y - this.camY, mk.x - this.camX);
      const margin = 46;
      const rx = cw / 2 - margin;
      const ry = ch / 2 - margin;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const scale = Math.min(
        Math.abs(cos) > 0.001 ? rx / Math.abs(cos) : 9999,
        Math.abs(sin) > 0.001 ? ry / Math.abs(sin) : 9999
      );
      const px = cw / 2 + cos * scale;
      const py = ch / 2 + sin * scale;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = mk.color;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(mk.label, px + 1, py - 15);
      ctx.fillStyle = mk.color;
      ctx.fillText(mk.label, px, py - 16);
      ctx.restore();
    }
  }

  renderMinimap(state, map, interpFighters, viewW, viewH) {
    if (!this.mctx || !this.minimapCanvas) return;
    const mc = this.mctx;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const sx = mw / ARENA_WIDTH;
    const sy = mh / ARENA_HEIGHT;

    mc.clearRect(0, 0, mw, mh);

    // Base biome floor tint
    mc.fillStyle = map.bgSecondary || '#141c2f';
    mc.fillRect(0, 0, mw, mh);

    // Subtle crossroad hint
    mc.fillStyle = 'rgba(255,255,255,0.06)';
    mc.fillRect(4, mh / 2 - 6, mw - 8, 12);
    mc.fillRect(mw / 2 - 6, 4, 12, mh - 8);

    // Terrain zones (water / lava / ice)
    for (const tr of map.terrains || []) {
      mc.fillStyle =
        tr.type === 'water'
          ? 'rgba(14, 165, 233, 0.55)'
          : tr.type === 'lava'
          ? 'rgba(249, 115, 22, 0.65)'
          : 'rgba(186, 230, 253, 0.35)';
      mc.fillRect(tr.x * sx, tr.y * sy, tr.w * sx, tr.h * sy);
    }

    // Obstacles
    for (const o of map.obstacles || []) {
      mc.fillStyle =
        o.type === 'tree'
          ? '#166534'
          : o.type === 'crystal'
          ? '#0284c7'
          : o.type === 'rock'
          ? '#7c2d12'
          : '#475569';
      mc.fillRect(o.x * sx, o.y * sy, Math.max(3, o.w * sx), Math.max(3, o.h * sy));
    }

    // Heal zones
    for (const hz of map.healZones || []) {
      mc.fillStyle = '#38bdf8';
      mc.beginPath();
      mc.arc(hz.x * sx, hz.y * sy, 3.5, 0, Math.PI * 2);
      mc.fill();
    }

    // Speed pads
    for (const sp of map.speedPads || []) {
      mc.strokeStyle = '#34d399';
      mc.lineWidth = 1.2;
      mc.beginPath();
      mc.arc(sp.x * sx, sp.y * sy, 3, 0, Math.PI * 2);
      mc.stroke();
    }

    // Destructible Crates
    mc.fillStyle = '#d97706';
    for (const cr of state.crates || []) {
      mc.fillRect(cr.x * sx - 1.5, cr.y * sy - 1.5, 3, 3);
    }

    // Symbols
    for (const sym of state.symbols || []) {
      mc.fillStyle = sym.owner === 'red' ? '#f43f5e' : sym.owner === 'blue' ? '#38bdf8' : '#e2e8f0';
      mc.save();
      mc.translate(sym.x * sx, sym.y * sy);
      mc.rotate(Math.PI / 4);
      mc.fillRect(-3.5, -3.5, 7, 7);
      mc.restore();
    }

    // PvE Mobs & Boss
    for (const m of state.mobs || []) {
      if (m.isBoss) {
        const pulse = 5 + Math.sin(this.time * 7) * 1.4;
        mc.fillStyle = '#fbbf24';
        mc.beginPath();
        mc.arc(m.x * sx, m.y * sy, pulse, 0, Math.PI * 2);
        mc.fill();
        mc.strokeStyle = '#ef4444';
        mc.lineWidth = 1.5;
        mc.stroke();
      } else {
        mc.fillStyle = '#fb923c';
        mc.beginPath();
        mc.arc(m.x * sx, m.y * sy, 2.5, 0, Math.PI * 2);
        mc.fill();
      }
    }

    // Fighters
    const selfEntry = interpFighters.find((e) => e.f.id === this.selfId);
    const selfTeam = selfEntry?.f.team;
    for (const e of interpFighters) {
      if (!e.f.alive) continue;
      const mx = e.x * sx;
      const my = e.y * sy;
      const isSelf = e.f.id === this.selfId;
      const isAlly = !isSelf && (e.f.team === 'players' || (selfTeam && e.f.team === selfTeam && (selfTeam === 'red' || selfTeam === 'blue')));

      if (isSelf) {
        // Vision cone direction tick
        mc.strokeStyle = 'rgba(253, 224, 71, 0.7)';
        mc.lineWidth = 1.5;
        mc.beginPath();
        mc.moveTo(mx, my);
        mc.lineTo(mx + Math.cos(e.f.angle) * 9, my + Math.sin(e.f.angle) * 9);
        mc.stroke();

        mc.fillStyle = '#fde047';
        mc.beginPath();
        mc.arc(mx, my, 4.2, 0, Math.PI * 2);
        mc.fill();
        mc.strokeStyle = '#000';
        mc.lineWidth = 1;
        mc.stroke();
      } else {
        mc.fillStyle = isAlly ? '#34d399' : '#f43f5e';
        mc.beginPath();
        mc.arc(mx, my, 3.2, 0, Math.PI * 2);
        mc.fill();
      }
    }

    // Live Camera Viewport Box showing current visible area on the minimap!
    const vx = (this.camX - viewW / 2) * sx;
    const vy = (this.camY - viewH / 2) * sy;
    const vw = viewW * sx;
    const vh = viewH * sy;
    mc.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    mc.lineWidth = 1.4;
    mc.strokeRect(vx, vy, vw, vh);
  }

  // ==================== 2.5D ARENA FLOOR & ARCHITECTURE ====================
  drawArenaFloor25D(ctx, map) {
    const decor = this.getMapDecor(map.id);

    // Outer abyss/sky surround
    if (map.theme === 'sky') {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
      skyGrad.addColorStop(0, '#1e3a5f');
      skyGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      // Drifting clouds outside island edge
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      for (const c of decor.clouds) {
        const cx = ((c.x + this.time * c.speed) % (ARENA_WIDTH + 240)) - 120;
        ctx.beginPath();
        ctx.roundRect(cx, c.y, c.w, c.h, 20);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#090d18';
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }

    const padX = 14;
    const padTop = 34;
    const padBot = 26;
    const fx = padX;
    const fy = padTop;
    const fw = ARENA_WIDTH - padX * 2;
    const fh = ARENA_HEIGHT - padTop - padBot;

    // Main arena ground gradient
    const grad = ctx.createRadialGradient(
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      100,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      ARENA_WIDTH * 0.62
    );
    grad.addColorStop(0, map.bgPrimary);
    grad.addColorStop(1, map.bgSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(fx, fy, fw, fh);

    // Subtle 2.5D stone/grass tile perspective grid (slightly squashed vertically for 2.5D angle!)
    const tileW = 70;
    const tileH = 56;
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let x = fx; x < fx + fw; x += tileW) {
      for (let y = fy; y < fy + fh; y += tileH) {
        if ((Math.floor(x / tileW) + Math.floor(y / tileH)) % 2 === 0) {
          ctx.fillRect(x, y, Math.min(tileW, fx + fw - x), Math.min(tileH, fy + fh - y));
        }
      }
    }

    ctx.strokeStyle = map.gridColor || 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = fx; x <= fx + fw; x += tileW) {
      ctx.moveTo(x, fy);
      ctx.lineTo(x, fy + fh);
    }
    for (let y = fy; y <= fy + fh; y += tileH) {
      ctx.moveTo(fx, y);
      ctx.lineTo(fx + fw, y);
    }
    ctx.stroke();

    // Crossroad cobblestone / temple carpet paths leading to the center dais
    ctx.save();
    ctx.fillStyle =
      map.theme === 'meadow'
        ? 'rgba(180, 165, 130, 0.13)'
        : map.theme === 'volcano'
        ? 'rgba(255, 110, 50, 0.08)'
        : map.theme === 'glacier'
        ? 'rgba(186, 230, 253, 0.11)'
        : 'rgba(165, 180, 252, 0.10)';
    // Horizontal main road
    ctx.fillRect(fx + 20, ARENA_HEIGHT / 2 - 44, fw - 40, 88);
    // Vertical cross road
    ctx.fillRect(ARENA_WIDTH / 2 - 48, fy + 20, 96, fh - 40);
    // Road trim borders
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx + 20, ARENA_HEIGHT / 2 - 44, fw - 40, 88);
    ctx.strokeRect(ARENA_WIDTH / 2 - 48, fy + 20, 96, fh - 40);
    ctx.restore();

    // Biome floor details (grass tufts, wildflowers, lava cracks, snow patches, mosaic stones)
    for (const p of decor.patches) {
      if (p.y < fy + 16 || p.y > fy + fh - 16) continue;
      if (map.theme === 'meadow') {
        if (p.kind < 0.7) {
          ctx.fillStyle = 'rgba(74, 222, 128, 0.18)';
          ctx.fillRect(p.x, p.y, 4, 7);
          ctx.fillRect(p.x + 5, p.y + 2, 4, 5);
        } else {
          // Tiny pixel wildflower
          ctx.fillStyle = p.kind > 0.85 ? '#fde047' : '#f9a8d4';
          ctx.fillRect(p.x, p.y, 4, 4);
        }
      } else if (map.theme === 'volcano') {
        // Glowing basalt lava veins
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.size, p.y + p.size * 0.4);
        ctx.stroke();
      } else if (map.theme === 'glacier') {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
        ctx.fillRect(p.x, p.y, p.size * 1.4, p.size * 0.6);
      } else {
        // Cracked temple flagstone accents
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fillRect(p.x, p.y, p.size * 1.3, p.size * 0.7);
      }
    }

    // 2.5D Stepped Center Arena Dais (elliptical perspective medallion!)
    ctx.save();
    ctx.translate(ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
    // Outer stone step shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 165, 118, 0, 0, Math.PI * 2);
    ctx.fill();
    // Raised octagonal / elliptical dais
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 160, 114, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Inner magic emblem ring
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 84, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // TOP 2.5D Extruded Back Wall / Castle Parapet!
    const wallH = 26;
    ctx.fillStyle = map.wallColor || '#334155';
    ctx.fillRect(fx, 6, fw, wallH);
    // Top wall highlight bevel
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(fx, 6, fw, 6);
    // Battlement crenelations along top wall
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let x = fx + 18; x < fx + fw - 30; x += 64) {
      ctx.fillRect(x, 14, 34, 14);
    }
    // Cast shadow from back wall onto floor
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(fx, fy, fw, 14);

    // Side parapet borders
    ctx.fillStyle = map.wallColor || '#334155';
    ctx.fillRect(6, 6, 10, ARENA_HEIGHT - 28);
    ctx.fillRect(ARENA_WIDTH - 16, 6, 10, ARENA_HEIGHT - 28);
  }

  drawFrontCliffEdge(ctx, map) {
    // 2.5D visible front cliff / stone foundation wall at bottom of arena!
    const padX = 14;
    const y = ARENA_HEIGHT - 26;
    const fw = ARENA_WIDTH - padX * 2;
    ctx.save();
    ctx.fillStyle = map.cliffColor || '#1e293b';
    ctx.fillRect(padX, y, fw, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(padX, y, fw, 4);
    // Stone brick vertical seams on cliff edge
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    for (let x = padX + 40; x < padX + fw; x += 58) {
      ctx.fillRect(x, y + 4, 3, 18);
    }
    ctx.restore();
  }

  // ==================== INTERACTIVE TERRAINS ====================
  drawTerrains(ctx, map) {
    for (const tr of map.terrains || []) {
      ctx.save();
      if (tr.type === 'water') {
        // Recessed stone/earth bank rim
        ctx.fillStyle = 'rgba(10, 25, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(tr.x - 4, tr.y - 4, tr.w + 8, tr.h + 8, 16);
        ctx.fill();

        const wg = ctx.createLinearGradient(tr.x, tr.y, tr.x, tr.y + tr.h);
        wg.addColorStop(0, '#0c4a6e');
        wg.addColorStop(1, '#0284c7');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.roundRect(tr.x, tr.y + 4, tr.w, tr.h - 4, 13);
        ctx.fill();

        // Animated water shimmer bars
        ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
        const waveOff = Math.sin(this.time * 2.6 + tr.x) * 8;
        ctx.fillRect(tr.x + 18 + waveOff, tr.y + tr.h * 0.32, tr.w * 0.35, 3);
        ctx.fillRect(tr.x + tr.w * 0.42 - waveOff, tr.y + tr.h * 0.65, tr.w * 0.3, 3);

        // Cute lily pad on meadow/forest ponds
        if (map.theme === 'meadow') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(tr.x + tr.w * 0.25, tr.y + tr.h * 0.55, 9, 0.3, Math.PI * 1.9);
          ctx.lineTo(tr.x + tr.w * 0.25, tr.y + tr.h * 0.55);
          ctx.fill();
        }
      } else if (tr.type === 'lava') {
        ctx.fillStyle = '#1c0a08';
        ctx.beginPath();
        ctx.roundRect(tr.x - 5, tr.y - 5, tr.w + 10, tr.h + 10, 16);
        ctx.fill();

        const pulse = 0.85 + Math.sin(this.time * 4 + tr.x) * 0.15;
        const lg = ctx.createRadialGradient(
          tr.x + tr.w / 2,
          tr.y + tr.h / 2,
          8,
          tr.x + tr.w / 2,
          tr.y + tr.h / 2,
          Math.max(tr.w, tr.h) * 0.7
        );
        lg.addColorStop(0, '#fde047');
        lg.addColorStop(0.45, '#f97316');
        lg.addColorStop(1, '#991b1b');
        ctx.fillStyle = lg;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.roundRect(tr.x, tr.y + 4, tr.w, tr.h - 4, 13);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Bubbling magma blisters
        const bx = tr.x + tr.w * 0.3 + Math.sin(this.time * 2) * 10;
        const by = tr.y + tr.h * 0.5;
        const br = 3 + ((this.time * 5) % 5);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tr.type === 'ice') {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
        ctx.beginPath();
        ctx.roundRect(tr.x, tr.y, tr.w, tr.h, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Diagonal icy specular sheen
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(tr.x + 28, tr.y + tr.h - 24);
        ctx.lineTo(tr.x + 90, tr.y + 24);
        ctx.moveTo(tr.x + tr.w - 110, tr.y + tr.h - 24);
        ctx.lineTo(tr.x + tr.w - 48, tr.y + 24);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawSpeedPads(ctx, map) {
    for (const sp of map.speedPads || []) {
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.dir);

      ctx.beginPath();
      ctx.ellipse(0, 0, sp.r, sp.r * 0.78, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(46, 229, 157, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Animated scrolling directional chevrons >>
      const shift = ((this.time * 28) % 14) - 7;
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (const ox of [-10, 2]) {
        ctx.beginPath();
        ctx.moveTo(ox - 5 + shift, -9);
        ctx.lineTo(ox + 4 + shift, 0);
        ctx.lineTo(ox - 5 + shift, 9);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawHealZones(ctx, map) {
    for (const hz of map.healZones || []) {
      const pulse = 0.85 + Math.sin(this.time * 3.5) * 0.15;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(hz.x, hz.y, hz.r, hz.r * 0.78, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.fill();
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.55 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✚ 治愈泉', hz.x, hz.y + 5);
      ctx.restore();
    }
  }

  drawTorchGroundGlow(ctx, map) {
    for (const t of map.torches || []) {
      const flicker = 0.88 + Math.sin(this.time * 13 + t.x) * 0.12;
      const g = ctx.createRadialGradient(t.x, t.y, 4, t.x, t.y, 85 * flicker);
      const isIce = map.theme === 'glacier';
      g.addColorStop(0, isIce ? 'rgba(56, 189, 248, 0.25)' : 'rgba(251, 146, 60, 0.26)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 85 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ==================== 2.5D EXTRUDED OBSTACLES & PROPS ====================
  drawObstacleShadows(ctx, map) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    for (const o of map.obstacles || []) {
      const h3d = o.h3d || 52;
      const sx = h3d * 0.38;
      const sy = h3d * 0.22;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + o.h);
      ctx.lineTo(o.x + o.w, o.y + o.h);
      ctx.lineTo(o.x + o.w + sx, o.y + o.h + sy);
      ctx.lineTo(o.x + sx, o.y + o.h + sy);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(o.x + o.w, o.y);
      ctx.lineTo(o.x + o.w + sx, o.y + sy);
      ctx.lineTo(o.x + o.w + sx, o.y + o.h + sy);
      ctx.lineTo(o.x + o.w, o.y + o.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawObstacle25D(ctx, o, map) {
    const h3d = o.h3d || 54;
    const topY = o.y - h3d;
    ctx.save();

    if (o.type === 'tree') {
      // 2.5D Pixel Forest Tree: sturdy trunk + 3 stacked lush canopy tiers!
      const cx = o.x + o.w / 2;
      const baseY = o.y + o.h;
      // Trunk
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(cx - 12, baseY - 34, 24, 34);
      ctx.fillStyle = '#3b2414';
      ctx.fillRect(cx + 2, baseY - 34, 10, 34);
      ctx.strokeStyle = '#1f1209';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 12, baseY - 34, 24, 34);

      // 3 Stacked 2.5D Pixel Canopy Tiers
      const tiers = [
        { dy: -26, rx: o.w * 0.62, ry: o.h * 0.48, dark: '#0f3d21', mid: '#15803d', hi: '#22c55e' },
        { dy: -52, rx: o.w * 0.50, ry: o.h * 0.40, dark: '#14532d', mid: '#16a34a', hi: '#4ade80' },
        { dy: -74, rx: o.w * 0.34, ry: o.h * 0.28, dark: '#15803d', mid: '#22c55e', hi: '#86efac' },
      ];
      for (const t of tiers) {
        const ty = baseY + t.dy;
        ctx.fillStyle = t.dark;
        ctx.fillRect(cx - t.rx, ty - t.ry * 0.4, t.rx * 2, t.ry * 1.15);
        ctx.fillStyle = t.mid;
        ctx.fillRect(cx - t.rx + 4, ty - t.ry * 0.65, t.rx * 2 - 8, t.ry * 1.05);
        ctx.fillStyle = t.hi;
        ctx.fillRect(cx - t.rx + 10, ty - t.ry * 0.6, t.rx * 1.1, t.ry * 0.45);
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - t.rx, ty - t.ry * 0.65, t.rx * 2, t.ry * 1.4);
      }
    } else if (o.type === 'rock') {
      // 2.5D Extruded Volcanic Basalt Crag with magma veins
      ctx.fillStyle = '#2d1513';
      ctx.fillRect(o.x, topY + 12, o.w, o.h + h3d - 12);
      // Front rocky face
      ctx.fillStyle = '#47221d';
      ctx.fillRect(o.x + 3, o.y, o.w - 6, o.h);
      // Top crag cap
      ctx.fillStyle = '#6b332b';
      ctx.fillRect(o.x + 4, topY, o.w - 8, o.h * 0.72);
      ctx.fillStyle = '#8a4439';
      ctx.fillRect(o.x + 8, topY + 4, o.w * 0.45, 12);
      // Glowing magma fissure on front wall
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(o.x + o.w * 0.28, topY + o.h * 0.65);
      ctx.lineTo(o.x + o.w * 0.48, o.y + o.h * 0.45);
      ctx.lineTo(o.x + o.w * 0.68, o.y + o.h * 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#180908';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, topY, o.w, o.h + h3d);
    } else if (o.type === 'crystal') {
      // 2.5D Faceted Translucent Ice Crystal Spire!
      const cx = o.x + o.w / 2;
      const baseY = o.y + o.h;
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.moveTo(cx, topY - 16);
      ctx.lineTo(o.x + o.w, o.y + 12);
      ctx.lineTo(o.x + o.w - 6, baseY);
      ctx.lineTo(o.x + 6, baseY);
      ctx.lineTo(o.x, o.y + 12);
      ctx.closePath();
      ctx.fill();
      // Lit left facet
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(cx, topY - 16);
      ctx.lineTo(cx, baseY);
      ctx.lineTo(o.x + 6, baseY);
      ctx.lineTo(o.x, o.y + 12);
      ctx.closePath();
      ctx.fill();
      // Gleaming specular ridge
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(cx, topY - 16);
      ctx.lineTo(cx - 10, o.y + 14);
      ctx.lineTo(cx, o.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (o.type === 'statue') {
      // 2.5D Stepped Plinth + Carved Ancient Guardian Statue!
      const cx = o.x + o.w / 2;
      const baseY = o.y + o.h;
      // Plinth base
      ctx.fillStyle = '#334155';
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.fillStyle = '#475569';
      ctx.fillRect(o.x + 4, o.y - 16, o.w - 8, o.h - 4);
      // Monolith / Statue torso
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx - 20, topY, 40, h3d + 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - 20, topY, 16, h3d + 4);
      // Glowing elemental core gem on statue chest
      const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
      ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.beginPath();
      ctx.arc(cx, topY + 26, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, o.y, o.w, o.h);
      ctx.strokeRect(cx - 20, topY, 40, h3d + 6);
    } else {
      // 2.5D Extruded Temple Pillar / Stone Column!
      const isSky = map.theme === 'sky';
      const faceCol = isSky ? '#64748b' : '#334155';
      const topCol = isSky ? '#cbd5e1' : '#64748b';
      const shadeCol = isSky ? '#475569' : '#1e293b';

      // Extruded vertical front face
      ctx.fillStyle = faceCol;
      ctx.fillRect(o.x, topY + o.h, o.w, h3d);
      // Fluted pillar vertical grooves
      ctx.fillStyle = shadeCol;
      for (let gx = o.x + 10; gx < o.x + o.w - 8; gx += 14) {
        ctx.fillRect(gx, topY + o.h + 6, 4, h3d - 12);
      }
      // Base plinth trim
      ctx.fillStyle = shadeCol;
      ctx.fillRect(o.x - 2, o.y + o.h - 8, o.w + 4, 8);

      // Raised roof / capital top face
      ctx.fillStyle = topCol;
      ctx.fillRect(o.x - 2, topY, o.w + 4, o.h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(o.x, topY + 2, o.w, 8);
      // Carved golden inlay frame on pillar roof
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(o.x + 8, topY + 10, o.w - 16, o.h - 20);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, topY + o.h, o.w, h3d);
      ctx.strokeRect(o.x - 2, topY, o.w + 4, o.h);
    }
    ctx.restore();
  }

  drawCrate25D(ctx, cr) {
    const s = 32;
    const h3d = 16;
    const x = cr.x - s / 2;
    const y = cr.y - s / 2;
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(x + 5, y + 6, s, s);
    // Front extruded face
    ctx.fillStyle = '#7c4a21';
    ctx.fillRect(x, y + s - h3d, s, h3d);
    // Top wooden lid
    ctx.fillStyle = '#b87333';
    ctx.fillRect(x, y - h3d + 12, s, s - 12);
    // Iron straps + golden rune spark
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, y - h3d + 12, s, 4);
    ctx.fillRect(x, y + s - 4, s, 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cr.x - 3, y - h3d + 19, 6, 6);
    ctx.strokeStyle = '#1f1209';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y - h3d + 12, s, s - 12 + h3d);

    if (cr.hp < cr.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x, y - h3d + 2, s, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x + 1, y - h3d + 3, (s - 2) * Math.max(0, cr.hp / cr.maxHp), 2);
    }
    ctx.restore();
  }

  drawTorch25D(ctx, t, map) {
    const isIce = map.theme === 'glacier';
    const flicker = Math.sin(this.time * 16 + t.x) * 2.5;
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(t.x + 4, t.y + 8, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 2.5D Stone Brazier Pillar
    ctx.fillStyle = '#334155';
    ctx.fillRect(t.x - 8, t.y - 18, 16, 24);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(t.x - 11, t.y - 22, 22, 7);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(t.x - 8, t.y - 18, 16, 24);
    // Animated Pixel Flame
    ctx.fillStyle = isIce ? '#0ea5e9' : '#f97316';
    ctx.fillRect(t.x - 6, t.y - 34 + flicker * 0.4, 12, 12);
    ctx.fillStyle = isIce ? '#bae6fd' : '#fef08a';
    ctx.fillRect(t.x - 3, t.y - 31 - flicker * 0.4, 6, 8);
    ctx.restore();
  }

  drawSymbol25D(ctx, sym) {
    const color =
      sym.owner === 'red' ? '#f43f5e' : sym.owner === 'blue' ? '#38bdf8' : '#cbd5e1';
    ctx.save();
    // 2.5D Stone Pedestal Ring
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.beginPath();
    ctx.ellipse(sym.x, sym.y + 4, 36, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();

    const pct = Math.abs(sym.gauge) / 100;
    if (pct > 0.01) {
      ctx.beginPath();
      ctx.arc(sym.x, sym.y, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.strokeStyle = sym.gauge > 0 ? '#fb7185' : '#38bdf8';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    const bob = Math.sin(this.time * 4) * 5;
    ctx.translate(sym.x, sym.y - 16 + bob);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(15, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  drawPickups(ctx, pickups) {
    for (const pk of pickups) {
      const bob = Math.sin(this.time * 5 + pk.x) * 4;
      const isHp = pk.kind === 'hp';
      const isPower = pk.kind === 'power';
      const spr = getPickupSprite(pk.kind);
      ctx.save();
      ctx.translate(pk.x, pk.y + bob);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fillStyle = isHp
        ? 'rgba(244,63,94,0.24)'
        : isPower
        ? 'rgba(251,191,36,0.28)'
        : 'rgba(56,189,248,0.24)';
      ctx.fill();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr, -14, -14, 28, 28);
      ctx.restore();
    }
  }

  updateAndDrawAfterimages(ctx, dt) {
    this.afterimages = this.afterimages.filter((ai) => {
      ai.life -= dt;
      if (ai.life <= 0) return false;
      const pct = ai.life / ai.maxLife;
      ctx.save();
      ctx.globalAlpha = pct * 0.58;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(ai.sprite, ai.x - 28, ai.y - 34, 56, 56);
      ctx.restore();
      return true;
    });
  }

  drawFighter(ctx, f, x, y, isMoving) {
    if (!f.alive) return;
    const hero = HEROES[f.heroId] || HEROES.xyrho;
    const el = ELEMENTS[f.element] || ELEMENTS.fire;
    const wEl = ELEMENTS[f.weaponElement || f.element] || el;
    const isSelf = f.id === this.selfId;
    const facingLeft = Math.cos(f.angle) < -0.05;
    const walkFrame = isMoving ? Math.floor(this.time * (f.sprinting ? 14 : 8)) % 2 : 0;

    if (f.sprinting || f.hasted) {
      const lastT = this.lastAfterimageMap.get(f.id) || 0;
      if (this.time - lastT >= 0.045) {
        this.lastAfterimageMap.set(f.id, this.time);
        const ghostSpr = getHeroSprite(f.heroId, walkFrame, facingLeft, f.hasted ? '#6ee7b7' : el.glow);
        this.afterimages.push({ sprite: ghostSpr, x, y, life: 0.24, maxLife: 0.24 });
        this.particles.push({
          x: x - Math.cos(f.angle) * 14 + (Math.random() - 0.5) * 12,
          y: y + 14 + (Math.random() - 0.5) * 8,
          vx: -Math.cos(f.angle) * (60 + Math.random() * 50),
          vy: -Math.sin(f.angle) * (60 + Math.random() * 50),
          r: 3 + Math.random() * 2.5,
          color: Math.random() < 0.45 ? '#ffffff' : el.color,
          life: 0.28,
          maxLife: 0.28,
        });
        if (Math.random() < 0.65) {
          const offset = (Math.random() - 0.5) * 28;
          this.speedLines.push({
            x: x - Math.sin(f.angle) * offset,
            y: y + Math.cos(f.angle) * offset,
            angle: f.angle,
            len: 26 + Math.random() * 18,
            color: f.hasted ? '#6ee7b7' : el.glow,
            life: 0.16,
            maxLife: 0.16,
          });
        }
      }
    }

    ctx.save();
    if (f.invuln && Math.floor(this.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Ground shadow / Water ripple ring if standing in pond!
    if (f.inWater) {
      const rip = 18 + ((this.time * 18) % 10);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 16, rip, rip * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.44)';
      ctx.beginPath();
      ctx.ellipse(x, y + 18, 19, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Team / Self ring under feet
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 24, 14, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isSelf
      ? '#fde047'
      : f.team === 'red'
      ? '#f43f5e'
      : f.team === 'blue'
      ? '#38bdf8'
      : f.team === 'players'
      ? '#34d399'
      : el.color;
    ctx.lineWidth = isSelf ? 3 : 2;
    ctx.stroke();

    // Power Buff Golden Aura
    if (f.powered) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - 2, 28 + Math.sin(this.time * 10) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Magic chant rotating rune circle
    if (f.chantPct > 0) {
      const mEl = ELEMENTS[f.magicElement] || el;
      ctx.save();
      ctx.translate(x, y + 6);
      ctx.scale(1, 0.72);
      ctx.rotate(this.time * 5.5);
      ctx.strokeStyle = mEl.color;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 36 + f.chantPct * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (f.pet) {
      this.drawPetCompanion(ctx, f, x, y, facingLeft);
    }

    // Crisp 24x24 16-bit Pixel Hero Sprite (distinct male & female silhouettes!)
    const bobY = isMoving ? Math.sin(this.time * (f.sprinting ? 22 : 13)) * 2.5 : Math.sin(this.time * 3) * 1.0;
    const heroSpr = getHeroSprite(f.heroId, walkFrame, facingLeft, null);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(heroSpr, Math.round(x - 28), Math.round(y - 34 + bobY), 56, 56);

    // Held Pixel Weapon + Weapon Enchant Glow
    const wStyle = f.weaponStyle || hero.weaponStyle || 'sword';
    const wSpr = getWeaponSprite(wStyle, f.weaponElement || f.element);
    ctx.save();
    ctx.translate(x, y + 1 + bobY * 0.5);
    ctx.rotate(f.angle);

    let swingRot = 0;
    let thrustX = 0;
    if (f.attackAnim === 'melee') {
      if (wStyle === 'spear') thrustX = 14;
      else swingRot = 0.95;
    } else if (f.attackAnim === 'ranged') {
      thrustX = -4;
    }
    ctx.rotate(swingRot);

    // 4-Tier Held Weapon Enchantment Aura (Lv.1-2 -> Lv.3-4 -> Lv.5-7 -> Lv.8-9神兵!)
    drawHeldWeaponAura(ctx, 24 + thrustX, 3, this.time, wEl, f.weaponLevel || 1, f.weaponRarity || 'common');

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(wSpr, 4 + thrustX, -11, 34, 24);
    ctx.restore();

    if (f.slowed) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (f.burning) {
      ctx.fillStyle = '#ff5733';
      ctx.font = '13px sans-serif';
      ctx.fillText('🔥', x + 15, y - 16);
    }
    if (f.shielded) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(x, y, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (f.guarding) {
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.24)';
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Overhead Name + HP bar
    const bw = 48;
    const bx = x - bw / 2;
    const by = y - 42;
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(bx, by, bw, 6);
    const hpPct = Math.max(0, Math.min(1, f.hp / f.maxHp));
    ctx.fillStyle = isSelf ? '#4ade80' : f.team === 'red' ? '#fb7185' : f.team === 'blue' ? '#38bdf8' : '#facc15';
    ctx.fillRect(bx + 1, by + 1, (bw - 2) * hpPct, 4);

    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    ctx.fillText(`${el.icon}${f.name}`, x + 1, by - 4);
    ctx.fillStyle = isSelf ? '#fef08a' : '#f8fafc';
    ctx.fillText(`${el.icon}${f.name}`, x, by - 5);

    ctx.restore();
  }

  drawPetCompanion(ctx, f, ownerX, ownerY, facingLeft) {
    const pet = f.pet;
    const pEl = ELEMENTS[pet.element] || ELEMENTS.fire;
    const side = facingLeft ? 1 : -1;
    const px = ownerX + side * 28 + Math.cos(this.time * 2.6) * 4;
    const py = ownerY - 18 + Math.sin(this.time * 5.2) * 5;
    const frame = Math.floor(this.time * 6) % 2;
    const petSpr = getPetSprite(pet.sprite, pet.element, frame, facingLeft);

    ctx.save();
    const g = ctx.createRadialGradient(px, py, 2, px, py, 16);
    g.addColorStop(0, `${pEl.glow}66`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(petSpr, Math.round(px - 14), Math.round(py - 14), 28, 28);
    ctx.restore();
  }

  drawMob(ctx, m, x, y) {
    const el = ELEMENTS[m.element] || ELEMENTS.earth;
    const r = m.radius || 20;
    const facingLeft = Math.cos(m.angle) < 0;
    const frame = Math.floor(this.time * 5 + m.x) % 2;
    const spr = getMobSprite(m.kind, m.element, frame, facingLeft);

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.78, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    if (m.isBoss) {
      const pulse = 1 + Math.sin(this.time * 5) * 0.08;
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.35, r * 1.42 * pulse, r * 0.92 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = `${el.color}28`;
      ctx.fill();
      ctx.strokeStyle = el.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    const drawSize = m.isBoss ? r * 2.55 : r * 2.45;
    const bob = Math.sin(this.time * 6 + m.y) * (m.isBoss ? 3 : 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spr, Math.round(x - drawSize / 2), Math.round(y - drawSize / 2 - 4 + bob), drawSize, drawSize);

    if (m.slowed) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (m.isBoss || m.kind === 'elite') {
      ctx.fillStyle = '#fbbf24';
      ctx.font = `${m.isBoss ? 22 : 13}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(m.isBoss ? '👑' : '⚡', x, y - drawSize * 0.5 - 6);
    }

    if (!m.isBoss) {
      const bw = Math.max(38, r * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(x - bw / 2, y - r - 18, bw, 5);
      ctx.fillStyle = el.color;
      ctx.fillRect(x - bw / 2 + 1, y - r - 17, (bw - 2) * Math.max(0, m.hp / m.maxHp), 3);
    }

    ctx.restore();
  }

  drawProjectiles(ctx, projectiles) {
    for (const p of projectiles) {
      drawHeroProjectile(ctx, p, this.time);
    }
  }

  updateAndDrawVFX(ctx, dt) {
    this.speedLines = this.speedLines.filter((sl) => {
      sl.life -= dt;
      if (sl.life <= 0) return false;
      const pct = sl.life / sl.maxLife;
      ctx.save();
      ctx.globalAlpha = pct * 0.85;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 2.5 * pct + 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sl.x, sl.y);
      ctx.lineTo(sl.x - Math.cos(sl.angle) * sl.len, sl.y - Math.sin(sl.angle) * sl.len);
      ctx.stroke();
      ctx.restore();
      return true;
    });

    this.muzzleFlashes = this.muzzleFlashes.filter((mf) => {
      mf.life -= dt;
      if (mf.life <= 0) return false;
      const pct = mf.life / mf.maxLife;
      const sc = 1 + ((mf.tier || 1) - 1) * 0.25;
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.scale(sc, sc);
      ctx.globalAlpha = pct;
      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.arc(0, 0, 12 * pct + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(19 * pct, 0);
      ctx.lineTo(0, -6.5 * pct);
      ctx.lineTo(-6 * pct, 0);
      ctx.lineTo(0, 6.5 * pct);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return true;
    });

    // Hazel Lifesteal Crimson Soul Orbs flying back to caster!
    this.soulOrbs = this.soulOrbs.filter((so) => {
      so.life -= dt;
      if (so.life <= 0) return false;
      const prog = 1 - so.life / so.maxLife;
      const cx = lerp(so.x, so.toX, prog);
      const cy = lerp(so.y, so.toY, prog) - Math.sin(prog * Math.PI) * 18;
      ctx.save();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    });

    // 12 Signature Hero Melee VFX + 4-Tier Weapon Upgrade Evolution!
    this.slashes = this.slashes.filter((s) => {
      s.life -= dt;
      if (s.life <= 0) return false;
      drawHeroMeleeAttack(ctx, s, this.time);
      return true;
    });

    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      if (r.life <= 0) return false;
      const progress = 1 - r.life / r.maxLife;
      const curR = r.maxR * (0.25 + 0.75 * progress);
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.85;
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      if (r.filled) {
        ctx.fillStyle = `${r.color}33`;
        ctx.fill();
      }
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 5 * (1 - progress) + 1.5;
      ctx.stroke();
      ctx.restore();
      return true;
    });

    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      if (pt.life <= 0) return false;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      const sz = Math.max(3, Math.round(pt.r * 1.4));
      ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
      ctx.restore();
      return true;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      if (ft.life <= 0) return false;
      ft.y -= 36 * dt;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(15 * ft.scale)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
      return true;
    });
  }

  updateAndDrawAmbient(ctx, map, dt) {
    const type = map.ambient;
    if (!type) return;
    this.ensureAmbientParticles(type);

    ctx.save();
    for (const p of this.ambientParticles) {
      p.x += (p.speedX + Math.sin(this.time * 2 + p.phase) * 10) * dt;
      p.y += p.speedY * dt;
      if (p.x > ARENA_WIDTH + 10) p.x = -10;
      if (p.x < -10) p.x = ARENA_WIDTH + 10;
      if (p.y > ARENA_HEIGHT + 10) p.y = -10;
      if (p.y < -10) p.y = ARENA_HEIGHT + 10;

      if (type === 'leaves') {
        ctx.fillStyle = 'rgba(134, 239, 172, 0.55)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 2, p.size);
      } else if (type === 'embers') {
        ctx.fillStyle = Math.sin(this.time * 8 + p.phase) > 0 ? 'rgba(253, 224, 71, 0.75)' : 'rgba(251, 146, 60, 0.65)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      } else if (type === 'snow') {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      } else {
        ctx.fillStyle = 'rgba(196, 181, 253, 0.45)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    ctx.restore();
  }
}
