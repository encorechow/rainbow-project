import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CARD_TEMPLATES,
  CARD_TEMPLATE_LIST,
  ELEMENT_LIST,
  UPGRADE_TABLE,
  createStarterInventory,
} from '../shared/gameData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');

class ProfileStore {
  constructor() {
    this.profiles = new Map();
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(PROFILES_FILE)) {
        const raw = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf-8'));
        for (const [id, profile] of Object.entries(raw)) {
          this.profiles.set(id, profile);
        }
      }
    } catch (err) {
      console.error('[ProfileStore] Failed to load profiles:', err.message);
    }
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const obj = Object.fromEntries(this.profiles.entries());
      fs.writeFileSync(PROFILES_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ProfileStore] Failed to save profiles:', err.message);
    }
  }

  getOrCreate(playerId, nickname) {
    const cleanName = String(nickname || '冒险者').trim().slice(0, 14) || '冒险者';
    if (playerId && this.profiles.has(playerId)) {
      const p = this.profiles.get(playerId);
      let dirty = false;
      if (nickname && nickname.trim() && p.nickname !== cleanName) {
        p.nickname = cleanName;
        dirty = true;
      }
      // Auto-migrate existing profiles to include starter Pet cards
      const hasPetCard = (p.cards || []).some((c) => CARD_TEMPLATES[c.templateId]?.slot === 'pet');
      if (!hasPetCard) {
        const p1 = { uid: `pet_mig_1_${Date.now().toString(36)}`, templateId: 'pet_drake_fire', rarity: 'rare', level: 1 };
        const p2 = { uid: `pet_mig_2_${Date.now().toString(36)}`, templateId: 'pet_bubble_water', rarity: 'common', level: 1 };
        const p3 = { uid: `pet_mig_3_${Date.now().toString(36)}`, templateId: 'pet_bird_wind', rarity: 'common', level: 1 };
        const p4 = { uid: `pet_mig_4_${Date.now().toString(36)}`, templateId: 'pet_golem_earth', rarity: 'common', level: 1 };
        p.cards.push(p1, p2, p3, p4);
        if (!p.equipped) p.equipped = {};
        if (!p.equipped.pet) p.equipped.pet = p1.uid;
        dirty = true;
      }
      if (dirty) this.save();
      return p;
    }

    const id = playerId || `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const starter = createStarterInventory();
    const profile = {
      id,
      nickname: cleanName,
      level: 1,
      xp: 0,
      code: 800,
      stones: { fire: 5, water: 5, wind: 5, earth: 5 },
      heroId: 'xyrho',
      cards: starter.cards,
      equipped: starter.equipped,
      stats: { wins: 0, matches: 0, pveClears: 0, kills: 0 },
      pityBonus: 0,
    };
    this.profiles.set(id, profile);
    this.save();
    return profile;
  }

  get(playerId) {
    return this.profiles.get(playerId) || null;
  }

  getEquippedCardObjects(profile) {
    if (!profile) return {};
    const find = (uid) => profile.cards.find((c) => c.uid === uid) || null;
    return {
      weapon: find(profile.equipped?.weapon),
      armor: find(profile.equipped?.armor),
      magic: find(profile.equipped?.magic),
      pet: find(profile.equipped?.pet),
    };
  }

  setHero(playerId, heroId) {
    const p = this.profiles.get(playerId);
    if (!p) return null;
    p.heroId = heroId;
    this.save();
    return p;
  }

  equipCard(playerId, cardUid) {
    const p = this.profiles.get(playerId);
    if (!p) return { ok: false, error: '玩家档案不存在' };
    const card = p.cards.find((c) => c.uid === cardUid);
    if (!card) return { ok: false, error: '未拥有该卡牌' };
    const tpl = CARD_TEMPLATES[card.templateId];
    if (!tpl) return { ok: false, error: '卡牌模板无效' };
    p.equipped[tpl.slot] = card.uid;
    this.save();
    return { ok: true, profile: p };
  }

  upgradeCard(playerId, cardUid) {
    const p = this.profiles.get(playerId);
    if (!p) return { ok: false, error: '玩家档案不存在' };
    const card = p.cards.find((c) => c.uid === cardUid);
    if (!card) return { ok: false, error: '未拥有该卡牌' };
    if (card.level >= 9) return { ok: false, error: '该卡牌已达满级 Lv.9' };

    const tpl = CARD_TEMPLATES[card.templateId];
    const req = UPGRADE_TABLE[card.level];
    if (!req) return { ok: false, error: '强化配置错误' };

    if (p.code < req.codeCost) {
      return { ok: false, error: `Code 不足（需要 ${req.codeCost}）` };
    }
    const el = tpl.element;
    if ((p.stones[el] || 0) < req.stoneCost) {
      return { ok: false, error: `对应元素石不足（需要 ${req.stoneCost}）` };
    }

    p.code -= req.codeCost;
    p.stones[el] -= req.stoneCost;

    const effectiveRate = Math.min(1, req.successRate + (p.pityBonus || 0));
    const success = Math.random() < effectiveRate;
    if (success) {
      card.level += 1;
      p.pityBonus = 0;
    } else {
      // Classic SP feel without frustration: card does not break, gains +10% pity bonus for next attempt
      p.pityBonus = Math.min(0.45, (p.pityBonus || 0) + 0.1);
    }

    this.save();
    return {
      ok: true,
      success,
      newLevel: card.level,
      card,
      pityBonus: p.pityBonus,
      profile: p,
    };
  }

  drawCardPack(playerId, packType = 'standard') {
    const p = this.profiles.get(playerId);
    if (!p) return { ok: false, error: '玩家档案不存在' };
    const cost = packType === 'premium' ? 450 : 220;
    if (p.code < cost) return { ok: false, error: `Code 不足（需要 ${cost}）` };

    p.code -= cost;
    const count = packType === 'premium' ? 3 : 1;
    const drawn = [];

    for (let i = 0; i < count; i++) {
      const tpl = CARD_TEMPLATE_LIST[Math.floor(Math.random() * CARD_TEMPLATE_LIST.length)];
      const roll = Math.random();
      let rarity = 'common';
      if (packType === 'premium') {
        rarity = roll < 0.25 ? 'epic' : roll < 0.72 ? 'rare' : 'common';
      } else {
        rarity = roll < 0.10 ? 'epic' : roll < 0.42 ? 'rare' : 'common';
      }
      const card = {
        uid: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        templateId: tpl.id,
        rarity,
        level: 1,
      };
      p.cards.push(card);
      drawn.push(card);
    }

    this.save();
    return { ok: true, drawn, profile: p };
  }

  buyElementStones(playerId, element) {
    const p = this.profiles.get(playerId);
    if (!p) return { ok: false, error: '玩家档案不存在' };
    if (!ELEMENT_LIST.includes(element)) return { ok: false, error: '无效元素' };
    const cost = 150;
    if (p.code < cost) return { ok: false, error: `Code 不足（需要 ${cost}）` };

    p.code -= cost;
    p.stones[element] = (p.stones[element] || 0) + 5;
    this.save();
    return { ok: true, profile: p };
  }

  dismantleCard(playerId, cardUid) {
    const p = this.profiles.get(playerId);
    if (!p) return { ok: false, error: '玩家档案不存在' };
    const idx = p.cards.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { ok: false, error: '未拥有该卡牌' };

    const card = p.cards[idx];
    if (
      p.equipped.weapon === cardUid ||
      p.equipped.armor === cardUid ||
      p.equipped.magic === cardUid ||
      p.equipped.pet === cardUid
    ) {
      return { ok: false, error: '已装备的卡牌无法分解，请先卸下或替换' };
    }

    const tpl = CARD_TEMPLATES[card.templateId];
    const rarityMult = card.rarity === 'epic' ? 2.5 : card.rarity === 'rare' ? 1.5 : 1;
    const codeGain = Math.round((60 + (card.level - 1) * 45) * rarityMult);
    const stoneGain = Math.max(1, Math.round((1 + card.level * 0.6) * rarityMult));

    p.cards.splice(idx, 1);
    p.code += codeGain;
    if (tpl) {
      p.stones[tpl.element] = (p.stones[tpl.element] || 0) + stoneGain;
    }

    this.save();
    return { ok: true, codeGain, stoneGain, element: tpl?.element || 'fire', profile: p };
  }

  awardMatchReward(playerId, { won, isPve, kills = 0, rewardMult = 1.0 }) {
    const p = this.profiles.get(playerId);
    if (!p) return null;

    const baseCode = isPve ? (won ? 280 : 100) : won ? 220 : 110;
    const codeGain = Math.round((baseCode + kills * 20) * rewardMult);
    const xpGain = Math.round(((won ? 140 : 65) + kills * 15) * rewardMult);

    const stoneEl = ELEMENT_LIST[Math.floor(Math.random() * ELEMENT_LIST.length)];
    const stoneGain = Math.max(1, Math.round((won ? 4 : 2) * rewardMult));

    p.code += codeGain;
    p.stones[stoneEl] = (p.stones[stoneEl] || 0) + stoneGain;
    p.xp += xpGain;
    p.stats.matches += 1;
    p.stats.kills += kills;
    if (won) {
      p.stats.wins += 1;
      if (isPve) p.stats.pveClears += 1;
    }

    let leveledUp = false;
    while (p.xp >= p.level * 220) {
      p.xp -= p.level * 220;
      p.level += 1;
      p.code += 150;
      leveledUp = true;
    }

    // Bonus card drop on PvE victory or lucky PvP victory
    let droppedCard = null;
    const dropChance = isPve ? (won ? 0.85 : 0.2) : won ? 0.35 : 0.1;
    if (Math.random() < dropChance) {
      const tpl = CARD_TEMPLATE_LIST[Math.floor(Math.random() * CARD_TEMPLATE_LIST.length)];
      const roll = Math.random();
      const rarity =
        roll < 0.12 * rewardMult ? 'epic' : roll < 0.45 * rewardMult ? 'rare' : 'common';
      droppedCard = {
        uid: `drop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        templateId: tpl.id,
        rarity,
        level: 1,
      };
      p.cards.push(droppedCard);
    }

    this.save();
    return {
      codeGain,
      xpGain,
      stoneEl,
      stoneGain,
      leveledUp,
      newLevel: p.level,
      droppedCard,
      profile: p,
    };
  }
}

export const profileStore = new ProfileStore();
