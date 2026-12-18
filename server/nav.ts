/**
 * 敵の道さがし（ダンジョンの壁を回りこむ）。
 * 部屋を 60px のマスに分け、体の大きさごとに「通れないマス」を作っておく。
 * 目標のマスから幅優先で距離を広げた表（流れの表）を作り、敵は距離が小さくなる方のマスへ進む。
 * 表は目標のマスと体の大きさごとに 0.5 秒だけ使い回す（30人・数十体でも軽い）。
 */
import type { Rect } from '../shared/physics';

const C = 60;
const FAR = 0xffff;
export class Nav {
  readonly cols: number; readonly rows: number;
  private grids = new Map<number, Uint8Array>();
  private flows = new Map<string, { d: Uint16Array; at: number }>();
  constructor(private w: number, private h: number, private walls: Rect[]) { this.cols = Math.ceil(w / C); this.rows = Math.ceil(h / C); }
  /** 体の半径を20刻みにまとめる（表の数を増やしすぎない） */
  private padOf(r: number) { return Math.min(100, Math.ceil((r + 14) / 20) * 20); }
  /** 通れないマス（1）。マスの中心が、壁を体の半径ぶん太らせた中にあるか */
  grid(r: number) {
    const pad = this.padOf(r); let g = this.grids.get(pad);
    if (g) return g;
    g = new Uint8Array(this.cols * this.rows);
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const px = x * C + C / 2, py = y * C + C / 2;
      if (px < pad * 0.7 || py < pad * 0.7 || px > this.w - pad * 0.7 || py > this.h - pad * 0.7) { g[y * this.cols + x] = 1; continue; }
      for (const o of this.walls) if (px > o.x - pad && px < o.x + o.w + pad && py > o.y - pad && py < o.y + o.h + pad) { g[y * this.cols + x] = 1; break; }
    }
    this.grids.set(pad, g); return g;
  }
  private cell(x: number, y: number) { return [Math.max(0, Math.min(this.cols - 1, Math.floor(x / C))), Math.max(0, Math.min(this.rows - 1, Math.floor(y / C)))]; }
  /** 目標から各マスまでの歩数の表 */
  private flow(tx: number, ty: number, r: number, now: number) {
    const pad = this.padOf(r), [cx, cy] = this.nearestFree(tx, ty, r), key = `${pad}:${cx},${cy}`;
    const hit = this.flows.get(key); if (hit && now - hit.at < 500) return hit.d;
    const g = this.grid(r), d = new Uint16Array(this.cols * this.rows).fill(FAR), q = new Int32Array(this.cols * this.rows);
    let qh = 0, qt = 0; const s = cy * this.cols + cx; d[s] = 0; q[qt++] = s;
    while (qh < qt) {
      const i = q[qh++], x = i % this.cols, y = (i / this.cols) | 0, nd = d[i] + 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const j = ny * this.cols + nx; if (g[j] || d[j] <= nd) continue;
        if (dx && dy && (g[y * this.cols + nx] || g[ny * this.cols + x])) continue;   // 角はすり抜けない
        d[j] = nd; q[qt++] = j;
      }
    }
    if (this.flows.size > 60) { for (const [k, v] of this.flows) if (now - v.at > 500) this.flows.delete(k); if (this.flows.size > 60) this.flows.clear(); }
    this.flows.set(key, { d, at: now }); return d;
  }
  /** いちばん近い通れるマス */
  nearestFree(x: number, y: number, r: number): [number, number] {
    const g = this.grid(r), [cx, cy] = this.cell(x, y);
    if (!g[cy * this.cols + cx]) return [cx, cy];
    for (let k = 1; k < 12; k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== k) continue;
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
      if (!g[ny * this.cols + nx]) return [nx, ny];
    }
    return [cx, cy];
  }
  /** 体の半径 r で (x0,y0)→(x1,y1) をまっすぐ進めるか */
  clear(x0: number, y0: number, x1: number, y1: number, r: number) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L / 30), pad = r + 6;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      for (const o of this.walls) if (x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad) return false;
    }
    return true;
  }
  /**
   * (x,y) にいる半径 r の敵が (tx,ty) へ行くとき、次に向かう地点。まっすぐ行けるならそのまま
   * 壁の向こうなら、流れの表を数マス先までたどった地点
   */
  steer(x: number, y: number, tx: number, ty: number, r: number, now: number): { x: number; y: number } {
    if (!this.walls.length || this.clear(x, y, tx, ty, r)) return { x: tx, y: ty };
    const d = this.flow(tx, ty, r, now), g = this.grid(r);
    let [cx, cy] = this.cell(x, y);
    if (g[cy * this.cols + cx] || d[cy * this.cols + cx] === FAR) {   // 壁ぎわで自分のマスが「通れない」扱い: 近くの通れるマスへ
      let best = FAR, bx = cx, by = cy;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue; const v = d[ny * this.cols + nx]; if (v < best) { best = v; bx = nx; by = ny; } }
      if (best === FAR) return { x: tx, y: ty };
      return { x: bx * C + C / 2, y: by * C + C / 2 };
    }
    // 距離が小さくなる方へ数マス進んだ地点（まっすぐ行ける一番遠いマス）
    let px = cx, py = cy, out = { x: cx * C + C / 2, y: cy * C + C / 2 };
    for (let step = 0; step < 6; step++) {
      let best = d[py * this.cols + px], bx = px, by = py;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy; if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const v = d[ny * this.cols + nx]; if (v < best) { best = v; bx = nx; by = ny; }
      }
      if (bx === px && by === py) break;
      px = bx; py = by; const wx = px * C + C / 2, wy = py * C + C / 2;
      if (step === 0 || this.clear(x, y, wx, wy, r)) out = { x: wx, y: wy }; else break;
    }
    return out;
  }
  /** (x,y) から半径 rad 以内で、体の半径 r が入れる場所（なければ元の場所） */
  freeAround(x: number, y: number, r: number, rnd: () => number, rad = 300) {
    const g = this.grid(r);
    for (let i = 0; i < 30; i++) {
      const a = rnd() * Math.PI * 2, dd = rnd() * rad, [cx, cy] = this.cell(x + Math.cos(a) * dd, y + Math.sin(a) * dd);
      if (!g[cy * this.cols + cx]) return { x: cx * C + C / 2, y: cy * C + C / 2 };
    }
    return { x, y };
  }
}
