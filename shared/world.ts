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

export function safeAt(x: number, y: number): Station | null {
  for (const s of STATIONS) if ((x - s.x) ** 2 + (y - s.y) ** 2 < s.safeR ** 2) return s;
  return null;
}

export function genDungeons(count = 320): Dungeon[] {
  const r = rng(WORLD_SEED), out: Dungeon[] = [];
  let tries = 0;
  while (out.length < count && tries++ < 20_000) {
    const x = 4000 + r() * (WORLD_SIZE - 8000), y = 4000 + r() * (WORLD_SIZE - 8000);
    if (STATIONS.some(s => Math.hypot(s.x - x, s.y - y) < s.safeR + 2500)) continue;
    if (out.some(d => Math.hypot(d.x - x, d.y - y) < 3500)) continue;
    // 拠点から遠いほど高レベル
    const near = Math.min(...STATIONS.map(s => Math.hypot(s.x - x, s.y - y)));
    out.push({ id: out.length + 1, kind: DUNGEON_KINDS[Math.floor(r() * DUNGEON_KINDS.length)], x, y, level: 1 + Math.min(9, Math.floor(near / 9000)) });
  }
  return out;
}
export const DUNGEONS = genDungeons();
export const sectorOf = (x: number, y: number) => `${Math.floor(x / SECTOR)},${Math.floor(y / SECTOR)}`;
