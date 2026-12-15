// 機体・装備・アイテム・レシピ・ショップのデータ。数値調整はこのファイルだけで済むようにしてある。

export type Slot = 'primary' | 'secondary' | 'utility' | 'engine' | 'booster' | 'chip';
export const SLOTS: Slot[] = ['primary', 'secondary', 'utility', 'engine', 'booster', 'chip'];
export const SLOT_JA: Record<Slot, string> = { primary: 'メイン武器', secondary: 'サブ武器', utility: '補助装備', engine: 'エンジン', booster: 'ブースター', chip: '拡張チップ' };

export interface HullDef { id: string; name: string; hp: number; weightCap: number; cargoCap: number; speed: number; turn: number; desc: string; }
export const HULLDEFS: Record<string, HullDef> = {
  arrow: { id: 'arrow', name: 'アロー', hp: 90, weightCap: 26, cargoCap: 30, speed: 335, turn: 11, desc: '速くて身軽。積荷は少なめ' },
  heavy: { id: 'heavy', name: 'ブルワーク', hp: 150, weightCap: 44, cargoCap: 60, speed: 255, turn: 6, desc: '頑丈で大量に積める。重い' },
  twin: { id: 'twin', name: 'ツイン', hp: 115, weightCap: 36, cargoCap: 45, speed: 295, turn: 8, desc: '装備をたくさん積める万能型' },
  seeker: { id: 'seeker', name: 'シーカー', hp: 100, weightCap: 30, cargoCap: 38, speed: 315, turn: 13, desc: '旋回が速く撃ち合いに強い' },
};

export interface ItemDef {
  id: string; name: string; weight: number; price: number;     // price = 店に売るときの値段（0なら売れない）
  slot?: Slot; desc?: string; stats?: PartStats; buy?: number;  // buy = 店で買える値段
}
export interface PartStats {
  dmg?: number; cd?: number; speed?: number; spread?: number; life?: number; ammo?: string;
  kind?: 'bullet' | 'missile' | 'mine' | 'emp' | 'flare' | 'barrier';
  addSpeed?: number; boost?: number; drain?: number; shield?: number; radius?: number;
  addCargo?: number; addSafe?: number; radar?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  // 素材
  ore_iron: { id: 'ore_iron', name: '鉄鉱石', weight: 1, price: 4 },
  ore_crystal: { id: 'ore_crystal', name: 'エネルギー結晶', weight: 1, price: 12 },
  scrap: { id: 'scrap', name: '機械部品の残骸', weight: 2, price: 8 },
  core_chip: { id: 'core_chip', name: '演算コア', weight: 1, price: 40 },
  boss_core: { id: 'boss_core', name: 'ガーディアンの動力核', weight: 2, price: 150 },
  alloy: { id: 'alloy', name: '合金板', weight: 1, price: 16 },
  circuit: { id: 'circuit', name: '回路基板', weight: 1, price: 30 },
  // 弾薬
  ammo_missile: { id: 'ammo_missile', name: '追跡ミサイル弾', weight: 1, price: 6, buy: 15 },
  ammo_mine: { id: 'ammo_mine', name: '地雷', weight: 1, price: 5, buy: 12 },
  // メイン武器
  laser_mk1: { id: 'laser_mk1', name: 'レーザー Mk1', weight: 4, price: 20, buy: 60, slot: 'primary', desc: '標準のレーザー',
    stats: { kind: 'bullet', dmg: 8, cd: 0.12, speed: 900, spread: 0.02, life: 0.9 } },
  minigun: { id: 'minigun', name: 'ミニガン', weight: 7, price: 80, buy: 260, slot: 'primary', desc: '連射が速いが散らばる',
    stats: { kind: 'bullet', dmg: 4, cd: 0.05, speed: 950, spread: 0.14, life: 0.75 } },
  laser_mk2: { id: 'laser_mk2', name: 'レーザー Mk2', weight: 5, price: 140, slot: 'primary', desc: '威力の高いレーザー（製作のみ）',
    stats: { kind: 'bullet', dmg: 12, cd: 0.12, speed: 1000, spread: 0.015, life: 0.9 } },
  // サブ武器
  missile_launcher: { id: 'missile_launcher', name: '追跡ミサイル', weight: 5, price: 120, slot: 'secondary', desc: '近くの敵を追う。追跡ミサイル弾を使う',
    stats: { kind: 'missile', dmg: 28, cd: 1.0, speed: 430, life: 2.6, ammo: 'ammo_missile' } },
  mine_layer: { id: 'mine_layer', name: '地雷投下装置', weight: 4, price: 90, slot: 'secondary', desc: '後ろに地雷を置く。1秒後に作動',
    stats: { kind: 'mine', dmg: 36, cd: 0.8, radius: 90, life: 60, ammo: 'ammo_mine' } },
  // 補助装備
  emp: { id: 'emp', name: 'EMP', weight: 3, price: 150, slot: 'utility', desc: '周囲の敵の武器とブーストを2秒止める',
    stats: { kind: 'emp', cd: 12, radius: 380 } },
  flare: { id: 'flare', name: 'フレア', weight: 2, price: 50, buy: 180, slot: 'utility', desc: '追ってくるミサイルを撃ち落とす',
    stats: { kind: 'flare', cd: 8, radius: 650 } },
  barrier: { id: 'barrier', name: 'バリア', weight: 4, price: 160, slot: 'utility', desc: '40の盾。3秒被弾しないと回復',
    stats: { kind: 'barrier', shield: 40 } },
  // エンジン・ブースター
  engine_std: { id: 'engine_std', name: '標準エンジン', weight: 3, price: 15, buy: 50, slot: 'engine', stats: { addSpeed: 0 } },
  engine_tuned: { id: 'engine_tuned', name: '強化エンジン', weight: 4, price: 120, slot: 'engine', desc: '巡航速度+40', stats: { addSpeed: 40 } },
  booster_std: { id: 'booster_std', name: '標準ブースター', weight: 2, price: 15, buy: 50, slot: 'booster', stats: { boost: 1.7, drain: 40 } },
  booster_hi: { id: 'booster_hi', name: '高出力ブースター', weight: 3, price: 160, slot: 'booster', desc: 'ブースト時の速度が大きい', stats: { boost: 2.05, drain: 50 } },
  // 拡張チップ
  chip_safe: { id: 'chip_safe', name: '保存チップ', weight: 0, price: 120, slot: 'chip', desc: '安全保持欄 +1', stats: { addSafe: 1 } },
  chip_cargo: { id: 'chip_cargo', name: '積載拡張チップ', weight: 0, price: 90, slot: 'chip', desc: '積荷 +15', stats: { addCargo: 15 } },
  chip_radar: { id: 'chip_radar', name: '索敵チップ', weight: 0, price: 70, slot: 'chip', desc: 'レーダーの範囲が2倍', stats: { radar: 2 } },
};

export interface Recipe { id: string; out: string; n: number; need: Record<string, number>; }
export const RECIPES: Recipe[] = [
  { id: 'alloy', out: 'alloy', n: 1, need: { ore_iron: 3 } },
  { id: 'circuit', out: 'circuit', n: 1, need: { scrap: 2, ore_crystal: 1 } },
  { id: 'ammo_missile', out: 'ammo_missile', n: 5, need: { alloy: 2, ore_crystal: 1 } },
  { id: 'ammo_mine', out: 'ammo_mine', n: 5, need: { alloy: 2, scrap: 1 } },
  { id: 'minigun', out: 'minigun', n: 1, need: { alloy: 4, circuit: 2 } },
  { id: 'laser_mk2', out: 'laser_mk2', n: 1, need: { alloy: 3, circuit: 2, core_chip: 1 } },
  { id: 'missile_launcher', out: 'missile_launcher', n: 1, need: { alloy: 3, circuit: 3 } },
  { id: 'mine_layer', out: 'mine_layer', n: 1, need: { alloy: 4, circuit: 1 } },
  { id: 'emp', out: 'emp', n: 1, need: { circuit: 2, core_chip: 2 } },
  { id: 'flare', out: 'flare', n: 1, need: { alloy: 2, circuit: 1 } },
  { id: 'barrier', out: 'barrier', n: 1, need: { circuit: 3, core_chip: 1 } },
  { id: 'engine_tuned', out: 'engine_tuned', n: 1, need: { alloy: 5, circuit: 2 } },
  { id: 'booster_hi', out: 'booster_hi', n: 1, need: { alloy: 3, circuit: 2, boss_core: 1 } },
  { id: 'chip_safe', out: 'chip_safe', n: 1, need: { core_chip: 2, circuit: 2 } },
  { id: 'chip_cargo', out: 'chip_cargo', n: 1, need: { alloy: 4, core_chip: 1 } },
  { id: 'chip_radar', out: 'chip_radar', n: 1, need: { circuit: 2, core_chip: 1 } },
];

export type Cargo = Record<string, number>;
export type Equip = Partial<Record<Slot, string>>;
export const DEFAULT_EQUIP: Equip = { primary: 'laser_mk1', engine: 'engine_std', booster: 'booster_std' };
export const START_CREDITS = 300;
export const SAFE_STACK_MAX = 10;
export const itemName = (id: string) => ITEMS[id]?.name ?? id;
export const cargoWeight = (c: Cargo) => Object.entries(c).reduce((w, [k, n]) => w + (ITEMS[k]?.weight ?? 1) * n, 0);

export interface ShipStats {
  hp: number; speed: number; boostSpeed: number; drain: number; turn: number;
  cargoCap: number; weightCap: number; equipWeight: number; load: number; safeSlots: number; radar: number; shield: number;
}
/** 機体と装備と積荷の重さから性能を計算する。サーバーと画面の両方で使う。
 *  重さ = 装備の重さ + 積荷の重さ×0.5。重さが上限に近いほど遅く、旋回も鈍くなる（最大-35%）。 */
export function shipStats(hull: string, eq: Equip, cargoW: number, safeBase = 1): ShipStats {
  const h = HULLDEFS[hull] ?? HULLDEFS.arrow;
  const part = (s: Slot) => (eq[s] ? ITEMS[eq[s]!] : undefined);
  const equipWeight = SLOTS.reduce((w, s) => w + (part(s)?.weight ?? 0), 0);
  const chip = part('chip')?.stats ?? {};
  const load = equipWeight + cargoW * 0.5;
  const ratio = Math.min(1.3, load / h.weightCap);
  const slow = 1 - 0.27 * ratio;
  const speed = (h.speed + (part('engine')?.stats?.addSpeed ?? 0)) * slow;
  const b = part('booster')?.stats ?? { boost: 1.4, drain: 45 };
  return {
    hp: h.hp, speed, boostSpeed: speed * (b.boost ?? 1.4), drain: b.drain ?? 45, turn: h.turn * (1 - 0.3 * ratio),
    cargoCap: h.cargoCap + (chip.addCargo ?? 0), weightCap: h.weightCap, equipWeight, load,
    safeSlots: safeBase + (chip.addSafe ?? 0), radar: 20000 * (chip.radar ?? 1), shield: part('utility')?.stats?.shield ?? 0,
  };
}
