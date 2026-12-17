// 機体・装備・アイテム・レシピ・ショップのデータ。数値調整はこのファイルだけで済むようにしてある。

/** 機体は全員共通。左の翼・中央・右の翼の3ブロックに枠がある（図のとおり）
 *  先端: 攻撃と防御が1つずつ ×3、左右の翼の胴: カスタム ×2、中央の下: エンジン・ブースター・後部防御 */
import { SKINS, lvFuel, lvHp, skinItem } from './progress';
/** バリア1つぶんのシールド耐久。受けたダメージがこれを超えると割れる */
export const SHIELD_HP = 70;
/** 攻撃を受けない時間がこの秒数続くと、割れたシールドが回復する */
export const SHIELD_REGEN_SEC = 30;
export type Slot = 'atkL' | 'atkC' | 'atkR' | 'defL' | 'defC' | 'defR' | 'defB' | 'cusL' | 'cusR' | 'engine' | 'booster' | 'chip1' | 'chip2' | 'chip3' | 'chip4' | 'chip5';
export const SLOTS: Slot[] = ['atkL', 'atkC', 'atkR', 'defL', 'defC', 'defR', 'defB', 'cusL', 'cusR', 'engine', 'booster', 'chip1', 'chip2', 'chip3', 'chip4', 'chip5'];
/** 機体に付ける部品の枠（重量限界に数える）。拡張チップ3枠は持ち物欄の拡張なので別 */
export const FRAME_SLOTS: Slot[] = SLOTS.filter(s => !s.startsWith('chip'));
export const CHIP_SLOTS: Slot[] = ['chip1', 'chip2', 'chip3', 'chip4', 'chip5'];
export type PartKind = 'atk' | 'def' | 'cus' | 'engine' | 'booster' | 'chip';
export const KIND_OF: Record<Slot, PartKind> = { atkL: 'atk', atkC: 'atk', atkR: 'atk', defL: 'def', defC: 'def', defR: 'def', defB: 'def', cusL: 'cus', cusR: 'cus', engine: 'engine', booster: 'booster', chip1: 'chip', chip2: 'chip', chip3: 'chip', chip4: 'chip', chip5: 'chip' };
export const KIND_JA: Record<PartKind, string> = { atk: '攻撃', def: '防御', cus: 'カスタム', engine: 'エンジン', booster: 'ブースター', chip: '拡張チップ' };
export const SLOT_JA: Record<Slot, string> = {
  atkL: '左翼の攻撃', atkC: '機首の攻撃', atkR: '右翼の攻撃', defL: '左翼の防御', defC: '機首の防御', defR: '右翼の防御', defB: '後部の防御',
  cusL: '左翼のカスタム', cusR: '右翼のカスタム', engine: 'エンジン', booster: 'ブースター', chip1: '拡張チップ1', chip2: '拡張チップ2', chip3: '拡張チップ3', chip4: '拡張チップ4', chip5: '拡張チップ5',
};
/** アイテムがその枠に付けられるか。フレアは後部の防御枠だけ */
export const fitsSlot = (def: string | undefined, slot: Slot) => {
  const it = def ? item(def) : undefined;
  if (!it?.part || it.part !== KIND_OF[slot]) return false;
  if (it.rearOnly && slot !== 'defB') return false;
  return true;
};
/** 部品の重さは全部同じ。何を付けるかで個性を出す */
export const PART_KG = 1.0;
/** 共通機体の性能（部品なし） */
export const FRAME = { hp: 120, equipKg: 9, speed: 230, turn: 8, cargoKg: 25, cargoSlots: 18, tankKg: 6, tankSlots: 2, bankKg: 5, bankSlots: 4, boost: 1.25, drain: 45 };
/** アウトフィッターに保存できる機体のセットの数 */
export const LOADOUT_SLOTS = 10;
/** 攻撃枠を武器の種類ごとにまとめる。同じ武器は1つのボタンで一緒に撃つ（ボタンは最大3つ） */
/** ボタンをまとめる単位。レーザー系は1つにまとめる */
export const weaponFamily = (d: string) => { const b = baseOf(d); return b === 'laser_mk2' ? 'laser_mk1' : b; };
export function weaponGroups(eq: Equip): { def: string; slots: Slot[] }[] {
  const out: { def: string; slots: Slot[] }[] = [];
  for (const s of ['atkC', 'atkL', 'atkR'] as Slot[]) {
    const d = eq[s]; if (!d) continue;
    // 同じ武器なら個体値が違っても1つのボタン。レーザーとレーザー Mk2 も同じボタン（撃つ弾はそれぞれの枠の武器のもの）
    const g = out.find(o => weaponFamily(o.def) === weaponFamily(d)); if (g) g.slots.push(s); else out.push({ def: d, slots: [s] });
  }
  return out;
}
/** 方向（機体から見た被弾の向き）→ その方向を守る防御枠 */
export const DIR_SLOT: Slot[] = ['defC', 'defR', 'defB', 'defL'];   // 0前 1右 2後ろ 3左

export interface ItemDef {
  id: string; name: string; weight: number; price: number;     // weight = 1個の重さ(kg)、price = 店に売るときの値段（0なら売れない）
  part?: PartKind; rearOnly?: boolean; desc?: string; stats?: PartStats; buy?: number;  // part = 部品の種類、buy = 店で買える値段
  /** 1つずつの部品だけ: レアリティ(0コモン〜4レジェンダリー)と、性能ごとの個体値(0〜100) */
  rarity?: number; iv?: Partial<Record<keyof PartStats, number>>; base?: string;
}
export interface PartStats {
  dmg?: number; cd?: number; speed?: number; spread?: number; life?: number; ammo?: string;
  kind?: 'bullet' | 'missile' | 'mine' | 'emp' | 'flare' | 'barrier'; aim?: boolean; guard?: number;
  addSpeed?: number; boost?: number; drain?: number; shield?: number; radius?: number;
  addCargo?: number; addBank?: number; addTank?: number; addSlots?: number; addBankSlots?: number; addTankSlots?: number; radar?: number; turnMul?: number; addEquipKg?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  // 素材
  // 原料（敵・宝箱から）
  ore_iron: { id: 'ore_iron', name: '鉄鉱石', weight: 0.5, price: 4 },
  ore_copper: { id: 'ore_copper', name: '銅鉱石', weight: 0.5, price: 6 },
  ore_titan: { id: 'ore_titan', name: 'チタン鉱石', weight: 0.6, price: 18 },
  ore_crystal: { id: 'ore_crystal', name: 'エネルギー結晶', weight: 0.3, price: 12 },
  scrap: { id: 'scrap', name: '機械部品の残骸', weight: 0.8, price: 8 },
  bio_tissue: { id: 'bio_tissue', name: '生体組織', weight: 0.3, price: 7 },
  plasma_gel: { id: 'plasma_gel', name: 'プラズマジェル', weight: 0.2, price: 22 },
  core_chip: { id: 'core_chip', name: '演算コア', weight: 0.1, price: 40 },
  boss_core: { id: 'boss_core', name: 'ガーディアンの動力核', weight: 1.2, price: 150 },
  // 中間素材（製作で作る）
  alloy: { id: 'alloy', name: '合金板', weight: 0.4, price: 20 },
  copper_wire: { id: 'copper_wire', name: '銅線', weight: 0.2, price: 22 },
  titan_plate: { id: 'titan_plate', name: 'チタン装甲板', weight: 0.6, price: 90 },
  circuit: { id: 'circuit', name: '回路基板', weight: 0.2, price: 70 },
  power_cell: { id: 'power_cell', name: '蓄電セル', weight: 0.3, price: 75 },
  bio_polymer: { id: 'bio_polymer', name: '生体ポリマー', weight: 0.3, price: 45 },
  servo: { id: 'servo', name: 'サーボ機構', weight: 0.5, price: 160 },
  focus_lens: { id: 'focus_lens', name: '収束レンズ', weight: 0.2, price: 120 },
  quantum_proc: { id: 'quantum_proc', name: '量子プロセッサ', weight: 0.1, price: 420 },
  shield_emitter: { id: 'shield_emitter', name: 'シールド発生器', weight: 0.4, price: 380 },
  // 弾薬
  ammo_missile: { id: 'ammo_missile', name: '追跡ミサイル弾', weight: 0.25, price: 6, buy: 39 },
  ammo_mine: { id: 'ammo_mine', name: '地雷', weight: 0.35, price: 5, buy: 31 },
  // 攻撃（左翼・機首・右翼の先端に付ける）
  laser_mk1: { id: 'laser_mk1', name: 'レーザー', weight: PART_KG, price: 20, buy: 210, part: 'atk', desc: '機首の向きへ撃つ標準の武器',
    stats: { kind: 'bullet', dmg: 8, cd: 0.14, speed: 900, spread: 0.02, life: 0.9 } },
  laser_mk2: { id: 'laser_mk2', name: 'レーザー Mk2', weight: PART_KG, price: 140, part: 'atk', desc: '威力の高いレーザー（製作のみ）',
    stats: { kind: 'bullet', dmg: 12, cd: 0.14, speed: 1000, spread: 0.015, life: 0.9 } },
  minigun: { id: 'minigun', name: 'ミニガン', weight: PART_KG, price: 80, buy: 910, part: 'atk', desc: '連射が速いが散らばる',
    stats: { kind: 'bullet', dmg: 4, cd: 0.06, speed: 950, spread: 0.14, life: 0.75 } },
  cannon: { id: 'cannon', name: '固定砲台', weight: PART_KG, price: 100, buy: 1120, part: 'atk', desc: '正面にしか撃てないが一発が重い',
    stats: { kind: 'bullet', dmg: 24, cd: 0.55, speed: 1150, spread: 0, life: 1.0 } },
  aim_gun: { id: 'aim_gun', name: '手動照準砲', weight: PART_KG, price: 90, buy: 980, part: 'atk', desc: '機首の向きに関係なく、狙った方向（マウス・右スティック）へ撃つ。威力は弱め',
    stats: { kind: 'bullet', aim: true, dmg: 6, cd: 0.18, speed: 900, spread: 0.03, life: 0.85 } },
  missile_launcher: { id: 'missile_launcher', name: '追跡ミサイル', weight: PART_KG, price: 120, part: 'atk', desc: '近くの敵を追う。追跡ミサイル弾を使う',
    stats: { kind: 'missile', dmg: 28, cd: 1.0, speed: 430, life: 2.6, ammo: 'ammo_missile' } },
  mine_layer: { id: 'mine_layer', name: '地雷', weight: PART_KG, price: 90, part: 'atk', desc: '後ろに地雷を置く。1秒後に作動。地雷弾を使う',
    stats: { kind: 'mine', dmg: 36, cd: 0.8, radius: 90, life: 60, ammo: 'ammo_mine' } },
  emp: { id: 'emp', name: 'EMP', weight: PART_KG, price: 150, part: 'atk', desc: '周りの敵の武器とブーストを2秒止める',
    stats: { kind: 'emp', cd: 12, radius: 380 } },
  // 防御（先端と後部）
  barrier: { id: 'barrier', name: 'バリア', weight: PART_KG, price: 160, part: 'def', desc: '付けた方向から受けるダメージを45%減らす。ダメージを受けすぎると割れ、30秒攻撃を受けなければ回復（機首=前、左翼=左、右翼=右、後部=後ろ）',
    stats: { kind: 'barrier', guard: 0.45 } },
  flare: { id: 'flare', name: 'フレア', weight: PART_KG, price: 50, buy: 630, part: 'def', rearOnly: true, desc: '追ってくるミサイルを自動で撃ち落とす（8秒ごと）。後部の防御枠だけ',
    stats: { kind: 'flare', cd: 8, radius: 650 } },
  // エンジン・ブースター（中央の下）
  engine_std: { id: 'engine_std', name: '標準エンジン', weight: PART_KG, price: 15, buy: 175, part: 'engine', desc: '巡航速度+60', stats: { addSpeed: 60 } },
  engine_tuned: { id: 'engine_tuned', name: '強化エンジン', weight: PART_KG, price: 120, part: 'engine', desc: '機動力UP：巡航速度+100', stats: { addSpeed: 100 } },
  booster_std: { id: 'booster_std', name: '標準ブースター', weight: PART_KG, price: 15, buy: 175, part: 'booster', desc: 'ブースト時の速度×1.7', stats: { boost: 1.7, drain: 40 } },
  booster_hi: { id: 'booster_hi', name: '高出力ブースター', weight: PART_KG, price: 160, part: 'booster', desc: 'スピードUP：ブースト時の速度×2.05', stats: { boost: 2.05, drain: 50 } },
  // カスタム（左右の翼の胴）
  cus_turn: { id: 'cus_turn', name: '旋回モジュール', weight: PART_KG, price: 90, buy: 1050, part: 'cus', desc: '旋回UP：機首の向きを変える速さ×1.6', stats: { turnMul: 1.6 } },
  cus_load: { id: 'cus_load', name: '重量限界拡張', weight: PART_KG, price: 110, buy: 1190, part: 'cus', desc: '重量限界UP：装備できる重さ+3kg', stats: { addEquipKg: 3 } },
  chip_radar: { id: 'chip_radar', name: '索敵モジュール', weight: PART_KG, price: 70, part: 'cus', desc: 'レーダーの範囲が2倍', stats: { radar: 2 } },
  // 拡張チップ（持ち物欄を広げる。3枠。機体の重量限界には数えない）
  chip_bank_slot: { id: 'chip_bank_slot', name: 'メモリーバンク スロット拡張', weight: 0.1, price: 100, buy: 1155, part: 'chip', desc: 'メモリーバンク +2マス', stats: { addBankSlots: 2 } },
  chip_bank_kg: { id: 'chip_bank_kg', name: 'メモリーバンク 重量UP', weight: 0.1, price: 100, buy: 1155, part: 'chip', desc: 'メモリーバンク +2.5kg', stats: { addBank: 2.5 } },
  chip_cargo_slot: { id: 'chip_cargo_slot', name: '戦利品保管庫 スロット拡張', weight: 0.1, price: 80, buy: 910, part: 'chip', desc: '戦利品・物資保管庫 +6マス', stats: { addSlots: 6 } },
  chip_cargo_kg: { id: 'chip_cargo_kg', name: '戦利品保管庫 重量UP', weight: 0.1, price: 80, buy: 910, part: 'chip', desc: '戦利品・物資保管庫 +8kg', stats: { addCargo: 8 } },
  chip_tank_slot: { id: 'chip_tank_slot', name: '貯蔵タンク スロット拡張', weight: 0.1, price: 80, buy: 910, part: 'chip', desc: '貯蔵タンクの弾薬 +1マス', stats: { addTankSlots: 1 } },
  chip_tank_kg: { id: 'chip_tank_kg', name: '貯蔵タンク 重量UP', weight: 0.1, price: 80, buy: 910, part: 'chip', desc: '貯蔵タンク +2kg', stats: { addTank: 2 } },
};

export interface Recipe { id: string; out: string; n: number; need: Record<string, number>; }
/**
 * 製作の表。原料 → 中間素材 → 部品 と枝分かれする（銅線や蓄電セルなど、いろいろな部品に使う素材がある）
 *   鉄鉱石 → 合金板 ─┐            銅鉱石 → 銅線 ─┬→ 回路基板（＋残骸・結晶）
 *   チタン鉱石＋合金板 → チタン装甲板    結晶＋銅線 → 蓄電セル     生体組織＋結晶 → 生体ポリマー
 *   合金板＋回路基板＋銅線 → サーボ機構   結晶＋プラズマジェル → 収束レンズ
 *   演算コア＋回路基板＋蓄電セル → 量子プロセッサ   蓄電セル＋プラズマジェル＋回路基板 → シールド発生器
 */
export const RECIPES: Recipe[] = [
  // 中間素材
  { id: 'alloy', out: 'alloy', n: 1, need: { ore_iron: 4 } },
  { id: 'copper_wire', out: 'copper_wire', n: 1, need: { ore_copper: 3 } },
  { id: 'titan_plate', out: 'titan_plate', n: 1, need: { ore_titan: 3, alloy: 2 } },
  { id: 'circuit', out: 'circuit', n: 1, need: { scrap: 3, copper_wire: 2, ore_crystal: 1 } },
  { id: 'power_cell', out: 'power_cell', n: 1, need: { ore_crystal: 4, copper_wire: 2 } },
  { id: 'bio_polymer', out: 'bio_polymer', n: 1, need: { bio_tissue: 5, ore_crystal: 1 } },
  { id: 'servo', out: 'servo', n: 1, need: { alloy: 3, circuit: 1, copper_wire: 2 } },
  { id: 'focus_lens', out: 'focus_lens', n: 1, need: { ore_crystal: 5, plasma_gel: 2 } },
  { id: 'quantum_proc', out: 'quantum_proc', n: 1, need: { core_chip: 2, circuit: 3, power_cell: 2 } },
  { id: 'shield_emitter', out: 'shield_emitter', n: 1, need: { power_cell: 3, plasma_gel: 3, circuit: 2 } },
  // 弾薬
  { id: 'ammo_missile', out: 'ammo_missile', n: 5, need: { alloy: 2, power_cell: 1, copper_wire: 1 } },
  { id: 'ammo_mine', out: 'ammo_mine', n: 5, need: { alloy: 3, scrap: 2, bio_polymer: 1 } },
  // 攻撃
  { id: 'minigun', out: 'minigun', n: 1, need: { servo: 3, alloy: 8, circuit: 2 } },
  { id: 'cannon', out: 'cannon', n: 1, need: { titan_plate: 4, servo: 2, alloy: 6 } },
  { id: 'aim_gun', out: 'aim_gun', n: 1, need: { servo: 2, focus_lens: 2, circuit: 3 } },
  { id: 'laser_mk2', out: 'laser_mk2', n: 1, need: { focus_lens: 3, power_cell: 3, circuit: 3, core_chip: 2 } },
  { id: 'missile_launcher', out: 'missile_launcher', n: 1, need: { servo: 2, circuit: 4, titan_plate: 2, power_cell: 2 } },
  { id: 'mine_layer', out: 'mine_layer', n: 1, need: { servo: 2, alloy: 8, bio_polymer: 3 } },
  { id: 'emp', out: 'emp', n: 1, need: { quantum_proc: 1, power_cell: 4, copper_wire: 6 } },
  // 防御
  { id: 'flare', out: 'flare', n: 1, need: { alloy: 4, power_cell: 1, plasma_gel: 2 } },
  { id: 'barrier', out: 'barrier', n: 1, need: { shield_emitter: 2, titan_plate: 3, quantum_proc: 1 } },
  // 機動
  { id: 'engine_tuned', out: 'engine_tuned', n: 1, need: { servo: 3, titan_plate: 3, power_cell: 3 } },
  { id: 'booster_hi', out: 'booster_hi', n: 1, need: { boss_core: 1, servo: 2, power_cell: 4, titan_plate: 2 } },
  // カスタム
  { id: 'cus_turn', out: 'cus_turn', n: 1, need: { servo: 4, circuit: 2, bio_polymer: 2 } },
  { id: 'cus_load', out: 'cus_load', n: 1, need: { titan_plate: 4, servo: 2, core_chip: 1 } },
  { id: 'chip_radar', out: 'chip_radar', n: 1, need: { focus_lens: 2, quantum_proc: 1 } },
  // 拡張チップ
  { id: 'chip_bank_slot', out: 'chip_bank_slot', n: 1, need: { quantum_proc: 1, circuit: 3 } },
  { id: 'chip_bank_kg', out: 'chip_bank_kg', n: 1, need: { titan_plate: 3, core_chip: 1 } },
  { id: 'chip_cargo_slot', out: 'chip_cargo_slot', n: 1, need: { servo: 2, circuit: 2, core_chip: 1 } },
  { id: 'chip_cargo_kg', out: 'chip_cargo_kg', n: 1, need: { titan_plate: 2, alloy: 6 } },
  { id: 'chip_tank_slot', out: 'chip_tank_slot', n: 1, need: { circuit: 3, copper_wire: 4, power_cell: 1 } },
  { id: 'chip_tank_kg', out: 'chip_tank_kg', n: 1, need: { titan_plate: 2, power_cell: 2 } },
];

export type Cargo = Record<string, number>;
export type Equip = Partial<Record<Slot, string>>;
export const DEFAULT_EQUIP: Equip = { atkC: 'laser_mk1', engine: 'engine_std', booster: 'booster_std' };
export const START_CREDITS = 300;
/** 燃料満タン(100%)の重さ。燃料は貯蔵タンクの下段に入り、弾薬と重さを分け合う */
export const FUEL_KG = 2.0;
// ======================= レアリティと個体値 =======================
// 部品は1つずつ別物。アイテムの名前（キー）に「元の部品~レアリティ~種」を入れて、種から性能を毎回同じに計算する。
// 例: laser_mk1~3~k2x9a = エピックのレーザー。数で数える仕組み（倉庫・取引所など）はそのまま使える。
export const RARITY = ['コモン', 'アンコモン', 'レア', 'エピック', 'レジェンダリー'] as const;
export const RARITY_COLOR = ['#b8c4d4', '#5be37d', '#4fb3ff', '#c77dff', '#ffb547'];
/** 個体値は0〜100。レアリティごとの範囲は重ならない（コモン0〜19、アンコモン20〜39 … レジェンダリー80〜100） */
export const IV_BAND = (r: number) => [r * 20, r === 4 ? 100 : r * 20 + 19] as const;
export const baseOf = (key: string) => key.split('~')[0];
/** 個体値で変わる性能と、0〜100 を実際の倍率にする式（良いほど値が大きい/クールダウンは短い） */
const ROLL: Partial<Record<keyof PartStats, { ja: string; f: (base: number, q: number) => number; unit?: string; lowGood?: boolean; int?: boolean }>> = {
  dmg: { ja: '攻撃力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  cd: { ja: 'クールダウン（連射の間隔）', f: (b, q) => Math.round(b * (1.2 - 0.4 * q) * 1000) / 1000, unit: '秒', lowGood: true },
  radius: { ja: '効果範囲', f: (b, q) => Math.round(b * (0.85 + 0.35 * q)) },
  guard: { ja: 'ダメージ軽減', f: (b, q) => Math.round((b + (q - 0.5) * 0.2) * 100) / 100 },
  addSpeed: { ja: '巡航速度', f: (b, q) => Math.round(b * (0.7 + 0.6 * q)) },
  boost: { ja: 'ブースト倍率', f: (b, q) => Math.round((1 + (b - 1) * (0.8 + 0.4 * q)) * 100) / 100 },
  drain: { ja: 'ブーストの消費', f: (b, q) => Math.round(b * (1.15 - 0.3 * q)), lowGood: true },
  turnMul: { ja: '旋回性能', f: (b, q) => Math.round((1 + (b - 1) * (0.6 + 0.8 * q)) * 100) / 100 },
  addEquipKg: { ja: '重量限界', f: (b, q) => Math.round(b * (0.67 + 0.67 * q) * 2) / 2, unit: 'kg' },
  addSlots: { ja: '保管庫のマス', f: (b, q) => Math.max(1, Math.round(b * (0.7 + 0.6 * q))), int: true },
  addBankSlots: { ja: 'メモリーバンクのマス', f: (b, q) => Math.max(1, Math.round(b * (0.7 + 0.6 * q))), int: true },
  addTankSlots: { ja: '貯蔵タンクのマス', f: (b, q) => Math.max(1, Math.round(b * (0.5 + 1.1 * q))), int: true },
  addCargo: { ja: '保管庫の重さ', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 2) / 2, unit: 'kg' },
  addBank: { ja: 'メモリーバンクの重さ', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 2) / 2, unit: 'kg' },
  addTank: { ja: '貯蔵タンクの重さ', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 2) / 2, unit: 'kg' },
  radar: { ja: 'レーダー範囲', f: (b, q) => Math.round((1 + (b - 1) * (0.7 + 0.6 * q)) * 100) / 100, unit: '倍' },
};
export const STAT_JA = ROLL;
const seedRng = (seed: string) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };
const itemCache = new Map<string, ItemDef | undefined>();
/** アイテムの定義。部品なら、キーに入っているレアリティと個体値で性能を計算したもの。元の部品だけのキー（古い物）はコモンの中くらい */
export function item(key: string): ItemDef | undefined {
  if (itemCache.has(key)) return itemCache.get(key);
  const [b, rs, seed] = key.split('~'), base = ITEMS[b];
  if (base && key !== b && !(base.part && /^[0-4]$/.test(rs ?? '') && /^[0-9a-z]{1,8}$/.test(seed ?? ''))) { itemCache.set(key, undefined); return undefined; }
  let out: ItemDef | undefined = base;
  if (base?.part && base.stats && seed) {   // 種のない元の部品（最初の装備・古い物）は「標準品」: 元の性能そのまま
    const r = Math.max(0, Math.min(4, Number(rs ?? 0) | 0)), [lo, hi] = IV_BAND(r), rnd = seedRng(seed ?? 'std');
    const stats: PartStats = { ...base.stats }, iv: ItemDef['iv'] = {};
    for (const k of Object.keys(base.stats) as (keyof PartStats)[]) {
      const R = ROLL[k], v = base.stats[k]; if (!R || typeof v !== 'number') continue;
      const val = Math.round(lo + rnd() * (hi - lo));
      iv[k] = val; (stats as any)[k] = R.f(v, val / 100);
    }
    const rr = r;
    out = { ...base, id: key, base: b, stats, iv, rarity: rr, price: Math.round(base.price * (1 + rr * 0.75)) };   // 売値はレアリティで上がる
  }
  if (itemCache.size > 5000) itemCache.clear();
  itemCache.set(key, out); return out;
}
/** レアリティを引く。luck が大きいほど高いレアリティが出やすい（敵のレベルや製作） */
export function rollRarity(rnd: () => number, luck = 0) {
  const w = [60, 26, 10, 3.4, 0.6].map((x, i) => x * (1 + luck * i * 0.35)), t = w.reduce((a, b) => a + b, 0);
  let x = rnd() * t; for (let i = 0; i < 5; i++) { if ((x -= w[i]) < 0) return i; } return 0;
}
/** レアリティごとの確率(%)。製作は luck=1 */
export function rarityOdds(luck = 0) { const w = [60, 26, 10, 3.4, 0.6].map((x, i) => x * (1 + luck * i * 0.35)), t = w.reduce((a, b) => a + b, 0); return w.map(x => Math.round(x / t * 1000) / 10); }
/** 部品1つぶんのキーを作る（レアリティと種）。部品でない物はそのまま */
export function rollKey(base: string, rnd: () => number, luck = 0, rarity?: number) {
  if (!ITEMS[base]?.part) return base;
  return `${base}~${rarity ?? rollRarity(rnd, luck)}~${Math.floor(rnd() * 2 ** 36).toString(36)}`;
}
export const itemName = (id: string) => item(id)?.name ?? id;
/** 中身の重さ(kg)。小数第2位まで */
export const kg = (c: Cargo) => Math.round(Object.entries(c).reduce((w, [k, n]) => w + (item(k)?.weight ?? 1) * n, 0) * 100) / 100;
export const fuelKg = (fuelPct: number) => Math.round(fuelPct * FUEL_KG) / 100;
export const isAmmo = (def: string) => def.startsWith('ammo_');

/** 1マスに重ねられる数。部品とチップは1個ずつ */
export const stackOf = (def: string) => (item(def)?.part ? 1 : 20);
/** 使っているマスの数 */
export const slotsUsed = (c: Cargo) => Object.entries(c).reduce((n, [d, q]) => n + (q > 0 ? Math.ceil(q / stackOf(d)) : 0), 0);
/** マスの数とkgの両方の上限を見て、あと何個入るか */
export function canFit(c: Cargo, def: string, want: number, slotCap: number, kgCap: number) {
  const w = item(def)?.weight ?? 1, st = stackOf(def), have = c[def] ?? 0;
  const byKg = Math.floor((kgCap - kg(c)) / w + 1e-9);
  const freeSlots = slotCap - slotsUsed(c), room = (Math.ceil(have / st) * st - have) + Math.max(0, freeSlots) * st;
  return Math.max(0, Math.min(want, byKg, room));
}
/** 古いアイテム名 → 新しいアイテム名（v1.5で拡張チップを分けた） */
export const RENAMED: Record<string, string> = { chip_safe: 'chip_bank_slot', chip_cargo: 'chip_cargo_slot', chip_tank: 'chip_tank_kg' };
export const CHEST_SLOTS = 20;    // 拠点の物資保管倉庫のマス（少量だけ。たくさんはハザードの保管箱へ）
export const BOX_SLOTS = 15;      // ハザードに置く保管箱のマス
export const MAX_BOXES = 3;       // 1人が置ける保管箱の数
export const BOX_REVEAL_MIN = 5;  // 攻撃されて偽装が解けてから、中身が誰でも回収できるようになるまで（分）
/** トレーディングポストの日替わりショップ。日本時間の0時に入れ替わる。基本の品は毎日ある */
export const SHOP_ALWAYS = ['ammo_missile', 'ammo_mine', 'laser_mk1', 'engine_std', 'booster_std', 'flare'];
export const shopDay = (now = Date.now()) => Math.floor((now + 9 * 3600_000) / 86400_000);
export const shopPrice = (def: string) => ITEMS[def]?.buy ?? Math.round((ITEMS[def]?.price ?? 0) * 10);   // 店は高め（売値の約10倍）
export function dailyShop(day = shopDay()): string[] {
  const pool = Object.values(ITEMS).filter(i => i.part && !SHOP_ALWAYS.includes(i.id) && i.price > 0).map(i => i.id).sort();
  let s = day * 2654435761 >>> 0; const pick: string[] = [];
  while (pick.length < 4 && pool.length) { s = (s * 1103515245 + 12345) >>> 0; pick.push(pool.splice(s % pool.length, 1)[0]); }
  return [...SHOP_ALWAYS, ...pick];
}

export interface ShipStats {
  hp: number; speed: number; boostSpeed: number; drain: number; turn: number;
  cargoCap: number; tankCap: number; bankCap: number; cargoSlots: number; bankSlots: number; tankSlots: number;
  equipKg: number; equipCap: number; radar: number;
  /** 方向ごとのダメージ軽減（0前 1右 2後ろ 3左） */ guard: number[]; flare: boolean;
  /** シールドの耐久（これだけダメージを受けると割れる。バリア1つにつき SHIELD_HP） */ shield: number;
  /** 燃料のもち（レベルで少しだけ上がる）。消費量をこれで割る */ fuelEff: number;
}
/** 装備から性能を計算する。サーバーと画面の両方で使う。
 *  積荷の重さは区画ごとの上限だけで、速さには関係しない。装備の重さは「重量限界」（基本9kg）まで */
export function shipStats(eq: Equip, lv = 1): ShipStats {
  const part = (s: Slot) => (eq[s] ? item(eq[s]!) : undefined);
  const cus = [part('cusL')?.stats ?? {}, part('cusR')?.stats ?? {}];
  const mods = [...cus, ...CHIP_SLOTS.map(s => part(s)?.stats ?? {})];     // 持ち物欄の拡張はカスタムとチップの両方から
  const sum = (k: keyof PartStats) => mods.reduce((a, c) => a + ((c[k] as number) ?? 0), 0);
  const equipKg = Math.round(FRAME_SLOTS.reduce((w, s) => w + (part(s)?.weight ?? 0), 0) * 100) / 100;
  const speed = FRAME.speed + (part('engine')?.stats?.addSpeed ?? 0);
  const b = part('booster')?.stats ?? { boost: FRAME.boost, drain: FRAME.drain };
  return {
    hp: FRAME.hp + lvHp(lv), fuelEff: lvFuel(lv), speed, boostSpeed: speed * (b.boost ?? FRAME.boost), drain: b.drain ?? FRAME.drain,
    turn: FRAME.turn * cus.reduce((m, c) => m * (c.turnMul ?? 1), 1),
    cargoCap: FRAME.cargoKg + sum('addCargo'), tankCap: FRAME.tankKg + sum('addTank'), bankCap: FRAME.bankKg + sum('addBank'),
    cargoSlots: FRAME.cargoSlots + sum('addSlots'), bankSlots: FRAME.bankSlots + sum('addBankSlots'), tankSlots: FRAME.tankSlots + sum('addTankSlots'),
    equipKg, equipCap: FRAME.equipKg + sum('addEquipKg'), radar: 20000 * Math.max(1, ...cus.map(c => c.radar ?? 1)),
    guard: DIR_SLOT.map(s => part(s)?.stats?.guard ?? 0), flare: part('defB')?.stats?.kind === 'flare',
    shield: DIR_SLOT.filter(s => part(s)?.stats?.kind === 'barrier').length * SHIELD_HP,
  };
}

// スキンは敵・宝箱からドロップする「スキンデータ」として残骸に入る（拾うとすぐに使えるようになる）
for (const k of SKINS) ITEMS[skinItem(k.id)] = { id: skinItem(k.id), name: `スキンデータ「${k.name}」`, weight: 0, price: 0, desc: '拾うとスキンが使えるようになる' };
