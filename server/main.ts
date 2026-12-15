import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { DT, MAX_PLAYERS, PROTOCOL_VERSION } from '../shared/constants';
import type { ServerMsg } from '../shared/protocol';
import { Refuse, Store } from './db';
import { Persist } from './persist';
import { World, type Conn } from './game';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8080);
const DB_FILE = process.env.DB_FILE ?? 'starforge.db';
const PUBLIC = resolve(process.env.PUBLIC_DIR ?? join(here, 'public'));   // ビルド後は dist/public

// DATABASE_URL があれば PostgreSQL（Neon）に丸ごと保存する方式、なければ DB_FILE の SQLite ファイルに直接保存する方式
const DATABASE_URL = process.env.DATABASE_URL;
let persist: Persist | null = null, store: Store;
if (DATABASE_URL) {
  persist = new Persist(DATABASE_URL);
  await persist.init();
  const snap = await persist.load();
  store = new Store(snap ?? ':memory:');
  console.log(snap ? `PostgreSQL から復元しました（${(snap.length / 1024).toFixed(0)}KB）` : 'PostgreSQL に保存データがないので新しく始めます');
} else store = new Store(DB_FILE);
const world = new World(store);
let savedAt = -1, saving = false;
async function saveSnapshot(force = false) {
  if (!persist || saving) return;
  const n = store.changeCount();
  if (!force && n === savedAt) return;
  saving = true;
  try { await persist.save(store.serialize()); savedAt = n; } catch (e) { console.error('保存に失敗', e); } finally { saving = false; }
}
if (persist) { await saveSnapshot(true); setInterval(() => saveSnapshot(), 20_000); }

// ---------- 画面ファイルの配信（Caddyの後ろで動かす） ----------
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(world.stats())); return; }
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  if (!p || p.endsWith('/')) p += 'index.html';
  const file = join(PUBLIC, p);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  try {
    const s = await stat(file); if (!s.isFile()) throw 0;
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': p.startsWith('assets/') ? 'public, max-age=604800' : 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('not found'); }
});

// ---------- WebSocket ----------
// 画面を GitHub Pages など別の場所に置くときは ALLOWED_ORIGINS に https://ユーザー名.github.io を入れる（カンマ区切り）
const ALLOWED = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048,
  verifyClient: ({ origin, req }: { origin?: string; req: http.IncomingMessage }) => !ALLOWED.length || !origin || ALLOWED.includes(origin) || origin.endsWith('//' + (req.headers.host ?? '')) });
wss.on('connection', (ws: WebSocket) => {
  const conn: Conn = { send: (m: ServerMsg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); }, close: () => ws.close() };
  let player: ReturnType<World['join']> | null = null;
  let budget = 60, alive = true;                       // 1秒あたりのメッセージ上限
  const refill = setInterval(() => { budget = 60; }, 1000);
  ws.on('pong', () => { alive = true; });
  const hb = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 15_000);
  ws.on('message', (raw) => {
    if (--budget < 0) return;
    let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!player) {
      if (m.t !== 'hello') return;
      if (m.v !== PROTOCOL_VERSION) { conn.send({ t: 'err', m: '新しいバージョンがあります。ページを再読み込みしてください。' }); return ws.close(); }
      if (world.players.size >= MAX_PLAYERS) { conn.send({ t: 'err', m: '満員です。しばらくしてから接続してください。' }); return ws.close(); }
      try {
        player = world.join(conn, typeof m.token === 'string' ? m.token.slice(0, 64) : undefined, typeof m.code === 'string' && m.code ? m.code.slice(0, 16) : undefined, m.name, m.color, m.hull);
      } catch (e) { conn.send({ t: 'err', m: e instanceof Refuse ? e.message : '接続できませんでした' }); ws.close(); }
      return;
    }
    if (m.t === 'in') world.input(player, m);
    else if (m.t === 'act') world.act(player, m);
    else if (m.t === 'st') world.station(player, m);
    else if (m.t === 'chat') world.chat(player, m.m);
    else if (m.t === 'ping') conn.send({ t: 'pong', c: Number(m.c) || 0, s: Date.now() });
  });
  ws.on('close', () => { clearInterval(refill); clearInterval(hb); if (player) world.disconnect(player, conn); });
  ws.on('error', () => {});
});

// ---------- ゲームループ（30回/秒、ずれを補正） ----------
let last = performance.now(), acc = 0;
const loop = setInterval(() => {
  const now = performance.now(); acc += Math.min(0.25, (now - last) / 1000); last = now;
  while (acc >= DT) { world.step(); acc -= DT; }
}, 1000 / 60);

server.listen(PORT, () => console.log(`STARFORGE server on :${PORT}  (保存先=${DATABASE_URL ? 'PostgreSQL' : DB_FILE}, public=${PUBLIC})`));
const stop = async () => { clearInterval(loop); wss.close(); server.close(); world.saveAll(); await saveSnapshot(true); await persist?.close(); store.close(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
