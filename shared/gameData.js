// Shared game data and stat calculations for Rainbow Project (彩虹冒险复刻版)
// Used by both Node.js server and browser ES modules.

export const ARENA_WIDTH = 1800;
export const ARENA_HEIGHT = 1200;
export const PLAYER_RADIUS = 20;

export const ELEMENTS = {
  fire: {
    id: 'fire',
    name: '火',
    label: '火元素',
    color: '#ff5733',
    glow: '#ff9466',
    dark: '#7a1f0e',
    strongAgainst: 'wind',
    weakAgainst: 'water',
    icon: '🔥',
  },
  water: {
    id: 'water',
    name: '水',
    label: '水元素',
    color: '#29b6f6',
    glow: '#81d4fa',
    dark: '#0c4a6e',
    strongAgainst: 'fire',
    weakAgainst: 'earth',
    icon: '💧',
  },
  wind: {
    id: 'wind',
    name: '风',
    label: '风元素',
    color: '#2ee59d',
    glow: '#8bf5cb',
    dark: '#0f5c3e',
    strongAgainst: 'earth',
    weakAgainst: 'fire',
    icon: '🌪️',
  },
  earth: {
    id: 'earth',
    name: '土',
    label: '土元素',
    color: '#e6b44c',
    glow: '#f6d98c',
    dark: '#6b4c12',
    strongAgainst: 'water',
    weakAgainst: 'wind',
    icon: '🪨',
  },
};

export const ELEMENT_LIST = ['fire', 'water', 'wind', 'earth'];

export function getElementMultiplier(attackerEl, defenderEl) {
  if (!attackerEl || !defenderEl || !ELEMENTS[attackerEl] || !ELEMENTS[defenderEl]) {
    return { mult: 1.0, relation: 'neutral' };
  }
  if (ELEMENTS[attackerEl].strongAgainst === defenderEl) {
    return { mult: 1.25, relation: 'strong' };
  }
  if (ELEMENTS[attackerEl].weakAgainst === defenderEl) {
    return { mult: 0.85, relation: 'weak' };
  }
  return { mult: 1.0, relation: 'neutral' };
}

export const HEROES = {
  // ==================== FIRE ====================
  xyrho: {
    id: 'xyrho',
    name: '阿龙',
    enName: 'Xyrho',
    title: '炎刃剑士',
    element: 'fire',
    role: '均衡近战',
    desc: '经典火属性剑士，攻防均衡、挥剑迅捷，远攻火球稳定。',
    weaponStyle: 'sword',
    hairColor: '#c0392b',
    outfitColor: '#e74c3c',
    accentColor: '#f39c12',
    skinColor: '#fde6d2',
    stats: {
      hp: 340,
      mp: 120,
      bp: 110,
      speed: 230,
      sprintMult: 1.54,
      meleeAtk: 34,
      rangedAtk: 24,
      defense: 12,
      guardMitigation: 0.72,
      meleeRange: 64,
      meleeArc: 1.85,
      meleeCooldown: 0.34,
      rangedCooldown: 0.56,
      rangedSpeed: 540,
      rangedRange: 440,
      mpRegen: 15,
      bpRegen: 22,
      hpRegen: 2.0,
    },
    trait: { id: 'burn', label: '炽热斩：近战命中附带灼烧' },
  },
  shamoo: {
    id: 'shamoo',
    name: '夏姆',
    enName: 'Shamoo',
    title: '烈焰术士',
    element: 'fire',
    role: '高魔爆发',
    desc: '高移速高魔力恢复，远程炎弹爆发惊人，擅长风筝压制。',
    weaponStyle: 'staff',
    hairColor: '#ff7043',
    outfitColor: '#d84315',
    accentColor: '#ffd54f',
    skinColor: '#fde6d2',
    stats: {
      hp: 290,
      mp: 160,
      bp: 115,
      speed: 245,
      sprintMult: 1.56,
      meleeAtk: 24,
      rangedAtk: 34,
      defense: 8,
      guardMitigation: 0.68,
      meleeRange: 54,
      meleeArc: 1.65,
      meleeCooldown: 0.42,
      rangedCooldown: 0.46,
      rangedSpeed: 600,
      rangedRange: 520,
      mpRegen: 22,
      bpRegen: 23,
      hpRegen: 1.8,
    },
    trait: { id: 'magic_amp', label: '魔力涌动：魔法必杀伤害 +15%' },
  },
  cream: {
    id: 'cream',
    name: '克里姆',
    enName: 'Cream',
    title: '赤焰双枪',
    element: 'fire',
    role: '双发枪手',
    desc: '佩戴护目镜的炎系枪手，远程齐射双发炎弹，机动爆发兼备！',
    weaponStyle: 'dual_gun',
    hairColor: '#fbbf24',
    outfitColor: '#be123c',
    accentColor: '#fb923c',
    skinColor: '#fde6d2',
    stats: {
      hp: 305,
      mp: 140,
      bp: 130,
      speed: 252,
      sprintMult: 1.58,
      meleeAtk: 25,
      rangedAtk: 21, // Fires 2 bullets!
      defense: 9,
      guardMitigation: 0.70,
      meleeRange: 56,
      meleeArc: 1.7,
      meleeCooldown: 0.36,
      rangedCooldown: 0.46,
      rangedSpeed: 680,
      rangedRange: 500,
      mpRegen: 19,
      bpRegen: 26,
      hpRegen: 1.9,
    },
    trait: { id: 'twin_shot', label: '双枪连发：远程同时射出 2 发炎弹' },
  },

  // ==================== WATER ====================
  rayan: {
    id: 'rayan',
    name: '蓝宝',
    enName: 'Rayan',
    title: '潮汐骑士',
    element: 'water',
    role: '防反控场',
    desc: '水属性近战骑士，格挡减伤极高，冰刃斩击附带减速效果。',
    weaponStyle: 'sword',
    hairColor: '#2980b9',
    outfitColor: '#1e88e5',
    accentColor: '#b3e5fc',
    skinColor: '#fde6d2',
    stats: {
      hp: 365,
      mp: 125,
      bp: 105,
      speed: 222,
      sprintMult: 1.50,
      meleeAtk: 32,
      rangedAtk: 24,
      defense: 16,
      guardMitigation: 0.80,
      meleeRange: 66,
      meleeArc: 1.95,
      meleeCooldown: 0.36,
      rangedCooldown: 0.54,
      rangedSpeed: 530,
      rangedRange: 440,
      mpRegen: 16,
      bpRegen: 21,
      hpRegen: 2.6,
    },
    trait: { id: 'frost_slow', label: '寒冰刃：攻击减速敌人 25%' },
  },
  lucy: {
    id: 'lucy',
    name: '露西',
    enName: 'Lucy',
    title: '冰霜魔导',
    element: 'water',
    role: '远程控场',
    desc: '优雅的水系魔导师，超远射程冰晶弹与高效回血续航。',
    weaponStyle: 'staff',
    hairColor: '#7dd3fc',
    outfitColor: '#0288d1',
    accentColor: '#e0f2fe',
    skinColor: '#fff0e5',
    stats: {
      hp: 300,
      mp: 165,
      bp: 110,
      speed: 235,
      sprintMult: 1.52,
      meleeAtk: 22,
      rangedAtk: 31,
      defense: 10,
      guardMitigation: 0.72,
      meleeRange: 55,
      meleeArc: 1.65,
      meleeCooldown: 0.44,
      rangedCooldown: 0.44,
      rangedSpeed: 620,
      rangedRange: 540,
      mpRegen: 21,
      bpRegen: 22,
      hpRegen: 3.4,
    },
    trait: { id: 'frost_slow', label: '凛冬之息：冰弹附带减速与高回复' },
  },
  sven: {
    id: 'sven',
    name: '斯文',
    enName: 'Sven',
    title: '冥霜巨镰',
    element: 'water',
    role: '大范围收割',
    desc: '挥舞巨型寒冰死神镰刀的水系战士，超大扇形收割并冰冻减速！',
    weaponStyle: 'scythe',
    hairColor: '#cbd5e1',
    outfitColor: '#1d4ed8',
    accentColor: '#38bdf8',
    skinColor: '#f1e4dc',
    stats: {
      hp: 350,
      mp: 135,
      bp: 115,
      speed: 232,
      sprintMult: 1.54,
      meleeAtk: 38,
      rangedAtk: 25,
      defense: 13,
      guardMitigation: 0.74,
      meleeRange: 82,
      meleeArc: 2.35,
      meleeCooldown: 0.42,
      rangedCooldown: 0.56,
      rangedSpeed: 560,
      rangedRange: 450,
      mpRegen: 17,
      bpRegen: 23,
      hpRegen: 2.4,
    },
    trait: { id: 'frost_slow', label: '死神霜弧：超广角巨镰斩击并减速' },
  },

  // ==================== WIND ====================
  shina: {
    id: 'shina',
    name: '席娜',
    enName: 'Shina',
    title: '疾风游侠',
    element: 'wind',
    role: '极速射手',
    desc: '风属性神射手，全角色最快射速与顶尖移速，风筝流王者。',
    weaponStyle: 'bow',
    hairColor: '#2ecc71',
    outfitColor: '#16a085',
    accentColor: '#d1fae5',
    skinColor: '#fde6d2',
    stats: {
      hp: 295,
      mp: 135,
      bp: 140,
      speed: 262,
      sprintMult: 1.62,
      meleeAtk: 24,
      rangedAtk: 30,
      defense: 9,
      guardMitigation: 0.70,
      meleeRange: 54,
      meleeArc: 1.6,
      meleeCooldown: 0.36,
      rangedCooldown: 0.35,
      rangedSpeed: 720,
      rangedRange: 560,
      mpRegen: 18,
      bpRegen: 28,
      hpRegen: 2.0,
    },
    trait: { id: 'agile', label: '追风步：超高 BP 与极速箭矢' },
  },
  ken: {
    id: 'ken',
    name: '肯',
    enName: 'Ken',
    title: '岚影刺客',
    element: 'wind',
    role: '高速突袭',
    desc: '闪电般近战连击频率，高冲刺机动性，贴身压迫感极强。',
    weaponStyle: 'sword',
    hairColor: '#a3e635',
    outfitColor: '#059669',
    accentColor: '#fef08a',
    skinColor: '#fde6d2',
    stats: {
      hp: 315,
      mp: 130,
      bp: 145,
      speed: 258,
      sprintMult: 1.64,
      meleeAtk: 30,
      rangedAtk: 23,
      defense: 10,
      guardMitigation: 0.72,
      meleeRange: 60,
      meleeArc: 1.85,
      meleeCooldown: 0.27,
      rangedCooldown: 0.48,
      rangedSpeed: 640,
      rangedRange: 440,
      mpRegen: 17,
      bpRegen: 29,
      hpRegen: 2.0,
    },
    trait: { id: 'flurry', label: '疾影连斩：极快近战攻速' },
  },
  hawk: {
    id: 'hawk',
    name: '霍克',
    enName: 'Hawk',
    title: '雷霆枪骑',
    element: 'wind',
    role: '长枪突刺',
    desc: '手持风雷长枪的高速枪骑兵，超远直线刺击且冲刺时伤害大幅提升！',
    weaponStyle: 'spear',
    hairColor: '#fde047',
    outfitColor: '#0f766e',
    accentColor: '#5eead4',
    skinColor: '#f5d7bf',
    stats: {
      hp: 335,
      mp: 125,
      bp: 140,
      speed: 250,
      sprintMult: 1.65,
      meleeAtk: 36,
      rangedAtk: 26,
      defense: 12,
      guardMitigation: 0.74,
      meleeRange: 92,
      meleeArc: 1.05,
      meleeCooldown: 0.35,
      rangedCooldown: 0.50,
      rangedSpeed: 700,
      rangedRange: 490,
      mpRegen: 16,
      bpRegen: 28,
      hpRegen: 2.2,
    },
    trait: { id: 'charge_strike', label: '疾风破阵：冲刺状态下近战伤害 +25%' },
  },
  lingyun: {
    id: 'lingyun',
    name: '凌云',
    enName: 'Lingyun',
    title: '双刀魔剑士',
    element: 'wind',
    role: '穿墙双刀',
    desc: '经典高人气风系双刀魔剑士！双刀乱舞攻速极快，招牌远程风刃剑气可穿透墙壁与障碍物！',
    weaponStyle: 'dual_blade',
    hairColor: '#34d399',
    outfitColor: '#047857',
    accentColor: '#fef08a',
    skinColor: '#fde6d2',
    stats: {
      hp: 325,
      mp: 140,
      bp: 145,
      speed: 256,
      sprintMult: 1.63,
      meleeAtk: 35,
      rangedAtk: 27,
      defense: 11,
      guardMitigation: 0.74,
      meleeRange: 66,
      meleeArc: 2.05,
      meleeCooldown: 0.27,
      rangedCooldown: 0.46,
      rangedSpeed: 620,
      rangedRange: 420,
      mpRegen: 18,
      bpRegen: 28,
      hpRegen: 2.2,
    },
    trait: { id: 'wall_pierce', label: '凌风穿壁：双刀极速乱舞，远程剑气可穿透障碍物' },
  },

  // ==================== EARTH ====================
  roland: {
    id: 'roland',
    name: '罗兰',
    enName: 'Roland',
    title: '磐石重卫',
    element: 'earth',
    role: '重装坦克',
    desc: '超高血量与超长近战挥击距离，重锤击退效果极强。',
    weaponStyle: 'axe',
    hairColor: '#d97706',
    outfitColor: '#b45309',
    accentColor: '#fde68a',
    skinColor: '#f5d7bf',
    stats: {
      hp: 410,
      mp: 115,
      bp: 100,
      speed: 208,
      sprintMult: 1.48,
      meleeAtk: 40,
      rangedAtk: 24,
      defense: 19,
      guardMitigation: 0.82,
      meleeRange: 76,
      meleeArc: 2.15,
      meleeCooldown: 0.44,
      rangedCooldown: 0.62,
      rangedSpeed: 480,
      rangedRange: 410,
      mpRegen: 15,
      bpRegen: 20,
      hpRegen: 2.8,
    },
    trait: { id: 'heavy_knockback', label: '震山重击：超大挥击范围与强击退' },
  },
  hazel: {
    id: 'hazel',
    name: '小芊',
    enName: 'Hazel',
    title: '幽土影魅',
    element: 'earth',
    role: '吸血续航',
    desc: '人气土属性角色，普通近远程攻击均能吸取敌人生命与魔力！',
    weaponStyle: 'axe',
    hairColor: '#a855f7',
    outfitColor: '#6d28d9',
    accentColor: '#f59e0b',
    skinColor: '#f5e6f7',
    stats: {
      hp: 340,
      mp: 135,
      bp: 118,
      speed: 234,
      sprintMult: 1.54,
      meleeAtk: 31,
      rangedAtk: 26,
      defense: 13,
      guardMitigation: 0.74,
      meleeRange: 64,
      meleeArc: 1.9,
      meleeCooldown: 0.35,
      rangedCooldown: 0.50,
      rangedSpeed: 560,
      rangedRange: 470,
      mpRegen: 17,
      bpRegen: 23,
      hpRegen: 2.2,
    },
    trait: { id: 'lifesteal', label: '噬魂吸取：命中回复 20% 伤害的 HP 与少量 MP' },
  },
  avatar: {
    id: 'avatar',
    name: '杀手十三',
    enName: 'Avatar',
    title: '全能影忍',
    element: 'earth',
    role: '全元素共鸣',
    desc: '致敬 SP 传奇第 13 号角色！装备任意元素卡牌都能触发全额共鸣加成！',
    weaponStyle: 'katana',
    hairColor: '#e2e8f0',
    outfitColor: '#334155',
    accentColor: '#facc15',
    skinColor: '#fde6d2',
    stats: {
      hp: 335,
      mp: 145,
      bp: 135,
      speed: 250,
      sprintMult: 1.60,
      meleeAtk: 33,
      rangedAtk: 28,
      defense: 13,
      guardMitigation: 0.76,
      meleeRange: 68,
      meleeArc: 2.0,
      meleeCooldown: 0.31,
      rangedCooldown: 0.44,
      rangedSpeed: 650,
      rangedRange: 490,
      mpRegen: 19,
      bpRegen: 26,
      hpRegen: 2.4,
    },
    trait: { id: 'omni_resonance', label: '四象归一：装备任意元素卡牌均触发 +15% 共鸣' },
  },
};

export const HERO_LIST = Object.values(HEROES);

// Card Templates: Weapon, Armor, Magic, Pet
export const CARD_RARITIES = {
  common: { id: 'common', name: '白卡', color: '#cbd5e1', mult: 1.0 },
  rare: { id: 'rare', name: '银卡', color: '#60a5fa', mult: 1.18 },
  epic: { id: 'epic', name: '金卡', color: '#fbbf24', mult: 1.38 },
};

export const CARD_TEMPLATES = {};

const WEAPON_SUBTYPES = [
  {
    subType: 'sword',
    label: '剑',
    icon: '⚔️',
    names: { fire: '烈焰长剑', water: '寒冰圣剑', wind: '疾风细剑', earth: '磐石巨剑' },
    desc: '大幅提升近战攻速与近战攻击力',
    bonuses: { meleeAtkPct: 0.14, meleeSpeedPct: 0.12 },
  },
  {
    subType: 'axe',
    label: '斧',
    icon: '🪓',
    names: { fire: '炎魔战斧', water: '冰魄重斧', wind: '飓风裂斧', earth: '震地巨斧' },
    desc: '极大强化近战破坏力与击退效果',
    bonuses: { meleeAtkPct: 0.24, knockbackPct: 0.25 },
  },
  {
    subType: 'bow',
    label: '弓',
    icon: '🏹',
    names: { fire: '炎羽长弓', water: '冰晶猎弓', wind: '追风神弓', earth: '岩刺重弓' },
    desc: '提升远程射击频率、弹速与攻击力',
    bonuses: { rangedAtkPct: 0.14, rangedSpeedPct: 0.14 },
  },
  {
    subType: 'staff',
    label: '法杖',
    icon: '🪄',
    names: { fire: '炽炎魔杖', water: '潮汐法杖', wind: '岚风秘杖', earth: '厚土权杖' },
    desc: '极大强化远程伤害与 MP 上限',
    bonuses: { rangedAtkPct: 0.23, mpFlat: 25 },
  },
];

const ARMOR_SUBTYPES = [
  {
    subType: 'armor',
    label: '盔甲',
    icon: '🛡️',
    names: { fire: '炎龙战甲', water: '深海冰甲', wind: '苍穹轻甲', earth: '泰坦重甲' },
    desc: '大幅提升生命上限与物理魔法减伤',
    bonuses: { hpFlat: 55, defenseFlat: 6 },
  },
  {
    subType: 'shield',
    label: '盾牌',
    icon: '🔰',
    names: { fire: '炽焰壁垒', water: '玄冰圣盾', wind: '灵风圆盾', earth: '大地之盾' },
    desc: '强化格挡减伤率，完美格挡反伤更高',
    bonuses: { guardBonus: 0.10, hpFlat: 30, defenseFlat: 4 },
  },
  {
    subType: 'boots',
    label: '战靴',
    icon: '👢',
    names: { fire: '火行战靴', water: '踏浪长靴', wind: '御风疾靴', earth: '稳步铁靴' },
    desc: '显著提升移动速度与 BP 精力上限',
    bonuses: { speedPct: 0.12, bpFlat: 30 },
  },
  {
    subType: 'pendant',
    label: '垂链',
    icon: '📿',
    names: { fire: '火焰灵坠', water: '碧水垂链', wind: '清风吊坠', earth: '琥珀魔坠' },
    desc: '大幅加速 HP 与 MP 自然回复速度',
    bonuses: { mpRegenPct: 0.28, hpRegenFlat: 3.2 },
  },
];

const MAGIC_SUBTYPES = [
  {
    element: 'fire',
    id: 'magic_fire',
    name: '炎爆流星炮',
    icon: '☄️',
    mpCost: 48,
    cooldown: 5.0,
    basePower: 76,
    desc: '咏唱后发射高速穿透炎爆巨球，命中产生范围烈焰爆炸并灼烧敌人。',
  },
  {
    element: 'water',
    id: 'magic_water',
    name: '寒冰风暴域',
    icon: '❄️',
    mpCost: 46,
    cooldown: 5.5,
    basePower: 64,
    desc: '以自身为中心爆发大范围寒冰冲击波，冻结减速周围敌人并回复自身生命。',
  },
  {
    element: 'wind',
    id: 'magic_wind',
    name: '飓风五连斩',
    icon: '🌪️',
    mpCost: 44,
    cooldown: 4.8,
    basePower: 34,
    desc: '向前方扇形齐射 5 道高速穿透风刃，风筝与贴脸爆发皆极为致命。',
  },
  {
    element: 'earth',
    id: 'magic_earth',
    name: '大地裂隙震',
    icon: '🌋',
    mpCost: 50,
    cooldown: 5.8,
    basePower: 82,
    desc: '重砸地面引发强力范围地震与碎石冲击，附带高击退与短暂护盾减伤。',
  },
];

// 8 Classic SP-inspired Pet Cards! Each floats beside the hero and triggers active support skills in combat.
const PET_SUBTYPES = [
  {
    id: 'pet_drake_fire',
    element: 'fire',
    sprite: 'drake',
    name: '烈焰小火龙',
    icon: '🐲',
    desc: '伴随飞行并提升全攻击；每 3.6 秒自动向附近敌人喷射炽热火球！',
    bonuses: { meleeAtkPct: 0.06, rangedAtkPct: 0.06 },
    petSkill: { kind: 'attack', interval: 3.6, power: 20, range: 380, speed: 520, effect: 'burn' },
  },
  {
    id: 'pet_lion_fire',
    element: 'fire',
    sprite: 'lion',
    name: '熔岩幼狮',
    icon: '🦁',
    desc: '强化近战威力与生命上限；每 4.0 秒发出烈焰冲击波灼伤近身敌人！',
    bonuses: { meleeAtkPct: 0.10, hpFlat: 24 },
    petSkill: { kind: 'nova', interval: 4.0, power: 24, range: 155, effect: 'burn' },
  },
  {
    id: 'pet_bubble_water',
    element: 'water',
    sprite: 'bubble',
    name: '水灵泡泡鱼',
    icon: '🫧',
    desc: '提升魔力回复；每 4.4 秒为主人吹出治愈水泡，回复 HP 与 MP！',
    bonuses: { mpRegenPct: 0.15, hpRegenFlat: 1.5 },
    petSkill: { kind: 'heal', interval: 4.4, power: 26, mpRestore: 14 },
  },
  {
    id: 'pet_pengu_water',
    element: 'water',
    sprite: 'pengu',
    name: '冰晶企鹅',
    icon: '🐧',
    desc: '增强护甲与格挡；每 3.8 秒发射寒冰飞弹减速目标！',
    bonuses: { defenseFlat: 4, guardBonus: 0.04 },
    petSkill: { kind: 'attack', interval: 3.8, power: 18, range: 400, speed: 540, effect: 'slow' },
  },
  {
    id: 'pet_bird_wind',
    element: 'wind',
    sprite: 'bird',
    name: '疾风精灵鸟',
    icon: '🐦',
    desc: '提升移速与精力上限；每 3.3 秒发射穿透风羽追击敌人！',
    bonuses: { speedPct: 0.07, bpFlat: 22 },
    petSkill: { kind: 'attack', interval: 3.3, power: 17, range: 430, speed: 650, effect: 'pierce' },
  },
  {
    id: 'pet_fox_wind',
    element: 'wind',
    sprite: 'fox',
    name: '雷羽飞狐',
    icon: '🦊',
    desc: '提升远程射速与移速；每 4.0 秒齐射 2 道雷风矢压制对手！',
    bonuses: { rangedSpeedPct: 0.09, speedPct: 0.05 },
    petSkill: { kind: 'twin_attack', interval: 4.0, power: 14, range: 420, speed: 640 },
  },
  {
    id: 'pet_golem_earth',
    element: 'earth',
    sprite: 'golem',
    name: '岩石小石像',
    icon: '🗿',
    desc: '大幅提升生命与防御；每 5.5 秒为主人套上 2.2 秒大地护盾（减伤 35%）！',
    bonuses: { hpFlat: 45, defenseFlat: 5 },
    petSkill: { kind: 'shield', interval: 5.5, duration: 2.2 },
  },
  {
    id: 'pet_bat_earth',
    element: 'earth',
    sprite: 'bat',
    name: '幽影吸血蝠',
    icon: '🦇',
    desc: '提升攻击与回复；每 3.7 秒发射噬魂波攻击敌人并为主人吸血回血！',
    bonuses: { meleeAtkPct: 0.05, rangedAtkPct: 0.05, hpRegenFlat: 1.2 },
    petSkill: { kind: 'drain', interval: 3.7, power: 18, range: 370, speed: 530 },
  },
];

for (const el of ELEMENT_LIST) {
  for (const w of WEAPON_SUBTYPES) {
    const id = `weapon_${w.subType}_${el}`;
    CARD_TEMPLATES[id] = {
      id,
      slot: 'weapon',
      subType: w.subType,
      subLabel: w.label,
      element: el,
      name: w.names[el],
      icon: w.icon,
      desc: w.desc,
      bonuses: w.bonuses,
    };
  }
  for (const a of ARMOR_SUBTYPES) {
    const id = `armor_${a.subType}_${el}`;
    CARD_TEMPLATES[id] = {
      id,
      slot: 'armor',
      subType: a.subType,
      subLabel: a.label,
      element: el,
      name: a.names[el],
      icon: a.icon,
      desc: a.desc,
      bonuses: a.bonuses,
    };
  }
}

for (const m of MAGIC_SUBTYPES) {
  CARD_TEMPLATES[m.id] = {
    id: m.id,
    slot: 'magic',
    subType: 'magic',
    subLabel: '魔法',
    element: m.element,
    name: m.name,
    icon: m.icon,
    desc: m.desc,
    mpCost: m.mpCost,
    cooldown: m.cooldown,
    basePower: m.basePower,
    bonuses: {},
  };
}

for (const pt of PET_SUBTYPES) {
  CARD_TEMPLATES[pt.id] = {
    id: pt.id,
    slot: 'pet',
    subType: pt.sprite,
    subLabel: '宠物',
    element: pt.element,
    sprite: pt.sprite,
    name: pt.name,
    icon: pt.icon,
    desc: pt.desc,
    bonuses: pt.bonuses,
    petSkill: pt.petSkill,
  };
}

export const CARD_TEMPLATE_LIST = Object.values(CARD_TEMPLATES);

export const UPGRADE_TABLE = [
  null,
  { targetLevel: 2, codeCost: 120, stoneCost: 2, successRate: 1.00 },
  { targetLevel: 3, codeCost: 200, stoneCost: 3, successRate: 0.90 },
  { targetLevel: 4, codeCost: 320, stoneCost: 5, successRate: 0.80 },
  { targetLevel: 5, codeCost: 480, stoneCost: 7, successRate: 0.70 },
  { targetLevel: 6, codeCost: 700, stoneCost: 10, successRate: 0.60 },
  { targetLevel: 7, codeCost: 980, stoneCost: 13, successRate: 0.50 },
  { targetLevel: 8, codeCost: 1350, stoneCost: 17, successRate: 0.42 },
  { targetLevel: 9, codeCost: 1850, stoneCost: 22, successRate: 0.35 },
];

export function isCardResonant(cardTemplate, hero) {
  if (!cardTemplate || !hero) return false;
  if (hero.trait?.id === 'omni_resonance') return true;
  return cardTemplate.element === hero.element;
}

export function getCardScale(cardInstance, hero) {
  if (!cardInstance) return 1;
  const tpl = CARD_TEMPLATES[cardInstance.templateId];
  const rarity = CARD_RARITIES[cardInstance.rarity || 'common'] || CARD_RARITIES.common;
  const lvl = Math.max(1, Math.min(9, cardInstance.level || 1));
  const levelMult = 1 + (lvl - 1) * 0.14;
  const resonanceMult = isCardResonant(tpl, hero) ? 1.15 : 1.0;
  return rarity.mult * levelMult * resonanceMult;
}

export function computePlayerStats(heroId, equippedCards = {}) {
  const hero = HEROES[heroId] || HEROES.xyrho;
  const s = { ...hero.stats };
  s.knockbackMult = hero.trait?.id === 'heavy_knockback' ? 1.35 : 1.0;
  s.magicPower = 60;
  s.magicMpCost = 48;
  s.magicCooldown = 5.0;
  s.magicElement = hero.element;
  s.magicTemplateId = `magic_${hero.element}`;
  s.resonanceCount = 0;

  // Weapon visual aura metadata
  s.weaponElement = hero.element;
  s.weaponLevel = 1;
  s.weaponRarity = 'common';

  // Active Pet companion metadata
  s.pet = null;

  const applyCard = (card) => {
    if (!card) return;
    const tpl = CARD_TEMPLATES[card.templateId];
    if (!tpl) return;
    if (isCardResonant(tpl, hero)) s.resonanceCount += 1;
    const scale = getCardScale(card, hero);
    const b = tpl.bonuses || {};

    if (b.meleeAtkPct) s.meleeAtk *= 1 + b.meleeAtkPct * scale;
    if (b.meleeSpeedPct) s.meleeCooldown /= 1 + b.meleeSpeedPct * scale;
    if (b.rangedAtkPct) s.rangedAtk *= 1 + b.rangedAtkPct * scale;
    if (b.rangedSpeedPct) {
      s.rangedCooldown /= 1 + b.rangedSpeedPct * scale;
      s.rangedSpeed *= 1 + b.rangedSpeedPct * 0.5 * scale;
    }
    if (b.knockbackPct) s.knockbackMult += b.knockbackPct * scale;
    if (b.hpFlat) s.hp += b.hpFlat * scale;
    if (b.mpFlat) s.mp += b.mpFlat * scale;
    if (b.bpFlat) s.bp += b.bpFlat * scale;
    if (b.defenseFlat) s.defense += b.defenseFlat * scale;
    if (b.guardBonus) s.guardMitigation = Math.min(0.91, s.guardMitigation + b.guardBonus * scale);
    if (b.speedPct) s.speed *= 1 + b.speedPct * scale;
    if (b.mpRegenPct) s.mpRegen *= 1 + b.mpRegenPct * scale;
    if (b.hpRegenFlat) s.hpRegen += b.hpRegenFlat * scale;

    if (tpl.slot === 'weapon') {
      s.weaponElement = tpl.element;
      s.weaponLevel = card.level || 1;
      s.weaponRarity = card.rarity || 'common';
    }

    if (tpl.slot === 'magic') {
      s.magicTemplateId = tpl.id;
      s.magicElement = tpl.element;
      s.magicMpCost = tpl.mpCost;
      s.magicCooldown = Math.max(3.2, tpl.cooldown - (card.level - 1) * 0.12);
      s.magicPower = tpl.basePower * scale * (hero.trait?.id === 'magic_amp' ? 1.15 : 1.0);
    }

    if (tpl.slot === 'pet' && tpl.petSkill) {
      s.pet = {
        templateId: tpl.id,
        name: tpl.name,
        sprite: tpl.sprite,
        element: tpl.element,
        level: card.level || 1,
        rarity: card.rarity || 'common',
        skill: {
          ...tpl.petSkill,
          power: tpl.petSkill.power ? Math.round(tpl.petSkill.power * scale) : 0,
          mpRestore: tpl.petSkill.mpRestore ? Math.round(tpl.petSkill.mpRestore * scale) : 0,
          interval: Math.max(2.1, tpl.petSkill.interval - (card.level - 1) * 0.12),
        },
      };
    }
  };

  applyCard(equippedCards.weapon);
  applyCard(equippedCards.armor);
  applyCard(equippedCards.magic);
  applyCard(equippedCards.pet);

  s.hp = Math.round(s.hp);
  s.mp = Math.round(s.mp);
  s.bp = Math.round(s.bp);
  s.speed = Math.round(s.speed);
  s.meleeAtk = Math.round(s.meleeAtk);
  s.rangedAtk = Math.round(s.rangedAtk);
  s.defense = Math.round(s.defense);
  s.magicPower = Math.round(s.magicPower);
  s.meleeCooldown = Math.max(0.18, Number(s.meleeCooldown.toFixed(3)));
  s.rangedCooldown = Math.max(0.22, Number(s.rangedCooldown.toFixed(3)));

  return s;
}

export const GAME_MODES = {
  pvp_duel: {
    id: 'pvp_duel',
    category: 'pvp',
    name: '1v1 决斗',
    shortName: '决斗',
    desc: '经典三局两胜 1v1 硬核单挑，最纯粹的走位、防反与属性博弈。',
    maxPlayers: 2,
    teamBased: true,
    defaultMap: 'arena_temple',
    roundsToWin: 2,
    timeLimit: 180,
  },
  pvp_team: {
    id: 'pvp_team',
    category: 'pvp',
    name: '团队竞技',
    shortName: '团战',
    desc: '红蓝双队多人对抗（支持 2v2~4v4），先达成目标击杀数或时间结束领先获胜。',
    maxPlayers: 8,
    teamBased: true,
    defaultMap: 'arena_meadow',
    targetKills: 12,
    timeLimit: 240,
  },
  pvp_survival: {
    id: 'pvp_survival',
    category: 'pvp',
    name: '生存大乱斗',
    shortName: '乱斗',
    desc: '全员各自为战！每人拥有 5 条生命，活到最后或积分最高者称王。',
    maxPlayers: 8,
    teamBased: false,
    defaultMap: 'arena_volcano',
    lives: 5,
    timeLimit: 240,
  },
  pvp_symbol: {
    id: 'pvp_symbol',
    category: 'pvp',
    name: '符号争夺战',
    shortName: '抢符',
    desc: 'SP 招牌模式！击打地图上的 3 座元素符石将其占为己有，率先达到 100 积分获胜。',
    maxPlayers: 8,
    teamBased: true,
    defaultMap: 'arena_ruins',
    targetScore: 100,
    timeLimit: 240,
  },
  pve_forest: {
    id: 'pve_forest',
    category: 'pve',
    name: '迷雾森林试炼',
    shortName: '森林副本',
    difficulty: '普通',
    desc: 'PvE 合作任务：清除 3 波森林元素魔物并击败关底 Boss「巨岩古树守卫」。',
    maxPlayers: 4,
    teamBased: false,
    defaultMap: 'quest_forest',
    lives: 3,
    timeLimit: 300,
    rewardMult: 1.0,
  },
  pve_flame: {
    id: 'pve_flame',
    category: 'pve',
    name: '炽炎火山遗迹',
    shortName: '火山副本',
    difficulty: '困难',
    desc: 'PvE 进阶任务：迎战熔岩狂潮与火系精英，讨伐强敌「炎魔领主」。',
    maxPlayers: 4,
    teamBased: false,
    defaultMap: 'quest_flame',
    lives: 3,
    timeLimit: 330,
    rewardMult: 1.45,
  },
  pve_temple: {
    id: 'pve_temple',
    category: 'pve',
    name: '彩虹元素神殿',
    shortName: '元素神殿',
    difficulty: '噩梦',
    desc: 'PvE 终极挑战：四元素精英齐聚，关底 Boss「彩虹混沌巨龙」会切换元素属性！',
    maxPlayers: 4,
    teamBased: false,
    defaultMap: 'quest_temple',
    lives: 3,
    timeLimit: 360,
    rewardMult: 2.0,
  },
};

export const MAPS = (() => {
  const RAW_MAPS = {
  arena_meadow: {
    id: 'arena_meadow',
    name: '翡翠竞技草原',
    theme: 'meadow',
    bgPrimary: '#2a4a35',
    bgSecondary: '#1c3324',
    cliffColor: '#3b2c20',
    wallColor: '#4c5f4c',
    gridColor: 'rgba(255,255,255,0.035)',
    ambient: 'leaves',
    obstacles: [
      { x: 420, y: 250, w: 74, h: 64, h3d: 58, type: 'tree' },
      { x: 906, y: 250, w: 74, h: 64, h3d: 58, type: 'tree' },
      { x: 420, y: 586, w: 74, h: 64, h3d: 58, type: 'tree' },
      { x: 906, y: 586, w: 74, h: 64, h3d: 58, type: 'tree' },
      { x: 656, y: 404, w: 88, h: 72, h3d: 68, type: 'statue' },
    ],
    healZones: [
      { x: 700, y: 135, r: 44 },
      { x: 700, y: 765, r: 44 },
    ],
    speedPads: [
      { x: 310, y: 450, r: 34, dir: 0 },
      { x: 1090, y: 450, r: 34, dir: Math.PI },
    ],
    terrains: [
      { x: 250, y: 190, w: 120, h: 86, type: 'water' },
      { x: 1030, y: 624, w: 120, h: 86, type: 'water' },
    ],
    torches: [
      { x: 580, y: 135 },
      { x: 820, y: 135 },
      { x: 580, y: 765 },
      { x: 820, y: 765 },
    ],
    crates: [
      { x: 540, y: 450 },
      { x: 860, y: 450 },
      { x: 700, y: 265 },
      { x: 700, y: 635 },
    ],
    symbols: [
      { id: 'sym_top', x: 700, y: 190 },
      { id: 'sym_mid', x: 700, y: 450 },
      { id: 'sym_bot', x: 700, y: 710 },
    ],
  },
  arena_temple: {
    id: 'arena_temple',
    name: '圣光决斗神坛',
    theme: 'temple',
    bgPrimary: '#2a324d',
    bgSecondary: '#1b2036',
    cliffColor: '#161a2e',
    wallColor: '#475569',
    gridColor: 'rgba(180,200,255,0.05)',
    ambient: 'motes',
    obstacles: [
      { x: 510, y: 220, w: 62, h: 108, h3d: 64, type: 'pillar' },
      { x: 828, y: 220, w: 62, h: 108, h3d: 64, type: 'pillar' },
      { x: 510, y: 572, w: 62, h: 108, h3d: 64, type: 'pillar' },
      { x: 828, y: 572, w: 62, h: 108, h3d: 64, type: 'pillar' },
    ],
    healZones: [],
    speedPads: [
      { x: 700, y: 170, r: 34, dir: Math.PI / 2 },
      { x: 700, y: 730, r: 34, dir: -Math.PI / 2 },
    ],
    terrains: [],
    torches: [
      { x: 460, y: 200 },
      { x: 940, y: 200 },
      { x: 460, y: 700 },
      { x: 940, y: 700 },
      { x: 240, y: 310 },
      { x: 240, y: 590 },
      { x: 1160, y: 310 },
      { x: 1160, y: 590 },
    ],
    crates: [
      { x: 700, y: 280 },
      { x: 700, y: 620 },
    ],
    symbols: [
      { id: 'sym_left', x: 380, y: 450 },
      { id: 'sym_mid', x: 700, y: 450 },
      { id: 'sym_right', x: 1020, y: 450 },
    ],
  },
  arena_volcano: {
    id: 'arena_volcano',
    name: '熔火乱斗裂谷',
    theme: 'volcano',
    bgPrimary: '#3c211e',
    bgSecondary: '#261312',
    cliffColor: '#1b0c0b',
    wallColor: '#5c2d24',
    gridColor: 'rgba(255,140,80,0.045)',
    ambient: 'embers',
    obstacles: [
      { x: 350, y: 230, w: 84, h: 64, h3d: 52, type: 'rock' },
      { x: 966, y: 230, w: 84, h: 64, h3d: 52, type: 'rock' },
      { x: 350, y: 606, w: 84, h: 64, h3d: 52, type: 'rock' },
      { x: 966, y: 606, w: 84, h: 64, h3d: 52, type: 'rock' },
      { x: 660, y: 230, w: 80, h: 52, h3d: 48, type: 'rock' },
      { x: 660, y: 618, w: 80, h: 52, h3d: 48, type: 'rock' },
    ],
    healZones: [{ x: 700, y: 450, r: 46 }],
    speedPads: [
      { x: 480, y: 450, r: 34, dir: 0 },
      { x: 920, y: 450, r: 34, dir: Math.PI },
    ],
    terrains: [
      { x: 200, y: 390, w: 100, h: 120, type: 'lava' },
      { x: 1100, y: 390, w: 100, h: 120, type: 'lava' },
      { x: 635, y: 115, w: 130, h: 66, type: 'lava' },
      { x: 635, y: 719, w: 130, h: 66, type: 'lava' },
    ],
    torches: [
      { x: 330, y: 195 },
      { x: 1070, y: 195 },
      { x: 330, y: 705 },
      { x: 1070, y: 705 },
    ],
    crates: [
      { x: 525, y: 265 },
      { x: 875, y: 265 },
      { x: 525, y: 635 },
      { x: 875, y: 635 },
    ],
    symbols: [
      { id: 'sym_1', x: 420, y: 450 },
      { id: 'sym_2', x: 700, y: 450 },
      { id: 'sym_3', x: 980, y: 450 },
    ],
  },
  arena_ruins: {
    id: 'arena_ruins',
    name: '远古符文遗迹',
    theme: 'ruins',
    bgPrimary: '#213644',
    bgSecondary: '#15242e',
    cliffColor: '#0e1820',
    wallColor: '#3b5669',
    gridColor: 'rgba(100,210,255,0.05)',
    ambient: 'motes',
    obstacles: [
      { x: 465, y: 295, w: 62, h: 84, h3d: 62, type: 'pillar' },
      { x: 873, y: 295, w: 62, h: 84, h3d: 62, type: 'pillar' },
      { x: 465, y: 521, w: 62, h: 84, h3d: 62, type: 'pillar' },
      { x: 873, y: 521, w: 62, h: 84, h3d: 62, type: 'pillar' },
    ],
    healZones: [
      { x: 205, y: 450, r: 42 },
      { x: 1195, y: 450, r: 42 },
    ],
    speedPads: [
      { x: 465, y: 450, r: 32, dir: 0 },
      { x: 935, y: 450, r: 32, dir: Math.PI },
    ],
    terrains: [
      { x: 270, y: 160, w: 150, h: 90, type: 'water' },
      { x: 980, y: 160, w: 150, h: 90, type: 'water' },
      { x: 270, y: 650, w: 150, h: 90, type: 'water' },
      { x: 980, y: 650, w: 150, h: 90, type: 'water' },
    ],
    torches: [
      { x: 615, y: 185 },
      { x: 785, y: 185 },
      { x: 615, y: 715 },
      { x: 785, y: 715 },
    ],
    crates: [
      { x: 360, y: 450 },
      { x: 1040, y: 450 },
    ],
    symbols: [
      { id: 'sym_top', x: 700, y: 185 },
      { id: 'sym_mid', x: 700, y: 450 },
      { id: 'sym_bot', x: 700, y: 715 },
    ],
  },
  arena_glacier: {
    id: 'arena_glacier',
    name: '极地冰晶祭坛',
    theme: 'glacier',
    bgPrimary: '#223e54',
    bgSecondary: '#162b3d',
    cliffColor: '#0e1d2b',
    wallColor: '#5b89a8',
    gridColor: 'rgba(186,230,253,0.06)',
    ambient: 'snow',
    obstacles: [
      { x: 400, y: 240, w: 68, h: 68, h3d: 64, type: 'crystal' },
      { x: 932, y: 240, w: 68, h: 68, h3d: 64, type: 'crystal' },
      { x: 400, y: 592, w: 68, h: 68, h3d: 64, type: 'crystal' },
      { x: 932, y: 592, w: 68, h: 68, h3d: 64, type: 'crystal' },
      { x: 664, y: 416, w: 72, h: 68, h3d: 72, type: 'crystal' },
    ],
    healZones: [
      { x: 700, y: 160, r: 40 },
      { x: 700, y: 740, r: 40 },
    ],
    speedPads: [
      { x: 290, y: 450, r: 34, dir: 0 },
      { x: 1110, y: 450, r: 34, dir: Math.PI },
    ],
    terrains: [
      { x: 520, y: 310, w: 360, h: 280, type: 'ice' },
    ],
    torches: [
      { x: 530, y: 210 },
      { x: 870, y: 210 },
      { x: 530, y: 690 },
      { x: 870, y: 690 },
    ],
    crates: [
      { x: 560, y: 450 },
      { x: 840, y: 450 },
    ],
    symbols: [
      { id: 'sym_left', x: 370, y: 450 },
      { id: 'sym_mid', x: 700, y: 250 },
      { id: 'sym_right', x: 1030, y: 450 },
    ],
  },
  arena_sky: {
    id: 'arena_sky',
    name: '天空浮岛圣城',
    theme: 'sky',
    bgPrimary: '#2c4166',
    bgSecondary: '#1c2b47',
    cliffColor: '#3b4f73',
    wallColor: '#cbd5e1',
    gridColor: 'rgba(224,242,254,0.06)',
    ambient: 'motes',
    obstacles: [
      { x: 460, y: 240, w: 66, h: 66, h3d: 68, type: 'pillar' },
      { x: 874, y: 240, w: 66, h: 66, h3d: 68, type: 'pillar' },
      { x: 460, y: 594, w: 66, h: 66, h3d: 68, type: 'pillar' },
      { x: 874, y: 594, w: 66, h: 66, h3d: 68, type: 'pillar' },
    ],
    healZones: [{ x: 700, y: 450, r: 48 }],
    speedPads: [
      { x: 350, y: 280, r: 34, dir: 0 },
      { x: 1050, y: 280, r: 34, dir: Math.PI },
      { x: 350, y: 620, r: 34, dir: 0 },
      { x: 1050, y: 620, r: 34, dir: Math.PI },
    ],
    terrains: [
      { x: 620, y: 150, w: 160, h: 90, type: 'water' },
      { x: 620, y: 660, w: 160, h: 90, type: 'water' },
    ],
    torches: [
      { x: 580, y: 450 },
      { x: 820, y: 450 },
    ],
    crates: [
      { x: 700, y: 295 },
      { x: 700, y: 605 },
      { x: 260, y: 450 },
      { x: 1140, y: 450 },
    ],
    symbols: [
      { id: 'sym_top', x: 700, y: 200 },
      { id: 'sym_mid', x: 700, y: 450 },
      { id: 'sym_bot', x: 700, y: 700 },
    ],
  },
  quest_forest: {
    id: 'quest_forest',
    name: '迷雾森林祭坛',
    theme: 'meadow',
    bgPrimary: '#223d2d',
    bgSecondary: '#16291e',
    cliffColor: '#2e2219',
    wallColor: '#36543d',
    gridColor: 'rgba(120,255,180,0.035)',
    ambient: 'leaves',
    obstacles: [
      { x: 380, y: 230, w: 76, h: 66, h3d: 62, type: 'tree' },
      { x: 944, y: 230, w: 76, h: 66, h3d: 62, type: 'tree' },
      { x: 380, y: 604, w: 76, h: 66, h3d: 62, type: 'tree' },
      { x: 944, y: 604, w: 76, h: 66, h3d: 62, type: 'tree' },
      { x: 666, y: 160, w: 68, h: 56, h3d: 58, type: 'statue' },
    ],
    healZones: [{ x: 185, y: 450, r: 48 }],
    speedPads: [
      { x: 380, y: 450, r: 34, dir: 0 },
      { x: 700, y: 450, r: 34, dir: 0 },
    ],
    terrains: [
      { x: 560, y: 660, w: 280, h: 100, type: 'water' },
    ],
    torches: [
      { x: 260, y: 310 },
      { x: 260, y: 590 },
      { x: 1120, y: 310 },
      { x: 1120, y: 590 },
    ],
    crates: [
      { x: 520, y: 340 },
      { x: 520, y: 560 },
      { x: 840, y: 450 },
    ],
    symbols: [],
  },
  quest_flame: {
    id: 'quest_flame',
    name: '炽炎火山核心',
    theme: 'volcano',
    bgPrimary: '#3e201b',
    bgSecondary: '#291210',
    cliffColor: '#1a0a09',
    wallColor: '#662f26',
    gridColor: 'rgba(255,110,60,0.045)',
    ambient: 'embers',
    obstacles: [
      { x: 440, y: 250, w: 80, h: 68, h3d: 56, type: 'rock' },
      { x: 880, y: 250, w: 80, h: 68, h3d: 56, type: 'rock' },
      { x: 440, y: 582, w: 80, h: 68, h3d: 56, type: 'rock' },
      { x: 880, y: 582, w: 80, h: 68, h3d: 56, type: 'rock' },
    ],
    healZones: [{ x: 175, y: 450, r: 48 }],
    speedPads: [
      { x: 420, y: 450, r: 34, dir: 0 },
    ],
    terrains: [
      { x: 610, y: 120, w: 180, h: 84, type: 'lava' },
      { x: 610, y: 696, w: 180, h: 84, type: 'lava' },
    ],
    torches: [
      { x: 300, y: 240 },
      { x: 300, y: 660 },
      { x: 1100, y: 240 },
      { x: 1100, y: 660 },
    ],
    crates: [
      { x: 620, y: 350 },
      { x: 620, y: 550 },
      { x: 960, y: 450 },
    ],
    symbols: [],
  },
  quest_temple: {
    id: 'quest_temple',
    name: '彩虹混沌圣殿',
    theme: 'temple',
    bgPrimary: '#282246',
    bgSecondary: '#181430',
    cliffColor: '#100d21',
    wallColor: '#564c82',
    gridColor: 'rgba(200,150,255,0.055)',
    ambient: 'motes',
    obstacles: [
      { x: 420, y: 240, w: 68, h: 68, h3d: 68, type: 'pillar' },
      { x: 912, y: 240, w: 68, h: 68, h3d: 68, type: 'pillar' },
      { x: 420, y: 592, w: 68, h: 68, h3d: 68, type: 'pillar' },
      { x: 912, y: 592, w: 68, h: 68, h3d: 68, type: 'pillar' },
    ],
    healZones: [{ x: 175, y: 450, r: 48 }],
    speedPads: [
      { x: 450, y: 450, r: 34, dir: 0 },
      { x: 700, y: 210, r: 32, dir: Math.PI / 2 },
      { x: 700, y: 690, r: 32, dir: -Math.PI / 2 },
    ],
    terrains: [
      { x: 630, y: 385, w: 140, h: 130, type: 'ice' },
    ],
    torches: [
      { x: 320, y: 240 },
      { x: 320, y: 660 },
      { x: 1080, y: 240 },
      { x: 1080, y: 660 },
    ],
    crates: [
      { x: 540, y: 340 },
      { x: 540, y: 560 },
      { x: 860, y: 340 },
      { x: 860, y: 560 },
    ],
    symbols: [],
  },
  };

  // Scale authored 1400x900 map blueprints cleanly to the spacious 1800x1200 2.5D world
  const sx = ARENA_WIDTH / 1400;
  const sy = ARENA_HEIGHT / 900;
  const scaled = {};
  for (const [id, m] of Object.entries(RAW_MAPS)) {
    scaled[id] = {
      ...m,
      obstacles: (m.obstacles || []).map((o) => ({
        ...o,
        x: Math.round(o.x * sx),
        y: Math.round(o.y * sy),
        w: Math.round(o.w * 1.15),
        h: Math.round(o.h * 1.15),
        h3d: Math.round((o.h3d || 54) * 1.15),
      })),
      healZones: (m.healZones || []).map((h) => ({
        ...h,
        x: Math.round(h.x * sx),
        y: Math.round(h.y * sy),
        r: Math.round(h.r * 1.15),
      })),
      speedPads: (m.speedPads || []).map((s) => ({
        ...s,
        x: Math.round(s.x * sx),
        y: Math.round(s.y * sy),
        r: Math.round(s.r * 1.15),
      })),
      terrains: (m.terrains || []).map((t) => ({
        ...t,
        x: Math.round(t.x * sx),
        y: Math.round(t.y * sy),
        w: Math.round(t.w * sx),
        h: Math.round(t.h * sy),
      })),
      torches: (m.torches || []).map((t) => ({
        x: Math.round(t.x * sx),
        y: Math.round(t.y * sy),
      })),
      crates: (m.crates || []).map((c) => ({
        x: Math.round(c.x * sx),
        y: Math.round(c.y * sy),
      })),
      symbols: (m.symbols || []).map((s) => ({
        ...s,
        x: Math.round(s.x * sx),
        y: Math.round(s.y * sy),
      })),
    };
  }
  return scaled;
})();

export function createStarterInventory() {
  let seq = 1;
  const make = (templateId, rarity = 'common', level = 1) => ({
    uid: `starter_${seq++}_${Math.random().toString(36).slice(2, 6)}`,
    templateId,
    rarity,
    level,
  });

  const cards = [
    make('weapon_sword_fire', 'common', 1),
    make('weapon_bow_wind', 'common', 1),
    make('weapon_staff_water', 'common', 1),
    make('weapon_axe_earth', 'common', 1),
    make('armor_armor_fire', 'common', 1),
    make('armor_boots_wind', 'common', 1),
    make('armor_shield_water', 'common', 1),
    make('armor_pendant_earth', 'common', 1),
    make('magic_fire', 'common', 1),
    make('magic_water', 'common', 1),
    make('magic_wind', 'common', 1),
    make('magic_earth', 'common', 1),
    make('pet_drake_fire', 'rare', 1),
    make('pet_bubble_water', 'common', 1),
    make('pet_bird_wind', 'common', 1),
    make('pet_golem_earth', 'common', 1),
  ];

  return {
    cards,
    equipped: {
      weapon: cards[0].uid,
      armor: cards[4].uid,
      magic: cards[8].uid,
      pet: cards[12].uid,
    },
  };
}
