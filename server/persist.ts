import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import pg from 'pg';

/**
 * データの永続化（Render のように再起動でファイルが消える環境向け）。
 * ゲームはサーバー内の SQLite（メモリ上）で動かし、その中身を丸ごと PostgreSQL（Neon）に保存する。
 *  - 20秒ごと（変更があったときだけ）と、サーバー終了時に保存
 *  - 1日1回、日付つきのバックアップも残す（8日より古いものは消す）
 * 丸ごと保存なので、万一落ちても「全員の状態が最大20秒前にそろって戻る」だけで、アイテムが増えたり片方だけ消えたりはしない。
 */
export class Persist {
  private pool: pg.Pool;
  constructor(url: string) {
    this.pool = new pg.Pool({ connectionString: url, max: 2, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true } });   // 証明書を確かめる（途中で別のサーバーになりすまされないように）
  }
  /** このサーバーの名札（保存の鍵を持っているのがだれか） */
  readonly me = `${process.env.SPACE_ID ? 'hf' : process.env.RENDER ? 'render' : 'local'}-${Math.random().toString(36).slice(2, 10)}`;
  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS starforge_snapshots(name TEXT PRIMARY KEY, data BYTEA NOT NULL, saved_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await this.pool.query(`CREATE TABLE IF NOT EXISTS starforge_lock(name TEXT PRIMARY KEY, owner TEXT NOT NULL, until TIMESTAMPTZ NOT NULL)`);
  }
  /**
   * 保存の鍵を取る（3分ごとに延ばす）。ほかのサーバーが動いていて鍵を持っている間は取れない。
   * 2台のサーバーが同じデータに保存し合って、進み具合が消えるのを防ぐ（引っ越しの時など）
   */
  async lock(): Promise<string | null> {
    const r = await this.pool.query(`INSERT INTO starforge_lock(name, owner, until) VALUES('main', $1, now() + interval '3 minutes')
      ON CONFLICT(name) DO UPDATE SET owner=excluded.owner, until=excluded.until
      WHERE starforge_lock.owner=excluded.owner OR starforge_lock.until < now() RETURNING owner`, [this.me]);
    if (r.rowCount) return null;
    const o = await this.pool.query(`SELECT owner FROM starforge_lock WHERE name='main'`);
    return String(o.rows[0]?.owner ?? '?');
  }
  async unlock() { await this.pool.query(`DELETE FROM starforge_lock WHERE name='main' AND owner=$1`, [this.me]).catch(() => {}); }
  async load(): Promise<Buffer | null> {
    const r = await this.pool.query(`SELECT data FROM starforge_snapshots WHERE name='latest'`);
    const d: Buffer | undefined = r.rows[0]?.data;
    if (!d) return null;
    return d[0] === 0x1f && d[1] === 0x8b ? gunzipSync(d) : d;   // 圧縮して保存したもの（前の、圧縮していない保存もそのまま読める）
  }
  private backupAt = 0; private lastHash = '';
  /** 保存（圧縮して送る。中身が前回と同じなら送らない）。送った大きさを返す */
  async save(raw: Buffer) {
    const other = await this.lock();
    if (other) throw new Error(`ほかのサーバー（${other}）が動いているので保存しません`);
    const data = gzipSync(raw, { level: 6 }), h = createHash('sha1').update(data).digest('hex');
    if (h === this.lastHash && Date.now() - this.backupAt < 3600_000) return 0;
    await this.pool.query(`INSERT INTO starforge_snapshots(name,data,saved_at) VALUES('latest',$1,now()) ON CONFLICT(name) DO UPDATE SET data=excluded.data, saved_at=now()`, [data]);
    // 日ごとの控え（8日分）は1時間に1回だけ書く（毎回書くとデータベースの負担が倍になる）
    if (Date.now() - this.backupAt >= 3600_000) {
      const day = 'day-' + new Date().toISOString().slice(0, 10);
      await this.pool.query(`INSERT INTO starforge_snapshots(name,data,saved_at) VALUES($1,$2,now()) ON CONFLICT(name) DO UPDATE SET data=excluded.data, saved_at=now()`, [day, data]);
      await this.pool.query(`DELETE FROM starforge_snapshots WHERE name LIKE 'day-%' AND saved_at < now() - interval '8 days'`);
      this.backupAt = Date.now();
    }
    this.lastHash = h;
    return data.length;
  }
  close() { return this.pool.end(); }
}
