/**
 * サーバーの重さを測る: N機を近くに集めて飛び回り撃ち合わせ、1回の計算時間と1機あたりの送信量を出す
 * 実行: npx tsx tools/bench.ts [機数] [秒]
 */
import { rmSync } from 'node:fs';
import { Store } from '../server/db';
import { World, type Player } from '../server/game';
import { STATIONS } from '../shared/world';
import { DT } from '../shared/constants';

const N = Number(process.argv[2] ?? 30), SEC = Number(process.argv[3] ?? 20);
const f = '/tmp/sf-bench.db'; for (const s of ['', '-wal', '-shm']) rmSync(f + s, { force: true });
const store = new Store(f), w = new World(store);
let bytes = 0, msgs = 0, snapBytes = 0, snaps = 0;
const conn = () => ({ send: (m: any) => { const s = JSON.stringify(m); bytes += s.length; msgs++; if (m.t === 'snap') { snapBytes += s.length; snaps++; } }, close() {}, busy: () => false });
const st = STATIONS[0];
const ps: Player[] = [];
for (let i = 0; i < N; i++) { const p = w.join(conn(), undefined, undefined, 'B' + i, 'red', 'frame'); Object.assign(p, { x: st.x + 5000 + (i % 6) * 250, y: st.y + Math.floor(i / 6) * 250, inv: 0 }); ps.push(p); }
let seed = 7; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const ctl = ps.map(() => ({ mx: 0, my: 0, a: 0, s: 1 }));
for (let k = 0; k < 30; k++) w.step();
bytes = msgs = snapBytes = snaps = 0;
const times: number[] = [];
const ticks = SEC / DT;
for (let t = 0; t < ticks; t++) {
  ps.forEach((p, i) => {
    const c = ctl[i]; if (R() < 0.03) { c.mx = R() * 2 - 1; c.my = R() * 2 - 1; } c.a += (R() - 0.5) * 0.3;
    if (!p.alive) return;
    w.input(p, { s: c.s++, mx: c.mx, my: c.my, a: c.a, w: R() < 0.4 ? 1 : 0, b: 0 });
    // まとまりから離れすぎない
    const dx = p.x - (st.x + 5600), dy = p.y - (st.y + 600); if (Math.hypot(dx, dy) > 1500) { c.mx = -Math.sign(dx); c.my = -Math.sign(dy); }
  });
  const t0 = performance.now(); w.step(); times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const avg = times.reduce((a, b) => a + b, 0) / times.length;
console.log(`${N}機 ${SEC}秒: 1回の計算 平均 ${avg.toFixed(2)}ms / 95% ${times[Math.floor(times.length * 0.95)].toFixed(2)}ms / 最大 ${times[times.length - 1].toFixed(2)}ms（30回/秒の枠は33ms）`);
console.log(`送信: 1機あたり ${(bytes / SEC / N / 1024).toFixed(2)}KB/秒（圧縮前）, 位置情報 1回 平均 ${(snapBytes / Math.max(1, snaps)).toFixed(0)}バイト, ${(snaps / SEC / N).toFixed(1)}回/秒`);
