// 機体・装備・アイテム・レシピ・ショップのデータ。数値調整はこのファイルだけで済むようにしてある。

/** 機体は全員共通。左の翼・中央・右の翼の3ブロックに枠がある（図のとおり）
 *  先端: 攻撃と防御が1つずつ ×3、左右の翼の胴: カスタム ×2、中央の下: エンジン・ブースター・後部防御 */
import { SKINS, lvFuel, lvHp, skinItem } from './progress';
/** バリア1つぶんのシールド耐久。受けたダメージがこれを超えると割れる */
export const SHIELD_HP = 35;
/** 攻撃を受けない時間がこの秒数続くと、割れたシールドが回復する */
export const SHIELD_REGEN_SEC = 30;
export type Slot = 'atkL' | 'atkC' | 'atkR' | 'defL' | 'defC' | 'defR' | 'defB' | 'cusL' | 'cusR' | 'cusL1' | 'cusL2' | 'cusR1' | 'cusR2' | 'engine' | 'booster' | 'chip1' | 'chip2' | 'chip3' | 'chip4' | 'chip5';
export const SLOTS: Slot[] = ['atkL', 'atkC', 'atkR', 'defL', 'defC', 'defR', 'defB', 'cusL', 'cusR', 'cusL1', 'cusL2', 'cusR1', 'cusR2', 'engine', 'booster', 'chip1', 'chip2', 'chip3', 'chip4', 'chip5'];
/** 増設カスタム枠と、その親の枠（親に「カスタム増設ユニット」を付けた時だけ使える） */
export const EXTRA_PARENT: Partial<Record<Slot, Slot>> = { cusL1: 'cusL', cusL2: 'cusL', cusR1: 'cusR', cusR2: 'cusR' };
export const isExpander = (def: string | undefined) => !!def && !!item(def)?.stats?.addCus;
/** その枠が今使えるか（増設枠は、親の枠に増設ユニットを付けている時だけ） */
export const slotOpen = (eq: Partial<Record<Slot, string>>, s: Slot) => { const par = EXTRA_PARENT[s]; return !par || isExpander(eq[par]); };
/** 機体に付ける部品の枠（重量限界に数える）。拡張チップ3枠は持ち物欄の拡張なので別 */
export const FRAME_SLOTS: Slot[] = SLOTS.filter(s => !s.startsWith('chip'));
export const CHIP_SLOTS: Slot[] = ['chip1', 'chip2', 'chip3', 'chip4', 'chip5'];
export type PartKind = 'atk' | 'def' | 'cus' | 'engine' | 'booster' | 'chip';
export const KIND_OF: Record<Slot, PartKind> = { atkL: 'atk', atkC: 'atk', atkR: 'atk', defL: 'def', defC: 'def', defR: 'def', defB: 'def', cusL: 'cus', cusR: 'cus', cusL1: 'cus', cusL2: 'cus', cusR1: 'cus', cusR2: 'cus', engine: 'engine', booster: 'booster', chip1: 'chip', chip2: 'chip', chip3: 'chip', chip4: 'chip', chip5: 'chip' };
export const KIND_JA: Record<PartKind, string> = { atk: '攻撃', def: '防御', cus: 'カスタム', engine: 'エンジン', booster: 'ブースター', chip: '拡張チップ' };
export const SLOT_JA: Record<Slot, string> = {
  atkL: '左翼の攻撃', atkC: '機首の攻撃', atkR: '右翼の攻撃', defL: '左翼の防御', defC: '機首の防御', defR: '右翼の防御', defB: '後部の防御',
  cusL: '左翼のカスタム', cusR: '右翼のカスタム', cusL1: '左翼の増設カスタム1', cusL2: '左翼の増設カスタム2', cusR1: '右翼の増設カスタム1', cusR2: '右翼の増設カスタム2', engine: 'エンジン', booster: 'ブースター', chip1: '拡張チップ1', chip2: '拡張チップ2', chip3: '拡張チップ3', chip4: '拡張チップ4', chip5: '拡張チップ5',
};
/** アイテムがその枠に付けられるか。フレアは後部の防御枠だけ */
export const fitsSlot = (def: string | undefined, slot: Slot) => {
  const it = def ? item(def) : undefined;
  if (!it?.part || it.part !== KIND_OF[slot]) return false;
  if (it.rearOnly && slot !== 'defB') return false;
  if (EXTRA_PARENT[slot] && it.stats?.addCus) return false;   // 増設枠に増設ユニットは付けられない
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
/**
 * プレイヤーどうしの戦い（ハザード・コロシアム）のレベル差ハンデ。攻撃する側と受ける側のレベル差で、届くダメージを変える。
 * 差が2までは変わらない。それより下から上へは +3%/Lv（最大 +75%）、上から下へは -2.5%/Lv（最低 40%まで）
 */
export const PVP_LV_FREE = 2, PVP_UP = 0.03, PVP_UP_MAX = 1.75, PVP_DOWN = 0.025, PVP_DOWN_MIN = 0.4;
export function pvpLvMul(atk: number, def: number) {
  const d = Math.abs(atk - def) - PVP_LV_FREE; if (d <= 0) return 1;
  return atk < def ? Math.min(PVP_UP_MAX, 1 + d * PVP_UP) : Math.max(PVP_DOWN_MIN, 1 - d * PVP_DOWN);
}
/** 協力: 続く分数・協力者どうしの攻撃が届く割合・申請の返事を待つ秒 */
export const COOP_MIN = 30, COOP_FF = 0.5, COOP_ASK_SEC = 60, COOP_MAX = 4;
export const DIR_SLOT: Slot[] = ['defC', 'defR', 'defB', 'defL'];   // 0前 1右 2後ろ 3左
/** バリア系（割れる盾）の見た目の番号: 1バリア 2重バリア 3反射 4吸収 5デフレクター 6そのほか */
export const BARRIER_LOOK: Record<string, number> = { barrier: 1, barrier_hi: 2, reflect_shield: 3, absorb_shield: 4, deflector: 5 };
/** 防御枠の向きごとに、付けているバリア系の見た目を3ビットずつ詰める（前=0〜2ビット, 右, 後ろ, 左） */
export function barrierBits(eq: Partial<Record<Slot, string>>): number {
  let b = 0;
  DIR_SLOT.forEach((s, i) => { const d = eq[s]; if (!d) return; const id = baseOf(d); if (ITEMS[id]?.stats?.kind !== 'barrier') return; b |= (BARRIER_LOOK[id] ?? 6) << (i * 3); });
  return b;
}

export interface ItemDef {
  id: string; name: string; weight: number; price: number;     // weight = 1個の重さ(kg)、price = 店に売るときの値段（0なら売れない）
  part?: PartKind; rearOnly?: boolean; desc?: string; stats?: PartStats; buy?: number;  // part = 部品の種類、buy = 店で買える値段
  /** 1つずつの部品だけ: レアリティ(0コモン〜4レジェンダリー)と、性能ごとの個体値(0〜100) */
  rarity?: number; iv?: Partial<Record<keyof PartStats, number>>; base?: string;
  /** 使うアイテム（修理キット・燃料缶など）。持ち物から使うと効果が出る */
  use?: { kind: 'heal' | 'fuel' | 'shield' | 'energy'; amount: number };
  /** エンジン・ブースターの噴射の見た目（gearfx.ts） */ look?: number;
}
export interface PartStats {
  dmg?: number; cd?: number; speed?: number; spread?: number; life?: number; ammo?: string;
  kind?: 'bullet' | 'missile' | 'mine' | 'emp' | 'flare' | 'barrier' | 'armor' | 'pd' | 'hull'
    /** 2026-12-19 追加: 照射ビーム・円形の衝撃波・回転ノコギリ（戻ってくる）・曲がるレーザー / 位相シールド・全方位シールド・迎撃ドローン */
    | 'beam' | 'nova' | 'disc' | 'homing' | 'phase' | 'osh' | 'gdrone'; aim?: boolean; guard?: number;
  addSpeed?: number; boost?: number; drain?: number; shield?: number; radius?: number;
  addCargo?: number; addBank?: number; addTank?: number; addSlots?: number; addBankSlots?: number; addTankSlots?: number; radar?: number; turnMul?: number; addEquipKg?: number;
  // ---- 弾の特徴 ----
  /** 1回に出る弾の数。twin なら平行に並べる、そうでなければ扇形に広げる */ pellets?: number; twin?: boolean;
  /** 貫通して当たる数 */ pierce?: number; /** 撃つ前にためる秒（ボタンを押し続けるとためてから撃つ） */ charge?: number; /** 当たる・届くと爆発する範囲 */ aoe?: number;
  /** 当たると止める秒 */ stunHit?: number; /** カスタム枠を増やす数（カスタム増設ユニット） */ addCus?: number; /** ワープの距離・ためる秒 */ warp?: number; warpCharge?: number; /** 当たった相手から近くの敵へ連鎖する数 */ chain?: number;
  // ---- 防御 ----
  /** バリアの耐久（標準35） */ shieldHp?: number; /** 受けたダメージの一部を相手へ返す割合 */ reflect?: number; /** 防いだダメージの一部をブーストのエネルギーにする割合 */ absorb?: number;
  /** 最大HPを増やす */ addHp?: number;
  // ---- 2026-12-19 追加の武器 ----
  /** 照射ビームの届く距離 */ range?: number; /** 弾の加速（ガウス: 1秒で速さが 1+acc 倍） */ acc?: number; /** 押し続けると連射が上がる秒（ガトリング）・いちばん速い時の間隔 */ spinUp?: number; cdMin?: number;
  /** 撃ってから破裂するまでの秒・破片の数・破片1つの威力 */ frag?: number; fragN?: number; fragDmg?: number;
  /** 着弾した所に残る場（fire=炎 grav=重力）・半径・秒・毎秒の威力 */ zone?: 'fire' | 'grav'; zoneR?: number; zoneT?: number; zoneDps?: number;
  /** 衝撃波で吹き飛ばす強さ */ knock?: number; /** 曲がる速さ（ラジアン/秒） */ turn?: number;
  // ---- 2026-12-19 追加の防御 ----
  /** 弾を跳ね返す確率 */ deflect?: number; /** 自動で1回ダメージを消す間隔（位相シールド）・カウンター装甲が反応する間隔 */ phaseCd?: number; reactCd?: number;
  /** 全方位シールドの耐久・回復が始まるまでの秒 */ osh?: number; oshDelay?: number; /** 体当たりで与える威力（スパイク装甲） */ ram?: number;
  // ---- 2026-12-19 追加のカスタム ----
  /** オプション（子機）の数 */ options?: number; /** 周りを回る刃の威力 */ orbit?: number; /** HPが少ない時に上がる威力（倍） */ overdrive?: number;
  /** 与えたダメージのうち回復する割合 */ leech?: number; /** 会心（2倍）になる確率 */ crit?: number; /** 撃破した時に速くなる秒 */ adren?: number;
  // ---- 2026-12-19 追加のブースター ----
  /** ダッシュ1回のエネルギー */ dashCost?: number; /** ブーストを押した瞬間の加速（押し続けるとふつうのブースト） */ kick?: number;
  /** ダッシュ中の無敵秒 */ phase?: number; /** ブースト中の体当たりの威力 */ ramB?: number; /** ブースト中のダメージ軽減 */ bguard?: number; /** ブースト中は撃てない（そのぶん速い） */ cruise?: boolean;
  // ---- 機動 ----
  /** 燃料のもち（倍） */ fuelMul?: number; /** 加速（倍） */ accelMul?: number; /** ブーストのエネルギー回復（倍） */ enRegen?: number;
  /** ブーストを押した瞬間に飛び出す速さ（ブリンク） */ dash?: number;
  // ---- カスタム ----
  /** 自動砲塔: 1発の威力・間隔・射程 */ autoDmg?: number; autoCd?: number; autoRange?: number;
  /** 攻撃を受けていない時のHP回復（毎秒） */ regen?: number; /** 近くのドロップ品を自動で回収する範囲 */ magnet?: number;
  /** 武器の威力（倍） */ dmgMul?: number; /** 武器の連射間隔（倍。小さいほど速い） */ rofMul?: number;
  /** 追跡ミサイルに狙われにくくなる（この距離より近い時だけ狙われる） */ jam?: number; /** 落とし物の部品のレアリティが上がりやすい */ luck?: number;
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
  // ===== 追加の攻撃部品（Brawl Stars・Everspace 2・Nova Drift・Starblast などを参考） =====
  shotgun: { id: 'shotgun', name: '散弾砲', weight: PART_KG, price: 110, part: 'atk', desc: '6発の散弾を扇形に撃つ。近いほど強い（Brawl Stars のショットガン・Everspace 2 のスキャッターガン）',
    stats: { kind: 'bullet', pellets: 6, dmg: 5, cd: 0.75, speed: 850, spread: 0.32, life: 0.42 } },
  twin_laser: { id: 'twin_laser', name: 'ツインレーザー', weight: PART_KG, price: 120, part: 'atk', desc: '2本のレーザーを平行に撃つ（Starblast の連装）',
    stats: { kind: 'bullet', pellets: 2, twin: true, dmg: 6, cd: 0.15, speed: 950, spread: 0.01, life: 0.9 } },
  railgun: { id: 'railgun', name: 'レールガン', weight: PART_KG, price: 180, part: 'atk', desc: '押し続けると0.4秒エネルギーをためて、遠くまで一瞬で届く極太の光線を撃つ。3体まで貫通する重い一撃（Everspace 2・Nova Drift）',
    stats: { kind: 'bullet', pierce: 3, dmg: 46, cd: 1.15, charge: 0.4, speed: 2600, spread: 0, life: 0.62 } },
  flak: { id: 'flak', name: 'フラック砲', weight: PART_KG, price: 140, part: 'atk', desc: '当たるか届くと炸裂し、周りもまとめて傷つける（Everspace 2・Nova Drift のフラック）',
    stats: { kind: 'bullet', aoe: 110, dmg: 12, cd: 0.7, speed: 800, spread: 0.04, life: 0.55 } },
  plasma_cannon: { id: 'plasma_cannon', name: 'プラズマ砲', weight: PART_KG, price: 170, part: 'atk', desc: '遅いが大きなプラズマ弾。当たると爆発する',
    stats: { kind: 'bullet', aoe: 75, dmg: 30, cd: 1.1, speed: 520, spread: 0, life: 1.2 } },
  ion_blaster: { id: 'ion_blaster', name: 'イオンブラスター', weight: PART_KG, price: 150, part: 'atk', desc: '当てた相手の武器とブーストを一瞬止める（Everspace のショックライフル）',
    stats: { kind: 'bullet', stunHit: 0.3, dmg: 6, cd: 0.22, speed: 950, spread: 0.03, life: 0.8 } },
  tesla: { id: 'tesla', name: 'テスラコイル', weight: PART_KG, price: 160, part: 'atk', desc: '射程は短いが、当たると近くの敵へ3回まで電撃が飛び移る',
    stats: { kind: 'bullet', chain: 3, dmg: 9, cd: 0.4, speed: 1400, spread: 0.05, life: 0.32 } },
  pulse_beam: { id: 'pulse_beam', name: 'パルスビーム', weight: PART_KG, price: 130, part: 'atk', desc: 'とても速い短射程のビームを連射。1体貫通（Everspace 2 のパルスレーザー）',
    stats: { kind: 'bullet', pierce: 1, dmg: 5, cd: 0.07, speed: 1900, spread: 0.01, life: 0.28 } },
  flamethrower: { id: 'flamethrower', name: '火炎放射器', weight: PART_KG, price: 120, part: 'atk', desc: 'すぐ前を焼き払う。2体まで貫通',
    stats: { kind: 'bullet', pierce: 2, dmg: 3, cd: 0.05, speed: 600, spread: 0.17, life: 0.46 } },
  swarm: { id: 'swarm', name: 'スウォームミサイル', weight: PART_KG, price: 160, part: 'atk', desc: '小さな追跡ミサイルを3発まとめて撃つ。追跡ミサイル弾を1つ使う（Space Arena のハイドラ）',
    stats: { kind: 'missile', pellets: 3, dmg: 11, cd: 1.4, speed: 470, life: 2.2, ammo: 'ammo_missile' } },
  torpedo: { id: 'torpedo', name: '魚雷', weight: PART_KG, price: 200, part: 'atk', desc: '遅いがとても重い追跡弾。当たると大爆発。魚雷弾を使う（Starblast の魚雷）',
    stats: { kind: 'missile', aoe: 170, dmg: 110, cd: 2.8, speed: 380, life: 3.8, ammo: 'ammo_torpedo' } },
  // ===== 追加の防御部品 =====
  barrier_hi: { id: 'barrier_hi', name: '重バリア', weight: PART_KG, price: 220, part: 'def', desc: '軽減55%・耐久110の分厚いバリア。割れると30秒攻撃を受けなければ回復',
    stats: { kind: 'barrier', guard: 0.55, shieldHp: 55 } },
  reflect_shield: { id: 'reflect_shield', name: '反射シールド', weight: PART_KG, price: 210, part: 'def', desc: '軽減35%。受けたダメージの30%を撃った相手へ返す（Nova Drift の反射シールド）',
    stats: { kind: 'barrier', guard: 0.35, reflect: 0.3 } },
  absorb_shield: { id: 'absorb_shield', name: '吸収シールド', weight: PART_KG, price: 190, part: 'def', desc: '軽減30%。防いだダメージをブーストのエネルギーに変える',
    stats: { kind: 'barrier', guard: 0.3, absorb: 1.5 } },
  armor_plate: { id: 'armor_plate', name: '複合装甲', weight: PART_KG, price: 150, part: 'def', desc: '軽減25%。バリアと違って割れない（Everspace 2 の装甲）',
    stats: { kind: 'armor', guard: 0.25 } },
  pd_laser: { id: 'pd_laser', name: '迎撃レーザー', weight: PART_KG, price: 170, part: 'def', desc: '近づいたミサイル・地雷を4秒ごとに1つ撃ち落とす。どの防御枠でも（Starsector のPD・Everspace 2 のミサイル防御）',
    stats: { kind: 'pd', cd: 4, radius: 420 } },
  hull_plate: { id: 'hull_plate', name: '船体補強材', weight: PART_KG, price: 120, part: 'def', desc: '最大HP+30',
    stats: { kind: 'hull', addHp: 30 } },
  // ===== 追加のエンジン =====
  engine_light: { id: 'engine_light', name: '軽量エンジン', weight: 0.5, price: 90, part: 'engine', desc: '巡航速度+70。重さが半分', stats: { addSpeed: 70 } },
  engine_eco: { id: 'engine_eco', name: '省燃費エンジン', weight: PART_KG, price: 100, part: 'engine', desc: '巡航速度+45。燃料のもち×1.8', stats: { addSpeed: 45, fuelMul: 1.8 } },
  engine_vector: { id: 'engine_vector', name: 'ベクタースラスター', weight: PART_KG, price: 130, part: 'engine', desc: '巡航速度+75。旋回×1.35', stats: { addSpeed: 75, turnMul: 1.35 } },
  engine_accel: { id: 'engine_accel', name: '高加速エンジン', weight: PART_KG, price: 130, part: 'engine', desc: '巡航速度+70。加速と減速×1.7（すばやく向きを変えられる）', stats: { addSpeed: 70, accelMul: 1.7 } },
  engine_ion: { id: 'engine_ion', name: 'イオンドライブ', weight: PART_KG, price: 220, part: 'engine', desc: '巡航速度+160。ただし燃料のもち×0.65', stats: { addSpeed: 160, fuelMul: 0.65 } },
  // ===== 追加のブースター =====
  booster_eco: { id: 'booster_eco', name: '省エネブースター', weight: PART_KG, price: 90, part: 'booster', desc: 'ブースト×1.55。エネルギーの消費がとても少ない', stats: { boost: 1.55, drain: 22 } },
  booster_long: { id: 'booster_long', name: '持久ブースター', weight: PART_KG, price: 120, part: 'booster', desc: 'ブースト×1.8。エネルギー回復×1.4', stats: { boost: 1.8, drain: 32, enRegen: 1.4 } },
  booster_after: { id: 'booster_after', name: 'アフターバーナー', weight: PART_KG, price: 200, part: 'booster', desc: 'ブースト×2.35。エネルギーをすぐ使い切る', stats: { boost: 2.35, drain: 75 } },
  warp_drive: { id: 'warp_drive', name: 'ワープドライブ', weight: PART_KG, price: 280, part: 'booster', stats: { warp: 1500, warpCharge: 2 } },
  booster_blink: { id: 'booster_blink', name: 'ブリンクドライブ', weight: PART_KG, price: 230, part: 'booster', desc: 'ブーストを押すと、進んでいる方向へ一瞬で飛び出す（エネルギー40。Nova Drift のブリンク）', stats: { dash: 1300 } },
  // ===== 追加のカスタム部品 =====
  cus_turret: { id: 'cus_turret', name: '自動砲塔', weight: PART_KG, price: 180, part: 'cus', desc: '近くの敵を自動で撃つ小さな砲塔（Diep.io のオート砲・Starsector の自動砲台）', stats: { autoDmg: 6, autoCd: 0.5, autoRange: 600 } },
  cus_regen: { id: 'cus_regen', name: '自己修復ナノマシン', weight: PART_KG, price: 170, part: 'cus', desc: '応急修理: 戦闘が終わると（攻撃した・受けたから8秒）HPがゆっくり回復。最大HPの40%までしか戻らず、1回の出撃で直せるのは最大HPの25%まで（拠点に戻るとまた使える）', stats: { regen: 0.6 } },
  cus_magnet: { id: 'cus_magnet', name: '回収マグネット', weight: PART_KG, price: 120, part: 'cus', desc: '近く（220）のドロップ品を自動で回収（Everspace 2 のトラクタービーム）', stats: { magnet: 220 } },
  cus_amp: { id: 'cus_amp', name: '火力増幅器', weight: PART_KG, price: 160, part: 'cus', desc: '全武器の威力×1.15', stats: { dmgMul: 1.15 } },
  cus_overclock: { id: 'cus_overclock', name: '火器オーバークロック', weight: PART_KG, price: 160, part: 'cus', desc: '全武器の連射間隔×0.85（速く撃てる）', stats: { rofMul: 0.85 } },
  cus_energy: { id: 'cus_energy', name: 'エネルギー増幅器', weight: PART_KG, price: 110, part: 'cus', desc: 'ブーストのエネルギー回復×1.6', stats: { enRegen: 1.6 } },
  cus_jammer: { id: 'cus_jammer', name: 'ジャマー', weight: PART_KG, price: 140, part: 'cus', desc: '追跡ミサイルに狙われにくい（250より近づかれるまで追われない）', stats: { jam: 250 } },
  cus_expand: { id: 'cus_expand', name: 'カスタム増設ユニット', weight: PART_KG, price: 260, part: 'cus', stats: { addCus: 2 } },
  cus_salvage: { id: 'cus_salvage', name: 'サルベージスキャナ', weight: PART_KG, price: 150, part: 'cus', desc: '敵の落とし物の部品が、高いレアリティになりやすい', stats: { luck: 0.8 } },
  // ===== 2026-12-19 追加（名作シューティングの武器・装備を参考に） =====
  // 攻撃
  beam_laser: { id: 'beam_laser', name: 'ビームレーザー', weight: PART_KG, price: 210, part: 'atk',
    stats: { kind: 'beam', dmg: 2.6, cd: 0.1, range: 560 } },
  homing_laser: { id: 'homing_laser', name: 'ホーミングレーザー', weight: PART_KG, price: 220, part: 'atk',
    stats: { kind: 'homing', pellets: 4, dmg: 7, cd: 1.05, speed: 820, life: 1.0, turn: 7 } },
  cluster: { id: 'cluster', name: 'クラスター砲', weight: PART_KG, price: 190, part: 'atk',
    stats: { kind: 'bullet', dmg: 10, cd: 1.3, speed: 680, spread: 0.02, life: 0.75, frag: 0.42, fragN: 8, fragDmg: 9, aoe: 46 } },
  napalm: { id: 'napalm', name: 'ナパーム弾', weight: PART_KG, price: 200, part: 'atk',
    stats: { kind: 'bullet', dmg: 12, cd: 2.2, speed: 520, spread: 0.02, life: 0.75, zone: 'fire', zoneR: 115, zoneT: 3, zoneDps: 15 } },
  gravity_bomb: { id: 'gravity_bomb', name: 'グラビティボム', weight: PART_KG, price: 260, part: 'atk',
    stats: { kind: 'bullet', dmg: 8, cd: 4.5, speed: 430, spread: 0, life: 0.85, zone: 'grav', zoneR: 200, zoneT: 2.4, zoneDps: 11, knock: 340 } },
  gauss: { id: 'gauss', name: 'ガウスキャノン', weight: PART_KG, price: 230, part: 'atk',
    stats: { kind: 'bullet', pierce: 2, dmg: 32, cd: 1.25, speed: 380, acc: 6, spread: 0, life: 0.8 } },
  ripper: { id: 'ripper', name: 'リッパーディスク', weight: PART_KG, price: 200, part: 'atk',
    stats: { kind: 'disc', dmg: 13, cd: 1.6, speed: 760, life: 1.9 } },
  vulcan: { id: 'vulcan', name: 'ガトリングバルカン', weight: PART_KG, price: 190, part: 'atk',
    stats: { kind: 'bullet', dmg: 5, cd: 0.17, cdMin: 0.045, spinUp: 1.4, speed: 1050, spread: 0.07, life: 0.7 } },
  nova: { id: 'nova', name: 'ノヴァブラスト', weight: PART_KG, price: 240, part: 'atk',
    stats: { kind: 'nova', dmg: 24, cd: 3.2, radius: 270, knock: 520 } },
  // 防御
  deflector: { id: 'deflector', name: 'デフレクター', weight: PART_KG, price: 230, part: 'def',
    stats: { kind: 'barrier', guard: 0.25, deflect: 0.3 } },
  phase_shield: { id: 'phase_shield', name: '位相シールド', weight: PART_KG, price: 250, part: 'def',
    stats: { kind: 'phase', phaseCd: 9 } },
  reactive_armor: { id: 'reactive_armor', name: 'カウンター装甲', weight: PART_KG, price: 200, part: 'def',
    stats: { kind: 'armor', guard: 0.2, reactCd: 7, dmg: 22, radius: 130 } },
  overshield: { id: 'overshield', name: 'オーバーシールド', weight: PART_KG, price: 270, part: 'def',
    stats: { kind: 'osh', osh: 45, oshDelay: 6 } },
  spike_armor: { id: 'spike_armor', name: 'スパイク装甲', weight: PART_KG, price: 170, part: 'def',
    stats: { kind: 'armor', guard: 0.15, ram: 18 } },
  guard_drone: { id: 'guard_drone', name: '迎撃ドローン', weight: PART_KG, price: 240, part: 'def',
    stats: { kind: 'gdrone', cd: 0.7, radius: 80 } },
  // カスタム
  cus_option: { id: 'cus_option', name: 'オプション', weight: PART_KG, price: 260, part: 'cus', stats: { options: 2, dmg: 4, cd: 0.2 } },
  cus_orbit: { id: 'cus_orbit', name: 'オービタルブレード', weight: PART_KG, price: 230, part: 'cus', stats: { orbit: 8, radius: 66 } },
  cus_overdrive: { id: 'cus_overdrive', name: 'オーバードライブコア', weight: PART_KG, price: 210, part: 'cus', stats: { overdrive: 1.35 } },
  cus_leech: { id: 'cus_leech', name: 'ドレインモジュール', weight: PART_KG, price: 220, part: 'cus', stats: { leech: 0.08 } },
  cus_crit: { id: 'cus_crit', name: '照準コンピューター', weight: PART_KG, price: 200, part: 'cus', stats: { crit: 0.15 } },
  cus_adren: { id: 'cus_adren', name: 'アドレナリン回路', weight: PART_KG, price: 180, part: 'cus', stats: { adren: 3 } },
  // エンジン
  engine_plasma: { id: 'engine_plasma', name: 'プラズマエンジン', weight: PART_KG, price: 190, part: 'engine', look: 1, stats: { addSpeed: 110 } },
  engine_fusion: { id: 'engine_fusion', name: '核融合エンジン', weight: 1.5, price: 240, part: 'engine', look: 2, stats: { addSpeed: 140, fuelMul: 0.85 } },
  engine_solar: { id: 'engine_solar', name: 'ソーラーセイル', weight: 0.7, price: 170, part: 'engine', look: 3, stats: { addSpeed: 55, fuelMul: 2.4, enRegen: 1.2 } },
  engine_antimatter: { id: 'engine_antimatter', name: '反物質エンジン', weight: PART_KG, price: 300, part: 'engine', look: 4, stats: { addSpeed: 200, fuelMul: 0.5 } },
  engine_drift: { id: 'engine_drift', name: 'ドリフトスラスター', weight: PART_KG, price: 200, part: 'engine', look: 5, stats: { addSpeed: 80, turnMul: 1.3, accelMul: 1.35 } },
  engine_overcharge: { id: 'engine_overcharge', name: 'オーバーチャージエンジン', weight: PART_KG, price: 210, part: 'engine', look: 6, stats: { addSpeed: 95, enRegen: 1.35 } },
  // ブースター
  booster_twin: { id: 'booster_twin', name: 'ツインダッシュ', weight: PART_KG, price: 210, part: 'booster', look: 1, stats: { dash: 820, dashCost: 20 } },
  booster_ram: { id: 'booster_ram', name: 'ラムブースター', weight: PART_KG, price: 230, part: 'booster', look: 2, stats: { boost: 1.9, drain: 45, ramB: 26 } },
  booster_shield: { id: 'booster_shield', name: 'シールドブースター', weight: PART_KG, price: 220, part: 'booster', look: 3, stats: { boost: 1.7, drain: 38, bguard: 0.35 } },
  booster_cruise: { id: 'booster_cruise', name: 'クルーズドライブ', weight: PART_KG, price: 240, part: 'booster', look: 4, stats: { boost: 2.9, drain: 26, cruise: true } },
  booster_phase: { id: 'booster_phase', name: 'フェイズダッシュ', weight: PART_KG, price: 260, part: 'booster', look: 5, stats: { dash: 950, phase: 0.4 } },
  booster_rocket: { id: 'booster_rocket', name: 'ロケットブースター', weight: PART_KG, price: 220, part: 'booster', look: 6, stats: { boost: 2.1, drain: 55, kick: 650 } },
  // ===== 使うアイテム（持ち物から使う。Everspace 2 のナノボット・燃料などを参考） =====
  ammo_torpedo: { id: 'ammo_torpedo', name: '魚雷弾', weight: 0.6, price: 15, buy: 95 },
  repair_kit: { id: 'repair_kit', name: '修理キット', weight: 0.3, price: 12, buy: 90, desc: '使うとHPを40回復', use: { kind: 'heal', amount: 40 } },
  repair_kit_l: { id: 'repair_kit_l', name: '大型修理キット', weight: 0.5, price: 35, buy: 260, desc: '使うとHPを全回復', use: { kind: 'heal', amount: 9999 } },
  fuel_can: { id: 'fuel_can', name: '燃料缶', weight: 0.4, price: 10, buy: 70, desc: '使うと燃料を35%補給（積んでいる燃料の量まで）', use: { kind: 'fuel', amount: 35 } },
  shield_cell: { id: 'shield_cell', name: 'シールドセル', weight: 0.2, price: 30, buy: 220, desc: '使うと割れたバリアもすぐ全回復', use: { kind: 'shield', amount: 1 } },
  energy_cell: { id: 'energy_cell', name: 'エネルギーセル', weight: 0.2, price: 10, buy: 75, desc: '使うとブーストのエネルギーが満タン', use: { kind: 'energy', amount: 100 } },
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
  // 追加の攻撃
  { id: 'shotgun', out: 'shotgun', n: 1, need: { servo: 2, alloy: 10, titan_plate: 2 } },
  { id: 'twin_laser', out: 'twin_laser', n: 1, need: { focus_lens: 2, circuit: 3, power_cell: 2 } },
  { id: 'railgun', out: 'railgun', n: 1, need: { focus_lens: 3, quantum_proc: 1, titan_plate: 4, power_cell: 4 } },
  { id: 'flak', out: 'flak', n: 1, need: { servo: 3, titan_plate: 3, power_cell: 2, scrap: 6 } },
  { id: 'plasma_cannon', out: 'plasma_cannon', n: 1, need: { plasma_gel: 8, focus_lens: 2, power_cell: 4, servo: 2 } },
  { id: 'ion_blaster', out: 'ion_blaster', n: 1, need: { power_cell: 4, copper_wire: 8, circuit: 3 } },
  { id: 'tesla', out: 'tesla', n: 1, need: { copper_wire: 12, power_cell: 5, quantum_proc: 1 } },
  { id: 'pulse_beam', out: 'pulse_beam', n: 1, need: { focus_lens: 3, circuit: 4, power_cell: 3 } },
  { id: 'flamethrower', out: 'flamethrower', n: 1, need: { plasma_gel: 6, alloy: 8, servo: 1 } },
  // 2026-12-19 追加の部品（一部は製作もできる。ほかはダンジョン・敵の落とし物）
  { id: 'beam_laser', out: 'beam_laser', n: 1, need: { focus_lens: 4, power_cell: 4, quantum_proc: 1 } },
  { id: 'vulcan', out: 'vulcan', n: 1, need: { servo: 4, alloy: 10, titan_plate: 2 } },
  { id: 'napalm', out: 'napalm', n: 1, need: { plasma_gel: 8, bio_polymer: 3, titan_plate: 2 } },
  { id: 'overshield', out: 'overshield', n: 1, need: { shield_emitter: 3, power_cell: 3, quantum_proc: 1 } },
  { id: 'cus_option', out: 'cus_option', n: 1, need: { quantum_proc: 1, focus_lens: 2, servo: 2, core_chip: 2 } },
  { id: 'engine_plasma', out: 'engine_plasma', n: 1, need: { plasma_gel: 6, power_cell: 4, servo: 2 } },
  { id: 'booster_rocket', out: 'booster_rocket', n: 1, need: { titan_plate: 3, power_cell: 4, plasma_gel: 4 } },
  { id: 'swarm', out: 'swarm', n: 1, need: { servo: 3, circuit: 5, titan_plate: 3, power_cell: 3 } },
  { id: 'torpedo', out: 'torpedo', n: 1, need: { boss_core: 1, servo: 3, titan_plate: 4, quantum_proc: 1 } },
  { id: 'ammo_torpedo', out: 'ammo_torpedo', n: 2, need: { titan_plate: 1, power_cell: 1, plasma_gel: 2 } },
  // 追加の防御
  { id: 'barrier_hi', out: 'barrier_hi', n: 1, need: { shield_emitter: 3, titan_plate: 4, quantum_proc: 1, boss_core: 1 } },
  { id: 'reflect_shield', out: 'reflect_shield', n: 1, need: { shield_emitter: 2, focus_lens: 3, quantum_proc: 1 } },
  { id: 'absorb_shield', out: 'absorb_shield', n: 1, need: { shield_emitter: 2, power_cell: 5, circuit: 2 } },
  { id: 'armor_plate', out: 'armor_plate', n: 1, need: { titan_plate: 6, alloy: 8 } },
  { id: 'pd_laser', out: 'pd_laser', n: 1, need: { focus_lens: 2, servo: 2, circuit: 3 } },
  { id: 'hull_plate', out: 'hull_plate', n: 1, need: { titan_plate: 4, alloy: 6, bio_polymer: 2 } },
  // 追加のエンジン・ブースター
  { id: 'engine_light', out: 'engine_light', n: 1, need: { servo: 2, alloy: 4, bio_polymer: 3 } },
  { id: 'engine_eco', out: 'engine_eco', n: 1, need: { servo: 2, power_cell: 3, bio_polymer: 3 } },
  { id: 'engine_vector', out: 'engine_vector', n: 1, need: { servo: 4, titan_plate: 2, circuit: 2 } },
  { id: 'engine_accel', out: 'engine_accel', n: 1, need: { servo: 4, power_cell: 3, titan_plate: 2 } },
  { id: 'engine_ion', out: 'engine_ion', n: 1, need: { boss_core: 1, quantum_proc: 1, power_cell: 5, titan_plate: 3 } },
  { id: 'booster_eco', out: 'booster_eco', n: 1, need: { servo: 1, power_cell: 3, bio_polymer: 2 } },
  { id: 'booster_long', out: 'booster_long', n: 1, need: { servo: 2, power_cell: 4, circuit: 2 } },
  { id: 'booster_after', out: 'booster_after', n: 1, need: { boss_core: 1, plasma_gel: 6, power_cell: 4, titan_plate: 2 } },
  { id: 'warp_drive', out: 'warp_drive', n: 1, need: { focus_lens: 2, power_cell: 3, circuit: 3, plasma_gel: 4 } },
  { id: 'booster_blink', out: 'booster_blink', n: 1, need: { quantum_proc: 2, shield_emitter: 1, power_cell: 4 } },
  // 追加のカスタム
  { id: 'cus_turret', out: 'cus_turret', n: 1, need: { servo: 3, circuit: 3, focus_lens: 1, alloy: 6 } },
  { id: 'cus_regen', out: 'cus_regen', n: 1, need: { bio_polymer: 6, quantum_proc: 1, power_cell: 2 } },
  { id: 'cus_magnet', out: 'cus_magnet', n: 1, need: { copper_wire: 10, power_cell: 2, alloy: 4 } },
  { id: 'cus_amp', out: 'cus_amp', n: 1, need: { quantum_proc: 1, focus_lens: 2, power_cell: 3 } },
  { id: 'cus_overclock', out: 'cus_overclock', n: 1, need: { quantum_proc: 1, servo: 2, circuit: 3 } },
  { id: 'cus_energy', out: 'cus_energy', n: 1, need: { power_cell: 5, copper_wire: 4 } },
  { id: 'cus_jammer', out: 'cus_jammer', n: 1, need: { circuit: 4, copper_wire: 6, core_chip: 1 } },
  { id: 'cus_expand', out: 'cus_expand', n: 1, need: { servo: 2, circuit: 4, titan_plate: 2, power_cell: 2 } },
  { id: 'cus_salvage', out: 'cus_salvage', n: 1, need: { quantum_proc: 1, focus_lens: 1, core_chip: 2 } },
  // 使うアイテム
  { id: 'repair_kit', out: 'repair_kit', n: 2, need: { bio_polymer: 1, alloy: 1 } },
  { id: 'repair_kit_l', out: 'repair_kit_l', n: 1, need: { bio_polymer: 3, servo: 1, power_cell: 1 } },
  { id: 'fuel_can', out: 'fuel_can', n: 2, need: { plasma_gel: 1, alloy: 1 } },
  { id: 'shield_cell', out: 'shield_cell', n: 1, need: { shield_emitter: 1, power_cell: 1 } },
  { id: 'energy_cell', out: 'energy_cell', n: 2, need: { power_cell: 1, ore_crystal: 2 } },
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
  shieldHp: { ja: 'バリアの耐久', f: (b, q) => Math.round(b * (0.8 + 0.4 * q)) },
  reflect: { ja: '反射', f: (b, q) => Math.round(b * (0.75 + 0.5 * q) * 100) / 100 },
  absorb: { ja: 'エネルギー吸収', f: (b, q) => Math.round(b * (0.75 + 0.5 * q) * 100) / 100 },
  addHp: { ja: '最大HP', f: (b, q) => Math.round(b * (0.7 + 0.6 * q)), int: true },
  fuelMul: { ja: '燃料のもち', f: (b, q) => Math.round(b * (0.9 + 0.2 * q) * 100) / 100, unit: '倍' },
  accelMul: { ja: '加速', f: (b, q) => Math.round((1 + (b - 1) * (0.7 + 0.6 * q)) * 100) / 100, unit: '倍' },
  enRegen: { ja: 'エネルギー回復', f: (b, q) => Math.round((1 + (b - 1) * (0.7 + 0.6 * q)) * 100) / 100, unit: '倍' },
  warp: { ja: 'ワープの距離', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  warpCharge: { ja: 'ワープをためる時間', f: (b, q) => Math.round(b * (1.15 - 0.3 * q) * 100) / 100, unit: '秒', lowGood: true },
  dash: { ja: '飛び出す速さ', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  autoDmg: { ja: '自動砲塔の威力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  regen: { ja: 'HP回復（毎秒）', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 10) / 10 },
  magnet: { ja: '回収範囲', f: (b, q) => Math.round(b * (0.8 + 0.4 * q)) },
  dmgMul: { ja: '威力', f: (b, q) => Math.round((1 + (b - 1) * (0.6 + 0.8 * q)) * 100) / 100, unit: '倍' },
  rofMul: { ja: '連射間隔', f: (b, q) => Math.round((1 - (1 - b) * (0.6 + 0.8 * q)) * 100) / 100, unit: '倍', lowGood: true },
  luck: { ja: 'レア運', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 100) / 100 },
  aoe: { ja: '爆発範囲', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  range: { ja: '射程', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  cdMin: { ja: '最高速の連射間隔', f: (b, q) => Math.round(b * (1.2 - 0.4 * q) * 1000) / 1000, unit: '秒', lowGood: true },
  fragDmg: { ja: '破片の威力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  zoneDps: { ja: '燃焼・圧壊の威力（毎秒）', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  zoneR: { ja: '残る場の広さ', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  deflect: { ja: '跳ね返す確率', f: (b, q) => Math.round(b * (0.75 + 0.5 * q) * 100) / 100 },
  phaseCd: { ja: 'ダメージを消す間隔', f: (b, q) => Math.round(b * (1.2 - 0.4 * q) * 10) / 10, unit: '秒', lowGood: true },
  reactCd: { ja: '反撃の間隔', f: (b, q) => Math.round(b * (1.2 - 0.4 * q) * 10) / 10, unit: '秒', lowGood: true },
  osh: { ja: '全方位シールドの耐久', f: (b, q) => Math.round(b * (0.8 + 0.4 * q)) },
  ram: { ja: '体当たりの威力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  orbit: { ja: '刃の威力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  overdrive: { ja: 'ピンチの時の威力', f: (b, q) => Math.round((1 + (b - 1) * (0.6 + 0.8 * q)) * 100) / 100, unit: '倍' },
  leech: { ja: '吸収（与えたダメージの割合）', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 1000) / 1000 },
  crit: { ja: '会心の確率', f: (b, q) => Math.round(b * (0.7 + 0.6 * q) * 100) / 100 },
  adren: { ja: '加速する秒', f: (b, q) => Math.round(b * (0.8 + 0.4 * q) * 10) / 10, unit: '秒' },
  kick: { ja: '押した瞬間の加速', f: (b, q) => Math.round(b * (0.85 + 0.3 * q)) },
  phase: { ja: '無敵の秒', f: (b, q) => Math.round(b * (0.8 + 0.4 * q) * 100) / 100, unit: '秒' },
  ramB: { ja: '体当たりの威力', f: (b, q) => Math.round(b * (0.8 + 0.5 * q) * 10) / 10 },
  bguard: { ja: 'ブースト中の軽減', f: (b, q) => Math.round((b + (q - 0.5) * 0.15) * 100) / 100 },
  dashCost: { ja: 'ダッシュの消費', f: (b, q) => Math.round(b * (1.15 - 0.3 * q)), lowGood: true },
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
/** 使うアイテム（修理キットなど） */
export const isUsable = (def: string) => !!ITEMS[baseOf(def)]?.use;
export const USABLE = ['repair_kit', 'repair_kit_l', 'fuel_can', 'shield_cell', 'energy_cell'] as const;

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
export const MAX_BOXES = 10;      // 1人が置ける保管箱の数
export const BOX_REVEAL_MIN = 5;  // 攻撃されて偽装が解けてから、中身が誰でも回収できるようになるまで（分）
/** トレーディングポストの日替わりショップ。日本時間の0時に入れ替わる。基本の品は毎日ある */
export const SHOP_ALWAYS = ['ammo_missile', 'ammo_mine', 'ammo_torpedo', 'repair_kit', 'fuel_can', 'energy_cell', 'laser_mk1', 'engine_std', 'booster_std', 'flare'];
export const shopDay = (now = Date.now()) => Math.floor((now + 9 * 3600_000) / 86400_000);
/** 自己修復ナノマシン: 最大HPのこの割合までしか戻さない・1回の出撃で直せる量（最大HPに対する割合）。本格的な回復は修理キットか拠点で */
export const REGEN_CAP = 0.4, REGEN_POOL = 0.25;
/** 店に売る時の値段（元の値の1.2倍。2026-12-19に少し上げた） */
export const SELL_MUL = 1.2;
export const sellPrice = (def: string) => { const p = item(def)?.price ?? 0; return p > 0 ? Math.ceil(p * SELL_MUL) : 0; };
export const shopPrice = (def: string) => ITEMS[def]?.buy ?? Math.round((ITEMS[def]?.price ?? 0) * 10);   // 店は高め（売値の約10倍）
export function dailyShop(day = shopDay()): string[] {
  const pool = Object.values(ITEMS).filter(i => i.part && !SHOP_ALWAYS.includes(i.id) && i.price > 0).map(i => i.id).sort();
  let s = day * 2654435761 >>> 0; const pick: string[] = [];
  while (pick.length < 6 && pool.length) { s = (s * 1103515245 + 12345) >>> 0; pick.push(pool.splice(s % pool.length, 1)[0]); }
  return [...SHOP_ALWAYS, ...pick];
}

export interface ShipStats {
  hp: number; speed: number; boostSpeed: number; drain: number; turn: number;
  cargoCap: number; tankCap: number; bankCap: number; cargoSlots: number; bankSlots: number; tankSlots: number;
  equipKg: number; equipCap: number; radar: number;
  /** 方向ごとのダメージ軽減（0前 1右 2後ろ 3左） */ guard: number[]; flare: boolean;
  /** シールドの耐久（これだけダメージを受けると割れる。バリア1つにつき SHIELD_HP） */ shield: number;
  /** 燃料のもち（レベルで少しだけ上がる）。消費量をこれで割る */ fuelEff: number;
  /** 防御枠ごとの種類（バリア・装甲など）。0前 1右 2後ろ 3左 */ gkind: string[]; reflect: number[]; absorb: number[];
  /** 加速の倍率・ブースト用エネルギーの回復の倍率・ブリンクの速さ */ accel: number; enRegen: number; dash: number; /** ワープドライブ（距離・ためる秒）。なければ 0 */ warp: number; warpCharge: number;
  /** 迎撃レーザー（間隔・範囲）。なければ 0 */ pdCd: number; pdR: number;
  /** カスタム部品の効果 */ autoDmg: number; autoCd: number; autoRange: number; regen: number; magnet: number; dmgMul: number; rofMul: number; jam: number; luck: number;
  // ---- 2026-12-19 追加 ----
  /** 防御枠ごとの「弾を跳ね返す確率」 */ deflect: number[]; /** 位相シールド（間隔）・カウンター装甲（間隔・威力・範囲。方向ごと） */ phaseCd: number; react: { cd: number; dmg: number; r: number }[];
  /** 全方位シールド（耐久・回復までの秒） */ osh: number; oshDelay: number; /** 体当たり（スパイク装甲）の威力 */ ram: number; /** 迎撃ドローン（間隔・範囲） */ gdCd: number; gdR: number;
  /** オプション（数・威力・間隔）・周りを回る刃（威力・半径）・ピンチの時の威力・吸収・会心・撃破で加速 */ options: number; optDmg: number; optCd: number; orbit: number; orbitR: number; overdrive: number; leech: number; crit: number; adren: number;
  /** ダッシュの消費・押した瞬間の加速・ダッシュの無敵・ブースト中の体当たり・ブースト中の軽減・ブースト中は撃てない */ dashCost: number; kick: number; phase: number; ramB: number; bguard: number; cruise: boolean;
  /** 見た目（ほかの人の画面に送る）: 0〜2bit エンジン・3〜5bit ブースター・6〜 付いている装備 */ gear: number;
}
/** 見た目の印（ShipStats.gear） */
export const GEAR = { orbit: 1 << 6, options: 1 << 7, gdrone: 1 << 8, osh: 1 << 9, spikes: 1 << 10, overdrive: 1 << 11, ram: 1 << 12 } as const;
/** 装備から性能を計算する。サーバーと画面の両方で使う。
 *  積荷の重さは区画ごとの上限だけで、速さには関係しない。装備の重さは「重量限界」（基本9kg）まで */
export function shipStats(eq: Equip, lv = 1): ShipStats {
  const part = (s: Slot) => (eq[s] ? item(eq[s]!) : undefined);
  const cus = (['cusL', 'cusR', 'cusL1', 'cusL2', 'cusR1', 'cusR2'] as Slot[]).filter(s => slotOpen(eq, s)).map(s => part(s)?.stats ?? {});   // 増設枠は親に増設ユニットがある時だけ
  const mods = [...cus, ...CHIP_SLOTS.map(s => part(s)?.stats ?? {})];     // 持ち物欄の拡張はカスタムとチップの両方から
  const sum = (k: keyof PartStats) => mods.reduce((a, c) => a + ((c[k] as number) ?? 0), 0);
  const equipKg = Math.round(FRAME_SLOTS.reduce((w, s) => w + (part(s)?.weight ?? 0), 0) * 100) / 100;
  const en = part('engine')?.stats ?? {};
  const speed = FRAME.speed + (en.addSpeed ?? 0);
  const b = part('booster')?.stats ?? { boost: FRAME.boost, drain: FRAME.drain };
  const defs = DIR_SLOT.map(s => part(s)?.stats ?? {});
  const pd = defs.find(d => d.kind === 'pd');
  const mul = (k: keyof PartStats) => cus.reduce((m, c) => m * ((c[k] as number) ?? 1), 1);
  const mx = (k: keyof PartStats) => Math.max(0, ...cus.map(c => (c[k] as number) ?? 0));
  return {
    hp: FRAME.hp + lvHp(lv) + defs.reduce((a, d) => a + (d.addHp ?? 0), 0), fuelEff: lvFuel(lv) * (en.fuelMul ?? 1), speed,
    boostSpeed: b.dash || b.warp ? speed : speed * (b.boost ?? FRAME.boost), drain: b.dash || b.warp ? 0 : b.drain ?? FRAME.drain,
    turn: FRAME.turn * cus.reduce((m, c) => m * (c.turnMul ?? 1), 1) * (en.turnMul ?? 1),
    gkind: defs.map(d => d.kind ?? ''), reflect: defs.map(d => d.reflect ?? 0), absorb: defs.map(d => d.absorb ?? 0),
    accel: en.accelMul ?? 1, enRegen: (b.enRegen ?? 1) * (en.enRegen ?? 1) * mul('enRegen'), dash: b.dash ?? 0, warp: b.warp ?? 0, warpCharge: b.warpCharge ?? 0,
    pdCd: pd?.cd ?? 0, pdR: pd?.radius ?? 0,
    autoDmg: mx('autoDmg'), autoCd: Math.max(0, ...cus.map(c => c.autoCd ?? 0)), autoRange: mx('autoRange'), regen: cus.reduce((a, c) => a + (c.regen ?? 0), 0), magnet: mx('magnet'),
    dmgMul: mul('dmgMul'), rofMul: mul('rofMul'), jam: mx('jam'), luck: cus.reduce((a, c) => a + (c.luck ?? 0), 0),
    cargoCap: FRAME.cargoKg + sum('addCargo'), tankCap: FRAME.tankKg + sum('addTank'), bankCap: FRAME.bankKg + sum('addBank'),
    cargoSlots: FRAME.cargoSlots + sum('addSlots'), bankSlots: FRAME.bankSlots + sum('addBankSlots'), tankSlots: FRAME.tankSlots + sum('addTankSlots'),
    equipKg, equipCap: FRAME.equipKg + sum('addEquipKg'), radar: 20000 * Math.max(1, ...cus.map(c => c.radar ?? 1)),
    guard: DIR_SLOT.map(s => part(s)?.stats?.guard ?? 0), flare: part('defB')?.stats?.kind === 'flare',
    shield: defs.reduce((a, d) => a + (d.kind === 'barrier' ? d.shieldHp ?? SHIELD_HP : 0), 0),
    deflect: defs.map(d => d.deflect ?? 0), phaseCd: Math.min(...defs.map(d => d.kind === 'phase' ? d.phaseCd ?? 9 : 1e9)) < 1e9 ? Math.min(...defs.map(d => d.kind === 'phase' ? d.phaseCd ?? 9 : 1e9)) : 0,
    react: defs.map(d => ({ cd: d.reactCd ?? 0, dmg: d.reactCd ? d.dmg ?? 22 : 0, r: d.reactCd ? d.radius ?? 130 : 0 })),
    osh: defs.reduce((a, d) => a + (d.kind === 'osh' ? d.osh ?? 45 : 0), 0), oshDelay: Math.min(6, ...defs.filter(d => d.kind === 'osh').map(d => d.oshDelay ?? 6)),
    ram: defs.reduce((a, d) => a + (d.ram ?? 0), 0), gdCd: Math.min(...defs.map(d => d.kind === 'gdrone' ? d.cd ?? 0.7 : 1e9)) < 1e9 ? Math.min(...defs.map(d => d.kind === 'gdrone' ? d.cd ?? 0.7 : 1e9)) : 0,
    gdR: mxd(defs, 'gdrone'),
    options: mx('options'), optDmg: mx('options') ? Math.max(0, ...cus.filter(c => c.options).map(c => c.dmg ?? 4)) : 0, optCd: mx('options') ? Math.min(...cus.filter(c => c.options).map(c => c.cd ?? 0.2)) : 0,
    orbit: mx('orbit'), orbitR: mx('orbit') ? Math.max(0, ...cus.filter(c => c.orbit).map(c => c.radius ?? 66)) : 0,
    overdrive: Math.max(1, ...cus.map(c => c.overdrive ?? 1)), leech: cus.reduce((a, c) => a + (c.leech ?? 0), 0), crit: Math.min(0.6, cus.reduce((a, c) => a + (c.crit ?? 0), 0)), adren: mx('adren'),
    dashCost: b.dashCost ?? 40, kick: b.kick ?? 0, phase: b.phase ?? 0, ramB: b.ramB ?? 0, bguard: b.bguard ?? 0, cruise: !!b.cruise,
    gear: gearOf(eq),
  };
}
const mxd = (defs: PartStats[], kind: string) => Math.max(0, ...defs.filter(d => d.kind === kind).map(d => d.radius ?? 0));
/** 付けている装備の見た目の印（ほかの人の画面で、噴射・オプション・刃などを描く） */
export function gearOf(eq: Equip) {
  const look = (s: Slot) => (eq[s] ? ITEMS[baseOf(eq[s]!)]?.look ?? 0 : 0) & 7;
  const st = (s: Slot) => (eq[s] ? ITEMS[baseOf(eq[s]!)]?.stats : undefined);
  const cusS = (['cusL', 'cusR', 'cusL1', 'cusL2', 'cusR1', 'cusR2'] as Slot[]).filter(s => slotOpen(eq, s)).map(st), defS = DIR_SLOT.map(st);
  let g = look('engine') | (look('booster') << 3);
  if (cusS.some(c => c?.orbit)) g |= GEAR.orbit;
  if (cusS.some(c => c?.options)) g |= GEAR.options;
  if (cusS.some(c => c?.overdrive)) g |= GEAR.overdrive;
  if (defS.some(d => d?.kind === 'gdrone')) g |= GEAR.gdrone;
  if (defS.some(d => d?.kind === 'osh')) g |= GEAR.osh;
  if (defS.some(d => d?.ram)) g |= GEAR.spikes;
  if (st('booster')?.ramB) g |= GEAR.ram;
  return g;
}

// スキンは敵・宝箱からドロップする「スキンデータ」として残骸に入る（拾うとすぐに使えるようになる）
for (const k of SKINS) ITEMS[skinItem(k.id)] = { id: skinItem(k.id), name: `スキンデータ「${k.name}」`, weight: 0, price: 0, desc: '拾うとスキンが使えるようになる' };

// アイテムの説明（数値は画面で実際の性能から出すので、ここは「どんな物か」だけ）
const DESC: Record<string, string> = {
  laser_mk1: '機首の向きへまっすぐ撃つ、いちばん基本の武器。癖がなく扱いやすい',
  laser_mk2: 'レーザーの強化版。威力と弾の速さが上がっている（製作でのみ手に入る）',
  minigun: '弾をばらまく速射砲。1発は弱いが、近〜中距離で当て続けると強い',
  cannon: '重い一撃を正面へ撃つ砲。連射は遅いが、1発がとても重く弾も速い',
  aim_gun: '機首の向きに関係なく、狙った方向（マウス・右スティック）へ撃てる砲。逃げながら撃てる',
  missile_launcher: '近くの敵を自動で追いかけるミサイル。狙わなくても当たりやすい。弾薬が必要',
  mine_layer: '機体の後ろに地雷を置く。追ってくる敵を迎え撃つのに向く。弾薬が必要',
  emp: '周りに電磁波を放ち、敵の武器とブーストをしばらく止める。逃げる・反撃のきっかけに',
  barrier: '付けた向き（機首=前・左翼=左・右翼=右・後部=後ろ）から受けるダメージを減らす盾。受けすぎると割れ、しばらく攻撃を受けなければ回復',
  flare: '追ってくるミサイルを、まとめて撃ち落とす欺瞞弾を自動で出す。後部の防御枠だけに付けられる',
  engine_std: 'ふつうのエンジン。巡航速度が上がる',
  engine_tuned: 'よく調整されたエンジン。巡航速度が大きく上がる',
  booster_std: 'ふつうのブースター。ブースト中だけ速く飛べる',
  booster_hi: '出力の高いブースター。ブースト中がとても速いが、エネルギーの減りも早い',
  cus_turn: '機首の向きを変える速さが上がる。撃ち合いで相手を正面にとらえやすい',
  cus_load: '装備できる重さの上限が上がる。重い部品をたくさん付けられる',
  chip_radar: 'レーダー（右上のミニマップ）に映る範囲が広がる',
  shotgun: '散弾を扇形に撃つ。近いほど多く当たって強い（Brawl Stars のショットガン・Everspace 2 のスキャッターガン）',
  twin_laser: '2本のレーザーを平行に撃つ（Starblast の連装）',
  railgun: '一瞬で遠くまで届き、敵を貫通する重い一撃（Everspace 2・Nova Drift）',
  flak: '当たるか射程の端まで届くと炸裂し、周りの敵もまとめて傷つける（Everspace 2・Nova Drift のフラック）',
  plasma_cannon: '遅いが大きなプラズマ弾。当たると爆発して周りにも当たる',
  ion_blaster: '当てた相手の武器とブーストを一瞬止める（Everspace のショックライフル）',
  tesla: '射程は短いが、当たると近くの敵へ電撃が飛び移る。群れに強い',
  pulse_beam: 'とても速い短射程のビームを連射し、敵を貫通する（Everspace 2 のパルスレーザー）',
  flamethrower: '前方を扇形に焼き払う。連射が速く、2体まで貫通する。2026-12-19 に射程を約2倍にした',
  beam_laser: '押している間、まっすぐ伸びる光線を照射し続ける。最初に当たった相手を焼き続ける（グラディウス・R-TYPE・Everspace 2 の照射ビーム）',
  homing_laser: '曲がりながら敵を追いかける細いレーザーを4本まとめて撃つ。狙わなくても当たる（RAY FORCE・R-TYPE のホーミングレーザー）',
  cluster: '飛んでいく途中で8つの小爆弾に割れて、周りを爆撃する（Helldivers・Nova Drift のクラスター）',
  napalm: '当たった所・届いた所に、しばらく燃え続ける炎の海を作る。中にいる相手は燃え続ける（雷電・メタルスラッグのナパーム）',
  gravity_bomb: '着弾すると重力の渦を作り、周りの敵を中心へ引き寄せて押しつぶす。最後に弾けて吹き飛ばす（Destiny・Warframe の特異点）',
  gauss: '電磁加速で、飛ぶほど速くなる重い弾。遠くの相手ほど避けにくく、2体まで貫通する（Quake・Everspace 2 のガウス）',
  ripper: '回転するノコギリ刃を投げる。行きと帰りで何度も切りつけ、自分の所へ戻ってくる（Unreal のリッパー・Jamestown）',
  vulcan: '押し続けると砲身が回り、どんどん連射が速くなるガトリング砲。離すと元に戻る（雷電のバルカン・Gears of War）',
  nova: '機体の周り全部に衝撃波を放ち、近くの敵を吹き飛ばす。囲まれた時の切り札（Nova Drift のノヴァ・Diep.io）',
  deflector: 'ダメージを軽減し、一定の確率で弾を撃った相手へ跳ね返す（斑鳩・Halo の跳ね返し）',
  phase_shield: '数秒ごとに1回、どんな攻撃でも位相をずらして完全に無効化する（Everspace のフェイズシフト・FTL のクローキング）',
  reactive_armor: 'ダメージを軽減する装甲。強い攻撃を受けた瞬間に表面が爆発して、その一撃を大きく減らし、周りの敵にも反撃する（戦車のリアクティブアーマー）',
  overshield: 'どの向きの攻撃も先に受け止める全方位の泡シールド。数秒攻撃を受けなければ、すばやく回復する（Halo のオーバーシールド）',
  spike_armor: 'とげの付いた装甲。ぶつかった相手にダメージを与える（Starblast・Diep.io の体当たり）',
  guard_drone: '機体の周りを回る小さなドローンが、近づいてきた敵の弾を撃ち落とす（Nova Drift・雷電のオプション）',
  cus_option: '機体の両横についてくる2つの子機。武器を撃つと、子機も一緒に光弾を撃つ（グラディウスのオプション）',
  cus_orbit: '機体の周りを3枚の刃が回り続け、触れた敵を切りつける（Vampire Survivors・Nova Drift のオービタル）',
  cus_overdrive: 'HPが40%を下回ると全武器の威力と連射が上がる。機体が赤く燃え上がる（Risk of Rain・Nova Drift のピンチ強化）',
  cus_leech: '与えたダメージの一部を吸い取ってHPを回復する。1回の出撃で最大HPの30%まで（Nova Drift のリーチ）',
  cus_crit: '弾が会心（2倍のダメージ）になることがある（Borderlands・Warframe のクリティカル）',
  cus_adren: '敵を倒すと、エネルギーが回復して数秒間速くなる（DOOM・Risk of Rain のキル加速）',
  engine_plasma: '紫のプラズマを噴き出すエンジン。巡航速度が大きく上がる',
  engine_fusion: '青白い長い炎を噴く核融合エンジン。とても速いが重く、燃料の減りが少し早い（Elite Dangerous）',
  engine_solar: '光の帆で進む。遅めだが燃料がとても長もちし、エネルギーの回復も速い',
  engine_antimatter: '最速のエンジン。そのかわり燃料の減りがとても早い（Star Trek・Homeworld）',
  engine_drift: 'よく曲がり、すばやく加速・減速できるエンジン。小回りが利く（Wipeout・F-ZERO）',
  engine_overcharge: '電気を帯びた噴射のエンジン。ブーストのエネルギーの回復が速い',
  booster_twin: '短いダッシュをエネルギー少なめで何度も出せる（Nova Drift のダッシュ・Hades）',
  booster_ram: 'ブースト中は機首に衝撃波をまとい、ぶつかった敵にダメージを与える（Starblast・Wipeout の体当たり）',
  booster_shield: 'ブースト中だけ泡のシールドに包まれ、受けるダメージを減らす。逃げる時に強い',
  booster_cruise: 'とても速い巡航用のブースター。そのかわりブースト中は撃てない（Elite Dangerous のスーパークルーズ）',
  booster_phase: 'ダッシュした一瞬だけ無敵になる。攻撃をすり抜けられる（Enter the Gungeon の回避・斑鳩）',
  booster_rocket: 'ブーストを押した瞬間に爆発的に加速し、そのまま押し続けると速く飛べる（Jet Force・ロケットリーグのブースト）',
  swarm: '小さな追跡ミサイルを数発まとめて撃つ（Space Arena のハイドラ）',
  torpedo: '遅いがとても重い追跡弾。当たると大爆発する（Starblast の魚雷）',
  barrier_hi: '分厚いバリア。ふつうのバリアより多くのダメージを減らし、割れにくい',
  reflect_shield: '受けたダメージの一部を、撃ってきた相手へ跳ね返すバリア（Nova Drift の反射シールド）',
  absorb_shield: '防いだダメージをブーストのエネルギーに変えるバリア。ブーストを多く使える',
  armor_plate: 'ダメージを減らす装甲板。バリアより軽減は小さいが、割れない（Everspace 2 の装甲）',
  pd_laser: '近づいたミサイル・地雷を自動で撃ち落とすレーザー。どの防御枠にも付けられる（Starsector のPD）',
  hull_plate: '船体を補強して、最大HPを増やす',
  engine_light: '軽いエンジン。重さが半分なので、ほかの部品を多く付けられる',
  engine_eco: '燃料が長もちするエンジン。遠くまで探索しやすい',
  engine_vector: '向きを変えるノズル付きのエンジン。旋回も速くなる',
  engine_accel: '加速と減速が速いエンジン。止まる・切り返すのがすばやい',
  engine_ion: 'とても速いが、燃料の減りが早いエンジン',
  booster_eco: 'エネルギーをあまり使わないブースター。長く使い続けられる',
  booster_long: 'エネルギーの回復が速くなるブースター。こまめに何度も使える',
  booster_after: 'とても速くなるが、エネルギーをすぐ使い切るブースター。一気に逃げる・詰める用',
  warp_drive: 'ブーストを押すと約2秒エネルギーをため、狙った所（PCはマウスの位置、スマホはブーストボタンを引っぱった先）へ瞬間移動する（遠すぎる時は最大距離まで）。ためている間は行き先とルートが表示される。壁や小惑星はすり抜けない',
  booster_blink: 'ブーストを押すと、進んでいる方向へ一瞬で飛び出す（Nova Drift のブリンク）。押し続けても加速はしない',
  cus_turret: '近くの敵を自動で撃つ小さな砲塔（Diep.io のオート砲）。自分の向きと関係なく撃つ',
  cus_regen: '戦闘が終わると、HPをゆっくり応急修理する（最大HPの40%まで・1回の出撃で最大HPの25%まで）',
  cus_magnet: '近くのドロップ品を自動で吸い寄せて回収する（Everspace 2 のトラクタービーム）',
  cus_amp: '付けている全部の武器の威力が上がる',
  cus_overclock: '付けている全部の武器の連射が速くなる',
  cus_energy: 'ブーストのエネルギーの回復が速くなる',
  cus_jammer: '追跡ミサイルに狙われにくくなる。かなり近づかれるまで追われない',
  cus_expand: 'カスタム枠に付けると、その下にカスタム枠が2つ増える。増えた枠には別のカスタム部品を付けられる（増設ユニットは付けられない）',
  cus_salvage: '敵が落とす部品が、高いレアリティになりやすい',
  chip_bank_slot: 'メモリーバンク（撃墜されても落とさない持ち物欄）のマスを増やす',
  chip_bank_kg: 'メモリーバンクに入れられる重さを増やす',
  chip_cargo_slot: '戦利品・物資保管庫のマスを増やす',
  chip_cargo_kg: '戦利品・物資保管庫に入れられる重さを増やす',
  chip_tank_slot: '貯蔵タンク（弾薬）のマスを増やす',
  chip_tank_kg: '貯蔵タンクに入れられる重さを増やす',
  ore_iron: 'いちばん基本の鉱石。合金板などの材料になる',
  ore_copper: '電気を通す鉱石。銅線などの材料になる',
  ore_titan: '硬くて軽い鉱石。チタン装甲板などの材料になる',
  ore_crystal: 'エネルギーをためた結晶。エネルギー系の部品の材料',
  scrap: '壊れた機械の部品。合金板や銅線に作り直せる',
  bio_tissue: '生き物から取れる組織。生体ポリマーの材料',
  plasma_gel: '高温のプラズマを閉じ込めたジェル。プラズマ系・高級な部品の材料',
  core_chip: '敵の頭脳にあたる演算装置。高度な部品の材料',
  boss_core: 'ボスの動力核。最上級の部品の材料。ボスを倒すと必ず落とす',
  alloy: '合金の板。多くの部品の基本材料',
  copper_wire: '銅の配線。電子部品の材料',
  titan_plate: 'チタンの装甲板。防御部品や上級の部品の材料',
  circuit: '回路基板。武器やチップの材料',
  power_cell: '電気をためるセル。エンジン・エネルギー系の部品の材料',
  bio_polymer: '生体素材から作る樹脂。修復・軽量系の部品の材料',
  servo: '精密に動く機構。旋回・砲塔などの部品の材料',
  focus_lens: '光を集めるレンズ。レーザー・ビーム系の部品の材料',
  quantum_proc: 'とても高度な演算装置。最上級の部品の材料',
  shield_emitter: 'シールドを張る装置。バリア系の部品の材料',
  ammo_missile: '追跡ミサイル・スウォームミサイルの弾',
  ammo_mine: '地雷の弾',
  ammo_torpedo: '魚雷の弾',
};
for (const [k, v] of Object.entries(DESC)) if (ITEMS[k]) ITEMS[k].desc = v;

/** 弾の見た目の種類（画面用）: 0ふつう 1炎 2プラズマ 3レールガン 4電撃 5パルス 6フラック 7散弾 */
export const BULLET_FX: Record<string, number> = { flamethrower: 1, plasma_cannon: 2, railgun: 3, tesla: 4, ion_blaster: 4, pulse_beam: 5, flak: 6, shotgun: 7,
  gauss: 8, vulcan: 9, cluster: 10, napalm: 12, gravity_bomb: 13 };
/** 弾の見た目の追加（2026-12-19）: 8ガウス 9バルカン 10クラスターの親弾 11クラスターの破片 12ナパーム 13重力弾 14オプションの光弾 15跳ね返された弾。
 *  11・14・15 はサーバーだけが作る（画面の先読みでは作らない）ので、自分の弾でもサーバーから届いた物を描く */
export const FX_SERVER_ONLY = new Set([11, 14, 15]);
export const bulletFx = (def: string) => BULLET_FX[baseOf(def)] ?? 0;
