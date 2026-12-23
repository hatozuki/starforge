import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { DT, MAX_PLAYERS, PROTOCOL_VERSION } from '../shared/constants';
import type { ServerMsg } from '../shared/protocol';
import { Refuse, Store, dmEncrypted } from './db';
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
  // データベース（Neon）につながるまでは、仮の受付だけ開いて「いま何で待っているか」を画面に返す。
  // つながらなくても落ちずに、間をあけてつなぎ直し続ける（落ちて再起動をくり返すと、画面では原因がわからない）
  let bootErr = '';
  const boot = http.createServer((_req, res) => {
    res.writeHead(503, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ booting: true, db: bootErr ? 'error' : 'connecting', why: bootErr }));
  });
  boot.on('upgrade', (_req, sock) => sock.destroy());
  await new Promise<void>(r => boot.listen(PORT, r));
  let snap: Buffer | null = null;
  for (let i = 0; ; i++) {
    try {
      persist = new Persist(DATABASE_URL); await persist.init();
      const other = await persist.lock();   // ほかのサーバーが動いている間は始めない（同じデータを2台で書き合わない）
      if (other) { const e = new Error(`ほかのサーバー（${other.split('-')[0]}）がまだ動いています。止まると自動で始まります`); throw e; }
      snap = await persist.load(); break;
    }
    catch (e) {
      const m = String((e as Error)?.message ?? e), code = String((e as { code?: string })?.code ?? '');
      // 画面に出す理由（パスワードやアドレスは出さない。Neon の「使える時間を使い切った」などはそのまま伝える）
      bootErr = /quota|exceed|suspend|limit|disabled|billing|ほかのサーバー/i.test(m) ? m.slice(0, 160) : `データベースに接続できません（${code || 'error'}）`;
      console.error(`データベースに接続できません（${i + 1}回目）`, m);
      await persist?.close().catch(() => {}); persist = null;
      await new Promise(r => setTimeout(r, Math.min(60_000, 5000 * 2 ** Math.min(i, 4))));
    }
  }
  boot.closeAllConnections?.(); await new Promise<void>(r => boot.close(() => r()));
  store = new Store(snap ?? ':memory:');
  console.log(snap ? `PostgreSQL から復元しました（${(snap.length / 1024).toFixed(0)}KB）` : 'PostgreSQL に保存データがないので新しく始めます');
} else store = new Store(DB_FILE);
if (!dmEncrypted()) console.warn('CHAT_KEY が設定されていないため、個人チャットは暗号化せずに保存します');
const world = new World(store);
// データベースへの保存の間隔（秒）。送る量（Render の通信量）を減らすため長めに。サーバーを止める時（更新など）は必ず保存する
const SAVE_SEC = Number(process.env.SAVE_SEC ?? 60);
let savedAt = -1, saving = false, sentBytes = 0, sentSince = Date.now();
async function saveSnapshot(force = false) {
  if (!persist || saving) return;
  const n = store.changeCount();
  if (!force && n === savedAt) { try { const o = await persist.lock(); if (o) console.error(`保存の鍵をほかのサーバー（${o}）に取られています`); } catch { /* 次に試す */ } return; }   // 変わっていなくても鍵は延ばす
  saving = true;
  try {
    sentBytes += await persist.save(store.serialize()); savedAt = n;
    if (Date.now() - sentSince > 3600_000) { console.log(`データベースへの保存: この1時間で ${(sentBytes / 1048576).toFixed(1)}MB 送信`); sentBytes = 0; sentSince = Date.now(); }
  } catch (e) { console.error('保存に失敗', e); } finally { saving = false; }
}
if (persist) { await saveSnapshot(true); setInterval(() => saveSnapshot(), SAVE_SEC * 1000); }

// ---------- 画面ファイルの配信（Caddyの後ろで動かす） ----------
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
// どのページにも付けるセキュリティ用のヘッダー
const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin' };
const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SEC_HEADERS)) res.setHeader(k, v);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  let url: URL; try { url = new URL(req.url ?? '/', 'http://x'); } catch { res.writeHead(400); res.end(); return; }
  if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(world.stats())); return; }
  let p: string; try { p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ''); } catch { res.writeHead(400); res.end(); return; }
  if (!p || p.endsWith('/') || p.endsWith(sep)) p += 'index.html';
  const file = join(PUBLIC, p);
  if (!file.startsWith(PUBLIC + sep) || p.includes('\0')) { res.writeHead(403); res.end(); return; }   // 公開フォルダの外は見せない
  try {
    const s = await stat(file); if (!s.isFile()) throw 0;
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': p.startsWith('assets/') ? 'public, max-age=604800' : 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('not found'); }
});

// ---------- WebSocket ----------
// 画面を GitHub Pages など別の場所に置くときは ALLOWED_ORIGINS に https://ユーザー名.github.io を入れる（カンマ区切り）
// 指定がなければ GitHub Pages の画面と、このサーバー自身の画面だけを許可する（開発中 DEV=1 は制限なし）
const ALLOWED = (process.env.ALLOWED_ORIGINS ?? 'https://hatozuki.github.io').split(',').map(s => s.trim()).filter(Boolean);
const DEV = process.env.DEV === '1';
const MAX_PER_IP = 12;                                   // 携帯の回線は1つのIPを大勢で共有することがあるので少し多め
const perIp = new Map<string, number>();
const badCode = new Map<string, { n: number; t: number }>();   // 引き継ぎコードの総当たり対策
setInterval(() => { const t = Date.now(); for (const [k, v] of badCode) if (t - v.t > 10 * 60_000) badCode.delete(k); }, 60_000).unref();
/**
 * 相手のIP。X-Forwarded-For の先頭は相手が自由に書けるので使わない（書き換えて回数制限をすり抜けられる）
 * - Render: 前にいる Cloudflare が上書きする cf-connecting-ip を使う
 * - 自前のサーバー（Caddy）: Caddy が最後に付け足した値（いちばん右）を使う
 */
const ON_RENDER = !!process.env.RENDER;
const ipOf = (req: http.IncomingMessage) => {
  const h = (k: string) => { const v = req.headers[k]; return (Array.isArray(v) ? v[0] : v ?? '').trim(); };
  if (ON_RENDER) { const c = h('cf-connecting-ip') || h('true-client-ip'); if (c) return c; }
  const xff = h('x-forwarded-for').split(',').map(x => x.trim()).filter(Boolean);
  // Render で Cloudflare のヘッダーが無い時は以前と同じ（先頭）。中継の内部IPで全員がまとめて数えられないように
  const ra = req.socket.remoteAddress ?? '?';
  if (ON_RENDER) return xff[0] || ra;
  // 自前のサーバー: 同じ機械の中継（Caddy）から来た時だけ、中継が付け足した右端を信じる。直接つないできた相手の値は信じない
  return /^(::ffff:)?127\.|^::1$/.test(ra) && xff.length ? xff[xff.length - 1] : ra;
};
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048,
  // 通信量を減らす（モバイル回線向け）。小さいメッセージは圧縮しない。速さ優先の設定
  perMessageDeflate: { threshold: 200, zlibDeflateOptions: { level: 1, memLevel: 7 }, serverMaxWindowBits: 13, clientNoContextTakeover: true, concurrencyLimit: 4 },
  verifyClient: ({ origin, req }: { origin?: string; req: http.IncomingMessage }) => {
    if ((perIp.get(ipOf(req)) ?? 0) >= MAX_PER_IP) return false;
    return DEV || !origin || ALLOWED.includes(origin) || origin === `https://${req.headers.host}` || origin === `http://${req.headers.host}`;
  } });
wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  const ip = ipOf(req); perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  (ws as any)._socket?.setNoDelay?.(true);            // 小さい入力をすぐ送る（まとめて待たない）
  const conn: Conn = { send: (m: ServerMsg) => { if (ws.readyState === ws.OPEN && ws.bufferedAmount < 512 * 1024) { const t = JSON.stringify(m); gameBytes += t.length; ws.send(t); } }, close: () => ws.close(), busy: () => ws.bufferedAmount > 24 * 1024 };
  let player: ReturnType<World['join']> | null = null, token = '', busy = false;
  const sendAcct = (extra: { ok?: boolean; m?: string; k?: string } = {}) => { if (player) conn.send({ t: 'acct', ...store.acctInfo(player.acc), ...extra }); };
  /** ログインID・パスワードの登録・変更・ほかの端末からのログアウト（パスワードの計算は重いので1つずつ） */
  const acct = async (m: any) => {
    if (!player || busy) return; busy = true;
    try {
      if (m.k === 'register') { await store.register(player.acc, m.id, m.pw); sendAcct({ ok: true, k: m.k, m: 'ログインIDとパスワードを登録しました。ほかの端末からもログインできます' }); }
      else if (m.k === 'passwd') {
        const f = badCode.get('chg:' + player.acc), now = Date.now();
        if (f && f.n >= 5 && now - f.t < 15 * 60_000) throw new Refuse('失敗が多すぎます。15分ほど待ってください');
        try { await store.changePw(player.acc, m.old, m.pw); badCode.delete('chg:' + player.acc); }
        catch (e) { badCode.set('chg:' + player.acc, { n: (f && now - f.t < 15 * 60_000 ? f.n : 0) + 1, t: now }); throw e; }
        store.logoutOthers(player.acc, token);   // パスワードを変えたら、ほかの端末は入り直し
        sendAcct({ ok: true, k: m.k, m: 'パスワードを変えました（ほかの端末はログインし直しになります）' });
      }
      else if (m.k === 'changeId') {
        store.changeLoginId(player.acc, m.id); world.fixed(player, 'id');
        sendAcct({ ok: true, k: m.k, m: 'ログインIDを変えました。次からは新しいIDでログインしてください' });
      }
      else if (m.k === 'logoutOthers') { store.logoutOthers(player.acc, token); sendAcct({ ok: true, k: m.k, m: 'ほかの端末をすべてログアウトしました' }); }
      else if (m.k === 'logoutThis') { store.logoutThis(token); sendAcct({ ok: true, k: m.k, m: 'この端末からログアウトしました' }); ws.close(); }
      else sendAcct();
    } catch (e) { sendAcct({ ok: false, k: m.k, m: e instanceof Refuse ? e.message : 'できませんでした' }); if (!(e instanceof Refuse)) console.error('acct', e); }
    finally { busy = false; }
  };
  // 送りすぎ対策（たまった分は少しずつ戻る）。電波が悪くてまとめて届いても捨てないよう、入力は多めに受ける
  let inTok = 120, otherTok = 40, lastT = performance.now(), alive = true;
  // 生きているかの確認ついでに、サーバー側で往復時間を測る（自己申告の遅れが大きすぎないかの上限に使う）
  let pingAt = 0;
  ws.on('pong', () => { alive = true; if (pingAt && player) world.setRtt(player, performance.now() - pingAt); });
  const hb = setInterval(() => { if (!alive) return ws.terminate(); alive = false; pingAt = performance.now(); ws.ping(); }, 10_000);
  ws.on('message', async (raw, isBinary) => {
    if (isBinary) return;
    const now = performance.now(), dt = (now - lastT) / 1000; lastT = now;
    inTok = Math.min(120, inTok + dt * 45); otherTok = Math.min(40, otherTok + dt * 12);
    let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
    // 操作は [0, 通し番号, 左右×100, 上下×100, 向き×1000, 武器, ブースト] の短い形でも受け取る
    if (Array.isArray(m) && m[0] === 0 && (m.length === 7 || m.length === 8 || m.length === 10)) m = { t: 'in', s: m[1], mx: m[2] / 100, my: m[3] / 100, a: m[4] / 1000, w: m[5], b: m[6], t2: m.length >= 8 ? m[7] / 1000 : m[4] / 1000, wx: m[8], wy: m[9] };
    if (!m || typeof m !== 'object') return;
    if (m.t === 'in') { if (--inTok < 0) return; } else if (--otherTok < 0) return;
    if (!m || typeof m !== 'object') return;
    if (!player) {
      if (m.t !== 'hello') return;
      if (m.v !== PROTOCOL_VERSION) { conn.send({ t: 'err', m: '新しいバージョンがあります。ページを再読み込みしてください。' }); return ws.close(); }
      if (world.players.size >= MAX_PLAYERS) { conn.send({ t: 'err', m: '満員です。しばらくしてから接続してください。' }); return ws.close(); }
      // ログインID・パスワードでのログイン（PCとスマホで同じ口座）。失敗が続くと、そのIPとそのIDをしばらく止める
      if (m.login && typeof m.login === 'object') {
        if (busy) return; busy = true;
        const lid = Store.normId(m.login.id).slice(0, 20), now = Date.now();
        const fi = badCode.get('pw:' + ip), fa = badCode.get('id:' + lid), locked = (f?: { n: number; t: number }) => f && f.n >= 10 && now - f.t < 15 * 60_000;
        if (locked(fi) || locked(fa)) { conn.send({ t: 'err', m: 'ログインの失敗が多すぎます。15分ほど待ってからやり直してください。' }); return ws.close(); }
        try {
          const r = await store.loginPw(lid, m.login.pw);
          badCode.delete('id:' + lid);
          const row = store.account(r.id);   // 名前と色は口座のものを使う（新しい端末の仮の名前で上書きしない）
          token = r.token; player = world.join(conn, r.token, undefined, row.name, row.color, m.hull, m.dev);
          sendAcct();
        } catch (e) {
          const bump = (k: string, f?: { n: number; t: number }) => badCode.set(k, { n: (f && now - f.t < 15 * 60_000 ? f.n : 0) + 1, t: now });
          bump('pw:' + ip, fi); bump('id:' + lid, fa);
          conn.send({ t: 'err', m: e instanceof Refuse ? e.message : 'ログインできませんでした' }); ws.close();
        } finally { busy = false; }
        return;
      }
      const code = typeof m.code === 'string' && m.code ? m.code.slice(0, 16) : undefined, bc = badCode.get(ip);
      if (code && bc && bc.n >= 10 && Date.now() - bc.t < 10 * 60_000) { conn.send({ t: 'err', m: '引き継ぎコードの失敗が多すぎます。10分ほど待ってください。' }); return ws.close(); }
      try {
        player = world.join(conn, typeof m.token === 'string' ? m.token.slice(0, 64) : undefined, code, m.name, m.color, m.hull, m.dev);
        token = player.token ?? '';
        // タイトル画面での新規登録: 入ったらすぐ、この口座にIDとパスワードを付ける
        if (m.register && typeof m.register === 'object') {
          busy = true;
          try { await store.register(player.acc, m.register.id, m.register.pw); sendAcct({ ok: true, k: 'register', m: 'ログインIDとパスワードを登録しました。ほかの端末からもログインできます' }); }
          catch (e) { sendAcct({ ok: false, k: 'register', m: e instanceof Refuse ? `登録できませんでした：${e.message}` : '登録できませんでした' }); }
          finally { busy = false; }
        } else sendAcct();
      } catch (e) {
        if (code) badCode.set(ip, { n: (bc && Date.now() - bc.t < 10 * 60_000 ? bc.n : 0) + 1, t: Date.now() });
        conn.send({ t: 'err', m: e instanceof Refuse ? e.message : '接続できませんでした' }); ws.close();
      }
      return;
    }
    // おかしなメッセージが来てもサーバー全体が止まらないように、ここで必ず受け止める
    try {
      if (typeof m.k !== 'undefined' && typeof m.k !== 'string') return;
      if (m.t === 'in') world.input(player, m);
      else if (m.t === 'act') world.act(player, m);
      else if (m.t === 'st') world.station(player, m);
      else if (m.t === 'chat') world.chat(player, m.m);
      else if (m.t === 'dm') world.dm(player, m.to, m.m);
      else if (m.t === 'typ') world.typing(player, m.to, m.on);
      else if (m.t === 'rank') world.sendRank(player);
      else if (m.t === 'acct') void acct(m);
      else if (m.t === 'claim') world.claim(player, Number(m.id));
      else if (m.t === 'ping') { world.setLag(player, m.lag); conn.send({ t: 'pong', c: Number(m.c) || 0, s: Date.now() }); }
    } catch (e) { if (!(e instanceof Refuse)) console.error('message', m.t, m.k, e); }
  });
  ws.on('close', () => {
    clearInterval(hb); if (player) world.disconnect(player, conn);
    const n = (perIp.get(ip) ?? 1) - 1; if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
  });
  ws.on('error', () => {});
});

// 遊んでいる人へ送った量（圧縮前）を1時間ごとに記録する（Render の通信量の目安）
let gameBytes = 0;
setInterval(() => { if (gameBytes) console.log(`ゲームの通信: この1時間で ${(gameBytes / 1048576).toFixed(1)}MB（圧縮前）送信・いま${world.stats().players ?? '?'}人`); gameBytes = 0; }, Number(process.env.NET_LOG_SEC ?? 3600) * 1000);
// ---------- ゲームループ（30回/秒、ずれを補正） ----------
let last = performance.now(), acc = 0;
const loop = setInterval(() => {
  const now = performance.now(); acc += Math.min(0.25, (now - last) / 1000); last = now;
  while (acc >= DT) { world.step(); acc -= DT; }
}, 1000 / 60);

server.listen(PORT, () => console.log(`STARFORGE server on :${PORT}  (保存先=${DATABASE_URL ? 'PostgreSQL' : DB_FILE}, public=${PUBLIC})`));
const stop = async () => { clearInterval(loop); wss.close(); server.close(); world.saveAll(); await saveSnapshot(true); await persist?.unlock(); await persist?.close(); store.close(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
// 想定外のエラーでもゲームを止めずに記録だけ残す（保存は20秒ごとに続く）
process.on('uncaughtException', e => console.error('uncaught', e)); process.on('unhandledRejection', e => console.error('unhandled', e));
