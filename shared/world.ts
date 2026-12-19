import { SECTOR, WORLD_SIZE } from './constants';
// 宇宙の固定配置（拠点・ダンジョン）は seed から毎回同じものを作る。通信で送らずに済む。

export interface Station { id: number; name: string; x: number; y: number; safeR: number; }
export interface Dungeon { id: number; kind: DungeonKind; x: number; y: number; level: number; }
export type DungeonKind = 'planet' | 'station' | 'military' | 'mining' | 'research' | 'derelict';
export const DUNGEON_KINDS: DungeonKind[] = ['planet', 'station', 'military', 'mining', 'research', 'derelict'];
export const DUNGEON_LABEL: Record<DungeonKind, string> = {
  planet: '惑星', station: '宇宙ステーション', military: '軍事施設', mining: '採掘施設', research: '研究施設', derelict: '廃棄施設',
};

export function rng(seed: number) {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const WORLD_SEED = 20261215;
const C = WORLD_SIZE / 2;
export const STATIONS: Station[] = [
  { id: 1, name: '中央拠点 ヘリオス', x: C, y: C, safeR: 3000 },
  { id: 2, name: '北辺拠点 ボレアス', x: C, y: 30_000, safeR: 2500 },
  { id: 3, name: '東辺拠点 エオス', x: 170_000, y: C, safeR: 2500 },
  { id: 4, name: '南辺拠点 ノトス', x: C, y: 170_000, safeR: 2500 },
  { id: 5, name: '西辺拠点 ゼフィロス', x: 30_000, y: C, safeR: 2500 },
];

/** 透明化していても見える、拠点の中心からの距離（施設の輪まで）と、そこから見えなくなるまでの距離（その間はだんだん薄くなる） */
export const CLOAK_SHOW = 1550, CLOAK_HIDE = 1850;
/** 透明化中の機体がどれだけ見えるか（1=見える 0=見えない）。拠点の中心の近くでは見える */
export function cloakVis(x: number, y: number) {
  let d = Infinity; for (const s of STATIONS) d = Math.min(d, Math.hypot(x - s.x, y - s.y));
  return d <= CLOAK_SHOW ? 1 : d >= CLOAK_HIDE ? 0 : 1 - (d - CLOAK_SHOW) / (CLOAK_HIDE - CLOAK_SHOW);
}
export function safeAt(x: number, y: number): Station | null {
  for (const s of STATIONS) if ((x - s.x) ** 2 + (y - s.y) ** 2 < s.safeR ** 2) return s;
  return null;
}

/** ダンジョンのレベルが1上がる、いちばん近い拠点からの距離 */
export const DUNGEON_LV_STEP = 9000, DUNGEON_LV_MAX = 10;
/** その場所のダンジョンのレベル（いちばん近い拠点から遠いほど高い） */
export function dungeonLvAt(x: number, y: number) {
  const near = Math.min(...STATIONS.map(s => Math.hypot(s.x - x, s.y - y)));
  return 1 + Math.min(DUNGEON_LV_MAX - 1, Math.floor(near / DUNGEON_LV_STEP));
}
export function genDungeons(count = 320): Dungeon[] {
  const r = rng(WORLD_SEED), out: Dungeon[] = [];
  let tries = 0;
  while (out.length < count && tries++ < 20_000) {
    const x = 4000 + r() * (WORLD_SIZE - 8000), y = 4000 + r() * (WORLD_SIZE - 8000);
    if (STATIONS.some(s => Math.hypot(s.x - x, s.y - y) < s.safeR + 2500)) continue;
    if (out.some(d => Math.hypot(d.x - x, d.y - y) < 3500)) continue;
    // 拠点から遠いほど高レベル
    out.push({ id: out.length + 1, kind: DUNGEON_KINDS[Math.floor(r() * DUNGEON_KINDS.length)], x, y, level: dungeonLvAt(x, y) });
  }
  return out;
}
export const DUNGEONS = genDungeons();
export const sectorOf = (x: number, y: number) => `${Math.floor(x / SECTOR)},${Math.floor(y / SECTOR)}`;

// ======================= 拠点の施設（セーフティエリアの中で場所が分かれている） =======================
export type FacKind = 'dock' | 'storage' | 'outfit' | 'fab' | 'trade' | 'arena';
export const FAC_LABEL: Record<FacKind, string> = {
  dock: 'ドック', storage: '物資保管倉庫', outfit: 'アウトフィッター', fab: 'ファブリケーター', trade: 'トレーディングポスト', arena: 'コロシアム',
};
export const FAC_DESC: Record<FacKind, string> = {
  dock: '修理・給油。ここが復活地点になる', storage: '少量のアイテムや素材を安全に保管', outfit: '機体のカスタマイズ・チップ変更',
  fab: '素材を加工して素材・部品を作る', trade: '日替わりショップとプレイヤー同士の取引', arena: '1v1・2v2 の対人戦',
};
export const FAC_COLOR: Record<FacKind, number> = { dock: 0x5be37d, storage: 0xffb547, outfit: 0x7fd4ff, fab: 0xc77dff, trade: 0xffd36a, arena: 0xff6b6b };
export interface Facility { kind: FacKind; station: number; x: number; y: number; r: number; }
export const FAC_R = 260;
/** 中心がドック、ほかの5つは半径1250の輪の上に72°ずつ */
export const FACILITIES: Facility[] = STATIONS.flatMap(s => {
  const ring: FacKind[] = ['storage', 'outfit', 'fab', 'trade', 'arena'];
  return [{ kind: 'dock' as FacKind, station: s.id, x: s.x, y: s.y, r: 320 },
    ...ring.map((k, i) => { const a = -Math.PI / 2 + i * (Math.PI * 2 / 5); return { kind: k, station: s.id, x: s.x + Math.cos(a) * 1250, y: s.y + Math.sin(a) * 1250, r: FAC_R }; })];
});
export function facilityAt(x: number, y: number): Facility | null {
  for (const f of FACILITIES) if ((x - f.x) ** 2 + (y - f.y) ** 2 < f.r ** 2) return f;
  return null;
}

// ======================= ハザードの残骸と遮蔽物（座標から毎回同じものを作る。通信しない） =======================
/** kind 0 = 小惑星（船も弾も止める）、1 = 宇宙施設の残骸（弾を止める。船は通れる）、2 = 小さな破片（飾り。当たらない） */
export interface Prop { x: number; y: number; r: number; kind: 0 | 1 | 2; v: number; rot: number; }
export const PCELL = 1200;
export const WRECK_VARIANTS = 4;
const propCache = new Map<number, Prop[]>();
export function propsInCell(cx: number, cy: number): Prop[] {
  const key = cx * 100003 + cy;
  const hit = propCache.get(key); if (hit) return hit;
  const out: Prop[] = [];
  if (cx >= 0 && cy >= 0 && cx * PCELL < WORLD_SIZE && cy * PCELL < WORLD_SIZE) {
    const field = 0.35 + rng(WORLD_SEED ^ ((cx >> 3) * 7349 + (cy >> 3) * 92821))() * 1.4;   // 濃い場所と薄い場所がある
    const r = rng(WORLD_SEED + cx * 73856093 + cy * 19349663);
    const n = 2 + Math.floor(r() * 7 * field);
    for (let i = 0; i < 6 + Math.floor(r() * 8); i++) {                                     // 飛んでいる感じが分かるように小さな破片をたくさん
      const x = (cx + r()) * PCELL, y = (cy + r()) * PCELL;
      if (!STATIONS.some(s => (x - s.x) ** 2 + (y - s.y) ** 2 < (s.safeR + 300) ** 2)) out.push({ x, y, r: 8 + r() * 14, kind: 2, v: Math.floor(r() * WRECK_VARIANTS), rot: r() * 7 });
    }
    for (let i = 0; i < n; i++) {
      const kind = (r() < 0.42 ? 0 : 1) as 0 | 1;
      const p: Prop = { x: (cx + 0.1 + r() * 0.8) * PCELL, y: (cy + 0.1 + r() * 0.8) * PCELL, r: kind === 0 ? 50 + r() * 80 : 34 + r() * 26, kind, v: Math.floor(r() * WRECK_VARIANTS), rot: r() * Math.PI * 2 };
      if (STATIONS.some(s => (p.x - s.x) ** 2 + (p.y - s.y) ** 2 < (s.safeR + 500) ** 2)) continue;
      if (DUNGEONS.some(d => Math.abs(d.x - p.x) < 700 && Math.abs(d.y - p.y) < 700)) continue;
      if (out.some(o => o.kind !== 2 && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < (o.r + p.r + 60) ** 2)) continue;
      out.push(p);
    }
  }
  if (propCache.size > 40_000) propCache.clear();
  propCache.set(key, out);
  return out;
}
/** (x,y) から rad の範囲にかかるセルの小物 */
export function propsNear(x: number, y: number, rad: number): Prop[] {
  const out: Prop[] = [];
  for (let cx = Math.floor((x - rad) / PCELL); cx <= Math.floor((x + rad) / PCELL); cx++)
    for (let cy = Math.floor((y - rad) / PCELL); cy <= Math.floor((y + rad) / PCELL); cy++) for (const p of propsInCell(cx, cy)) out.push(p);
  return out;
}
export const propHit = (x: number, y: number, pad = 0) => { for (const p of propsNear(x, y, 140)) if (p.kind !== 2 && (x - p.x) ** 2 + (y - p.y) ** 2 < (p.r * 0.85 + pad) ** 2) return p; return null; };
