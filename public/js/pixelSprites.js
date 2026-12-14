// Procedural Crisp 16-bit Pixel-Art Sprite Atlas for Rainbow Project
// Generates and caches sharp offscreen pixel canvases for 12 heroes, 8 pets,
// 5 mobs, 3 bosses, 8 weapon types, and pickups — zero external image dependencies.

import { ELEMENTS, HEROES } from '/shared/gameData.js';

const spriteCache = new Map();
const portraitCache = new Map();

function bakeGrid(grid, palette, flipX = false, tintColor = null) {
  const h = grid.length;
  const w = grid[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = tintColor || palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      const dx = flipX ? w - 1 - x : x;
      ctx.fillRect(dx, y, 1, 1);
    }
  }
  return canvas;
}

// ==================== HIGH-DETAIL 24x24 HERO PIXEL ART ====================
// Legend:
// O = dark outline (#0b1020)
// H = hair primary, h = hair highlight, d = hair shadow
// A = accent (ribbon/gold/scarf/trim), a = accent shade
// S = skin, s = skin shade, P = rosy blush (female cheeks!)
// E = eye iris/dark, W = pure white specular highlight / lace / socks
// C = outfit primary, c = outfit shade, L = outfit secondary/cape/skirt trim
// B = boots/trousers dark, b = boots highlight

// ----- FEMALE BODY TEMPLATES (24px wide x 11px tall, slim waist + skirt/dress + stockings!) -----
const FEMALE_BODIES = {
  // Flared mage dress / Gothic dress with waist ribbon & white lace hem (Shamoo, Lucy, Hazel)
  dress: [
    [
      '.......OOHSSSSHOO.......',
      '......OOCAAWWAAcOO......',
      '.....OSOCCAAAAcCOSO.....',
      '.....OO.OCCCCCCc.OO.....',
      '.......OCCCCCCCCO.......',
      '......OCCCAAAAcCCO......',
      '.....OCCCCCCCCcCCCO.....',
      '....OCWCCWWWWWWCCWCO....',
      '....OOOOOOOOOOOOOOOO....',
      '.......OWWO..OWWO.......',
      '.......OBBO..OBBO.......',
    ],
    [
      '.......OOHSSSSHOO.......',
      '......OOCAAWWAAcOO......',
      '.....OSOCCAAAAcCOSO.....',
      '.....OO.OCCCCCCc.OO.....',
      '.......OCCCCCCCCO.......',
      '......OCCCAAAAcCCO......',
      '.....OCCCCCCCCcCCCO.....',
      '....OCWCCWWWWWWCCWCO....',
      '....OOOOOOOOOOOOOOOO....',
      '......OWWO....OWWO......',
      '......OBBO....OBBO......',
    ],
  ],
  // Stylish pleated mini-skirt + jacket + thigh-high boots (Cream, Shina)
  miniskirt: [
    [
      '.......OOSSSSSSOO.......',
      '......OOCAAWWAAcOO......',
      '.....OSOCcCCCCcCOSO.....',
      '.....OO.OCCCCCCc.OO.....',
      '.......OOAAAAAAOO.......',
      '......OLLcLLcLLcLO......',
      '.....OLLLcLLcLLcLLO.....',
      '.....OOOOOOOOOOOOOO.....',
      '.......OSS....SSO.......',
      '.......OBBO..OBBO.......',
      '.......ObBO..ObBO.......',
    ],
    [
      '.......OOSSSSSSOO.......',
      '......OOCAAWWAAcOO......',
      '.....OSOCcCCCCcCOSO.....',
      '.....OO.OCCCCCCc.OO.....',
      '.......OOAAAAAAOO.......',
      '......OLLcLLcLLcLO......',
      '.....OLLLcLLcLLcLLO.....',
      '.....OOOOOOOOOOOOOO.....',
      '......OSS......SSO......',
      '......OBBO....OBBO......',
      '......ObBO....ObBO......',
    ],
  ],
};

// ----- MALE BODY TEMPLATES (24px wide x 11px tall, broad armored shoulders + cape + trousers/greaves!) -----
const MALE_BODIES = {
  // Broad heroic tunic / cape / trousers (Xyrho, Ken, Avatar)
  agile_male: [
    [
      '......OAAAAAAAAAO.......',
      '....OOCCCCCCCCCCCOO.....',
      '...OAACCCCCCCCCcAAO.....',
      '...OSOOCCCCCCCCcOSO.....',
      '...OO.OCCCAAAAcCO.OO....',
      '.....LOCCCCCCCCcOL......',
      '.....LOOBBBOOBBBO.......',
      '......OOBBBOOBBBO.......',
      '.......OBBO..OBBO.......',
      '.......ObBO..ObBO.......',
      '.......OOO....OOO.......',
    ],
    [
      '......OAAAAAAAAAO.......',
      '....OOCCCCCCCCCCCOO.....',
      '...OAACCCCCCCCCcAAO.....',
      '...OSOOCCCCCCCCcOSO.....',
      '...OO.OCCCAAAAcCO.OO....',
      '.....LOCCCCCCCCcOL......',
      '......OOBBO..OBBO.......',
      '......OBBO....OBBO......',
      '.....OObBO....ObBOO.....',
      '.....OOOO......OOOO.....',
      '........................',
    ],
  ],
  // Heavy Knight / Paladin / Dragoon broad pauldrons + cape + armored greaves (Rayan, Hawk, Roland)
  armored_male: [
    [
      '....OOAAAAAAAAAAOO......',
      '...OAAOCCCCCCCCOAAO.....',
      '..OAAAOCCWWWWcCOAAAO....',
      '..OAAOOCCCAACcCOOAAO....',
      '...OO.OCCCCCCCCcO.OO....',
      '....LLOCCCAAAAcCOLL.....',
      '....LLOOCCCCcCCOOLL.....',
      '.....LOOBBBOOBBBOLL.....',
      '.......OBBO..OBBO.......',
      '......OAbBO..OAbBO......',
      '......OOOO....OOOO......',
    ],
    [
      '....OOAAAAAAAAAAOO......',
      '...OAAOCCCCCCCCOAAO.....',
      '..OAAAOCCWWWWcCOAAAO....',
      '..OAAOOCCCAACcCOOAAO....',
      '...OO.OCCCCCCCCcO.OO....',
      '....LLOCCCAAAAcCOLL.....',
      '.....LOOCCCcCCOOLL......',
      '......OOBBO..OBBO.......',
      '......OBBO....OBBO......',
      '.....OAbBO....OAbBO.....',
      '.....OOOO......OOOO.....',
    ],
  ],
  // Tall Reaper Longcoat (Sven)
  longcoat_male: [
    [
      '......OAAAAAAAAAO.......',
      '....OOCCCCCCCCCCCOO.....',
      '...OCCCCCCCCCCCCCCCO....',
      '...OSOOCCAAAAcCOOSO.....',
      '...OO.OCCCCCCCCcO.OO....',
      '.....OCCCcAAcCCCCO......',
      '....OCCCCcOOcCCCCCO.....',
      '....OCCCcO..OcCCCCO.....',
      '....OCCCcO..OcCCCCO.....',
      '.....OBBO....OBBO.......',
      '.....OOO......OOO.......',
    ],
    [
      '......OAAAAAAAAAO.......',
      '....OOCCCCCCCCCCCOO.....',
      '...OCCCCCCCCCCCCCCCO....',
      '...OSOOCCAAAAcCOOSO.....',
      '...OO.OCCCCCCCCcO.OO....',
      '.....OCCCcAAcCCCCO......',
      '....OCCCCcOOcCCCCCO.....',
      '...OCCCCcO..OcCCCCCO....',
      '....OBBO......OBBO......',
      '....OOO........OOO......',
      '........................',
    ],
  ],
};

// ----- 12 DISTINCT 24x13 HEAD & HAIR TEMPLATES (all flush on bottom row 12 for seamless neck!) -----
const HERO_HEADS_24 = {
  // === FEMALE HEADS (Big sparkling eyes EW, rosy blush P, long flowing hair / twintails / ponytail / bows!) ===
  shamoo: [
    '.........OOOOOO.........',
    '........OCCCCCCOO.......',
    '.......OCCCCCCCCcO......',
    '......OCCAAAAAAcCCO.....',
    '...OOOCCCCCCCCCCCCOOO...',
    '..OCCCCHHhHHHHhHHCCCCO..',
    '..OOOHHhHHHHHHHHhHHOOO..',
    '....OHHHOSSSSSSOHHHO....',
    '...OHHHOSWSSSSWSOHHHO...',
    '...OHHHOSESSSSESOHHHO...',
    '...OHHHOsPSSSSPsOHHHO...',
    '...OHH..OSSSSSSO..HHO...',
    '...OO....OOOOOO....OO...',
  ],
  cream: [
    '........................',
    '..............OOOO......',
    '......OOOOOO.OHhHHO.....',
    '.....OHhHHHHOHHhHHHO....',
    '....OHHHHHHHHOOHHHHO....',
    '...OHHAAOAAOAAOOHHHO....',
    '...OHAWWAAAWWAO.OHHO....',
    '...OHHHOSSSSSSOO.OO.....',
    '...OHHHOSWSSSSWSO.......',
    '....OHHOSESSSSESO.......',
    '....OHHOsPSSSSPsO.......',
    '.....OH.OSSSSSSO........',
    '.....OO..OOOOOO.........',
  ],
  lucy: [
    '........................',
    '........OOAWWAOO........',
    '......OOHhHHHHhHOO......',
    '.....OHhHHHHHHHHhHO.....',
    '....OHHHHHHHHHHHHHHO....',
    '...OHHHHOSSSSSSOHHHHO...',
    '...OHHHOSWSSSSWSOHHHO...',
    '...OHHHOSESSSSESOHHHO...',
    '..OHHHHOsPSSSSPsOHHHHO..',
    '..OHHHO.OSSSSSSO.OHHHO..',
    '..OHHHO..OOOOOO..OHHHO..',
    '..OHHHO..OSSSSO..OHHHO..',
    '..OHHO....OOOO....OHHO..',
  ],
  shina: [
    '........................',
    '........................',
    '.......OOOOOOO..OOO.....',
    '......OCCCCCCCCOAAO.....',
    '.....OCCCCCCCCAAAO......',
    '....OOHhHHHHHHhHOOO.....',
    '...OHHHHHHHHHHHHHHO.....',
    '...OHHHHOSSSSSSOHHHO....',
    '...OHHHOSWSSSSWSOHHO....',
    '...OHHHOSESSSSESOHHO....',
    '...OHHHOsPSSSSPsOHHO....',
    '..OHHHO.OSSSSSSO.OO.....',
    '..OAAO...OOOOOO.........',
  ],
  hazel: [
    '........................',
    '........................',
    '........................',
    '......OOOOOOOOOOOO......',
    '....OOHhHHHHHHHHhHOO....',
    '..OAAOHHHHHHHHHHHHOAAO..',
    '.OHHHOHHHOSSSSOHHHOHHHO.',
    'OHHHHOHHOSWSSWSOHHOHHHHO',
    'OHHHHOHHOSESSSESOHHOHHHO',
    'OHHHHOHHsPSSSSPsOHHOHHHO',
    'OHHHO.OO.OSSSSSO.OO.OHHO',
    'OHHHO....OSSSSO....OHHHO',
    '.OHHO....OOOOOO....OHHO.',
  ],

  // === MALE HEADS (Spiky hair / helmets / hoods / masks, sharp eyes, broad strong jawline) ===
  xyrho: [
    '........................',
    '........................',
    '.....O...OO..OO...O.....',
    '....OHO.OHHOOHHO.OHO....',
    '...OHhHOHHHHHHHHHhHO....',
    '...OHHHHHHHHHHHHHHHO....',
    '...OAAAAAAAAAAAAAAAAO...',
    '...OOHHHOSSSSSSOHHHOO...',
    '....OHHOSESSSSESOHHO....',
    '....OO.OSSSSSSSSO.OO....',
    '.......OSSSSSSSSO.......',
    '........OsSSSSsO........',
    '.........OOOOOO.........',
  ],
  rayan: [
    '........................',
    '........................',
    '........................',
    '........OOOAAOOO........',
    '......OOCCAAAAcCOO......',
    '.....OCCCCWWWWcCCCO.....',
    '....OCCCCcOOOOcCCCCO....',
    '....OCCCcOSSSSOcCCCO....',
    '....OCCCOESSSSEOCCCO....',
    '....OCCCcOSSSSOcCCCO....',
    '.....OCCCcSSSScCCCO.....',
    '......OOCCSSSScCOO......',
    '........OOOOOOOO........',
  ],
  sven: [
    '........................',
    '........................',
    '........................',
    '......OOOOOOOOOOOO......',
    '.....OCCCCCCCCCCCCO.....',
    '....OCCCCcOOOOcCCCCO....',
    '...OCCCcOOHhhHOOCCCCO...',
    '...OCCCcOHHHHHHOCCCCO...',
    '...OCCCOcOEOOEOcOCCCO...',
    '...OCCCOcOAWWAOcOCCCO...',
    '...OCCCcOOccccOOcCCCO...',
    '....OCCCCCCCCCCCCCCCO...',
    '.....OOAAAAAAAAAAOO.....',
  ],
  ken: [
    '........................',
    '........................',
    '....O..OO..OO..OO..O....',
    '...OHHOHHHOHHHOHHHOHO...',
    '...OHhHHHHHHHHHHHHhHO...',
    '...OAAAAAAAAAAAAAAAAO...',
    '....OOHHOSSSSSSOHHOO....',
    '.....OHOSESSSSESOHO.....',
    '......OOSSSSSSSSOO......',
    '......OAAAAAAAAAAO......',
    '.....OAAOAAAAAAOAAO.....',
    '....OAAO.OOOOOO.OAAO....',
    '....OOO..........OOO....',
  ],
  hawk: [
    '........................',
    '........................',
    '........................',
    '........................',
    '.OO....OOOOOOOOOO....OO.',
    'OAWO..OCCCCCCCCCCO..OWAO',
    'OAAWOOCCCCAAAAcCCCOOWAAO',
    '.OAAWOOCCCCCCCCCCOOWAAO.',
    '..OO.OOHHSSSSSSHHOO.OO..',
    '......OSESSSSSSESO......',
    '......OSSSSSSSSSSO......',
    '.......OsSSSSSSsO.......',
    '........OOOOOOOO........',
  ],
  lingyun: [
    '........................',
    '.....OO..OOOOOO..OO.....',
    '....OHHOHHhHHhHHOHHO....',
    '...OHhHHHHHHHHHHHHhHO...',
    '..OHHHhHHOSSSSOHHhHHHO..',
    '..OHHHOOSESSSSESOOHHHO..',
    '...OHHO.OSSSSSSO.OHHO...',
    '...OO...OSSSSSSO...OO...',
    '.......OAAAAAAAAO.......',
    '......OAAOSSSSOAAO......',
    '.....OAAO.OOOO.OAAO.....',
    '....OAAO........OAAO....',
    '....OOO..OOOOOO..OOO....',
  ],
  roland: [
    '........................',
    '........................',
    '........................',
    '.OO....OOOOOOOOOO....OO.',
    'OAAO..OCCCCCCCCCCO..OAAO',
    'OAAAOOCcWWWWWWWWcCOOAAAO',
    '.OOOCCcCCCCCCCCCCcCCCOO.',
    '...OCCcCCOOOOOOCCcCCO...',
    '...OCCcCOEOOOOEOCcCCO...',
    '...OCCCCCCCCCCCCCCCCO...',
    '....OCCcAAAAAAAAcCCO....',
    '.....OOCCCCCCCCCCOO.....',
    '.......OOOOOOOOOO.......',
  ],
  avatar: [
    '........................',
    '........................',
    '........................',
    '.....O..OOOOOOOO..O.....',
    '....OHHOHhHHHHhHOHHO....',
    '...OHhHHHHHHHHHHHHhHO...',
    '...OHHHOSSSSSSSSOHHHO...',
    '...OHHOOSESSSSESOOHHO...',
    '....OO.OCCCCCCCCO.OO....',
    '......OCCCCCCCCCCO......',
    '.....OAAOCCCCCCcOAAO....',
    '....OAAO.OAAAAO..OAAO...',
    '....OOO..OOOOOO...OOO...',
  ],
};

const HERO_BODY_STYLE_MAP = {
  // Female
  shamoo: { gender: 'f', body: 'dress' },
  cream: { gender: 'f', body: 'miniskirt' },
  lucy: { gender: 'f', body: 'dress' },
  shina: { gender: 'f', body: 'miniskirt' },
  hazel: { gender: 'f', body: 'dress' },
  // Male
  xyrho: { gender: 'm', body: 'agile_male' },
  rayan: { gender: 'm', body: 'armored_male' },
  sven: { gender: 'm', body: 'longcoat_male' },
  ken: { gender: 'm', body: 'agile_male' },
  hawk: { gender: 'm', body: 'armored_male' },
  lingyun: { gender: 'm', body: 'longcoat_male' },
  roland: { gender: 'm', body: 'armored_male' },
  avatar: { gender: 'm', body: 'agile_male' },
};

function darkenHex(hex, factor = 0.7) {
  if (!hex || hex[0] !== '#' || hex.length !== 7) return '#1e293b';
  const r = Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lightenHex(hex, amount = 45) {
  if (!hex || hex[0] !== '#' || hex.length !== 7) return '#f8fafc';
  const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
  const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
  const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function getHeroSprite(heroId, frame = 0, flipX = false, tintColor = null) {
  const key = `hero24_${heroId}_${frame}_${flipX ? 1 : 0}_${tintColor || 'n'}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const hero = HEROES[heroId] || HEROES.xyrho;
  const spec = HERO_BODY_STYLE_MAP[hero.id] || { gender: 'm', body: 'agile_male' };
  const head = HERO_HEADS_24[hero.id] || HERO_HEADS_24.xyrho;
  const bodyFrames = spec.gender === 'f' ? FEMALE_BODIES[spec.body] : MALE_BODIES[spec.body];
  const grid = [...head, ...bodyFrames[frame % 2]];

  const skin = hero.skinColor || '#fde6d2';
  const palette = {
    O: '#0b1020',
    H: hero.hairColor,
    h: lightenHex(hero.hairColor, 52),
    d: darkenHex(hero.hairColor, 0.72),
    A: hero.accentColor,
    a: darkenHex(hero.accentColor, 0.72),
    S: skin,
    s: darkenHex(skin, 0.88),
    P: '#fb7185', // Rosy anime cheek blush for female characters!
    E:
      hero.id === 'hazel'
        ? '#f43f5e'
        : hero.id === 'sven'
        ? '#38bdf8'
        : hero.id === 'lucy'
        ? '#0284c7'
        : hero.id === 'shina'
        ? '#059669'
        : '#1e293b',
    C: hero.outfitColor,
    c: darkenHex(hero.outfitColor, 0.68),
    L:
      hero.id === 'cream'
        ? '#1e293b'
        : hero.id === 'shina'
        ? '#065f46'
        : darkenHex(hero.outfitColor, 0.55),
    W: '#ffffff',
    B: '#1e293b',
    b: '#475569',
  };

  const canvas = bakeGrid(grid, palette, flipX, tintColor);
  spriteCache.set(key, canvas);
  return canvas;
}

export function getHeroPortraitUrl(heroId) {
  if (portraitCache.has(heroId)) return portraitCache.get(heroId);
  const src = getHeroSprite(heroId, 0, false, null);
  const out = document.createElement('canvas');
  out.width = 72;
  out.height = 72;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, 72, 72);
  const url = out.toDataURL();
  portraitCache.set(heroId, url);
  return url;
}

// ==================== 8 PET PIXEL SPRITES (12x12) ====================
const PET_GRIDS = {
  drake: [
    [
      '..O....O....',
      '.OAO..OAO...',
      '..OCCCCO....',
      '.OCEWWECO.OO',
      'OOCCCCCCOAAO',
      'OACCCCCCOAO.',
      '.OOCCCCcOO..',
      '..OCCCCcO...',
      '...OAAAO....',
      '..OO...OO...',
      '............',
      '............',
    ],
    [
      '..O....O....',
      '.OAO..OAO...',
      'OOOCCCCOOO..',
      'OACCEWWECAO.',
      '.OCCCCCCOO..',
      '..OCCCCcOAO.',
      '..OCCCCcO.O.',
      '...OAAAO....',
      '...O...O....',
      '............',
      '............',
      '............',
    ],
  ],
  lion: [
    [
      '..OOOOOOOO..',
      '.OAAAAAAAAO.',
      'OAAOCCCCOAAO',
      'OAOCCWWCCAO.',
      'OAOCECCECAO.',
      'OAAOCCCCOAAO',
      '.OOCCCCCCOO.',
      '..OCCAAcCO..',
      '..OCCCCCCOO.',
      '..OO....OO..',
      '............',
      '............',
    ],
    [
      '...OOOOOO...',
      '.OAAAAAAAAO.',
      'OAAOCCCCOAAO',
      'OAOCCWWCCAO.',
      'OAOCECCECAO.',
      'OAAOCCCCOAAO',
      '.OOCCCCCCOO.',
      '..OCCAAcCO..',
      '...OO..OO...',
      '............',
      '............',
      '............',
    ],
  ],
  bubble: [
    [
      '....OOOO....',
      '..OOWCCCOO..',
      '.OWWCCCCCCO.',
      '.OCCCCCCCCO.',
      'OCCEWCCWECCO',
      'OCCCCCCCCCCO',
      '.OCCCAAcCCO.',
      '.OOCCCCCCOO.',
      '...OOOOOO...',
      '....O..O....',
      '............',
      '............',
    ],
    [
      '............',
      '....OOOO....',
      '..OOWCCCOO..',
      '.OWWCCCCCCO.',
      'OCCEWCCWECCO',
      'OCCCCCCCCCCO',
      '.OCCCAAcCCO.',
      '..OOCCCCOO..',
      '....OOOO....',
      '...O....O...',
      '............',
      '............',
    ],
  ],
  pengu: [
    [
      '...OOOOOO...',
      '..OCCCCCCOO.',
      '.OCCWWWWCCO.',
      '.OCWEWWWECO.',
      '.OCWWAAWWCO.',
      '.OCCWWWWCCO.',
      'OCCCWWWWCCCO',
      'O.OCWWWWCO.O',
      '..OOCCCCOO..',
      '...OAAOAAO..',
      '............',
      '............',
    ],
    [
      '...OOOOOO...',
      '..OCCCCCCOO.',
      '.OCCWWWWCCO.',
      '.OCWEWWWECO.',
      '.OCWWAAWWCO.',
      'OCCCWWWWCCCO',
      '.OCCWWWWCCO.',
      '..OCWWWWCO..',
      '..OOCCCCOO..',
      '..OAAO.OAAO.',
      '............',
      '............',
    ],
  ],
  bird: [
    [
      '....OOOO....',
      '...OCCCCO...',
      '..OCEWWECO..',
      'OOOCCAAcCOOO',
      'OAWCCCCCCWAO',
      '.OOCCCCCCOO.',
      '..OCCCCcCO..',
      '...OOCCOO...',
      '....O..O....',
      '............',
      '............',
      '............',
    ],
    [
      'OO..OOOO..OO',
      'OAWOCCCCOWAO',
      '.OOCEWWECOO.',
      '..OCCAAcCO..',
      '..OCCCCCCOO.',
      '...OCCCCcO..',
      '....OOOO....',
      '...O....O...',
      '............',
      '............',
      '............',
      '............',
    ],
  ],
  fox: [
    [
      '.OO......OO.',
      'OAAO....OAAO',
      'OACCOOOOCCAO',
      '.OCCCCCCCCO.',
      '.OCEWCCWECO.',
      '.OCCWWWWCCO.',
      '..OCCCCCCOO.',
      '..OCWWWWCOAO',
      '...OCCCCOAAO',
      '...OO..OOOO.',
      '............',
      '............',
    ],
    [
      '.OO......OO.',
      'OAAO....OAAO',
      'OACCOOOOCCAO',
      '.OCCCCCCCCO.',
      '.OCEWCCWECO.',
      '.OCCWWWWCCO.',
      '..OCCCCCCOO.',
      '..OCWWWWCO..',
      '..OOCCCCOAO.',
      '....OOOOOO..',
      '............',
      '............',
    ],
  ],
  golem: [
    [
      '...OOOOOO...',
      '..OCCCCCCOO.',
      '.OCcCCCCcCCO',
      '.OCcAccAcCCO',
      '.OCCCCCCCCCO',
      'OOCCcAAcCCOO',
      'OCCcCCCCcCCO',
      'OCC.OCCC.CCO',
      '.OO.OCCC.OO.',
      '....OO.OO...',
      '............',
      '............',
    ],
    [
      '............',
      '...OOOOOO...',
      '..OCCCCCCOO.',
      '.OCcCCCCcCCO',
      '.OCcAccAcCCO',
      '.OCCCCCCCCCO',
      'OOCCcAAcCCOO',
      'OCCcCCCCcCCO',
      '.OO.OCCC.OO.',
      '...OO...OO..',
      '............',
      '............',
    ],
  ],
  bat: [
    [
      '..O......O..',
      '.OCO.OO.OCO.',
      'OCCCOCCCOCCO',
      'OCCCCCCCCCCO',
      'O.OCECCECO.O',
      '..OCCWWCCO..',
      '...OCCCCO...',
      '....OOOO....',
      '............',
      '............',
      '............',
      '............',
    ],
    [
      '....O..O....',
      '...OCCCCO...',
      '..OCECCECO..',
      '.OOCCWWCCOO.',
      'OCCOCCCCOCCO',
      'OC.OOOOOO.CO',
      'O..........O',
      '............',
      '............',
      '............',
      '............',
      '............',
    ],
  ],
};

export function getPetSprite(spriteName, element, frame = 0, flipX = false) {
  const key = `pet_${spriteName}_${element}_${frame}_${flipX ? 1 : 0}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const el = ELEMENTS[element] || ELEMENTS.fire;
  const frames = PET_GRIDS[spriteName] || PET_GRIDS.drake;
  const grid = frames[frame % frames.length];
  const palette = {
    O: '#0b1020',
    C: spriteName === 'bat' ? '#7c3aed' : spriteName === 'pengu' ? '#0284c7' : el.color,
    c: darkenHex(el.color, 0.65),
    A: spriteName === 'golem' ? '#fde047' : el.glow,
    W: '#ffffff',
    E: spriteName === 'bat' ? '#f43f5e' : '#0f172a',
  };

  const canvas = bakeGrid(grid, palette, flipX);
  spriteCache.set(key, canvas);
  return canvas;
}

// ==================== MOBS & BOSSES PIXEL SPRITES ====================
const MOB_GRIDS = {
  slime: [
    [
      '.....OOOOOO.....',
      '...OOCCCCCCOO...',
      '..OCWWCCCCCCCO..',
      '.OCWWCCCCCCCCCO.',
      '.OCCCCCCCCCCCCO.',
      'OCCCWOCCCCWOCCCO',
      'OCCCEOCCCCEOCCCO',
      'OCCCCCCCCCCCCCCO',
      'OCCCCcCCCCcCCCCO',
      '.OCCCCCCCCCCCCO.',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    [
      '................',
      '....OOOOOOOO....',
      '..OOCCCCCCCCOO..',
      '.OCWWCCCCCCCCCO.',
      'OCWWCCCCCCCCCCCO',
      'OCCCWOCCCCWOCCCO',
      'OCCCEOCCCCEOCCCO',
      'OCCCCCCCCCCCCCCO',
      'OCCCCcCCCCcCCCCO',
      'OOCCCCCCCCCCCCOO',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
  ],
  charger: [
    [
      '.OO..........OO.',
      'OAAOO..OO..OOAAO',
      '.OOCCCCCCCCCCOO.',
      '..OCCCCCCCCCCO..',
      '.OCCEWCCCCWECCO.',
      '.OCCCCCCCCCCCCO.',
      '.OCCcWWAAWWcCCO.',
      '..OCCCCCCCCCCO..',
      '..OCCCcCCcCCCO..',
      '..OCCC.OO.CCCO..',
      '..OOO......OOO..',
      '................',
    ],
    [
      '.OO..........OO.',
      'OAAOO..OO..OOAAO',
      '.OOCCCCCCCCCCOO.',
      '..OCCCCCCCCCCO..',
      '.OCCEWCCCCWECCO.',
      '.OCCCCCCCCCCCCO.',
      '.OCCcWWAAWWcCCO.',
      '..OCCCCCCCCCCO..',
      '...OCCCcCCcCO...',
      '...OOO....OOO...',
      '................',
      '................',
    ],
  ],
  archer: [
    [
      '.....OOOOOO.....',
      '...OOCCCCCCOO...',
      '..OCCCCCCCCCCO..',
      '..OCCCcOOcCCCO..',
      '..OCOEcOOcEOCO..',
      '...OCCCCCCCCO...',
      '..OAAOCCCCOAAO..',
      '.OAO.OCCCCO.OAO.',
      '..O..OCCcCO..O..',
      '.....OO..OO.....',
      '....OOO..OOO....',
      '................',
    ],
    [
      '.....OOOOOO.....',
      '...OOCCCCCCOO...',
      '..OCCCCCCCCCCO..',
      '..OCCCcOOcCCCO..',
      '..OCOEcOOcEOCO..',
      '...OCCCCCCCCO...',
      '..OAAOCCCCOAAO..',
      '..O..OCCCCO..O..',
      '....OOCCcCOO....',
      '....OO....OO....',
      '................',
      '................',
    ],
  ],
  mage: [
    [
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCCAAcCO....',
      '..OOCCCCCCCCOO..',
      '...OOcOOOOcOO...',
      '...OCOEOOEOCO...',
      '....OOcOOcOO....',
      '...OCCCCCCCCO...',
      '..OCCcAAAAcCCO..',
      '..OC.OCCCCO.CO..',
      '...O.OO..OO.O...',
      '................',
    ],
    [
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCCAAcCO....',
      '..OOCCCCCCCCOO..',
      '...OOcOOOOcOO...',
      '...OCOEOOEOCO...',
      '....OOcOOcOO....',
      '...OCCCCCCCCO...',
      '..OCCcAAAAcCCO..',
      '...O.OCCCCO.O...',
      '.....O....O.....',
      '................',
    ],
  ],
  elite: [
    [
      '..OO..OOOO..OO..',
      '.OAAOOCCCCOOAAO.',
      '..OOCCCCCCCCOO..',
      '..OCCcOOOOcCCO..',
      '..OCOEcOOcEOCO..',
      '.OCCCCCCCCCCCCO.',
      'OAAOCCCCCCCCOAAO',
      'OAAOCCcAAcCCOAAO',
      '.OO.OCCCCCCOO.O.',
      '....OCC..CCO....',
      '....OOO..OOO....',
      '................',
    ],
    [
      '..OO..OOOO..OO..',
      '.OAAOOCCCCOOAAO.',
      '..OOCCCCCCCCOO..',
      '..OCCcOOOOcCCO..',
      '..OCOEcOOcEOCO..',
      '.OCCCCCCCCCCCCO.',
      'OAAOCCCCCCCCOAAO',
      'OAAOCCcAAcCCOAAO',
      '.OO.OCCCCCCOO.O.',
      '...OCC....CCO...',
      '...OOO....OOO...',
      '................',
    ],
  ],
};

// 20x20 Boss Grids
const BOSS_GRIDS = {
  boss_treant: [
    '....OO..OOOO..OO....',
    '..OOAAOOAAAAOOAAOO..',
    '.OAAAAAAAAAAAAAAAAO.',
    '.OAAOOCCCCCCCCOOAAO.',
    '..OOCCcCCCCCCcCCOO..',
    '..OCCcCCCCCCCCcCCO..',
    '..OCCcEOcCCcOEcCCO..',
    '..OCCcWWcCCcWWcCCO..',
    '..OCCCCCCCCCCCCCCO..',
    '.OCCCcOOAAAAOOcCCCO.',
    'OCCCcOCCCCCCCCOcCCCO',
    'OCC.OCCCCCCCCCCO.CCO',
    'OC..OCCcCCCCcCCO..CO',
    'O...OCCcCCCCcCCO...O',
    '....OCCCCCCCCCCO....',
    '...OCCCcO..OcCCCO...',
    '..OCCCcO....OcCCCO..',
    '..OOOOO......OOOOO..',
  ],
  boss_ifrit: [
    '.OO...O..OO..O...OO.',
    'OAAO.OAOAAAAOAO.OAAO',
    '.OAAOOAAAWWAAAOAAO..',
    '..OOCCCCCCCCCCCCOO..',
    '..OCCCCCCCCCCCCCCO..',
    '..OCCcEEcCCcEEcCCO..',
    '..OCCcWWcCCcWWcCCO..',
    '.OCCCCcOOOOOOcCCCCO.',
    'OAAOCCCCAAAAcCCCOAAO',
    'OAAOCCCcAWWAcCCCOAAO',
    '.OO.OCCCAAAAcCCO.OO.',
    '....OCCCCCCCCCCO....',
    '...OCCCcCCCCcCCCO...',
    '...OCCcOCCCCOcCCO...',
    '..OCCCcO....OcCCCO..',
    '..OAAcO......OcAAO..',
    '..OOOO........OOOO..',
    '....................',
  ],
  boss_dragon: [
    'OO....O..OO..O....OO',
    'OAAO.OAOAAAAOAO.OAAO',
    'OACCOOOCCCCCCOOOCCAO',
    'OACCCCCcCCCCcCCCCCAO',
    'OACCCCcCCCCCCcCCCCAO',
    '.OACCcCEcCCcECcCCAO.',
    '..OOCCcWcCCcWcCCOO..',
    '....OCCCCCCCCCCO....',
    '...OCCcWWAAWWcCCO...',
    '..OCCCcAAAAAAcCCCO..',
    '.OACCcCCAAAAcCCcCAO.',
    'OAAO.OCCCCCCCCO.OAAO',
    '.OO..OCCCccCCCO..OO.',
    '.....OCCcOOcCCO.....',
    '....OCCCc..cCCCO....',
    '...OAAcO....OcAAO...',
    '...OOOO......OOOO...',
    '....................',
  ],
};

export function getMobSprite(kind, element, frame = 0, flipX = false) {
  const key = `mob_${kind}_${element}_${frame}_${flipX ? 1 : 0}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const el = ELEMENTS[element] || ELEMENTS.earth;
  const isBoss = kind.startsWith('boss_');
  const grid = isBoss
    ? BOSS_GRIDS[kind] || BOSS_GRIDS.boss_treant
    : (MOB_GRIDS[kind] || MOB_GRIDS.slime)[frame % 2];

  const palette = {
    O: '#0b1020',
    C: kind === 'boss_treant' ? '#784824' : el.color,
    c: kind === 'boss_treant' ? '#4a2c14' : darkenHex(el.color, 0.62),
    A: kind === 'boss_treant' ? '#22c55e' : el.glow,
    W: '#ffffff',
    E: isBoss ? '#fde047' : '#ef4444',
  };

  const canvas = bakeGrid(grid, palette, flipX);
  spriteCache.set(key, canvas);
  return canvas;
}

// ==================== PIXEL WEAPONS (14x10 pointing RIGHT) ====================
const WEAPON_GRIDS = {
  sword: [
    '..............',
    '..........OO..',
    '....OO...OAAO.',
    '....OAO.OAWWAO',
    'OOBBOAOOWWWAAO',
    'OOBBOAOOWWWAAO',
    '....OAO.OAWWAO',
    '....OO...OAAO.',
    '..........OO..',
    '..............',
  ],
  katana: [
    '..............',
    '...........OO.',
    '.........OAWWO',
    '.....OO.OAWWO.',
    'OOBBOAOOWWAAO.',
    '....OAOOWAAO..',
    '.....OO.OO....',
    '..............',
    '..............',
    '..............',
  ],
  dual_blade: [
    '..........OO..',
    '........OAWWO.',
    '....OO.OAWWAAO',
    'OOBBOAOOWWAAO.',
    '....OO..OO....',
    '....OO..OO....',
    'OOBBOAOOWWAAO.',
    '....OO.OAWWAAO',
    '........OAWWO.',
    '..........OO..',
  ],
  axe: [
    '........OOOO..',
    '.......OAAAAO.',
    '......OAAWWAAO',
    '......OAAWWAAO',
    'OOBBBBBBOAAAO.',
    'OOBBBBBBOAAAO.',
    '......OAAWWAAO',
    '......OAAWWAAO',
    '.......OAAAAO.',
    '........OOOO..',
  ],
  scythe: [
    '.......OOOOOO.',
    '......OAAWWWWO',
    '..........OAAO',
    '...........OAO',
    'OOBBBBBBBBBBAO',
    'OOBBBBBBBBBBBO',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  spear: [
    '..............',
    '..............',
    '..........OO..',
    '.........OAAOO',
    'OOBBBBBBBOWWWO',
    'OOBBBBBBBOWWWO',
    '.........OAAOO',
    '..........OO..',
    '..............',
    '..............',
  ],
  staff: [
    '.........OOOO.',
    '........OAWWAO',
    '........OWWWWO',
    '........OAWWAO',
    'OOBBBBBBBBOOO.',
    'OOBBBBBBBBO...',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  bow: [
    '....OOO.......',
    '...OAAAO......',
    '..OAO.OAO.....',
    '..OAO..OAO....',
    '..OAWWWWAO....',
    '..OAWWWWAO....',
    '..OAO..OAO....',
    '..OAO.OAO.....',
    '...OAAAO......',
    '....OOO.......',
  ],
  dual_gun: [
    '..............',
    '....OOOOOOOO..',
    '...OBBBBBAAAO.',
    '...OBBO...OO..',
    '..............',
    '....OOOOOOOO..',
    '...OBBBBBAAAO.',
    '...OBBO...OO..',
    '..............',
    '..............',
  ],
};

export function getWeaponSprite(style, element) {
  const key = `wpn_${style}_${element}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const el = ELEMENTS[element] || ELEMENTS.fire;
  const grid = WEAPON_GRIDS[style] || WEAPON_GRIDS.sword;
  const palette = {
    O: '#0b1020',
    B: '#64748b',
    A: el.color,
    W: el.glow,
  };
  const canvas = bakeGrid(grid, palette, false);
  spriteCache.set(key, canvas);
  return canvas;
}

// ==================== PIXEL PICKUPS (12x12) ====================
const PICKUP_GRID = [
  '....OOOO....',
  '....OAAO....',
  '.....OO.....',
  '...OOCCOO...',
  '..OCWWCCCO..',
  '.OCWWCCCCCO.',
  '.OCCCCCCCCO.',
  '.OCCCCcCCCO.',
  '..OCCCcCCO..',
  '...OOOOOO...',
];

export function getPickupSprite(kind) {
  const key = `pickup_${kind}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const isHp = kind === 'hp';
  const isPower = kind === 'power';
  const palette = {
    O: '#0b1020',
    A: isPower ? '#fef08a' : '#e2e8f0',
    C: isHp ? '#f43f5e' : isPower ? '#f59e0b' : '#38bdf8',
    c: isHp ? '#9f1239' : isPower ? '#b45309' : '#0369a1',
    W: '#ffffff',
  };
  const canvas = bakeGrid(PICKUP_GRID, palette, false);
  spriteCache.set(key, canvas);
  return canvas;
}
