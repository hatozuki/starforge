import { rng, DUNGEONS, type Dungeon } from './world';
import type { Rect } from './physics';
import { WORLD_SIZE } from './constants';

export type RoomKind = 'space' | 'dungeon' | 'arena';
export interface RoomLayout { kind: RoomKind; key: string; w: number; h: number; walls: Rect[]; entry: { x: number; y: number }; exit?: { x: number; y: number }; title: string; }

export const SPACE: RoomLayout = { kind: 'space', key: 'space', w: WORLD_SIZE, h: WORLD_SIZE, walls: [], entry: { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2 }, title: '宇宙' };

/** ダンジョンの中の地形。ダンジョンIDから毎回同じものを作る。 */
export function dungeonLayout(d: Dungeon): RoomLayout & { spots: { x: number; y: number }[]; boss: { x: number; y: number }; chests: { x: number; y: number }[] } {
  const r = rng(d.id * 7919 + 13), W = 3600, H = 2400, walls: Rect[] = [];
  // 外周の内側に柱と壁を並べる。入口(左)からボス部屋(右)へ進む形
  let tries = 0;
  while (walls.length < 22 && tries++ < 2000) {
    const w = 80 + Math.round(r() * 260), h = 80 + Math.round(r() * 260);
    const x = 420 + Math.round(r() * (W - 1100 - w)), y = 120 + Math.round(r() * (H - 240 - h));
    if (walls.some(o => x < o.x + o.w + 150 && x + w + 150 > o.x && y < o.y + o.h + 150 && y + h + 150 > o.y)) continue;
    walls.push({ x, y, w, h });
  }
  // ボス部屋の入口を狭める壁
  walls.push({ x: W - 700, y: 0, w: 60, h: H / 2 - 220 }, { x: W - 700, y: H / 2 + 220, w: 60, h: H / 2 - 220 });
  const free = (x: number, y: number) => !walls.some(o => x > o.x - 60 && x < o.x + o.w + 60 && y > o.y - 60 && y < o.y + o.h + 60);
  const pick = (x0: number, x1: number) => { for (let i = 0; i < 200; i++) { const x = x0 + r() * (x1 - x0), y = 150 + r() * (H - 300); if (free(x, y)) return { x, y }; } return { x: (x0 + x1) / 2, y: H / 2 }; };
  const spots = Array.from({ length: 6 + Math.min(12, d.level * 2) }, () => pick(1000, W - 800));
  const chests = Array.from({ length: 3 + (d.level >> 2) }, () => pick(500, W - 800));
  return { kind: 'dungeon', key: `d${d.id}`, w: W, h: H, walls, entry: { x: 160, y: H / 2 }, exit: { x: 70, y: H / 2 }, title: '', spots, boss: { x: W - 300, y: H / 2 }, chests };
}

export const ARENA: RoomLayout = {
  kind: 'arena', key: 'arena', w: 2400, h: 1500, title: 'コロシアム',
  walls: [{ x: 560, y: 300, w: 120, h: 120 }, { x: 1720, y: 300, w: 120, h: 120 }, { x: 560, y: 1080, w: 120, h: 120 }, { x: 1720, y: 1080, w: 120, h: 120 }, { x: 1140, y: 640, w: 120, h: 220 }],
  entry: { x: 200, y: 750 },
};
export const ARENA_SPAWNS = [[{ x: 200, y: 600 }, { x: 200, y: 900 }], [{ x: 2200, y: 600 }, { x: 2200, y: 900 }]];
export const findDungeon = (id: number) => DUNGEONS.find(d => d.id === id);
