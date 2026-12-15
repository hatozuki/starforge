// 機体・装備・アイテム・レシピ・ショップのデータ。数値調整はこのファイルだけで済むようにしてある。

export type Slot = 'primary' | 'secondary' | 'utility' | 'engine' | 'booster' | 'chip' | 'chip2';
export const SLOTS: Slot[] = ['primary', 'secondary', 'utility', 'engine', 'booster', 'chip', 'chip2'];
export const SLOT_JA: Record<Slot, string> = { primary: 'メイン武器', secondary: 'サブ武器', utility: '補助装備', engine: 'エンジン', booster: 'ブースター', chip: '拡張チップ1', chip2: '拡張チップ2' };
/** アイテムが入れる枠（拡張チップは2枠のどちらにも入る） */
export const fitsSlot = (itemSlot: Slot | undefined, slot: Slot) => !!itemSlot && (itemSlot === slot || (itemSlot === 'chip' && slot === 'chip2'));

/** 重さはすべて kg。maxLoad = 重量限界（装備＋貯蔵タンク＋メモリーバンク＋戦利品の合計）。区画ごとにも上限がある */
export interface HullDef { id: string; name: string; hp: number; maxLoad: number; cargoKg: number; tankKg: number; bankKg: number; cargoSlots: number; bankSlots: number; speed: number; turn: number; desc: string; }
export const HULLDEFS: Record<string, HullDef> = {
  arrow: { id: 'arrow', name: 'アロー', hp: 90, maxLoad: 32, cargoKg: 18, tankKg: 5, bankKg: 5, cargoSlots: 12, bankSlots: 4, speed: 335, turn: 11, desc: '速くて身軽。積荷は少なめ' },
  heavy: { id: 'heavy', name: 'ブルワーク', hp: 150, maxLoad: 60, cargoKg: 35, tankKg: 8, bankKg: 5, cargoSlots: 24, bankSlots: 4, speed: 255, turn: 6, desc: '頑丈で大量に積める。重い' },
  twin: { id: 'twin', name: 'ツイン', hp: 115, maxLoad: 48, cargoKg: 25, tankKg: 6, bankKg: 5, cargoSlots: 18, bankSlots: 4, speed: 295, turn: 8, desc: '装備をたくさん積める万能型' },
  seeker: { id: 'seeker', name: 'シーカー', hp: 100, maxLoad: 40, cargoKg: 22, tankKg: 5, bankKg: 5, cargoSlots: 15, bankSlots: 4, speed: 315, turn: 13, desc: '旋回が速く撃ち合いに強い' },
};

export interface ItemDef {
  id: string; name: string; weight: number; price: number;     // weight = 1個の重さ(kg)、price = 店に売るときの値段（0なら売れない）
  slot?: Slot; desc?: string; stats?: PartStats; buy?: number;  // buy = 店で買える値段
}
export interface PartStats {
  dmg?: number; cd?: number; speed?: number; spread?: number; life?: number; ammo?: string;
  kind?: 'bullet' | 'missile' | 'mine' | 'emp' | 'flare' | 'barrier';
  addSpeed?: number; boost?: number; drain?: number; shield?: number; radius?: number;
  addCargo?: number; addBank?: number; addTank?: number; addSlots?: number; addBankSlots?: number; radar?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  // 素材
  ore_iron: { id: 'ore_iron', name: '鉄鉱石', weight: 0.5, price: 4 },
  ore_crystal: { id: 'ore_crystal', name: 'エネルギー結晶', weight: 0.3, price: 12 },
  scrap: { id: 'scrap', name: '機械部品の残骸', weight: 0.8, price: 8 },
  core_chip: { id: 'core_chip', name: '演算コア', weight: 0.1, price: 40 },
  boss_core: { id: 'boss_core', name: 'ガーディアンの動力核', weight: 1.2, price: 150 },
  alloy: { id: 'alloy', name: '合金板', weight: 0.4, price: 16 },
  circuit: { id: 'circuit', name: '回路基板', weight: 0.2, price: 30 },
  // 弾薬
  ammo_missile: { id: 'ammo_missile', name: '追跡ミサイル弾', weight: 0.25, price: 6, buy: 15 },
  ammo_mine: { id: 'ammo_mine', name: '地雷', weight: 0.35, price: 5, buy: 12 },
  // メイン武器
  laser_mk1: { id: 'laser_mk1', name: 'レーザー Mk1', weight: 2.0, price: 20, buy: 60, slot: 'primary', desc: '標準のレーザー',
    stats: { kind: 'bullet', dmg: 8, cd: 0.12, speed: 900, spread: 0.02, life: 0.9 } },
  minigun: { id: 'minigun', name: 'ミニガン', weight: 3.5, price: 80, buy: 260, slot: 'primary', desc: '連射が速いが散らばる',
    stats: { kind: 'bullet', dmg: 4, cd: 0.05, speed: 950, spread: 0.14, life: 0.75 } },
  laser_mk2: { id: 'laser_mk2', name: 'レーザー Mk2', weight: 2.5, price: 140, slot: 'primary', desc: '威力の高いレーザー（製作のみ）',
    stats: { kind: 'bullet', dmg: 12, cd: 0.12, speed: 1000, spread: 0.015, life: 0.9 } },
  // サブ武器
  missile_launcher: { id: 'missile_launcher', name: '追跡ミサイル', weight: 2.5, price: 120, slot: 'secondary', desc: '近くの敵を追う。追跡ミサイル弾を使う',
    stats: { kind: 'missile', dmg: 28, cd: 1.0, speed: 430, life: 2.6, ammo: 'ammo_missile' } },
  mine_layer: { id: 'mine_layer', name: '地雷投下装置', weight: 2.0, price: 90, slot: 'secondary', desc: '後ろに地雷を置く。1秒後に作動',
    stats: { kind: 'mine', dmg: 36, cd: 0.8, radius: 90, life: 60, ammo: 'ammo_mine' } },
  // 補助装備
  emp: { id: 'emp', name: 'EMP', weight: 1.5, price: 150, slot: 'utility', desc: '周囲の敵の武器とブーストを2秒止める',
    stats: { kind: 'emp', cd: 12, radius: 380 } },
  flare: { id: 'flare', name: 'フレア', weight: 1.0, price: 50, buy: 180, slot: 'utility', desc: '追ってくるミサイルを撃ち落とす',
    stats: { kind: 'flare', cd: 8, radius: 650 } },
  barrier: { id: 'barrier', name: 'バリア', weight: 2.0, price: 160, slot: 'utility', desc: '40の盾。3秒被弾しないと回復',
    stats: { kind: 'barrier', shield: 40 } },
  // エンジン・ブースター
  engine_std: { id: 'engine_std', name: '標準エンジン', weight: 1.5, price: 15, buy: 50, slot: 'engine', stats: { addSpeed: 0 } },
  engine_tuned: { id: 'engine_tuned', name: '強化エンジン', weight: 2.0, price: 120, slot: 'engine', desc: '巡航速度+40', stats: { addSpeed: 40 } },
  booster_std: { id: 'booster_std', name: '標準ブースター', weight: 1.0, price: 15, buy: 50, slot: 'booster', stats: { boost: 1.7, drain: 40 } },
  booster_hi: { id: 'booster_hi', name: '高出力ブースター', weight: 1.5, price: 160, slot: 'booster', desc: 'ブースト時の速度が大きい', stats: { boost: 2.05, drain: 50 } },
  // 拡張チップ
  chip_safe: { id: 'chip_safe', name: '保存チップ', weight: 0.1, price: 120, slot: 'chip', desc: 'メモリーバンク +2マス・+2.5kg', stats: { addBank: 2.5, addBankSlots: 2 } },
  chip_cargo: { id: 'chip_cargo', name: '積載拡張チップ', weight: 0.1, price: 90, slot: 'chip', desc: '戦利品・物資保管庫 +6マス・+8kg', stats: { addCargo: 8, addSlots: 6 } },
  chip_tank: { id: 'chip_tank', name: '増設タンクチップ', weight: 0.1, price: 80, slot: 'chip', desc: '貯蔵タンク +2kg', stats: { addTank: 2 } },
  chip_radar: { id: 'chip_radar', name: '索敵チップ', weight: 0.1, price: 70, slot: 'chip', desc: 'レーダーの範囲が2倍', stats: { radar: 2 } },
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
  { id: 'chip_tank', out: 'chip_tank', n: 1, need: { alloy: 3, circuit: 1 } },
];

export type Cargo = Record<string, number>;
export type Equip = Partial<Record<Slot, string>>;
export const DEFAULT_EQUIP: Equip = { primary: 'laser_mk1', engine: 'engine_std', booster: 'booster_std' };
export const START_CREDITS = 300;
/** 燃料満タン(100%)の重さ。燃料は貯蔵タンクの下段に入り、弾薬と重さを分け合う */
export const FUEL_KG = 2.0;
export const itemName = (id: string) => ITEMS[id]?.name ?? id;
/** 中身の重さ(kg)。小数第2位まで */
export const kg = (c: Cargo) => Math.round(Object.entries(c).reduce((w, [k, n]) => w + (ITEMS[k]?.weight ?? 1) * n, 0) * 100) / 100;
export const cargoWeight = kg;
export const fuelKg = (fuelPct: number) => Math.round(fuelPct * FUEL_KG) / 100;
export const isAmmo = (def: string) => def.startsWith('ammo_');

/** 1マスに重ねられる数。部品とチップは1個ずつ */
export const stackOf = (def: string) => (ITEMS[def]?.slot ? 1 : 20);
/** 使っているマスの数 */
export const slotsUsed = (c: Cargo) => Object.entries(c).reduce((n, [d, q]) => n + (q > 0 ? Math.ceil(q / stackOf(d)) : 0), 0);
/** マスの数とkgの両方の上限を見て、あと何個入るか */
export function canFit(c: Cargo, def: string, want: number, slotCap: number, kgCap: number) {
  const w = ITEMS[def]?.weight ?? 1, st = stackOf(def), have = c[def] ?? 0;
  const byKg = Math.floor((kgCap - kg(c)) / w + 1e-9);
  const freeSlots = slotCap - slotsUsed(c), room = (Math.ceil(have / st) * st - have) + Math.max(0, freeSlots) * st;
  return Math.max(0, Math.min(want, byKg, room));
}
export const TANK_SLOTS = 2;      // 貯蔵タンクの弾薬のマス（追跡ミサイル弾・地雷）
export const CHEST_SLOTS = 54;    // 拠点の倉庫（チェスト）の基本のマス

export interface ShipStats {
  hp: number; speed: number; boostSpeed: number; drain: number; turn: number;
  cargoCap: number; tankCap: number; bankCap: number; cargoSlots: number; bankSlots: number; maxLoad: number; equipWeight: number; load: number; radar: number; shield: number;
}
/** 機体と装備と積んでいる物の重さ(kg)から性能を計算する。サーバーと画面の両方で使う。
 *  合計の重さ（装備＋タンク＋メモリーバンク＋戦利品）が重量限界に近いほど遅く、旋回も鈍くなる（最大-27%）。 */
export function shipStats(hull: string, eq: Equip, loadKg: number): ShipStats {
  const h = HULLDEFS[hull] ?? HULLDEFS.arrow;
  const part = (s: Slot) => (eq[s] ? ITEMS[eq[s]!] : undefined);
  const equipWeight = Math.round(SLOTS.reduce((w, s) => w + (part(s)?.weight ?? 0), 0) * 100) / 100;
  const chips = [part('chip')?.stats ?? {}, part('chip2')?.stats ?? {}];
  const sum = (k: keyof PartStats) => chips.reduce((a, c) => a + ((c[k] as number) ?? 0), 0);
  const load = Math.round((equipWeight + loadKg) * 100) / 100;
  const ratio = Math.min(1.3, load / h.maxLoad);
  const slow = 1 - 0.27 * ratio;
  const speed = (h.speed + (part('engine')?.stats?.addSpeed ?? 0)) * slow;
  const b = part('booster')?.stats ?? { boost: 1.4, drain: 45 };
  return {
    hp: h.hp, speed, boostSpeed: speed * (b.boost ?? 1.4), drain: b.drain ?? 45, turn: h.turn * (1 - 0.3 * ratio),
    cargoCap: h.cargoKg + sum('addCargo'), tankCap: h.tankKg + sum('addTank'), bankCap: h.bankKg + sum('addBank'), maxLoad: h.maxLoad,
    cargoSlots: h.cargoSlots + sum('addSlots'), bankSlots: h.bankSlots + sum('addBankSlots'),
    equipWeight, load, radar: 20000 * Math.max(1, ...chips.map(c => c.radar ?? 1)), shield: part('utility')?.stats?.shield ?? 0,
  };
}
