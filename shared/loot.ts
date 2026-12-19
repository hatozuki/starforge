/**
 * 何がどこで出るか（サーバーの抽選と、図鑑・地図の表示で同じ表を使う）
 * - 敵: 種類ごとの基本の落とし物（loot の系統）
 * - ダンジョン: 種類ごとに 宝箱の中身・中の敵が追加で落とす特産素材・ボスの落とし物・出やすい部品 が違う
 */
import type { DungeonKind } from './world';

/** p = 出る確率（レベルごとに pl ずつ上がる）、n = 個数 [最小, 最大]（レベル nl ごとに最大+1） */
export interface Drop { d: string; p: number; n: [number, number]; pl?: number; nl?: number }
export type LootKind = 'ore' | 'scrap' | 'tech' | 'ammo' | 'bio';

export const LOOT_KIND_JA: Record<LootKind, string> = { ore: '鉱石系', scrap: 'スクラップ系', tech: '技術系', ammo: '弾薬系', bio: '生体系' };
/** ふつうの敵が何か落とす確率（大型は上がる） */
export const ENEMY_DROP_CHANCE = { small: 0.5, big: 0.85 };
/** 敵の系統ごとの落とし物 */
export const ENEMY_LOOT: Record<LootKind, Drop[]> = {
  ore: [{ d: 'ore_iron', p: 1, n: [1, 2] }, { d: 'ore_copper', p: 0.5, n: [1, 2] }, { d: 'ore_crystal', p: 0.25, n: [1, 1] }, { d: 'ore_titan', p: 0.08, pl: 0.02, n: [1, 1] }],
  scrap: [{ d: 'scrap', p: 1, n: [1, 2] }, { d: 'ore_copper', p: 0.35, n: [1, 1] }, { d: 'ore_iron', p: 0.25, n: [1, 1] }, { d: 'copper_wire', p: 0.06, n: [1, 1] }],
  tech: [{ d: 'scrap', p: 1, n: [1, 2] }, { d: 'plasma_gel', p: 0.15, n: [1, 1] }, { d: 'circuit', p: 0.05, n: [1, 1] }, { d: 'core_chip', p: 0.03, pl: 0.008, n: [1, 1] }],
  ammo: [{ d: 'scrap', p: 0.5, n: [1, 1] }, { d: 'ammo_missile', p: 0.5, n: [1, 2] }, { d: 'ammo_mine', p: 0.45, n: [1, 2] }, { d: 'ammo_torpedo', p: 0.08, n: [1, 1] }],
  bio: [{ d: 'bio_tissue', p: 1, n: [1, 2] }, { d: 'ore_crystal', p: 0.2, n: [1, 1] }, { d: 'plasma_gel', p: 0.12, n: [1, 1] }, { d: 'bio_polymer', p: 0.04, n: [1, 1] }],
};

export interface DungeonLoot {
  /** ひとこと（図鑑・地図） */ note: string;
  /** 宝箱の中身 */ chest: Drop[];
  /** 中の敵が追加で落とす特産素材 */ special: Drop[];
  /** ボスの落とし物（必ず部品1つも） */ boss: Drop[];
  /** 出やすい部品（中で落ちる部品の7割はここから） */ parts: string[];
}
export const DUNGEON_LOOT: Record<DungeonKind, DungeonLoot> = {
  planet: {
    note: '生体素材と結晶。火炎・散弾など近距離の部品',
    chest: [{ d: 'ore_iron', p: 1, n: [3, 4], nl: 1 }, { d: 'bio_tissue', p: 1, n: [2, 3], nl: 2 }, { d: 'ore_crystal', p: 0.6, n: [1, 2], nl: 3 }, { d: 'bio_polymer', p: 0.35, n: [1, 1], nl: 4 }, { d: 'repair_kit', p: 0.3, n: [1, 2] }],
    special: [{ d: 'bio_tissue', p: 0.3, n: [1, 1] }, { d: 'ore_crystal', p: 0.2, n: [1, 1] }, { d: 'bio_polymer', p: 0.1, pl: 0.01, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'bio_polymer', p: 1, n: [2, 3], nl: 4 }, { d: 'ore_crystal', p: 1, n: [2, 4], nl: 2 }, { d: 'core_chip', p: 0.6, n: [1, 1], nl: 8 }],
    parts: ['flamethrower', 'shotgun', 'cus_regen', 'hull_plate', 'engine_eco', 'booster_eco', 'chip_cargo_kg', 'napalm', 'cus_leech', 'spike_armor', 'engine_solar', 'booster_shield'],
  },
  station: {
    note: '配線・回路・サーボ。レーザーとバリアの部品',
    chest: [{ d: 'scrap', p: 1, n: [2, 3], nl: 2 }, { d: 'copper_wire', p: 1, n: [1, 2], nl: 3 }, { d: 'circuit', p: 0.45, n: [1, 1], nl: 4 }, { d: 'alloy', p: 0.4, n: [1, 2] }, { d: 'energy_cell', p: 0.3, n: [1, 2] }],
    special: [{ d: 'copper_wire', p: 0.25, n: [1, 1] }, { d: 'circuit', p: 0.1, pl: 0.01, n: [1, 1] }, { d: 'servo', p: 0.04, pl: 0.005, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'circuit', p: 1, n: [2, 3], nl: 3 }, { d: 'servo', p: 1, n: [1, 2], nl: 5 }, { d: 'core_chip', p: 0.6, n: [1, 1], nl: 8 }],
    parts: ['laser_mk1', 'laser_mk2', 'twin_laser', 'pulse_beam', 'barrier', 'barrier_hi', 'pd_laser', 'chip_radar', 'chip_bank_slot', 'chip_bank_kg', 'beam_laser', 'homing_laser', 'deflector', 'overshield', 'cus_option', 'guard_drone'],
  },
  military: {
    note: '弾薬・魚雷・チタン装甲板。実弾とミサイルの部品',
    chest: [{ d: 'scrap', p: 1, n: [2, 3], nl: 2 }, { d: 'ammo_missile', p: 1, n: [2, 4] }, { d: 'ammo_mine', p: 0.7, n: [1, 2] }, { d: 'ammo_torpedo', p: 0.5, n: [1, 3] }, { d: 'ore_titan', p: 0.35, n: [1, 1], nl: 4 }],
    special: [{ d: 'ammo_missile', p: 0.25, n: [1, 2] }, { d: 'ammo_torpedo', p: 0.15, n: [1, 1] }, { d: 'titan_plate', p: 0.05, pl: 0.008, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'titan_plate', p: 1, n: [1, 2], nl: 5 }, { d: 'ammo_torpedo', p: 1, n: [4, 6] }, { d: 'core_chip', p: 0.6, n: [1, 1], nl: 8 }],
    parts: ['minigun', 'cannon', 'missile_launcher', 'swarm', 'torpedo', 'mine_layer', 'flak', 'armor_plate', 'flare', 'cus_turret', 'cus_amp', 'vulcan', 'cluster', 'reactive_armor', 'cus_crit', 'booster_ram', 'booster_rocket'],
  },
  mining: {
    note: '鉄・銅・チタン鉱石がたくさん。エンジンとブースターの部品',
    chest: [{ d: 'ore_iron', p: 1, n: [4, 5], nl: 1 }, { d: 'ore_copper', p: 1, n: [2, 3], nl: 2 }, { d: 'ore_titan', p: 0.5, pl: 0.05, n: [1, 2], nl: 4 }, { d: 'ore_crystal', p: 0.6, n: [1, 2], nl: 4 }, { d: 'fuel_can', p: 0.35, n: [1, 2] }],
    special: [{ d: 'ore_iron', p: 0.35, n: [1, 2] }, { d: 'ore_titan', p: 0.2, pl: 0.01, n: [1, 1] }, { d: 'alloy', p: 0.08, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'ore_titan', p: 1, n: [4, 6], nl: 2 }, { d: 'titan_plate', p: 0.6, n: [1, 1] }, { d: 'core_chip', p: 0.6, n: [1, 1], nl: 8 }],
    parts: ['aim_gun', 'railgun', 'engine_std', 'engine_tuned', 'engine_accel', 'engine_light', 'booster_std', 'booster_hi', 'cus_load', 'chip_cargo_slot', 'chip_tank_kg', 'chip_tank_slot', 'gauss', 'ripper', 'engine_fusion', 'engine_drift', 'booster_cruise', 'booster_twin'],
  },
  research: {
    note: 'プラズマ・レンズ・量子プロセッサ。エネルギー兵器と特殊な部品',
    chest: [{ d: 'ore_crystal', p: 1, n: [1, 2], nl: 2 }, { d: 'plasma_gel', p: 1, n: [1, 2], nl: 4 }, { d: 'core_chip', p: 0.15, pl: 0.03, n: [1, 1] }, { d: 'power_cell', p: 0.3, n: [1, 1] }, { d: 'focus_lens', p: 0.15, pl: 0.02, n: [1, 1] }],
    special: [{ d: 'plasma_gel', p: 0.25, n: [1, 1] }, { d: 'power_cell', p: 0.08, pl: 0.008, n: [1, 1] }, { d: 'focus_lens', p: 0.05, pl: 0.006, n: [1, 1] }, { d: 'quantum_proc', p: 0.012, pl: 0.002, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'focus_lens', p: 1, n: [1, 2], nl: 5 }, { d: 'quantum_proc', p: 0.5, pl: 0.05, n: [1, 1] }, { d: 'core_chip', p: 1, n: [1, 2], nl: 5 }],
    parts: ['plasma_cannon', 'ion_blaster', 'tesla', 'emp', 'reflect_shield', 'absorb_shield', 'engine_ion', 'engine_vector', 'booster_blink', 'warp_drive', 'cus_overclock', 'cus_energy', 'cus_jammer', 'gravity_bomb', 'nova', 'phase_shield', 'engine_plasma', 'engine_antimatter', 'booster_phase', 'cus_overdrive'],
  },
  derelict: {
    note: 'スクラップと合金、まれにシールド発生器。古い部品やカスタム',
    chest: [{ d: 'scrap', p: 1, n: [3, 4], nl: 2 }, { d: 'ore_iron', p: 1, n: [1, 2], nl: 2 }, { d: 'alloy', p: 0.5, n: [1, 2], nl: 4 }, { d: 'repair_kit', p: 0.4, n: [1, 2] }, { d: 'shield_emitter', p: 0.04, pl: 0.008, n: [1, 1] }],
    special: [{ d: 'scrap', p: 0.4, n: [1, 2] }, { d: 'alloy', p: 0.15, n: [1, 1] }, { d: 'repair_kit', p: 0.08, n: [1, 1] }, { d: 'shield_emitter', p: 0.015, pl: 0.002, n: [1, 1] }],
    boss: [{ d: 'boss_core', p: 1, n: [1, 1] }, { d: 'alloy', p: 1, n: [4, 6], nl: 2 }, { d: 'shield_emitter', p: 0.6, pl: 0.03, n: [1, 1] }, { d: 'core_chip', p: 0.6, n: [1, 1], nl: 8 }],
    parts: ['shotgun', 'laser_mk1', 'hull_plate', 'armor_plate', 'booster_after', 'booster_long', 'cus_turn', 'cus_salvage', 'cus_magnet', 'engine_eco', 'cus_expand', 'cus_orbit', 'cus_adren', 'engine_overcharge'],
  },
};
/** ダンジョンの中で落ちる部品のうち、そのダンジョンの得意な部品から出る割合 */
export const DUNGEON_PART_BIAS = 0.7;

/** 表を1回抽選して add に渡す（L = レベル） */
/** レベルが高いほど: 出る確率が少し上がり（Lvごとに+3%）、個数も増えやすい（Lvごとに6%の確率で+1） */
const pOf = (x: Drop, L: number) => Math.min(1, (x.p + (x.pl ?? 0) * (L - 1)) * (1 + 0.03 * (L - 1)));
export function rollDrops(tbl: Drop[], L: number, R: () => number, add: (d: string, n: number) => void) {
  for (const x of tbl) {
    if (R() >= pOf(x, L)) continue;
    const max = x.n[1] + (x.nl ? Math.floor(L / x.nl) : 0), min = Math.min(x.n[0], max);
    add(x.d, min + Math.floor(R() * (max - min + 1)) + (R() < (L - 1) * 0.06 ? 1 : 0));
  }
}
/** 図鑑・地図の表示用: 確率（％）と個数の文字 */
export function dropText(x: Drop, L = 1) {
  const p = pOf(x, L), max = x.n[1] + (x.nl ? Math.floor(L / x.nl) : 0) + (L > 1 ? 1 : 0), min = Math.min(x.n[0], max);
  return { pct: p >= 1 ? '確定' : `${p * 100 < 1 ? (p * 100).toFixed(1) : Math.round(p * 100)}%`, num: min === max ? `×${min}` : `×${min}〜${max}` };
}
