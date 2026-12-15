import { rng, DUNGEONS, type Dungeon, type DungeonKind } from './world';
import type { Rect } from './physics';
import { WORLD_SIZE } from './constants';

export type RoomKind = 'space' | 'dungeon' | 'arena';
/** theme = ダンジョンの種類（壁や床の色）、style = 地形の作り */
export interface RoomLayout { kind: RoomKind; key: string; w: number; h: number; walls: Rect[]; entry: { x: number; y: number }; exit?: { x: number; y: number }; title: string; theme?: string; style?: string; }

export const SPACE: RoomLayout = { kind: 'space', key: 'space', w: WORLD_SIZE, h: WORLD_SIZE, walls: [], entry: { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2 }, title: '宇宙' };

export type DungeonStyle = 'pillars' | 'rooms' | 'caves' | 'corridor' | 'ring';
export const STYLE_JA: Record<DungeonStyle, string> = { pillars: '柱の林', rooms: '区画', caves: '洞窟', corridor: '回廊', ring: '環状' };
/** ダンジョンの種類ごとに、ありえる地形の作り（どれになるかはダンジョンごとに決まる） */
const STYLES: Record<DungeonKind, DungeonStyle[]> = {
  planet: ['caves', 'pillars', 'caves'], mining: ['caves', 'corridor'], station: ['rooms', 'ring'],
  military: ['corridor', 'rooms'], research: ['rooms', 'ring'], derelict: ['pillars', 'caves', 'ring'],
};

/** ダンジョンの中の地形。ダンジョンIDから毎回同じものを作る。入口は左端、ボスは右端（環状は中央）。
 *  spots = 敵の小隊を置く場所、chests = 宝箱 */
export function dungeonLayout(d: Dungeon): RoomLayout & { spots: { x: number; y: number }[]; boss: { x: number; y: number }; chests: { x: number; y: number }[] } {
  const r = rng(d.id * 7919 + 13);
  const style = STYLES[d.kind][Math.floor(r() * STYLES[d.kind].length)];
  const W = Math.round((3400 + r() * 1400 + d.level * 80) / 100) * 100, H = Math.round((2200 + r() * 900) / 100) * 100;
  let walls: Rect[] = [];
  let boss = { x: W - 320, y: H / 2 };
  const add = (x: number, y: number, w: number, h: number) => { if (w > 0 && h > 0) walls.push({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }); };
  if (style === 'pillars') {
    const n = 16 + Math.floor(r() * 16);
    for (let t = 0; walls.length < n && t < 3000; t++) {
      const w = 60 + Math.round(r() * 300), h = 60 + Math.round(r() * 300), x = 420 + Math.round(r() * (W - 1100 - w)), y = 100 + Math.round(r() * (H - 200 - h));
      if (walls.some(o => x < o.x + o.w + 140 && x + w + 140 > o.x && y < o.y + o.h + 140 && y + h + 140 > o.y)) continue;
      add(x, y, w, h);
    }
    add(W - 720, 0, 60, H / 2 - 230); add(W - 720, H / 2 + 230, 60, H / 2 - 230);
  } else if (style === 'rooms') {
    // 縦横の壁で区画に分け、壁ごとに扉（すき間）を1〜2か所あける
    const cols = 3 + Math.floor(r() * 3), rows = 2 + Math.floor(r() * 2), cw = (W - 400) / cols, rh = H / rows, T = 50, door = 260;
    for (let c = 1; c < cols; c++) {
      const x = 400 + c * cw - T / 2;
      for (let k = 0; k < rows; k++) { const y0 = k * rh, d0 = y0 + 80 + r() * (rh - 160 - door); add(x, y0, T, d0 - y0); add(x, d0 + door, T, y0 + rh - d0 - door); }
    }
    for (let k = 1; k < rows; k++) {
      const y = k * rh - T / 2;
      for (let c = 0; c < cols; c++) { const x0 = 400 + c * cw, d0 = x0 + 80 + r() * (cw - 160 - door); add(x0, y, d0 - x0, T); add(d0 + door, y, x0 + cw - d0 - door, T); }
    }
    for (let c = 0; c < cols; c++) for (let k = 0; k < rows; k++) if (r() < 0.45) { const s = 80 + r() * 120; add(400 + c * cw + cw / 2 - s / 2, k * rh + rh / 2 - s / 2, s, s); }   // 区画の中の柱
  } else if (style === 'corridor') {
    // 蛇行する回廊: 横に長い壁を交互に左右から伸ばす
    const lanes = 3 + Math.floor(r() * 3), lh = H / lanes, T = 60;
    for (let k = 1; k < lanes; k++) {
      const y = k * lh - T / 2, gap = 420;
      if (k % 2) add(420, y, W - 420 - gap, T); else add(420 + gap, y, W - 420 - gap - 700, T);
    }
    for (let i = 0; i < 6 + lanes * 2; i++) { const s = 60 + r() * 90, x = 700 + r() * (W - 1600), y = r() * H; if (!walls.some(o => x < o.x + o.w + 100 && x + s + 100 > o.x && y < o.y + o.h + 100 && y + s + 100 > o.y)) add(x, y, s, s); }
    boss = { x: W - 360, y: (lanes % 2 ? lh / 2 : H - lh / 2) };
  } else if (style === 'ring') {
    // 中央のボスを囲む輪。4方向のうちいくつかにすき間
    const cx = W * 0.58, cy = H / 2; boss = { x: cx, y: cy };
    for (const [R, T] of [[Math.min(H, W) * 0.42, 60], [Math.min(H, W) * 0.24, 50]] as const) {
      const segs = 28, open = new Set([Math.floor(r() * segs), Math.floor(r() * segs), Math.floor(r() * segs)]);
      for (let i = 0; i < segs; i++) {
        if (open.has(i) || open.has(i - 1)) continue;
        const a = (i / segs) * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        add(x - T / 2, y - T / 2, T, T); add((x + cx + Math.cos(a + Math.PI / segs) * R) / 2 - T / 2, (y + cy + Math.sin(a + Math.PI / segs) * R) / 2 - T / 2, T, T);
      }
    }
    for (let i = 0; i < 10; i++) { const s = 70 + r() * 120, x = 420 + r() * (W * 0.3), y = 80 + r() * (H - 160 - s); add(x, y, s, s); }
  } else {
    // 洞窟: 150px のマスでセル・オートマトン → 横に続くマスを1つの壁にまとめる
    const C = 150, cols = Math.floor(W / C), rows = Math.floor(H / C);
    let g = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => x === 0 || y === 0 || x === cols - 1 || y === rows - 1 ? 1 : r() < 0.44 ? 1 : 0));
    for (let it = 0; it < 4; it++) g = g.map((row, y) => row.map((v, x) => {
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) return 1;
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += g[y + dy][x + dx];
      return n >= 5 ? 1 : 0;
    }));
    // 入口からボスまでの道を掘る（必ず通れるように）
    let x = 1, y = Math.floor(rows / 2); const by = Math.floor(rows / 2);
    while (x < cols - 2) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) { const yy = Math.min(rows - 2, Math.max(1, y + dy)); g[yy][Math.min(cols - 2, x + dx)] = 0; }
      if (r() < 0.6) x++; else y = Math.min(rows - 3, Math.max(2, y + (r() < 0.5 ? -1 : 1) + (x > cols * 0.7 ? Math.sign(by - y) : 0)));
    }
    for (let yy = by - 2; yy <= by + 2; yy++) for (let xx = cols - 5; xx < cols - 1; xx++) g[yy][xx] = 0;      // ボスの部屋
    for (let yy = by - 2; yy <= by + 2; yy++) for (let xx = 1; xx < 4; xx++) g[yy][xx] = 0;                     // 入口
    for (let yy = 1; yy < rows - 1; yy++) {           // 外周は宇宙の端で止まるので、内側だけ壁にする
      let run = -1;
      for (let xx = 1; xx <= cols - 1; xx++) {
        const on = xx < cols - 1 && g[yy][xx] === 1;
        if (on && run < 0) run = xx; else if (!on && run >= 0) { add(run * C, yy * C, (xx - run) * C, C); run = -1; }
      }
    }
    boss = { x: (cols - 3) * C, y: by * C + C / 2 };
  }
  // 入口のまわりとボスのまわりは空ける
  const clear = (cx: number, cy: number, rad: number) => { walls = walls.filter(o => !(cx + rad > o.x && cx - rad < o.x + o.w && cy + rad > o.y && cy - rad < o.y + o.h)); };
  clear(160, H / 2, 260); clear(boss.x, boss.y, 200);
  // 入口から行ける場所を調べる（洞窟の閉じた穴などに敵や宝箱を置かないため）
  const RC = 40, rcols = Math.ceil(W / RC), rrows = Math.ceil(H / RC), reach = new Uint8Array(rcols * rrows);
  const blocked = (cx: number, cy: number) => { const x = cx * RC + RC / 2, y = cy * RC + RC / 2; return x < 22 || y < 22 || x > W - 22 || y > H - 22 || walls.some(o => x > o.x - 24 && x < o.x + o.w + 24 && y > o.y - 24 && y < o.y + o.h + 24); };
  { const st = [[Math.floor(160 / RC), Math.floor(H / 2 / RC)]]; reach[st[0][1] * rcols + st[0][0]] = 1;
    while (st.length) { const [x, y] = st.pop()!; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= rcols || ny >= rrows || reach[ny * rcols + nx] || blocked(nx, ny)) continue; reach[ny * rcols + nx] = 1; st.push([nx, ny]); } } }
  const reachable = (x: number, y: number) => !!reach[Math.floor(y / RC) * rcols + Math.floor(x / RC)];
  const free = (x: number, y: number, pad = 70) => x > pad && y > pad && x < W - pad && y < H - pad && reachable(x, y) && !walls.some(o => x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad);
  const pick = (x0: number, x1: number) => { for (let i = 0; i < 400; i++) { const x = x0 + r() * (x1 - x0), y = 120 + r() * (H - 240); if (free(x, y, 110)) return { x, y }; } return null; };
  const spots: { x: number; y: number }[] = [];
  for (let i = 0, want = 3 + Math.min(9, Math.floor(d.level * 0.9) + Math.floor(r() * 2)); i < 600 && spots.length < want; i++) {
    const p = pick(900, W - 500); if (p && !spots.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 420) && Math.hypot(p.x - boss.x, p.y - boss.y) > 500) spots.push(p);
  }
  const chests: { x: number; y: number }[] = [];
  for (let i = 0; i < 200 && chests.length < 3 + (d.level >> 2); i++) { const p = pick(500, W - 400); if (p) chests.push(p); }
  return { kind: 'dungeon', key: `d${d.id}`, w: W, h: H, walls, entry: { x: 160, y: H / 2 }, exit: { x: 70, y: H / 2 }, title: '', spots, boss, chests, theme: d.kind, style };
}
/** その地形の中で、ある場所の近くの空いている場所（小隊を並べるとき） */
export function freeNear(L: RoomLayout, x: number, y: number, rnd: () => number, rad = 150) {
  for (let i = 0; i < 40; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * rad, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (px > 80 && py > 80 && px < L.w - 80 && py < L.h - 80 && !L.walls.some(o => px > o.x - 50 && px < o.x + o.w + 50 && py > o.y - 50 && py < o.y + o.h + 50)) return { x: px, y: py };
  }
  return { x, y };
}

export const ARENA: RoomLayout = {
  kind: 'arena', key: 'arena', w: 2400, h: 1500, title: 'コロシアム',
  walls: [{ x: 560, y: 300, w: 120, h: 120 }, { x: 1720, y: 300, w: 120, h: 120 }, { x: 560, y: 1080, w: 120, h: 120 }, { x: 1720, y: 1080, w: 120, h: 120 }, { x: 1140, y: 640, w: 120, h: 220 }],
  entry: { x: 200, y: 750 },
};
export const ARENA_SPAWNS = [[{ x: 200, y: 600 }, { x: 200, y: 900 }], [{ x: 2200, y: 600 }, { x: 2200, y: 900 }]];
export const findDungeon = (id: number) => DUNGEONS.find(d => d.id === id);
