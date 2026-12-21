import { NG_MSG, isNg } from '../shared/ngwords';
import { SHINY_RATE, levelOf } from '../shared/progress';
import { MAX_STAMPS, PIN_COLORS, STAMPS, WORLD_SIZE, type Marks } from '../shared/constants';
import Database from 'better-sqlite3';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
/**
 * 個人チャットの本文の暗号化（保存する時だけ。AES-256-GCM）
 * 鍵はサーバーの環境変数 CHAT_KEY（Render の画面で設定。どんな文字列でもよい）。保存データ（Neon のバックアップ）が漏れても本文は読めない。
 * 鍵が無い時は今まで通りそのまま保存する。鍵を変える・なくすと、それまでの個人チャットは読めなくなる
 */
let keySrc: string | undefined, keyBuf: Buffer | null = null;
const dmKey = () => { const k = process.env.CHAT_KEY || undefined; if (k !== keySrc) { keySrc = k; keyBuf = k ? createHash('sha256').update('starforge-dm:' + k).digest() : null; } return keyBuf; };
export const dmEncrypted = () => !!dmKey();
function sealDm(m: string) {
  const DM_KEY = dmKey(); if (!DM_KEY) return m;
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', DM_KEY, iv), ct = Buffer.concat([c.update(m, 'utf8'), c.final()]);
  return 'e1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
function openDm(s: string) {
  if (!s.startsWith('e1:')) return s;   // 暗号化する前に保存した物
  const DM_KEY = dmKey(); if (!DM_KEY) return '（暗号化された個人チャットです。サーバーの鍵がないため読めません）';
  try { const b = Buffer.from(s.slice(3), 'base64'), d = createDecipheriv('aes-256-gcm', DM_KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
  catch { return '（この個人チャットは読めません。サーバーの鍵が変わった可能性があります）'; }
}
import { promisify } from 'node:util';
const scryptA = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opt: object) => Promise<Buffer>;
/** パスワードの保存方式（scrypt。総当たりに時間がかかるように重くする） */
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
import { sellPrice, DEFAULT_EQUIP, ITEMS, RENAMED, item, rollKey, shopPrice, SLOTS, START_CREDITS, fitsSlot, type Cargo, type Equip, type Slot } from '../shared/defs';

/** 失敗したときに画面へ出す理由つきの例外 */
export class Refuse extends Error {}

// DBを触るコードはこのファイルだけに置く（あとでPostgreSQLへ移るときの差し替え口）。
// アイテムの出入りは必ずトランザクションの中で「数を確かめてから」動かす。
/** チャットを残す時間 */
export const CHAT_KEEP_MS = 24 * 3600_000;
/** 個人チャットを残す長さ（7日） */
const DM_KEEP_MS = 7 * 24 * 3600_000;
export class Store {
  db: Database.Database;
  /** file = DBファイルの場所。Buffer を渡すと、保存してあった中身からメモリ上に復元する */
  constructor(file: string | Buffer) {
    this.db = new Database(file as any);
    if (typeof file === 'string' && file !== ':memory:') this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts(
        id INTEGER PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        color TEXT NOT NULL, hull TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT ${START_CREDITS},
        home INTEGER NOT NULL DEFAULT 1, pos_x REAL, pos_y REAL, hp REAL, fuel REAL,
        wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
        transfer_hash TEXT, transfer_exp INTEGER,
        created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS items(
        id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
        def TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), loc TEXT NOT NULL,
        UNIQUE(account_id, def, loc));
      CREATE TABLE IF NOT EXISTS market(
        id INTEGER PRIMARY KEY, seller INTEGER NOT NULL REFERENCES accounts(id),
        def TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty > 0), price INTEGER NOT NULL CHECK(price > 0), created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS item_log(
        id INTEGER PRIMARY KEY, account_id INTEGER, def TEXT, qty INTEGER,
        from_loc TEXT, to_loc TEXT, reason TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS dungeons(id INTEGER PRIMARY KEY, respawn_at INTEGER NOT NULL);
    `);
    // v1.1: 発見したダンジョンの記録
    this.db.exec(`CREATE TABLE IF NOT EXISTS discoveries(account_id INTEGER NOT NULL, dungeon_id INTEGER NOT NULL, found_at INTEGER NOT NULL,
      entered INTEGER NOT NULL DEFAULT 0, cleared INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account_id, dungeon_id))`);
    // v1.1: 燃料の積み込み量、装備は枠ごとの置き場所（equip:primary など）へ
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN fuel_load REAL NOT NULL DEFAULT 100'); } catch { /* 追加済み */ }
    // v1.4: ハザードに置く保管箱（中身は items の loc='box:<id>'）
    this.db.exec(`CREATE TABLE IF NOT EXISTS boxes(id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, x REAL NOT NULL, y REAL NOT NULL,
      v INTEGER NOT NULL, rot REAL NOT NULL, exposed_at INTEGER, created_at INTEGER NOT NULL)`);
    // v1.5: 拡張チップを6種類に分けた（古い名前を新しい名前へ）。機体のセットの保存
    for (const [o, n] of Object.entries(RENAMED)) {
      for (const r of this.db.prepare('SELECT id, account_id, qty, loc FROM items WHERE def=?').all(o) as any[]) {
        this.db.prepare(`INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,?,?) ON CONFLICT(account_id,def,loc) DO UPDATE SET qty=qty+excluded.qty`).run(r.account_id, n, r.qty, r.loc);
        this.db.prepare('DELETE FROM items WHERE id=?').run(r.id);
      }
      this.db.prepare('UPDATE market SET def=? WHERE def=?').run(n, o);
    }
    // 機体のセット: 部品そのものをセットごとにしまっておき、乗り換えるときに今の部品と入れ替える（中身は items の loc='set:<番号>'）
    this.db.exec(`DROP TABLE IF EXISTS loadouts`);
    // v1.11: 週間ランキング・報酬・位置の記録
    this.db.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rank_stats(week TEXT NOT NULL, account_id INTEGER NOT NULL, rating REAL NOT NULL DEFAULT 1000, kills INTEGER NOT NULL DEFAULT 0,
        deaths INTEGER NOT NULL DEFAULT 0, dmg REAL NOT NULL DEFAULT 0, PRIMARY KEY(week, account_id));
      CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, week TEXT NOT NULL, rank INTEGER NOT NULL, credits INTEGER NOT NULL,
        items TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chat_log(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, account_id INTEGER NOT NULL, name TEXT NOT NULL, lv INTEGER NOT NULL, m TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pos_log(account_id INTEGER NOT NULL, at INTEGER NOT NULL, x REAL NOT NULL, y REAL NOT NULL, place TEXT NOT NULL, PRIMARY KEY(account_id, at));`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS ship_sets(account_id INTEGER NOT NULL, idx INTEGER NOT NULL, name TEXT NOT NULL, equip TEXT NOT NULL, PRIMARY KEY(account_id, idx))`);
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN active_set INTEGER NOT NULL DEFAULT 0'); } catch { /* 追加済み */ }
    // v1.12: ログインID・パスワードと、端末ごとのログイン（PCとスマホで同じ口座を同時に使える）
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN login_id TEXT'); } catch { /* 追加済み */ }
    this.db.exec('CREATE TABLE IF NOT EXISTS dm_log(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, from_acc INTEGER NOT NULL, to_acc INTEGER NOT NULL, from_name TEXT NOT NULL, to_name TEXT NOT NULL, m TEXT NOT NULL, dev TEXT NOT NULL DEFAULT \'\'); CREATE INDEX IF NOT EXISTS dm_from ON dm_log(from_acc, at); CREATE INDEX IF NOT EXISTS dm_to ON dm_log(to_acc, at);');
    try { this.db.exec("ALTER TABLE chat_log ADD COLUMN dev TEXT NOT NULL DEFAULT ''"); } catch { /* 追加済み・表がまだない */ }
    try { this.db.exec("ALTER TABLE accounts ADD COLUMN marks TEXT NOT NULL DEFAULT ''"); } catch { /* 追加済み */ }
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN pw_hash TEXT'); } catch { /* 追加済み */ }
    // レベル・スキン・実績
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN xp INTEGER NOT NULL DEFAULT 0'); } catch { /* 追加済み */ }
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN skin INTEGER NOT NULL DEFAULT -1'); } catch { /* 追加済み */ }
    try { this.db.exec('ALTER TABLE skins ADD COLUMN shiny INTEGER NOT NULL DEFAULT 0'); } catch { /* 追加済み・まだ表がない */ }
    try { this.db.exec('ALTER TABLE skins ADD COLUMN serial INTEGER NOT NULL DEFAULT 0'); } catch { /* 追加済み・まだ表がない */ }
    this.db.exec(`CREATE TABLE IF NOT EXISTS skins(account_id INTEGER NOT NULL, skin INTEGER NOT NULL, got_at INTEGER NOT NULL, shiny INTEGER NOT NULL DEFAULT 0, serial INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account_id, skin));
      CREATE TABLE IF NOT EXISTS stats(account_id INTEGER NOT NULL, k TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account_id, k));
      CREATE TABLE IF NOT EXISTS achieved(account_id INTEGER NOT NULL, ach TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(account_id, ach));
      CREATE TABLE IF NOT EXISTS pets(account_id INTEGER NOT NULL, pet INTEGER NOT NULL, got_at INTEGER NOT NULL, PRIMARY KEY(account_id, pet));`);
    try { this.db.exec('ALTER TABLE pets ADD COLUMN nick TEXT'); } catch { /* 追加済み */ }
    try { this.db.exec('ALTER TABLE pets ADD COLUMN deco TEXT'); } catch { /* 追加済み */ }
    try { this.db.exec('ALTER TABLE pets ADD COLUMN aff REAL NOT NULL DEFAULT 0'); } catch { /* 追加済み */ }
    // 協力関係（1対1）。片方ずつ1行（a=自分 b=相手）。until を過ぎたら終わり。ログアウト・再起動しても続く
    this.db.exec('CREATE TABLE IF NOT EXISTS coop(a INTEGER PRIMARY KEY, b INTEGER NOT NULL, until INTEGER NOT NULL)');
    // 協力グループ（最大4人）。acc=メンバー gid=グループ until=終わる時刻。前の1対1（coop）の行はグループに移す
    this.db.exec('CREATE TABLE IF NOT EXISTS coopg(acc INTEGER PRIMARY KEY, gid INTEGER NOT NULL, until INTEGER NOT NULL)');
    { const old = this.db.prepare('SELECT a, b, until FROM coop').all() as { a: number; b: number; until: number }[];
      if (old.length) { const q = this.db.prepare('INSERT OR REPLACE INTO coopg(acc, gid, until) VALUES(?,?,?)'); for (const r of old) q.run(r.a, Math.min(r.a, r.b), r.until); this.db.exec('DELETE FROM coop'); } }
    this.db.exec('CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, at INTEGER NOT NULL, m TEXT NOT NULL)');
    this.db.exec('CREATE TABLE IF NOT EXISTS pemotes(account_id INTEGER NOT NULL, emote INTEGER NOT NULL, got_at INTEGER NOT NULL, PRIMARY KEY(account_id, emote))');
    this.db.exec('CREATE TABLE IF NOT EXISTS accs(account_id INTEGER NOT NULL, acc INTEGER NOT NULL, got_at INTEGER NOT NULL, PRIMARY KEY(account_id, acc))');
    try { this.db.exec('ALTER TABLE accounts ADD COLUMN pet INTEGER NOT NULL DEFAULT -1'); } catch { /* 追加済み */ }
    this.db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS accounts_login ON accounts(login_id) WHERE login_id IS NOT NULL;
      CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_acc ON sessions(account_id);`);
    this.db.prepare('DELETE FROM sessions WHERE last_seen<?').run(Date.now() - 180 * 86400_000);   // 半年使っていない端末のログインは消す
    // v1.3: 機体は全員共通、11枠へ。古い枠（primary・secondary・utility・chip…）の部品を新しい枠へ移す。入らなければ倉庫へ
    const old = this.db.prepare("SELECT id, account_id, def, loc FROM items WHERE loc LIKE 'equip%' ORDER BY id").all() as any[];
    const taken = new Set<string>();
    for (const r of old) { const s = String(r.loc).slice(6); if ((SLOTS as string[]).includes(s) && fitsSlot(r.def, s as Slot)) taken.add(r.account_id + ':' + s); }
    for (const r of old) {
      const s = String(r.loc).slice(6); if ((SLOTS as string[]).includes(s) && fitsSlot(r.def, s as Slot)) continue;
      const k = ITEMS[r.def.split('~')[0]]?.stats?.kind;
      const want: Slot[] = k === 'bullet' ? ['atkC', 'atkL', 'atkR'] : k === 'missile' || k === 'mine' ? ['atkL', 'atkR', 'atkC'] : k === 'emp' ? ['atkR', 'atkL', 'atkC']
        : SLOTS.filter(x => fitsSlot(r.def, x));
      const to = want.find(x => fitsSlot(r.def, x) && !taken.has(r.account_id + ':' + x));
      if (to) { taken.add(r.account_id + ':' + to); this.db.prepare('UPDATE items SET loc=? WHERE id=?').run('equip:' + to, r.id); }
      else this.db.prepare("UPDATE items SET loc='storage' WHERE id=?").run(r.id);
    }
    // 部品でない物が装備の枠に入っていたら倉庫へ。レアリティつきの部品（"barrier~3~xx" など）は元の部品で判定する
    // （以前は名前がそのまま一致しない部品を全部倉庫へ戻していたため、更新のたびに装備が外れていた）
    for (const r of this.db.prepare("SELECT id, def FROM items WHERE loc LIKE 'equip%'").all() as { id: number; def: string }[])
      if (!ITEMS[r.def.split('~')[0]]?.part) this.db.prepare("UPDATE items SET loc='storage' WHERE id=?").run(r.id);
  }
  static hash(s: string) { return createHash('sha256').update(s).digest('hex'); }
  tx<T>(fn: () => T): T { return this.db.transaction(fn)(); }

  // ---------- アカウント ----------
  /** トークンでログイン。引き継ぎコードがあればその口座へ。どちらも無ければゲストを作る。 */
  login(token: string | undefined, code: string | undefined, name: string, color: string, hull: string) {
    const now = Date.now();
    if (code) {
      const row = this.db.prepare('SELECT id FROM accounts WHERE transfer_hash=? AND transfer_exp>?').get(Store.hash(code.toUpperCase()), now) as any;
      if (!row) throw new Refuse('引き継ぎコードが違うか、期限が切れています');
      // コードは1回限り。ほかの端末のログインはそのまま（両方の端末で遊べる）
      this.db.prepare('UPDATE accounts SET transfer_hash=NULL, transfer_exp=NULL, last_seen=? WHERE id=?').run(now, row.id);
      return { id: row.id as number, token: this.newSession(row.id), fresh: false };
    }
    if (token) {
      const th = Store.hash(token);
      const s = this.db.prepare('SELECT account_id AS id FROM sessions WHERE token_hash=?').get(th) as any;
      const row = s ?? this.db.prepare('SELECT id FROM accounts WHERE token_hash=?').get(th) as any;   // 古い形式の鍵もそのまま使える
      if (row) {
        if (!s) this.db.prepare('INSERT OR IGNORE INTO sessions(token_hash,account_id,created_at,last_seen) VALUES(?,?,?,?)').run(th, row.id, now, now);
        else this.db.prepare('UPDATE sessions SET last_seen=? WHERE token_hash=?').run(now, th);
        this.db.prepare('UPDATE accounts SET name=?, color=?, last_seen=? WHERE id=?').run(name, color, now, row.id);
        return { id: row.id as number, token, fresh: false };
      }
    }
    const fresh = randomBytes(24).toString('base64url');
    const id = this.tx(() => {
      const info = this.db.prepare('INSERT INTO accounts(token_hash,name,color,hull,created_at,last_seen) VALUES(?,?,?,?,?,?)')
        .run(Store.hash(fresh), name, color, hull, now, now);
      const acc = Number(info.lastInsertRowid);
      for (const [slot, def] of Object.entries(DEFAULT_EQUIP)) this.add(acc, def!, 'equip:' + slot, 1, 'start');
      this.add(acc, 'ammo_missile', 'storage', 10, 'start');
      this.db.prepare('INSERT INTO sessions(token_hash,account_id,created_at,last_seen) VALUES(?,?,?,?)').run(Store.hash(fresh), acc, now, now);
      return acc;
    });
    return { id, token: fresh, fresh: true };
  }
  /* ---------- ログインID・パスワード ---------- */
  private newSession(acc: number) {
    const t = randomBytes(24).toString('base64url'), now = Date.now();
    this.db.prepare('INSERT INTO sessions(token_hash,account_id,created_at,last_seen) VALUES(?,?,?,?)').run(Store.hash(t), acc, now, now);
    return t;
  }
  static normId(id: unknown) { return String(id ?? '').trim().toLowerCase(); }
  /** IDの形（4〜20文字の英数字・_・-）とパスワードの強さを確かめる */
  static checkId(id: string) {
    if (!/^[a-z0-9_-]{4,20}$/.test(id)) throw new Refuse('ログインIDは4〜20文字の英数字（_ と - も使えます）にしてください');
    if (isNg(id)) throw new Refuse(NG_MSG);
  }
  static checkCred(id: string, pw: string) {
    Store.checkId(id);
    if (typeof pw !== 'string' || pw.length < 8 || pw.length > 64) throw new Refuse('パスワードは8〜64文字にしてください');
    if (pw.toLowerCase().includes(id)) throw new Refuse('パスワードにログインIDを含めないでください');
    if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) throw new Refuse('パスワードは英字と数字を両方まぜてください');
    if (/^(password|qwerty|abcd|1234|1111|aaaa|starforge|letmein)/i.test(pw) || /(.)\1{5,}/.test(pw)) throw new Refuse('推測されやすいパスワードです。別のものにしてください');
  }
  private static async hashPw(pw: string) {
    const salt = randomBytes(16), h = await scryptA(pw.normalize('NFKC'), salt, 32, SCRYPT);
    return `s1$${salt.toString('base64')}$${h.toString('base64')}`;
  }
  private static async verifyPw(pw: string, stored: string) {
    const [v, s, h] = stored.split('$'); if (v !== 's1' || !s || !h) return false;
    const want = Buffer.from(h, 'base64'), got = await scryptA(pw.normalize('NFKC'), Buffer.from(s, 'base64'), want.length, SCRYPT);
    return got.length === want.length && timingSafeEqual(got, want);    // 比べる時間で中身が分からないように
  }
  acctInfo(acc: number) {
    const r = this.db.prepare('SELECT login_id FROM accounts WHERE id=?').get(acc) as any;
    const n = (this.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE account_id=?').get(acc) as any).n as number;
    return { loginId: (r?.login_id as string | null) ?? null, sessions: n };
  }
  /** いまの口座にログインIDとパスワードを付ける */
  async register(acc: number, rawId: unknown, pw: unknown) {
    const id = Store.normId(rawId); Store.checkCred(id, String(pw ?? ''));
    if (this.acctInfo(acc).loginId) throw new Refuse('この口座にはもうログインIDがあります');
    const h = await Store.hashPw(String(pw));
    const taken = this.db.prepare('SELECT id FROM accounts WHERE login_id=?').get(id); if (taken) throw new Refuse('そのログインIDは使われています');
    this.db.prepare('UPDATE accounts SET login_id=?, pw_hash=? WHERE id=?').run(id, h, acc);
  }
  /** ログインIDを変える（パスワードはそのまま） */
  changeLoginId(acc: number, rawId: unknown) {
    const id = Store.normId(rawId);
    Store.checkId(id);
    if (!this.acctInfo(acc).loginId) throw new Refuse('ログインIDがまだありません');
    const taken = this.db.prepare('SELECT id FROM accounts WHERE login_id=? AND id<>?').get(id, acc) as any; if (taken) throw new Refuse('そのログインIDは使われています');
    this.db.prepare('UPDATE accounts SET login_id=? WHERE id=?').run(id, acc);
  }
  /** 使えない言葉の名前を探して、ランキングなどに出ないよう預かりの名前にする（本人は次に入った時に変更画面） */
  scrubNames() {
    const bad = (this.db.prepare('SELECT id, name FROM accounts').all() as any[]).filter(r => isNg(String(r.name ?? '')));
    const up = this.db.prepare('UPDATE accounts SET name=? WHERE id=?');
    for (const r of bad) up.run('パイロット', r.id);
    return bad.length;
  }
  setName(acc: number, name: string) { this.db.prepare('UPDATE accounts SET name=? WHERE id=?').run(name, acc); }
  async changePw(acc: number, old: unknown, pw: unknown) {
    const r = this.db.prepare('SELECT login_id, pw_hash FROM accounts WHERE id=?').get(acc) as any;
    if (!r?.pw_hash) throw new Refuse('先にログインIDを登録してください');
    if (!(await Store.verifyPw(String(old ?? ''), r.pw_hash))) throw new Refuse('今のパスワードが違います');
    Store.checkCred(r.login_id, String(pw ?? ''));
    this.db.prepare('UPDATE accounts SET pw_hash=? WHERE id=?').run(await Store.hashPw(String(pw)), acc);
  }
  /** IDとパスワードでログイン → この端末の新しい鍵。違うときはどちらが違うかを言わない */
  async loginPw(rawId: unknown, pw: unknown) {
    const id = Store.normId(rawId), r = this.db.prepare('SELECT id, pw_hash FROM accounts WHERE login_id=?').get(id) as any;
    // IDが無いときも同じだけ時間をかける（IDがあるかどうかを時間で知られないように）
    const ok = await Store.verifyPw(String(pw ?? '').slice(0, 64), r?.pw_hash ?? 's1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    if (!r || !ok) throw new Refuse('ログインIDかパスワードが違います');
    return { id: r.id as number, token: this.newSession(r.id) };
  }
  /** この端末以外のログインをすべて消す（スマホをなくした時など） */
  logoutOthers(acc: number, keepToken: string) {
    this.db.prepare('DELETE FROM sessions WHERE account_id=? AND token_hash<>?').run(acc, Store.hash(keepToken));
    this.db.prepare('UPDATE accounts SET token_hash=? WHERE id=?').run('revoked:' + randomBytes(12).toString('hex'), acc);
  }
  logoutThis(token: string) {
    const th = Store.hash(token); this.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(th);
    this.db.prepare('UPDATE accounts SET token_hash=? WHERE token_hash=?').run('revoked:' + randomBytes(12).toString('hex'), th);
  }
  coopAll(now = Date.now()): { acc: number; gid: number; until: number }[] { this.db.prepare('DELETE FROM coopg WHERE until<=?').run(now); return this.db.prepare('SELECT acc, gid, until FROM coopg').all() as any[]; }
  /** グループの中身を丸ごと書き直す（members が空ならグループを消す） */
  setCoopGroup(gid: number, members: number[], until: number) { this.tx(() => { this.db.prepare('DELETE FROM coopg WHERE gid=?').run(gid); const q = this.db.prepare('INSERT OR REPLACE INTO coopg(acc, gid, until) VALUES(?,?,?)'); for (const a of members) q.run(a, gid, until); }); }
  account(id: number) { return this.db.prepare('SELECT * FROM accounts WHERE id=?').get(id) as any; }
  makeTransferCode(acc: number) {
    const code = Array.from(randomBytes(8), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    const exp = Date.now() + 15 * 60_000;
    this.db.prepare('UPDATE accounts SET transfer_hash=?, transfer_exp=? WHERE id=?').run(Store.hash(code), exp, acc);
    return { code, exp };
  }
  savePos(acc: number, x: number | null, y: number | null, hp: number, fuel: number) {
    this.db.prepare('UPDATE accounts SET pos_x=?, pos_y=?, hp=?, fuel=?, last_seen=? WHERE id=?').run(x, y, hp, fuel, Date.now(), acc);
  }
  setHome(acc: number, station: number) { this.db.prepare('UPDATE accounts SET home=? WHERE id=?').run(station, acc); }

  addResult(acc: number, win: boolean, prize: number) {
    this.db.prepare(`UPDATE accounts SET ${win ? 'wins=wins+1' : 'losses=losses+1'}, credits=credits+? WHERE id=?`).run(prize, acc);
  }

  // ---------- アイテム（置き場所 loc: storage 倉庫 / cargo 積荷 / ammo 弾薬庫 / safe 安全保持欄 / equip 装備中） ----------
  get(acc: number, loc: string): Cargo {
    const rows = this.db.prepare('SELECT def, qty FROM items WHERE account_id=? AND loc=? AND qty>0').all(acc, loc) as any[];
    return Object.fromEntries(rows.map(r => [r.def, r.qty]));
  }
  private qty(acc: number, def: string, loc: string) {
    return ((this.db.prepare('SELECT qty FROM items WHERE account_id=? AND def=? AND loc=?').get(acc, def, loc) as any)?.qty ?? 0) as number;
  }
  private add(acc: number, def: string, loc: string, n: number, reason: string, from = '') {
    if (n <= 0) return;
    this.db.prepare(`INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,?,?) ON CONFLICT(account_id,def,loc) DO UPDATE SET qty=qty+excluded.qty`).run(acc, def, n, loc);
    this.log(acc, def, n, from, loc, reason);
  }
  private take(acc: number, def: string, loc: string, n: number) {
    if (n <= 0) return;
    if (this.qty(acc, def, loc) < n) throw new Refuse(`${item(def)?.name ?? def}が足りません`);
    this.db.prepare('UPDATE items SET qty=qty-? WHERE account_id=? AND def=? AND loc=?').run(n, acc, def, loc);
    this.db.prepare('DELETE FROM items WHERE account_id=? AND def=? AND loc=? AND qty=0').run(acc, def, loc);
  }
  private move(acc: number, def: string, from: string, to: string, n: number, reason: string) { this.take(acc, def, from, n); this.add(acc, def, to, n, reason, from); }
  log(acc: number, def: string, qty: number, from: string, to: string, reason: string) {
    this.db.prepare('INSERT INTO item_log(account_id,def,qty,from_loc,to_loc,reason,at) VALUES(?,?,?,?,?,?,?)').run(acc, def, qty, from, to, reason, Date.now());
  }
  /** 積荷・弾薬・安全保持欄のように、宇宙で中身が変わる置き場所を丸ごと書き換える（拾った・落としたその場で呼ぶ） */
  setLoc(acc: number, loc: 'cargo' | 'ammo' | 'safe' | `box:${number}`, c: Cargo) {
    this.tx(() => {
      this.db.prepare('DELETE FROM items WHERE account_id=? AND loc=?').run(acc, loc);
      const ins = this.db.prepare('INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,?,?)');
      for (const [def, q] of Object.entries(c)) if (q > 0) ins.run(acc, def, q, loc);
    });
  }
  // ---------- レベル・スキン・実績 ----------
  xpOf(acc: number) { return (this.db.prepare('SELECT xp FROM accounts WHERE id=?').get(acc) as any)?.xp ?? 0; }
  addXp(acc: number, n: number) { this.db.prepare('UPDATE accounts SET xp=xp+? WHERE id=?').run(Math.max(0, Math.round(n)), acc); return this.xpOf(acc); }
  addCredits(acc: number, n: number) { this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(n, acc); }
  skinsOf(acc: number): number[] { return (this.db.prepare('SELECT skin FROM skins WHERE account_id=? ORDER BY got_at').all(acc) as any[]).map(r => r.skin); }
  /** 持っていなかったスキンなら true */
  /**
   * スキンを持たせる（持っていなければ true）。手に入れた順の通し番号（No.）と、まれな「輝く個体」を決める
   * shinyRoll: 0〜1 の乱数（SHINY_RATE 未満なら輝く個体）
   */
  addSkin(acc: number, skin: number, shinyRoll = Math.random()) {
    if (this.db.prepare('SELECT 1 FROM skins WHERE account_id=? AND skin=?').get(acc, skin)) return false;
    const serial = ((this.db.prepare('SELECT MAX(serial) AS m FROM skins WHERE skin=?').get(skin) as any)?.m ?? 0) + 1;
    this.db.prepare('INSERT INTO skins(account_id, skin, got_at, shiny, serial) VALUES(?,?,?,?,?)').run(acc, skin, Date.now(), shinyRoll < SHINY_RATE ? 1 : 0, serial);
    return true;
  }
  /** 持っているスキンの詳しい情報 [id, 輝く個体(0/1), 通し番号] */
  skinInfo(acc: number): [number, number, number][] { return (this.db.prepare('SELECT skin, shiny, serial FROM skins WHERE account_id=? ORDER BY got_at').all(acc) as any[]).map(r => [r.skin, r.shiny, r.serial]); }
  isShiny(acc: number, skin: number) { return !!(this.db.prepare('SELECT shiny FROM skins WHERE account_id=? AND skin=?').get(acc, skin) as any)?.shiny; }
  skinSel(acc: number): number { return (this.db.prepare('SELECT skin FROM accounts WHERE id=?').get(acc) as any)?.skin ?? -1; }
  setSkin(acc: number, skin: number) { this.db.prepare('UPDATE accounts SET skin=? WHERE id=?').run(skin, acc); }
  // ---- ペット（見た目だけ） ----
  /** スキン・ペットを買う（クレジットを引いてから持たせる）。持っていれば断る */
  buyCos(acc: number, kind: 'skin' | 'pet' | 'acc' | 'emote', id: number, price: number) {
    let ok = false;
    this.tx(() => {
      if (kind === 'skin' ? this.db.prepare('SELECT 1 FROM skins WHERE account_id=? AND skin=?').get(acc, id) : kind === 'emote' ? this.db.prepare('SELECT 1 FROM pemotes WHERE account_id=? AND emote=?').get(acc, id) : kind === 'acc' ? this.db.prepare('SELECT 1 FROM accs WHERE account_id=? AND acc=?').get(acc, id) : this.db.prepare('SELECT 1 FROM pets WHERE account_id=? AND pet=?').get(acc, id)) throw new Refuse('もう持っています');
      if ((this.account(acc).credits as number) < price) throw new Refuse('クレジットが足りません');
      this.db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(price, acc);
      ok = kind === 'skin' ? this.addSkin(acc, id) : kind === 'emote' ? this.addEmote(acc, id) : kind === 'acc' ? this.addAcc(acc, id) : this.addPet(acc, id);
    });
    return ok;
  }
  petsOf(acc: number): number[] { return (this.db.prepare('SELECT pet FROM pets WHERE account_id=? ORDER BY got_at').all(acc) as any[]).map(r => r.pet); }
  /** 持っていなかったペットなら true */
  addPet(acc: number, pet: number) { return this.db.prepare('INSERT OR IGNORE INTO pets(account_id, pet, got_at) VALUES(?,?,?)').run(acc, pet, Date.now()).changes > 0; }
  // ---- 持ち主がいない間に起きた大事なこと（保管箱の偽装が解けた・中身を抜かれた） ----
  addAlert(acc: number, m: string, at = Date.now()) { this.db.prepare('INSERT INTO alerts(account_id, at, m) VALUES(?,?,?)').run(acc, at, m); this.db.prepare('DELETE FROM alerts WHERE account_id=? AND id<=(SELECT id FROM alerts WHERE account_id=? ORDER BY id DESC LIMIT 1 OFFSET 30)').run(acc, acc); }
  /** 受け取ってない知らせを取り出す（取り出したら消す） */
  takeAlerts(acc: number): { at: number; m: string }[] { const r = this.db.prepare('SELECT at, m FROM alerts WHERE account_id=? ORDER BY id').all(acc) as { at: number; m: string }[]; this.db.prepare('DELETE FROM alerts WHERE account_id=?').run(acc); return r; }
  // ---- ペットの好感度・エモート ----
  petAffs(acc: number): Record<number, number> { const o: Record<number, number> = {}; for (const r of this.db.prepare('SELECT pet, aff FROM pets WHERE account_id=? AND aff>0').all(acc) as any[]) o[r.pet] = Math.round(r.aff * 10) / 10; return o; }
  petAff(acc: number, pet: number): number { return (this.db.prepare('SELECT aff FROM pets WHERE account_id=? AND pet=?').get(acc, pet) as any)?.aff ?? 0; }
  /** 好感度を足して、足した後の値を返す（持っていないペットなら -1） */
  addAff(acc: number, pet: number, n: number): number { if (!this.db.prepare('UPDATE pets SET aff=aff+? WHERE account_id=? AND pet=?').run(n, acc, pet).changes) return -1; return this.petAff(acc, pet); }
  emotesOf(acc: number): number[] { return (this.db.prepare('SELECT emote FROM pemotes WHERE account_id=? ORDER BY emote').all(acc) as any[]).map(r => r.emote); }
  addEmote(acc: number, id: number) { return this.db.prepare('INSERT OR IGNORE INTO pemotes(account_id, emote, got_at) VALUES(?,?,?)').run(acc, id, Date.now()).changes > 0; }
  // ---- ペットのアクセサリー ----
  accsOf(acc: number): number[] { return (this.db.prepare('SELECT acc FROM accs WHERE account_id=? ORDER BY got_at').all(acc) as any[]).map(r => r.acc); }
  /** 持っていなかったアクセサリーなら true */
  addAcc(acc: number, id: number) { return this.db.prepare('INSERT OR IGNORE INTO accs(account_id, acc, got_at) VALUES(?,?,?)').run(acc, id, Date.now()).changes > 0; }
  /** ペットに付けた飾り（ペットの番号 → 飾りの並び） */
  petDecos(acc: number): Record<number, unknown> { const o: Record<number, unknown> = {}; for (const r of this.db.prepare("SELECT pet, deco FROM pets WHERE account_id=? AND deco IS NOT NULL AND deco<>'[]'").all(acc) as any[]) { try { o[r.pet] = JSON.parse(r.deco); } catch { /* 壊れていたら無視 */ } } return o; }
  petDeco(acc: number, pet: number): unknown { if (pet < 0) return []; const r = this.db.prepare('SELECT deco FROM pets WHERE account_id=? AND pet=?').get(acc, pet) as any; try { return r?.deco ? JSON.parse(r.deco) : []; } catch { return []; } }
  setPetDeco(acc: number, pet: number, deco: unknown[]) { return this.db.prepare('UPDATE pets SET deco=? WHERE account_id=? AND pet=?').run(deco.length ? JSON.stringify(deco) : null, acc, pet).changes > 0; }
  /** ペットにつけた名前（ペットの番号 → 名前） */
  petNicks(acc: number): Record<number, string> { const o: Record<number, string> = {}; for (const r of this.db.prepare("SELECT pet, nick FROM pets WHERE account_id=? AND nick IS NOT NULL AND nick<>''").all(acc) as any[]) o[r.pet] = r.nick; return o; }
  petNick(acc: number, pet: number): string { return pet < 0 ? '' : ((this.db.prepare('SELECT nick FROM pets WHERE account_id=? AND pet=?').get(acc, pet) as any)?.nick ?? ''); }
  setPetNick(acc: number, pet: number, nick: string) { return this.db.prepare('UPDATE pets SET nick=? WHERE account_id=? AND pet=?').run(nick || null, acc, pet).changes > 0; }
  petSel(acc: number): number { return (this.db.prepare('SELECT pet FROM accounts WHERE id=?').get(acc) as any)?.pet ?? -1; }
  setPet(acc: number, pet: number) { this.db.prepare('UPDATE accounts SET pet=? WHERE id=?').run(pet, acc); }
  stat(acc: number, k: string): number { return (this.db.prepare('SELECT v FROM stats WHERE account_id=? AND k=?').get(acc, k) as any)?.v ?? 0; }
  statsOf(acc: number): Record<string, number> { return Object.fromEntries((this.db.prepare('SELECT k, v FROM stats WHERE account_id=?').all(acc) as any[]).map(r => [r.k, r.v])); }
  /** 数を足す（max=true なら大きい方を残す） */
  bump(acc: number, k: string, n = 1, max = false) {
    this.db.prepare(max ? 'INSERT INTO stats(account_id,k,v) VALUES(?,?,?) ON CONFLICT(account_id,k) DO UPDATE SET v=MAX(v,excluded.v)'
      : 'INSERT INTO stats(account_id,k,v) VALUES(?,?,?) ON CONFLICT(account_id,k) DO UPDATE SET v=v+excluded.v').run(acc, k, Math.round(n));
    return this.stat(acc, k);
  }
  achievedOf(acc: number): string[] { return (this.db.prepare('SELECT ach FROM achieved WHERE account_id=?').all(acc) as any[]).map(r => r.ach); }
  markAch(acc: number, id: string) { return this.db.prepare('INSERT OR IGNORE INTO achieved(account_id, ach, at) VALUES(?,?,?)').run(acc, id, Date.now()).changes > 0; }
  equip(acc: number): Equip {
    const e: Equip = {};
    for (const r of this.db.prepare("SELECT def, loc FROM items WHERE account_id=? AND loc LIKE 'equip:%' AND qty>0").all(acc) as any[]) e[r.loc.slice(6) as Slot] = r.def;
    return e;
  }
  /** 装備の枠を直接書き換える（持ち物欄からの付け替え用。アイテムの増減は呼ぶ側の積荷で行う） */
  setEquip(acc: number, slot: string, def: string | null) {
    this.db.prepare('DELETE FROM items WHERE account_id=? AND loc=?').run(acc, 'equip:' + slot);
    if (def) this.db.prepare('INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,1,?)').run(acc, def, 'equip:' + slot);
  }
  // ---------- 機体のセット（アウトフィッター） ----------
  /** 保存してあるセット（今乗っているセットは equip が空で、名前だけ） */
  sets(acc: number): { i: number; name: string; equip: Equip }[] {
    return (this.db.prepare('SELECT idx, name, equip FROM ship_sets WHERE account_id=? ORDER BY idx').all(acc) as any[]).map(r => ({ i: r.idx, name: r.name, equip: JSON.parse(r.equip) }));
  }
  activeSet(acc: number) { return ((this.db.prepare('SELECT active_set FROM accounts WHERE id=?').get(acc) as any)?.active_set ?? 0) as number; }
  nameSet(acc: number, idx: number, name: string) {
    this.db.prepare(`INSERT INTO ship_sets(account_id,idx,name,equip) VALUES(?,?,?,'{}') ON CONFLICT(account_id,idx) DO UPDATE SET name=excluded.name`).run(acc, idx, name);
  }
  /** 今付けている部品をそのまま今のセットにしまい、セット to の部品を付ける（1つのトランザクション） */
  swapSet(acc: number, to: number, cur: Equip) {
    return this.tx(() => {
      const from = this.activeSet(acc);
      const target = this.sets(acc).find(x => x.i === to)?.equip ?? {};
      // 今付けている部品をしまう。記録（equip:枠）と実際に付いている物がずれていても止まらないよう、そろえながらしまう
      //  - 合っている物 → セットへ　- 記録にだけある物 → 物資保管倉庫へ（なくさない）　- 付いているのに記録にない物 → セットへ記録し直す
      const want = new Map(Object.entries(cur).filter(([, d]) => d).map(([s, d]) => ['equip:' + s, d as string]));
      for (const r of this.db.prepare("SELECT def, qty, loc FROM items WHERE account_id=? AND loc LIKE 'equip:%'").all(acc) as { def: string; qty: number; loc: string }[]) {
        if (want.get(r.loc) === r.def) { this.move(acc, r.def, r.loc, 'set:' + from, 1, 'set-store'); if (r.qty > 1) this.move(acc, r.def, r.loc, 'storage', r.qty - 1, 'set-fix'); want.delete(r.loc); }
        else this.move(acc, r.def, r.loc, 'storage', r.qty, 'set-fix');
      }
      for (const [loc, d] of want) this.add(acc, d, 'set:' + from, 1, 'set-fix', loc);
      this.db.prepare(`INSERT INTO ship_sets(account_id,idx,name,equip) VALUES(?,?,?,?) ON CONFLICT(account_id,idx) DO UPDATE SET equip=excluded.equip`).run(acc, from, `セット${from + 1}`, JSON.stringify(cur));
      // 乗り換え先: セットにしまってある物だけ付ける（記録にあるのに無い物は付けない・記録に無い残り物は倉庫へ）
      const have = this.get(acc, 'set:' + to), eq: Equip = {};
      for (const [slot, d] of Object.entries(target)) if (d && (have[d] ?? 0) > 0) { this.move(acc, d, 'set:' + to, 'equip:' + slot, 1, 'set-load'); have[d]--; (eq as Record<string, string>)[slot] = d; }
      for (const [d, q] of Object.entries(have)) if (q > 0) this.move(acc, d, 'set:' + to, 'storage', q, 'set-fix');
      this.db.prepare(`INSERT INTO ship_sets(account_id,idx,name,equip) VALUES(?,?,?,'{}') ON CONFLICT(account_id,idx) DO UPDATE SET equip='{}'`).run(acc, to, `セット${to + 1}`);
      this.db.prepare('UPDATE accounts SET active_set=? WHERE id=?').run(to, acc);
      return eq;
    });
  }
  /** 倉庫の中身を丸ごと書き換える（セットの呼び出しで部品を出し入れしたとき） */
  setStorage(acc: number, c: Cargo) {
    this.db.prepare("DELETE FROM items WHERE account_id=? AND loc='storage'").run(acc);
    const ins = this.db.prepare("INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,?,'storage')");
    for (const [d, q] of Object.entries(c)) if (q > 0) ins.run(acc, d, q);
  }
  /** 地図のピンとスタンプ（PCとスマホで同じ物を見られるようにアカウントに残す） */
  marksOf(acc: number): Marks { try { const r = (this.db.prepare('SELECT marks FROM accounts WHERE id=?').get(acc) as any)?.marks; if (r) return JSON.parse(r); } catch { /* 壊れていたら空 */ } return { p: [null, null, null, null, null], s: [] }; }
  setMarks(acc: number, m: unknown) {
    // 送られてきた物は信用しない: 形・数・座標の範囲をそろえてから残す
    const ok = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= WORLD_SIZE;
    const raw = (m ?? {}) as { p?: unknown; s?: unknown }, P = Array.isArray(raw.p) ? raw.p : [], Sx = Array.isArray(raw.s) ? raw.s : [];
    const out: Marks = { p: PIN_COLORS.map((_, i) => { const q = P[i]; return Array.isArray(q) && ok(q[0]) && ok(q[1]) ? [Math.round(q[0]), Math.round(q[1])] as [number, number] : null; }), s: [] };
    for (const q of Sx.slice(0, MAX_STAMPS)) if (Array.isArray(q) && Number.isInteger(q[0]) && q[0] >= 0 && q[0] < STAMPS.length && ok(q[1]) && ok(q[2])) out.s.push([q[0], Math.round(q[1]), Math.round(q[2])]);
    this.db.prepare('UPDATE accounts SET marks=? WHERE id=?').run(JSON.stringify(out), acc);
    return out;
  }
  setFuelLoad(acc: number, pct: number) { this.db.prepare('UPDATE accounts SET fuel_load=? WHERE id=?').run(pct, acc); }
  /** 置き場所の間でアイテムを動かす（倉庫・戦利品保管庫・メモリーバンク・弾薬）。容量の確認は呼ぶ側で行う */
  transfer(acc: number, def: string, from: string, to: string, n: number) {
    const ok = (l: string) => ['storage', 'cargo', 'safe', 'ammo'].includes(l) || /^box:\d+$/.test(l);
    if (!ok(from) || !ok(to) || from === to || !(n > 0)) throw new Refuse('移せません');
    this.tx(() => this.move(acc, def, from, to, n | 0, 'hangar'));
  }

  // ---------- ハザードの保管箱 ----------
  boxes(): { id: number; account_id: number; x: number; y: number; v: number; rot: number; exposed_at: number | null }[] {
    return this.db.prepare('SELECT * FROM boxes').all() as any[];
  }
  addBox(acc: number, x: number, y: number, v: number, rot: number) {
    return Number(this.db.prepare('INSERT INTO boxes(account_id,x,y,v,rot,created_at) VALUES(?,?,?,?,?,?)').run(acc, x, y, v, rot, Date.now()).lastInsertRowid);
  }
  /** 偽装が解けて開けられるようになった保管箱から、ほかのプレイヤーが持っていく */
  takeFromBox(owner: number, id: number, def: string, n: number, taker: number, to: string) {
    this.tx(() => { this.take(owner, def, 'box:' + id, n); this.add(taker, def, to, n, 'box-loot', `box:${id}@${owner}`); });
  }
  setBoxExposed(id: number, at: number) { this.db.prepare('UPDATE boxes SET exposed_at=? WHERE id=?').run(at, id); }
  /** 箱を消す。中身があれば返して、DBからも消す（壊れたときは残骸になる） */
  removeBox(acc: number, id: number, reason: string): Cargo {
    return this.tx(() => {
      const c = this.get(acc, 'box:' + id);
      for (const [d, n] of Object.entries(c)) { this.take(acc, d, 'box:' + id, n); this.log(acc, d, n, 'box:' + id, 'wreck', reason); }
      this.db.prepare('DELETE FROM boxes WHERE id=?').run(id);
      return c;
    });
  }

  // ---------- 拠点での操作（すべて1つのトランザクション） ----------
  /** 入庫: 戦利品・物資保管庫とメモリーバンクの中身を倉庫へ（貯蔵タンクの弾薬はそのまま） */
  dock(acc: number, cargo: Cargo, safe: Cargo) {
    return this.tx(() => {
      this.setLoc(acc, 'cargo', cargo); this.setLoc(acc, 'safe', safe);   // 宇宙での中身（サーバーのメモリ）を正とする
      for (const [d, n] of Object.entries(cargo)) this.move(acc, d, 'cargo', 'storage', n, 'dock');
      for (const [d, n] of Object.entries(safe)) this.move(acc, d, 'safe', 'storage', n, 'dock');
    });
  }
  /** from = どこから売るか（物資保管倉庫・戦利品・物資保管庫・メモリーバンク） */
  sell(acc: number, def: string, n: number, from = 'storage') {
    const it = item(def), each = sellPrice(def); n = n | 0; if (!it || !each || n <= 0) throw new Refuse('売れません');
    if (!['storage', 'cargo', 'safe'].includes(from)) throw new Refuse('売れません');
    this.tx(() => { this.take(acc, def, from, n); this.log(acc, def, n, from, 'shop', 'sell'); this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(each * n, acc); });
    return each * n;
  }
  /** keys = 部品なら先に決めておいたレアリティ・個体値つきのキー（1個ずつ）。dest = 入れる場所（倉庫がいっぱいなら戦利品・物資保管庫） */
  buy(acc: number, def: string, n: number, dest: 'storage' | 'cargo' = 'storage', keys?: string[]) {
    const it = ITEMS[def], price = shopPrice(def); n = n | 0; if (!it || !price || n <= 0 || n > 99) throw new Refuse('店では買えません');
    this.tx(() => {
      const cost = price * n;
      if ((this.account(acc).credits as number) < cost) throw new Refuse('クレジットが足りません');
      this.db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(cost, acc);
      if (it.part) for (let i = 0; i < n; i++) this.add(acc, keys?.[i] ?? rollKey(def, Math.random, 0, 0), dest, 1, 'buy', 'shop');   // 店の部品はコモン
      else this.add(acc, def, dest, n, 'buy', 'shop');
    });
  }
  // 取引所: 出品した品は market 表に「預かり」として移り、売れた瞬間に代金と品を1つのトランザクションで入れ替える
  list(acc: number, def: string, n: number, price: number, from = 'storage') {
    n = n | 0; price = Math.round(price);
    if (!item(def) || n <= 0 || price <= 0 || price > 1_000_000 || !['storage', 'cargo', 'safe'].includes(from)) throw new Refuse('出品の内容が正しくありません');
    this.tx(() => {
      if ((this.db.prepare('SELECT COUNT(*) c FROM market WHERE seller=?').get(acc) as any).c >= 10) throw new Refuse('出品は10件までです');
      this.take(acc, def, from, n);
      this.db.prepare('INSERT INTO market(seller,def,qty,price,created_at) VALUES(?,?,?,?,?)').run(acc, def, n, price, Date.now());
      this.log(acc, def, n, from, 'market', 'list');
    });
  }
  buyListing(acc: number, id: number, dest: 'storage' | 'cargo' = 'storage') {
    return this.tx(() => {
      const l = this.db.prepare('SELECT * FROM market WHERE id=?').get(id) as any;
      if (!l) throw new Refuse('もう売れてしまいました');
      if (l.seller === acc) throw new Refuse('自分の出品は買えません');
      if ((this.account(acc).credits as number) < l.price) throw new Refuse('クレジットが足りません');
      this.db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(l.price, acc);
      this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(l.price, l.seller);
      this.db.prepare('DELETE FROM market WHERE id=?').run(id);
      this.add(acc, l.def, dest, l.qty, 'market-buy', 'market');
      return l as { seller: number; def: string; qty: number; price: number };
    });
  }
  cancelListing(acc: number, id: number) {
    this.tx(() => {
      const l = this.db.prepare('SELECT * FROM market WHERE id=? AND seller=?').get(id, acc) as any;
      if (!l) throw new Refuse('取り下げられません');
      this.db.prepare('DELETE FROM market WHERE id=?').run(id);
      this.add(acc, l.def, 'storage', l.qty, 'market-cancel', 'market');
    });
  }
  market() {
    return this.db.prepare('SELECT m.id, m.seller, a.name, m.def, m.qty, m.price FROM market m JOIN accounts a ON a.id=m.seller ORDER BY m.created_at DESC LIMIT 100').all() as any[];
  }

  // ---------- 発見の記録（マップ） ----------
  discoveries(acc: number) {
    return (this.db.prepare('SELECT dungeon_id id, entered e, cleared c FROM discoveries WHERE account_id=?').all(acc) as any[]).map(r => [r.id, r.e ? 1 : 0, r.c] as [number, number, number]);
  }
  /** 新しく見つけたら true */
  discover(acc: number, id: number) { return this.db.prepare('INSERT OR IGNORE INTO discoveries(account_id,dungeon_id,found_at) VALUES(?,?,?)').run(acc, id, Date.now()).changes > 0; }
  markEntered(acc: number, id: number) { this.discover(acc, id); this.db.prepare('UPDATE discoveries SET entered=1 WHERE account_id=? AND dungeon_id=?').run(acc, id); }
  markCleared(acc: number, id: number) { this.discover(acc, id); this.db.prepare('UPDATE discoveries SET cleared=cleared+1, entered=1 WHERE account_id=? AND dungeon_id=?').run(acc, id); }

  // ---------- ダンジョン ----------
  /** 攻略済みで、まだ復活していないダンジョン [id, 復活する時刻] */
  clearedDungeons(): [number, number][] { return (this.db.prepare('SELECT id, respawn_at FROM dungeons WHERE respawn_at > ?').all(Date.now()) as any[]).map(r => [r.id, r.respawn_at]); }
  dungeonRespawnAt(id: number) { return ((this.db.prepare('SELECT respawn_at FROM dungeons WHERE id=?').get(id) as any)?.respawn_at ?? 0) as number; }
  setDungeonCleared(id: number, respawnAt: number) { this.db.prepare('INSERT INTO dungeons(id,respawn_at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET respawn_at=excluded.respawn_at').run(id, respawnAt); }
  /** 前回から変更があったか（スナップショット保存の判定用） */
  changeCount() { return (this.db.prepare('SELECT total_changes() AS n').get() as any).n as number; }
  serialize() { return this.db.serialize(); }
  /* ---------- 週間ランキング ---------- */
  meta(k: string) { return (this.db.prepare('SELECT v FROM meta WHERE k=?').get(k) as { v: string } | undefined)?.v; }
  setMeta(k: string, v: string) { this.db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v); }
  rankOf(week: string, acc: number) {
    return (this.db.prepare('SELECT rating, kills, deaths, dmg FROM rank_stats WHERE week=? AND account_id=?').get(week, acc) as { rating: number; kills: number; deaths: number; dmg: number } | undefined)
      ?? { rating: 1000, kills: 0, deaths: 0, dmg: 0 };
  }
  rankUpdate(week: string, acc: number, d: { rating?: number; kills?: number; deaths?: number; dmg?: number }) {
    const r = this.rankOf(week, acc);
    this.db.prepare(`INSERT INTO rank_stats(week,account_id,rating,kills,deaths,dmg) VALUES(?,?,?,?,?,?)
      ON CONFLICT(week,account_id) DO UPDATE SET rating=excluded.rating, kills=excluded.kills, deaths=excluded.deaths, dmg=excluded.dmg`)
      .run(week, acc, d.rating ?? r.rating, r.kills + (d.kills ?? 0), r.deaths + (d.deaths ?? 0), r.dmg + (d.dmg ?? 0));
  }
  /** 順位表（強さ → キル数 → 与ダメージの順） */
  rankList(week: string, limit = 1e6) {
    const rows = this.db.prepare(`SELECT r.account_id AS acc, a.name, a.color, a.xp, r.rating, r.kills, r.deaths, r.dmg FROM rank_stats r JOIN accounts a ON a.id=r.account_id
      WHERE r.week=? ORDER BY r.rating DESC, r.kills DESC, r.dmg DESC, r.account_id ASC LIMIT ?`).all(week, limit) as { acc: number; name: string; color: string; xp?: number; lv?: number; rating: number; kills: number; deaths: number; dmg: number }[];
    for (const r of rows) { r.lv = levelOf(r.xp ?? 0).lv; delete r.xp; }   // 名前の横に出すレベル
    return rows as { acc: number; name: string; color: string; lv: number; rating: number; kills: number; deaths: number; dmg: number }[];
  }
  addReward(acc: number, week: string, rank: number, credits: number, items: Cargo) {
    this.db.prepare('INSERT INTO rewards(account_id,week,rank,credits,items,created_at) VALUES(?,?,?,?,?,?)').run(acc, week, rank, credits, JSON.stringify(items), Date.now());
  }
  rewardsOf(acc: number) {
    return (this.db.prepare('SELECT id, week, rank, credits, items FROM rewards WHERE account_id=? AND claimed=0 ORDER BY id').all(acc) as { id: number; week: string; rank: number; credits: number; items: string }[])
      .map(r => ({ ...r, items: JSON.parse(r.items) as Cargo }));
  }
  /** 報酬を受け取る（クレジットと、物資保管倉庫へアイテム） */
  claimReward(acc: number, id: number) {
    const r = this.rewardsOf(acc).find(x => x.id === id); if (!r) throw new Refuse('その報酬はありません');
    this.tx(() => {
      this.db.prepare('UPDATE rewards SET claimed=1 WHERE id=? AND account_id=? AND claimed=0').run(id, acc);
      this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(r.credits, acc);
      for (const [d, n] of Object.entries(r.items)) if (!d.startsWith('_') && !d.startsWith('skin_')) this.add(acc, d, 'storage', n, 'reward', `week:${r.week}`);   // 経験値・スキンは別に渡す
    });
    return r;
  }
  lastWeekTop(week: string, limit = 10) { return this.rankList(week, limit); }
  /* ---------- 位置の記録（1分ごと） ---------- */
  logPos(rows: { acc: number; x: number; y: number; place: string }[], at: number) {
    const st = this.db.prepare('INSERT OR REPLACE INTO pos_log(account_id,at,x,y,place) VALUES(?,?,?,?,?)');
    this.tx(() => { for (const r of rows) st.run(r.acc, at, r.x, r.y, r.place); this.db.prepare('DELETE FROM pos_log WHERE at<?').run(at - 5 * 60_000); });
  }
  /** 最近の位置（1時間以内）。プレイヤーごとに新しい順 */
  /** チャットを残す（24時間より古い物は消す） */
  addChat(acc: number, name: string, lv: number, m: string, at = Date.now(), dev = '') {
    this.db.prepare('INSERT INTO chat_log(at,account_id,name,lv,m,dev) VALUES(?,?,?,?,?,?)').run(at, acc, name, lv, m, dev);
    this.db.prepare('DELETE FROM chat_log WHERE at<?').run(at - CHAT_KEEP_MS);
    this.db.prepare('DELETE FROM chat_log WHERE id<=(SELECT id FROM chat_log ORDER BY id DESC LIMIT 1 OFFSET 2000)').run();   // 荒らしで保存データが膨らまないよう、多くても2000件
  }
  /** 24時間分のチャット（古い順、多すぎる時は新しい物から） */
  chatLog(now = Date.now()): [number, string, number, string, string, number][] {
    return (this.db.prepare('SELECT at, name, lv, m, dev, account_id FROM chat_log WHERE at>=? ORDER BY id DESC LIMIT 500').all(now - CHAT_KEEP_MS) as { at: number; name: string; lv: number; m: string; dev: string; account_id: number }[]).reverse().map(r => [r.at, r.name, r.lv, r.m, r.dev ?? '', r.account_id]);
  }
  /** 個人チャットを残す（7日より古い物は消す） */
  addDm(from: number, to: number, fromName: string, toName: string, m: string, at = Date.now(), dev = '') {
    this.db.prepare('INSERT INTO dm_log(at,from_acc,to_acc,from_name,to_name,m,dev) VALUES(?,?,?,?,?,?,?)').run(at, from, to, fromName, toName, sealDm(m), dev);
    this.db.prepare('DELETE FROM dm_log WHERE at<?').run(at - DM_KEEP_MS);
    this.db.prepare('DELETE FROM dm_log WHERE id<=(SELECT id FROM dm_log ORDER BY id DESC LIMIT 1 OFFSET 20000)').run();
  }
  /** その人が送った・受け取った個人チャット（7日分、古い順） */
  dmsOf(acc: number, now = Date.now()): [number, number, string, number, string, string, string][] {
    return (this.db.prepare('SELECT at, from_acc, from_name, to_acc, to_name, m, dev FROM dm_log WHERE (from_acc=? OR to_acc=?) AND at>=? ORDER BY id DESC LIMIT 400').all(acc, acc, now - DM_KEEP_MS) as any[])
      .reverse().map(r => [r.at, r.from_acc, r.from_name, r.to_acc, r.to_name, openDm(r.m), r.dev ?? '']);
  }
  /** 2人のあいだで個人チャットをしたことがあるか（7日以内） */
  dmTalked(a: number, b: number, now = Date.now()) {
    return !!this.db.prepare('SELECT 1 FROM dm_log WHERE ((from_acc=? AND to_acc=?) OR (from_acc=? AND to_acc=?)) AND at>=? LIMIT 1').get(a, b, b, a, now - DM_KEEP_MS);
  }
  recentPos(since: number) {
    return this.db.prepare(`SELECT p.account_id AS acc, a.name, a.color, p.at, p.x, p.y, p.place FROM pos_log p JOIN accounts a ON a.id=p.account_id WHERE p.at>=? ORDER BY p.account_id, p.at DESC`)
      .all(since) as { acc: number; name: string; color: string; at: number; x: number; y: number; place: string }[];
  }
  close() { this.db.close(); }
}
