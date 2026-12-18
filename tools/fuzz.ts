/**
 * おかしなメッセージを大量に送って、サーバーが止まらないこと・数字が壊れないこと（NaN・マイナス・増殖）を確かめる
 * 実行: npx tsx tools/fuzz.ts [回数]
 */
import { rmSync } from 'node:fs';
import { Store } from '../server/db';
import { World, type Player } from '../server/game';
import { STATIONS, FACILITIES } from '../shared/world';
import { ITEMS, SLOTS } from '../shared/defs';

const file = '/tmp/sf-fuzz.db'; for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true });
const store = new Store(file), w = new World(store);
const conn = () => ({ send() {}, close() {}, busy: () => false });
const ps: Player[] = [0, 1, 2].map(i => w.join(conn(), undefined, undefined, 'テスト' + i, 'red', 'frame'));
const db = (store as any).db;
let seed = 12345; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = <T>(a: readonly T[]) => a[Math.floor(R() * a.length)];
const defs = Object.keys(ITEMS);
const LOCS = ['cargo', 'storage', 'safe', 'ammo', 'equip', 'box', 'box:1', 'market', '', 'x'];
const weird = (): unknown => pick<unknown>([0, 1, -1, 2, 3, 99, 1e9, -1e9, 0.5, -0.5, NaN, Infinity, '1', '', 'a', null, undefined, true, [], {}, [1], { n: 1 }, '__proto__', 'constructor', 'x'.repeat(300)]);
const num = () => pick<unknown>([1, 2, 5, 10, 0, -1, -100, 0.3, 1e9, NaN, '3', null]);
const AK = ['enter', 'exit', 'open', 'protect', 'unprotect', 'equip', 'unequip', 'move', 'drop', 'placeBox', 'openBox', 'packBox', 'openDrop', 'takeAll', 'lootAll', 'use', 'marks', 'skin', 'rename', 'zzz'];
const SK = ['equip', 'unequip', 'craft', 'sell', 'buy', 'list', 'buyl', 'cancel', 'market', 'queue', 'unqueue', 'code', 'move', 'fuel', 'depositAll', 'restock', 'loadSet', 'nameSet', 'saveSet', 'delSet', 'zzz'];
const msg = () => {
  const m: any = {};
  for (const k of ['id', 'def', 'slot', 'from', 'to', 'n', 'price', 'mode', 'name', 'idx']) if (R() < 0.6) m[k] =
    k === 'def' ? (R() < 0.8 ? pick(defs) : weird()) : k === 'slot' ? (R() < 0.8 ? pick(SLOTS) : weird()) : k === 'from' || k === 'to' ? (R() < 0.8 ? pick(LOCS) : weird())
    : k === 'n' || k === 'price' || k === 'id' || k === 'idx' ? (R() < 0.7 ? num() : weird()) : weird();
  return m;
};
const credits = (p: Player) => (db.prepare('SELECT credits FROM accounts WHERE id=?').get(p.acc) as any).credits as number;
const totalItems = () => (db.prepare('SELECT COALESCE(SUM(qty),0) AS n FROM items').get() as any).n as number;
const bad: string[] = [];
const check = (where: string) => {
  for (const p of ps) {
    for (const k of ['x', 'y', 'vx', 'vy', 'hp', 'fuel', 'en'] as const) if (!Number.isFinite((p as any)[k])) bad.push(`${where}: ${k}=${(p as any)[k]}`);
    if (!(credits(p) >= 0) || !Number.isInteger(credits(p))) bad.push(`${where}: credits=${credits(p)}`);
  }
  const neg = db.prepare('SELECT * FROM items WHERE qty<0 OR qty<>CAST(qty AS INTEGER)').all(); if (neg.length) bad.push(`${where}: 変な個数 ${JSON.stringify(neg[0])}`);
};
const N = Number(process.argv[2] ?? 20000);
const st = STATIONS[0];
// たくさん持たせておく（いろいろな操作が通るように）
for (const p of ps) { store.addCredits(p.acc, 5_000_000); for (const d of defs.slice(0, 80)) try { (store as any).tx(() => (store as any).add(p.acc, d, 'storage', 3, 'test')); } catch { /* 入らない物 */ } }
let crashes = 0; const okN: Record<string, number> = {};
for (let i = 0; i < N; i++) {
  const p = pick(ps);
  if (R() < 0.05) { const f = pick(FACILITIES.filter(x => x.station === st.id)); Object.assign(p, { x: f.x + 20, y: f.y, vx: 0, vy: 0 }); }
  const before = totalItems(), cb = ps.map(credits);
  const m = msg(), kind = R(); let tag = '';
  try {
    if (kind < 0.45) { const k = pick(AK); tag = 'act.' + k; w.act(p, { t: 'act', k, ...m } as any); }
    else if (kind < 0.9) { const k = pick(SK); tag = 'st.' + k; w.station(p, { t: 'st', k, ...m } as any); }
    else if (kind < 0.95) w.input(p, { s: R() < 0.5 ? i : weird(), mx: weird(), my: weird(), a: weird(), w: weird(), b: weird(), t2: weird() });
    if (tag) okN[tag] = (okN[tag] ?? 0) + 1;
    if (kind >= 0.95) { w.claim(p, Number(weird())); w.setLag(p, weird()); w.chat(p, weird()); }
  } catch (e: any) { if (e?.constructor?.name !== 'Refuse') { crashes++; if (crashes < 6) console.log('例外', JSON.stringify(m), e?.message?.slice(0, 120)); } }
  if (i % 7 === 0) w.step();
  // 店で買う・作る以外で物とお金が同時に増えたらおかしい（増殖）
  const after = totalItems(), ca = ps.map(credits);
  if (after > before && ca.reduce((a, b) => a + b, 0) > cb.reduce((a, b) => a + b, 0)) bad.push(`#${i} 物とお金が両方増えた ${JSON.stringify(m)}`);
  if (i % 500 === 0) check('#' + i);
}
check('最後');
if (process.argv[3] === 'v') console.log('通った操作', JSON.stringify(okN));
console.log(`${N}回: 想定外の例外 ${crashes} / おかしな状態 ${bad.length}`); for (const b of [...new Set(bad)].slice(0, 15)) console.log(' ', b);
process.exit(bad.length || crashes ? 1 : 0);
