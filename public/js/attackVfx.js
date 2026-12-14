// Per-Hero Signature Melee & Ranged Attack VFX + 4-Tier Weapon Upgrade Visual Evolution
// Tier 1 (Lv.1-2): Clean elemental attack
// Tier 2 (Lv.3-4): Awakened dual-glow & wider trails
// Tier 3 (Lv.5-7): Mastered multi-layer energy waves & orbiting sparks
// Tier 4 (Lv.8-9): Grandmaster radiant golden-edged aura & star-flare bursts!

import { ELEMENTS } from '/shared/gameData.js';

export function getWeaponTier(level = 1, rarity = 'common') {
  let tier = 1;
  if (level >= 8) tier = 4;
  else if (level >= 5) tier = 3;
  else if (level >= 3) tier = 2;
  if (rarity === 'epic' && tier < 4) tier += 1;
  return tier;
}

export function getWeaponTierInfo(level = 1, rarity = 'common') {
  const tier = getWeaponTier(level, rarity);
  const map = {
    1: { tier: 1, name: 'Ⅰ阶 · 基础光效', color: '#cbd5e1', desc: '基础元素攻击光效' },
    2: { tier: 2, name: 'Ⅱ阶 · 觉醒流光', color: '#60a5fa', desc: '武器附魔光晕 + 双层刀气与弹道尾迹' },
    3: { tier: 3, name: 'Ⅲ阶 · 精通星火', color: '#c084fc', desc: '环绕武器星火粒子 + 三层高能冲击波与能量环' },
    4: { tier: 4, name: 'Ⅳ阶 · 究极神兵', color: '#fbbf24', desc: '黄金神兵双环光晕 + 虹金边终极攻击特效！' },
  };
  return map[tier];
}

// ==================== HELD WEAPON ENCHANTMENT AURA ====================
export function drawHeldWeaponAura(ctx, tipX, tipY, time, wEl, wLevel = 1, wRarity = 'common') {
  const tier = getWeaponTier(wLevel, wRarity);
  if (tier <= 1 && wLevel < 2) return;

  ctx.save();
  const pulse = 0.72 + Math.sin(time * 8) * 0.28;
  const glowR = tier === 4 ? 22 : tier === 3 ? 17 : 13;

  // Radial enchantment aura
  const g = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, glowR);
  if (tier === 4) {
    g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.45, 'rgba(251, 191, 36, 0.75)');
    g.addColorStop(0.75, `${wEl.color}66`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    g.addColorStop(0, `${wEl.glow}cc`);
    g.addColorStop(0.6, `${wEl.color}55`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.globalAlpha = pulse;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(tipX, tipY, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Tier 3+: Orbiting enchantment sparks around weapon tip
  if (tier >= 3) {
    const count = tier === 4 ? 3 : 2;
    const orbitR = tier === 4 ? 14 : 11;
    for (let i = 0; i < count; i++) {
      const a = time * (tier === 4 ? 6.5 : 4.5) + (i * Math.PI * 2) / count;
      const sx = tipX + Math.cos(a) * orbitR;
      const sy = tipY + Math.sin(a) * orbitR;
      ctx.fillStyle = tier === 4 ? '#fef08a' : wEl.glow;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }

  // Tier 4: Radiant golden 4-point star glint!
  if (tier === 4) {
    ctx.translate(tipX, tipY);
    ctx.rotate(time * 3);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 12);
    ctx.stroke();
  }
  ctx.restore();
}

// ==================== 12 HERO SIGNATURE MELEE VFX ====================
export function drawHeroMeleeAttack(ctx, s, time) {
  const pct = s.life / s.maxLife;
  const prog = 1 - pct;
  const tier = getWeaponTier(s.weaponLevel || 1, s.weaponRarity || 'common');
  const heroId = s.heroId || 'xyrho';
  const combo = s.comboStep || 0;
  const tierThick = 1 + (tier - 1) * 0.28;
  const goldTrim = tier >= 4;

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.globalAlpha = Math.min(1, pct * 1.2);

  switch (heroId) {
    // 🔥 阿龙：三段烈焰剑技（斜劈 -> 反撩 -> 240°回旋火斩）
    case 'xyrho': {
      const sweepArc = combo === 2 ? s.arc * 1.35 : s.arc;
      const dir = combo === 1 ? -1 : 1;
      const startA = s.angle - (sweepArc / 2) * dir;
      const endA = s.angle + (sweepArc / 2) * dir;
      const a1 = Math.min(startA, endA);
      const a2 = Math.max(startA, endA);
      drawLayeredArc(ctx, s.range * (0.85 + prog * 0.14), a1, a2, s.color, s.glow, 13 * tierThick * pct, goldTrim);
      if (combo === 2 || tier >= 3) {
        drawLayeredArc(ctx, s.range * 0.62, a1 - 0.15, a2 + 0.15, '#fb923c', '#fef08a', 6 * tierThick * pct, false);
      }
      break;
    }

    // 🔥 夏姆：烈焰法杖·六芒火焰星环爆震
    case 'shamoo': {
      const r = s.range * (0.45 + prog * 0.65);
      ctx.rotate(prog * 1.4);
      ctx.strokeStyle = goldTrim ? '#fde047' : s.color;
      ctx.lineWidth = 4 * tierThick * pct + 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // 6-pointed flame star inside ring
      ctx.fillStyle = `${s.color}38`;
      ctx.strokeStyle = s.glow;
      ctx.lineWidth = 2.5 * pct + 1;
      for (let t = 0; t < 2; t++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + (t * Math.PI) / 3;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    // 🔥 克里姆：双枪近身十字爆焰喷射
    case 'cream': {
      ctx.rotate(s.angle);
      const rays = tier >= 3 ? 7 : 5;
      for (let i = 0; i < rays; i++) {
        const a = ((i / (rays - 1)) - 0.5) * 1.15;
        const len = s.range * (0.75 + (i % 2) * 0.3) * (0.6 + prog * 0.5);
        ctx.strokeStyle = i % 2 === 0 ? (goldTrim ? '#fde047' : s.color) : '#fef08a';
        ctx.lineWidth = (5 - Math.abs(i - (rays - 1) / 2)) * tierThick * pct + 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      // Blazing muzzle shock arc
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * pct;
      ctx.beginPath();
      ctx.arc(16, 0, s.range * 0.55 * prog + 12, -0.65, 0.65);
      ctx.stroke();
      break;
    }

    // 💧 蓝宝：潮汐骑士·重剑斩 + 同步冰晶圣盾光幕
    case 'rayan': {
      drawLayeredArc(ctx, s.range * 0.9, s.angle - s.arc / 2, s.angle + s.arc / 2, s.color, s.glow, 14 * tierThick * pct, goldTrim);
      // Shimmering Paladin frost shield crest right in front!
      ctx.save();
      ctx.rotate(s.angle);
      const sx = 28 + prog * 12;
      ctx.fillStyle = 'rgba(125, 211, 252, 0.32)';
      ctx.strokeStyle = goldTrim ? '#fde047' : '#e0f2fe';
      ctx.lineWidth = 3 * pct + 1;
      ctx.beginPath();
      ctx.moveTo(sx + 10, 0);
      ctx.lineTo(sx - 4, -22);
      ctx.lineTo(sx - 10, 0);
      ctx.lineTo(sx - 4, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    // 💧 露西：冰霜魔导·前方冰晶六瓣雪花绽放
    case 'lucy': {
      const fx = Math.cos(s.angle) * (s.range * 0.52);
      const fy = Math.sin(s.angle) * (s.range * 0.52);
      ctx.translate(fx, fy);
      ctx.rotate(prog * 1.1);
      const petalR = s.range * 0.56 * (0.4 + prog * 0.7);
      const petals = tier >= 3 ? 8 : 6;
      for (let i = 0; i < petals; i++) {
        const a = (i * Math.PI * 2) / petals;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(186, 230, 253, 0.75)' : 'rgba(56, 189, 248, 0.65)';
        ctx.strokeStyle = goldTrim ? '#fde047' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(petalR * 0.55, -6 * tierThick);
        ctx.lineTo(petalR, 0);
        ctx.lineTo(petalR * 0.55, 6 * tierThick);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    // 💧 斯文：冥霜巨镰·超广角双层死神寒月镰芒
    case 'sven': {
      const sweep = s.arc * 1.05;
      // Dark shadow reaper outer wake
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 24 * tierThick * pct + 5;
      ctx.beginPath();
      ctx.arc(0, 0, s.range * 0.84, s.angle - sweep / 2, s.angle + sweep / 2);
      ctx.stroke();
      // Main bright ice-cyan reaper crescent
      drawLayeredArc(ctx, s.range * 0.94, s.angle - sweep / 2, s.angle + sweep / 2, s.color, '#e0f2fe', 14 * tierThick * pct, goldTrim);
      if (tier >= 2) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5 * pct;
        ctx.beginPath();
        ctx.arc(0, 0, s.range * 1.02, s.angle - sweep * 0.32, s.angle + sweep * 0.32);
        ctx.stroke();
      }
      break;
    }

    // 🌪️ 席娜：疾风游侠·翠绿旋风涡流近身回旋
    case 'shina': {
      const r = s.range * (0.5 + prog * 0.55);
      ctx.rotate(prog * 3.8);
      const ribbons = tier >= 3 ? 4 : 3;
      ctx.lineCap = 'round';
      for (let i = 0; i < ribbons; i++) {
        const baseA = (i * Math.PI * 2) / ribbons;
        ctx.strokeStyle = i === 0 && goldTrim ? '#fde047' : s.glow;
        ctx.lineWidth = 6 * tierThick * pct + 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.78 + (i % 2) * 0.2), baseA, baseA + 1.35);
        ctx.stroke();
      }
      break;
    }

    // 🌪️ 肯：岚影刺客·高速 X 交叉双刃连斩
    case 'ken': {
      const cx = Math.cos(s.angle) * (s.range * 0.58);
      const cy = Math.sin(s.angle) * (s.range * 0.58);
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);
      const span = s.range * 0.62 * (0.65 + prog * 0.45);
      const drawBladeLine = (x1, y1, x2, y2, col, w) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      };
      // Crisp X-cross slashes
      drawBladeLine(-span * 0.5, -span * 0.72, span * 0.65, span * 0.72, goldTrim ? '#fde047' : s.color, 9 * tierThick * pct + 2);
      drawBladeLine(-span * 0.5, -span * 0.72, span * 0.65, span * 0.72, '#ffffff', 3 * pct + 1);
      drawBladeLine(-span * 0.5, span * 0.72, span * 0.65, -span * 0.72, s.glow, 8 * tierThick * pct + 2);
      drawBladeLine(-span * 0.5, span * 0.72, span * 0.65, -span * 0.72, '#ffffff', 2.5 * pct + 1);
      if (combo === 2 || tier >= 3) {
        drawBladeLine(-span * 0.2, 0, span * 1.0, 0, '#fef08a', 6 * pct + 2);
      }
      break;
    }

    // 🌪️ 霍克：雷霆枪骑·三连极速穿刺枪影 + 电弧 + 音爆环
    case 'hawk': {
      ctx.rotate(s.angle);
      const len = s.range * (1.02 + prog * 0.2);
      const thrusts = tier >= 3 ? [-11, 0, 11] : [-7, 0, 7];
      for (let i = 0; i < thrusts.length; i++) {
        const ty = thrusts[i];
        const l = i === 1 ? len + 12 : len * 0.85;
        const grad = ctx.createLinearGradient(12, ty, l, ty);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.45, i === 1 && goldTrim ? '#fde047' : s.color);
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(14, ty - 4.5 * tierThick * pct);
        ctx.lineTo(l, ty);
        ctx.lineTo(14, ty + 4.5 * tierThick * pct);
        ctx.closePath();
        ctx.fill();
      }
      // Sonic boom oval air rings
      ctx.strokeStyle = s.glow;
      ctx.lineWidth = 2.5 * pct + 1;
      ctx.beginPath();
      ctx.ellipse(len * 0.45, 0, 6, 17 * tierThick * pct, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (tier >= 2) {
        ctx.beginPath();
        ctx.ellipse(len * 0.72, 0, 5, 13 * tierThick * pct, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Crackling lightning arc along spear
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2 * pct + 0.8;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(len * 0.35, -7);
      ctx.lineTo(len * 0.6, 6);
      ctx.lineTo(len * 0.9, -3);
      ctx.stroke();
      break;
    }

    // 🌪️ 凌云：经典双刀魔剑士·双刀乱舞交错飓风斩（三段 360° 双刀旋风！）
    case 'lingyun': {
      const sweep = combo === 2 ? Math.PI * 1.85 : s.arc * 1.1;
      // Outer blade crescent sweeping forward
      drawLayeredArc(
        ctx,
        s.range * (0.94 + prog * 0.08),
        s.angle - sweep / 2,
        s.angle + sweep / 2,
        s.color,
        '#a7f3d0',
        11 * tierThick * pct,
        goldTrim
      );
      // Second counter-angled inner twin blade crescent!
      drawLayeredArc(
        ctx,
        s.range * (0.68 + prog * 0.12),
        s.angle - sweep * 0.42 + 0.25,
        s.angle + sweep * 0.42 + 0.25,
        '#34d399',
        '#ffffff',
        8 * tierThick * pct,
        false
      );
      // Cross twin-blade flash spark at front apex
      const fx = Math.cos(s.angle) * s.range * 0.82;
      const fy = Math.sin(s.angle) * s.range * 0.82;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(s.angle);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3 * pct + 1;
      ctx.beginPath();
      ctx.moveTo(-12, -14);
      ctx.lineTo(14, 14);
      ctx.moveTo(-12, 14);
      ctx.lineTo(14, -14);
      ctx.stroke();
      ctx.restore();
      break;
    }

    // 🪨 罗兰：磐石重卫·裂地重锤/巨斧重砸 + 地面放射碎石裂纹
    case 'roland': {
      drawLayeredArc(ctx, s.range * 0.88, s.angle - s.arc / 2, s.angle + s.arc / 2, s.color, '#fef08a', 19 * tierThick * pct, goldTrim);
      // Ground smash shockpoint & radiating earth fissure cracks!
      const sx = Math.cos(s.angle) * (s.range * 0.78);
      const sy = Math.sin(s.angle) * (s.range * 0.78);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5 * pct + 1;
      const cracks = tier >= 3 ? 7 : 5;
      for (let i = 0; i < cracks; i++) {
        const a = (i * Math.PI * 2) / cracks + 0.2;
        const clen = (24 + tier * 6) * (0.4 + prog * 0.7);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * clen * 0.55, Math.sin(a) * clen * 0.55 + 4);
        ctx.lineTo(Math.cos(a) * clen, Math.sin(a) * clen);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    // 🪨 小芊：幽土影魅·暗紫猩红三道血月魅影爪痕
    case 'hazel': {
      ctx.lineCap = 'round';
      const offsets = [-8, 0, 8];
      const colors = ['#7c3aed', '#f43f5e', goldTrim ? '#fde047' : '#c084fc'];
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = (i === 1 ? 10 : 6) * tierThick * pct + 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, s.range * 0.85 + offsets[i], s.angle - s.arc / 2, s.angle + s.arc / 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffe4e6';
      ctx.lineWidth = 2.5 * pct;
      ctx.beginPath();
      ctx.arc(0, 0, s.range * 0.88, s.angle - s.arc * 0.35, s.angle + s.arc * 0.35);
      ctx.stroke();
      break;
    }

    // 🪨 杀手十三：全能影忍·传奇居合瞬闪四象虹光拔刀斩！
    case 'avatar': {
      // Ultra-crisp prismatic iaijutsu draw-slash!
      const rainbowCol = ['#ff5733', '#29b6f6', '#2ee59d', '#fbbf24'][combo % 4];
      drawLayeredArc(ctx, s.range * 0.94, s.angle - s.arc / 2, s.angle + s.arc / 2, rainbowCol, '#fef08a', 11 * tierThick * pct, true);
      // Blinding horizontal anime draw-flash beam!
      ctx.save();
      ctx.rotate(s.angle);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * tierThick * pct + 1;
      ctx.beginPath();
      ctx.moveTo(10, -s.range * 0.65);
      ctx.lineTo(s.range * 0.98, s.range * 0.55);
      ctx.stroke();
      // Star glint at blade focal point
      const gx = s.range * 0.72;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(gx, -14 * pct);
      ctx.lineTo(gx + 4, 0);
      ctx.lineTo(gx, 14 * pct);
      ctx.lineTo(gx - 4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    default:
      drawLayeredArc(ctx, s.range * 0.88, s.angle - s.arc / 2, s.angle + s.arc / 2, s.color, s.glow, 12 * tierThick * pct, goldTrim);
      break;
  }

  // Tier 4 Grandmaster Bonus Starburst at weapon apex!
  if (tier >= 4) {
    const ax = Math.cos(s.angle) * s.range * 0.86;
    const ay = Math.sin(s.angle) * s.range * 0.86;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(time * 8);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5 * pct;
    const sr = 18 * pct + 6;
    ctx.beginPath();
    ctx.moveTo(-sr, 0);
    ctx.lineTo(sr, 0);
    ctx.moveTo(0, -sr);
    ctx.lineTo(0, sr);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawLayeredArc(ctx, radius, a1, a2, primaryColor, glowColor, baseWidth, goldOuter) {
  ctx.lineCap = 'round';
  if (goldOuter) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = baseWidth + 8;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3, a1, a2);
    ctx.stroke();
  }
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = baseWidth + 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, a1, a2);
  ctx.stroke();

  ctx.strokeStyle = glowColor;
  ctx.lineWidth = Math.max(2, baseWidth * 0.55);
  ctx.beginPath();
  ctx.arc(0, 0, radius + 2, a1 + 0.08, a2 - 0.08);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, baseWidth * 0.24);
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, a1 + 0.16, a2 - 0.16);
  ctx.stroke();
}

// ==================== 12 HERO SIGNATURE PROJECTILES + WEAPON TIER EVOLUTION ====================
export function drawHeroProjectile(ctx, p, time) {
  const el = ELEMENTS[p.element] || ELEMENTS.fire;
  const wEl = ELEMENTS[p.weaponElement || p.element] || el;
  const tier = getWeaponTier(p.weaponLevel || 1, p.weaponRarity || 'common');
  const scale = 1 + (tier - 1) * 0.14;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(scale, scale);

  // Tier 2+: Luminous wake trail behind projectile
  if (tier >= 2 && p.kind !== 'mob_orb') {
    const tailLen = 18 + tier * 9;
    const tg = ctx.createLinearGradient(-tailLen, 0, 6, 0);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(1, tier >= 4 ? 'rgba(253, 224, 71, 0.72)' : `${wEl.glow}99`);
    ctx.strokeStyle = tg;
    ctx.lineWidth = 5 + tier * 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-tailLen, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
  }

  switch (p.kind) {
    // 🔥 阿龙：炽焰月牙剑气波
    case 'flame_wave': {
      ctx.lineCap = 'round';
      ctx.strokeStyle = tier >= 4 ? '#fbbf24' : '#ff5733';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(-6, 0, 15, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-4, 0, 15, -0.85, 0.85);
      ctx.stroke();
      break;
    }

    // 🔥 夏姆：赤炎魔火彗星球
    case 'fire_comet': {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, '#fde047');
      grad.addColorStop(0.75, '#ff5733');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(time * 12);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -6, 12, 12);
      break;
    }

    // 🔥 克里姆：高能赤焰曳光双弹
    case 'bullet': {
      ctx.strokeStyle = tier >= 4 ? '#fbbf24' : el.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(11, 0);
      ctx.stroke();
      break;
    }

    // 💧 蓝宝：潮汐水刃波
    case 'tide_wave': {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(-4, 0, 16, -0.9, 0.9);
      ctx.stroke();
      break;
    }

    // 💧 露西：冰晶棱柱长枪
    case 'ice_prism': {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(0, -7);
      ctx.lineTo(-14, 0);
      ctx.lineTo(0, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(0, -4);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = tier >= 4 ? '#fde047' : '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }

    // 💧 斯文：回旋死神霜轮
    case 'scythe_wheel': {
      ctx.rotate(time * 22);
      for (let i = 0; i < 2; i++) {
        ctx.rotate(Math.PI);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0.1, 2.2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0.25, 1.8);
        ctx.stroke();
      }
      ctx.fillStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    // 🌪️ 席娜：翠绿疾风破空箭
    case 'arrow': {
      ctx.strokeStyle = `${el.glow}99`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(13, 0);
      ctx.stroke();
      ctx.fillStyle = tier >= 4 ? '#fde047' : el.color;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(7, -5.5);
      ctx.lineTo(7, 5.5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    // 🌪️ 肯：疾风真空波刃
    case 'wind_crescent': {
      ctx.strokeStyle = '#2ee59d';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-5, 0, 14, -1.0, 1.0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-3, 0, 14, -0.75, 0.75);
      ctx.stroke();
      break;
    }

    // 🌪️ 凌云：经典穿墙双月风刃剑气波！
    case 'dual_wind_wave': {
      ctx.lineCap = 'round';
      // Trailing ghost blade crescent (signaling wall-piercing spectral wind!)
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(-12, 0, 16, -1.05, 1.05);
      ctx.stroke();
      // Leading twin emerald-gold crescent
      ctx.strokeStyle = tier >= 4 ? '#fbbf24' : '#2ee59d';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(-3, 0, 15, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-1, 0, 15, -0.85, 0.85);
      ctx.stroke();
      // Subtle X-slash core
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.lineTo(8, 6);
      ctx.moveTo(-8, 6);
      ctx.lineTo(8, -6);
      ctx.stroke();
      break;
    }

    // 🌪️ 霍克：疾风雷电投枪
    case 'thunder_lance': {
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-10, -5.5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-4, 4);
      ctx.lineTo(6, -3);
      ctx.lineTo(18, 0);
      ctx.stroke();
      break;
    }

    // 🪨 罗兰：旋转震地巨斧/巨岩
    case 'boulder_axe': {
      ctx.rotate(time * 18);
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = tier >= 4 ? '#fde047' : '#e6b44c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-3, -11, 6, 22);
      break;
    }

    // 🪨 小芊：暗紫猩红吸血蝙蝠波
    case 'shadow_bat': {
      const flap = Math.sin(time * 28) * 5;
      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-4, -13 + flap);
      ctx.lineTo(-9, -4);
      ctx.lineTo(-9, 4);
      ctx.lineTo(-4, 13 - flap);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(3, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    // 🪨 杀手十三：金纹四叶风魔手里剑
    case 'shuriken': {
      ctx.rotate(time * 26);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = tier >= 3 ? '#fbbf24' : wEl.color;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(4.5, -3.5);
        ctx.lineTo(0, 0);
        ctx.lineTo(-4.5, -3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'gale': {
      ctx.strokeStyle = el.glow;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-4, 0, 15, -1.05, 1.05);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-2, 0, 15, -0.8, 0.8);
      ctx.stroke();
      break;
    }

    case 'pet_bolt': {
      ctx.fillStyle = el.glow;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      const r = p.radius || 9;
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.6);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, el.glow);
      grad.addColorStop(0.75, el.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // Tier 3+: Orbiting energy ring / Tier 4 golden star halo on player projectiles!
  if (tier >= 3 && p.kind !== 'mob_orb' && p.kind !== 'pet_bolt') {
    ctx.strokeStyle = tier === 4 ? '#fde047' : wEl.glow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7, time * 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
