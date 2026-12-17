import { GRID } from '../shared/constants';
// 近くの物を速く探すための格子。毎tick作り直す（30人規模なら十分速い）。
export class Grid<T extends { x: number; y: number }> {
  cells = new Map<number, T[]>();
  key(cx: number, cy: number) { return cx * 100_003 + cy; }
  clear() { this.cells.clear(); }
  add(o: T) { const k = this.key(Math.floor(o.x / GRID), Math.floor(o.y / GRID)); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(o); }
  /** 範囲の格子に入っている物（呼ぶたびに新しい配列。ジェネレーターより速い） */
  near(x: number, y: number, r: number): T[] {
    const x0 = Math.floor((x - r) / GRID), x1 = Math.floor((x + r) / GRID), y0 = Math.floor((y - r) / GRID), y1 = Math.floor((y + r) / GRID), out: T[] = [];
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const a = this.cells.get(this.key(cx, cy)); if (a) for (let i = 0; i < a.length; i++) out.push(a[i]); }
    return out;
  }
}
