// 敵NPCの種類。ダンジョンの種類ごとに顔ぶれ・攻撃方法・編成が違う。数値と見た目はこのファイルだけで調整できる。
import type { DungeonKind } from './world';

/** 攻撃のしかた
 *  aim=狙い撃ち lead=未来位置を狙う spread=扇状 burst=連射 ring=全方向 spiral=回転しながら全方向
 *  missile=追尾ミサイル mine=地雷を置く ram=体当たり（近づくとダメージ） beam=細かい弾をまっすぐ連射 */
export type Attack = { kind: 'aim' | 'lead' | 'spread' | 'burst' | 'ring' | 'spiral' | 'missile' | 'mine' | 'ram' | 'beam'; cd: number; dmg: number; n?: number; arc?: number; speed?: number };
/** 動き方: orbit=周りを回る kite=距離を取る charge=突っ込む turret=動かない swarm=群れで寄る blink=瞬間移動 */
export type Move = 'orbit' | 'kite' | 'charge' | 'turret' | 'swarm' | 'blink';
/** 特技: heal=味方を直す shield=近くの味方の被ダメージ半減 */
export type Support = 'heal' | 'shield';
/** 見た目（画面で毎回同じ絵を描く）。shape=胴の形 c=色 a=差し色 */
export interface Look { shape: 'orb' | 'dart' | 'hex' | 'diamond' | 'star' | 'blob' | 'cross' | 'ring' | 'claw' | 'saucer' | 'worm' | 'shard'; c: number; a: number; spikes?: number; eye?: boolean; }
export interface EnemyType {
  id: string; name: string; r: number; hp: number; speed: number; range: number; keep: number; move: Move;
  attacks: Attack[]; support?: Support; boss?: boolean; look: Look; loot: 'ore' | 'scrap' | 'tech' | 'ammo' | 'bio';
}

const T = (t: EnemyType) => t;
export const ENEMY_TYPES: EnemyType[] = [
  // ---------- 惑星（原生生物） ----------
  T({ id: 'skitter', name: 'スキッター', r: 16, hp: 18, speed: 300, range: 700, keep: 0, move: 'swarm', attacks: [{ kind: 'ram', cd: 0.8, dmg: 4 }], look: { shape: 'claw', c: 0x6a8a3a, a: 0xd8ff7a, spikes: 6 }, loot: 'bio' }),
  T({ id: 'spitter', name: 'スピッター', r: 22, hp: 32, speed: 150, range: 850, keep: 520, move: 'kite', attacks: [{ kind: 'spread', cd: 1.6, dmg: 4, n: 3, arc: 0.22, speed: 420 }], look: { shape: 'blob', c: 0x7a5a2a, a: 0xffc04a, eye: true }, loot: 'bio' }),
  T({ id: 'carapace', name: '甲殻獣', r: 30, hp: 110, speed: 110, range: 700, keep: 0, move: 'charge', attacks: [{ kind: 'ram', cd: 1.2, dmg: 10 }, { kind: 'ring', cd: 4, dmg: 3, n: 10, speed: 300 }], look: { shape: 'hex', c: 0x4a5a3a, a: 0xb0e060, spikes: 8 }, loot: 'ore' }),
  T({ id: 'spore', name: '胞子嚢', r: 24, hp: 40, speed: 0, range: 600, keep: 0, move: 'turret', attacks: [{ kind: 'spiral', cd: 0.35, dmg: 3, n: 2, speed: 260 }], look: { shape: 'star', c: 0x6a3a6a, a: 0xff8ae0, spikes: 9, eye: true }, loot: 'bio' }),
  T({ id: 'maw', name: '大顎ワーム', r: 56, hp: 650, speed: 140, range: 1200, keep: 300, move: 'charge', boss: true,
    attacks: [{ kind: 'ram', cd: 1, dmg: 16 }, { kind: 'spread', cd: 1.4, dmg: 6, n: 7, arc: 0.12, speed: 460 }, { kind: 'ring', cd: 3.2, dmg: 5, n: 20, speed: 340 }], look: { shape: 'worm', c: 0x7a3a2a, a: 0xffd07a, spikes: 12, eye: true }, loot: 'bio' }),
  // ---------- 宇宙ステーション（警備システム） ----------
  T({ id: 'sentry', name: '警備ドローン', r: 20, hp: 34, speed: 230, range: 780, keep: 320, move: 'orbit', attacks: [{ kind: 'lead', cd: 1.0, dmg: 4, speed: 520 }], look: { shape: 'orb', c: 0x3a4a6a, a: 0x7fd4ff, eye: true }, loot: 'scrap' }),
  T({ id: 'turret', name: '防衛砲台', r: 26, hp: 80, speed: 0, range: 950, keep: 0, move: 'turret', attacks: [{ kind: 'burst', cd: 2.2, dmg: 5, n: 4, speed: 640 }], look: { shape: 'cross', c: 0x4a4f5a, a: 0xffb547 }, loot: 'scrap' }),
  T({ id: 'mender', name: '修理ドローン', r: 18, hp: 30, speed: 200, range: 700, keep: 600, move: 'kite', attacks: [{ kind: 'aim', cd: 2.4, dmg: 3, speed: 480 }], support: 'heal', look: { shape: 'ring', c: 0x2a5a4a, a: 0x5be37d }, loot: 'tech' }),
  T({ id: 'warden', name: 'ウォーデン', r: 30, hp: 140, speed: 120, range: 700, keep: 260, move: 'orbit', attacks: [{ kind: 'spread', cd: 1.5, dmg: 4, n: 5, arc: 0.14, speed: 440 }], look: { shape: 'hex', c: 0x2a3a5a, a: 0x9fb8ff }, loot: 'scrap' }),
  T({ id: 'overseer', name: '管理AIコア', r: 58, hp: 620, speed: 70, range: 1300, keep: 500, move: 'orbit', boss: true,
    attacks: [{ kind: 'beam', cd: 2.8, dmg: 4, n: 10, speed: 760 }, { kind: 'spiral', cd: 0.22, dmg: 4, n: 3, speed: 330 }, { kind: 'lead', cd: 0.9, dmg: 7, speed: 620 }], look: { shape: 'ring', c: 0x1a2a4a, a: 0x7fd4ff, spikes: 6, eye: true }, loot: 'tech' }),
  // ---------- 軍事施設（艦隊） ----------
  T({ id: 'striker', name: '突撃機', r: 18, hp: 30, speed: 290, range: 800, keep: 240, move: 'orbit', attacks: [{ kind: 'burst', cd: 1.5, dmg: 4, n: 3, speed: 600 }], look: { shape: 'dart', c: 0x5a2a2a, a: 0xff6b5b }, loot: 'ammo' }),
  T({ id: 'gunboat', name: 'ミサイル艇', r: 26, hp: 70, speed: 140, range: 1100, keep: 700, move: 'kite', attacks: [{ kind: 'missile', cd: 3.4, dmg: 10, speed: 340 }], look: { shape: 'diamond', c: 0x4a3a2a, a: 0xffb547 }, loot: 'ammo' }),
  T({ id: 'layer', name: '機雷敷設艇', r: 22, hp: 50, speed: 200, range: 900, keep: 400, move: 'orbit', attacks: [{ kind: 'mine', cd: 2.4, dmg: 18 }, { kind: 'aim', cd: 1.8, dmg: 3, speed: 500 }], look: { shape: 'saucer', c: 0x3a3a3a, a: 0xff5d5d }, loot: 'ammo' }),
  T({ id: 'bulwark', name: '重装機', r: 32, hp: 170, speed: 110, range: 700, keep: 260, move: 'charge', attacks: [{ kind: 'spread', cd: 1.6, dmg: 4, n: 5, arc: 0.14, speed: 430 }], look: { shape: 'hex', c: 0x4a2a2a, a: 0xd05a4a, spikes: 6 }, loot: 'scrap' }),
  T({ id: 'dread', name: '戦艦ドレッド', r: 60, hp: 720, speed: 80, range: 1400, keep: 600, move: 'kite', boss: true,
    attacks: [{ kind: 'missile', cd: 2.2, dmg: 14, n: 2, speed: 380 }, { kind: 'spread', cd: 1.2, dmg: 6, n: 5, arc: 0.1, speed: 520 }, { kind: 'mine', cd: 4, dmg: 22 }, { kind: 'ring', cd: 3.5, dmg: 5, n: 18, speed: 360 }],
    look: { shape: 'dart', c: 0x3a2020, a: 0xff6b5b, spikes: 4 }, loot: 'ammo' }),
  // ---------- 採掘施設（暴走した機械） ----------
  T({ id: 'drill', name: '掘削ドリル', r: 22, hp: 60, speed: 260, range: 650, keep: 0, move: 'charge', attacks: [{ kind: 'ram', cd: 0.7, dmg: 8 }], look: { shape: 'shard', c: 0x6a5a2a, a: 0xffd36a, spikes: 5 }, loot: 'ore' }),
  T({ id: 'hauler', name: '鉱石運搬機', r: 34, hp: 200, speed: 80, range: 600, keep: 300, move: 'orbit', attacks: [{ kind: 'ring', cd: 3, dmg: 3, n: 8, speed: 280 }], look: { shape: 'saucer', c: 0x5a4a3a, a: 0xc99a4a }, loot: 'ore' }),
  T({ id: 'cutter', name: 'レーザー削岩機', r: 24, hp: 55, speed: 140, range: 900, keep: 560, move: 'kite', attacks: [{ kind: 'beam', cd: 2.6, dmg: 3, n: 8, speed: 820 }], look: { shape: 'cross', c: 0x5a4a2a, a: 0xff9a3c }, loot: 'ore' }),
  T({ id: 'excavator', name: '大型掘削機', r: 62, hp: 760, speed: 90, range: 1200, keep: 280, move: 'charge', boss: true,
    attacks: [{ kind: 'ram', cd: 0.9, dmg: 18 }, { kind: 'beam', cd: 2.4, dmg: 5, n: 12, speed: 800 }, { kind: 'ring', cd: 2.6, dmg: 4, n: 16, speed: 320 }], look: { shape: 'shard', c: 0x5a4a20, a: 0xffd36a, spikes: 8, eye: true }, loot: 'ore' }),
  // ---------- 研究施設（実験体） ----------
  T({ id: 'phase', name: '位相実験体', r: 20, hp: 38, speed: 200, range: 800, keep: 380, move: 'blink', attacks: [{ kind: 'spread', cd: 1.5, dmg: 3, n: 3, arc: 0.3, speed: 460 }], look: { shape: 'diamond', c: 0x3a2a5a, a: 0xc77dff, eye: true }, loot: 'tech' }),
  T({ id: 'lancer', name: '粒子砲台', r: 22, hp: 45, speed: 100, range: 1300, keep: 950, move: 'kite', attacks: [{ kind: 'lead', cd: 2.8, dmg: 9, speed: 980 }], look: { shape: 'dart', c: 0x2a2340, a: 0xe8d0ff }, loot: 'tech' }),
  T({ id: 'aegis', name: 'シールド発生機', r: 26, hp: 90, speed: 90, range: 600, keep: 500, move: 'kite', attacks: [{ kind: 'ring', cd: 3.5, dmg: 2, n: 6, speed: 260 }], support: 'shield', look: { shape: 'ring', c: 0x2a3a5a, a: 0x7fd4ff, spikes: 4 }, loot: 'tech' }),
  T({ id: 'prototype', name: '試作兵器 X-9', r: 54, hp: 600, speed: 130, range: 1300, keep: 450, move: 'blink', boss: true,
    attacks: [{ kind: 'spiral', cd: 0.18, dmg: 4, n: 4, speed: 360 }, { kind: 'lead', cd: 1.1, dmg: 10, speed: 900 }, { kind: 'missile', cd: 3.5, dmg: 12, n: 3, speed: 380 }], look: { shape: 'star', c: 0x2a1a4a, a: 0xc77dff, spikes: 7, eye: true }, loot: 'tech' }),
  // ---------- 廃棄施設（亡霊と寄生体） ----------
  T({ id: 'rustbot', name: '錆びたドローン', r: 18, hp: 26, speed: 210, range: 700, keep: 280, move: 'orbit', attacks: [{ kind: 'aim', cd: 1.2, dmg: 4, speed: 460 }], look: { shape: 'orb', c: 0x5a4a3a, a: 0xb08a5a }, loot: 'scrap' }),
  T({ id: 'leech', name: '寄生体', r: 14, hp: 14, speed: 330, range: 650, keep: 0, move: 'swarm', attacks: [{ kind: 'ram', cd: 0.6, dmg: 3 }], look: { shape: 'claw', c: 0x3a4a3a, a: 0x9fe8b4, spikes: 4 }, loot: 'bio' }),
  T({ id: 'wraith', name: '亡霊艦', r: 26, hp: 60, speed: 160, range: 1150, keep: 800, move: 'blink', attacks: [{ kind: 'lead', cd: 2.4, dmg: 8, speed: 860 }], look: { shape: 'dart', c: 0x2a3038, a: 0x9fb8d0, eye: true }, loot: 'scrap' }),
  T({ id: 'hulk', name: '廃棄艦の亡霊', r: 60, hp: 640, speed: 75, range: 1300, keep: 450, move: 'orbit', boss: true,
    attacks: [{ kind: 'ring', cd: 2.2, dmg: 5, n: 22, speed: 320 }, { kind: 'burst', cd: 1.6, dmg: 6, n: 5, speed: 620 }, { kind: 'mine', cd: 3.5, dmg: 20 }], look: { shape: 'hex', c: 0x2a2a30, a: 0x9fb8d0, spikes: 10, eye: true }, loot: 'scrap' }),
];
export const ENEMY_INDEX = new Map(ENEMY_TYPES.map((t, i) => [t.id, i]));

/** ダンジョンの種類ごとの顔ぶれ。squads = 一緒に置く組み合わせ（いくつかから選ぶ） */
export const ROSTER: Record<DungeonKind, { squads: string[][]; boss: string }> = {
  planet: { boss: 'maw', squads: [['skitter', 'skitter', 'skitter', 'skitter'], ['spitter', 'spitter'], ['carapace', 'skitter', 'skitter'], ['spore', 'spitter'], ['spore', 'spore', 'skitter']] },
  station: { boss: 'overseer', squads: [['sentry', 'sentry', 'sentry'], ['turret', 'turret'], ['warden', 'mender'], ['sentry', 'sentry', 'mender'], ['turret', 'sentry', 'sentry']] },
  military: { boss: 'dread', squads: [['striker', 'striker', 'striker'], ['gunboat', 'striker', 'striker'], ['layer', 'striker'], ['bulwark', 'gunboat'], ['bulwark', 'striker', 'layer']] },
  mining: { boss: 'excavator', squads: [['drill', 'drill', 'drill'], ['hauler', 'drill'], ['cutter', 'cutter'], ['hauler', 'cutter', 'drill'], ['drill', 'drill', 'cutter']] },
  research: { boss: 'prototype', squads: [['phase', 'phase', 'phase'], ['lancer', 'phase'], ['aegis', 'phase', 'phase'], ['aegis', 'lancer', 'lancer'], ['phase', 'lancer']] },
  derelict: { boss: 'hulk', squads: [['rustbot', 'rustbot', 'rustbot'], ['leech', 'leech', 'leech', 'leech', 'leech'], ['wraith', 'rustbot'], ['wraith', 'leech', 'leech', 'leech'], ['rustbot', 'rustbot', 'leech', 'leech']] },
};
/** 宇宙（ハザード）をうろつく敵 */
export const SPACE_ROSTER = ['rustbot', 'sentry', 'striker', 'leech', 'phase', 'skitter'];
/** 装備のレアリティによる強さ（0コモン〜4レジェンダリー） */
export const GEAR = { hp: (r: number) => 1 + r * 0.22, dmg: (r: number) => 1 + r * 0.16, cd: (r: number) => 1 - r * 0.07 };
/** レベルによる強さ */
export const LEVEL = { hp: (l: number) => 1 + (l - 1) * 0.28, dmg: (l: number) => 0.75 + (l - 1) * 0.14 };
