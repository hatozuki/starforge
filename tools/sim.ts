// ダンジョンの難しさを確かめる簡単なシミュレーション: npm run sim（単純な自動操縦で各ダンジョンに入る）
import { rmSync } from 'node:fs';
import { Store } from '../server/db';
import { World } from '../server/game';
import { DUNGEONS } from '../shared/world';
const f = '/tmp/sim.db'; for (const s of ['', '-wal', '-shm']) rmSync(f + s, { force: true });
const store = new Store(f), w = new World(store);
const P = w.join({ send() {}, close() {} } as any, undefined, undefined, 'sim', 'red', 'frame');
let seq = 1;
for (const kind of ['planet', 'station', 'military', 'mining', 'research', 'derelict']) for (const lvl of [1, 3]) {
  const d = [...DUNGEONS].filter(x => x.kind === kind).sort((a, b) => Math.abs(a.level - lvl) - Math.abs(b.level - lvl))[0]; (w as any).rooms.delete(`d${d.id}`);
  const room = (w as any).dungeonRoom(d); (w as any).moveTo(P, room, room.layout.entry.x, room.layout.entry.y);
  Object.assign(P, { hp: P.st.hp, alive: true, inv: 3 }); const total = room.enemies.size; let t = 0;
  while (t < 90 * 30 && P.alive && room.enemies.size) {
    let tg: any = null, best = 1e18; for (const e of room.enemies.values()) { const q = (e.x - P.x) ** 2 + (e.y - P.y) ** 2; if (q < best) { best = q; tg = e; } }
    const a = Math.atan2(tg.y - P.y, tg.x - P.x), dist = Math.sqrt(best), side = Math.sin(t / 40) > 0 ? 1 : -1;
    const fwd = dist > 450 ? 1 : dist < 300 ? -1 : 0;
    const mx = Math.cos(a) * fwd + Math.cos(a + Math.PI / 2) * side * 0.8, my = Math.sin(a) * fwd + Math.sin(a + Math.PI / 2) * side * 0.8;
    w.input(P, { s: seq++, mx, my, a, w: dist < 900 ? 1 : 0, b: 0 }); w.step(); t++;
  }
  console.log(kind, 'Lv' + lvl, `敵${total} 倒した${total - room.enemies.size}`, P.alive ? `生存 HP${Math.round(P.hp)}` : '撃墜', `${(t / 30).toFixed(0)}秒`);
  P.alive = true; P.hp = P.st.hp; (w as any).moveTo(P, w.space, 100000, 100000);
}
