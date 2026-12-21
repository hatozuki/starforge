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
  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS starforge_snapshots(name TEXT PRIMARY KEY, data BYTEA NOT NULL, saved_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  }
  async load(): Promise<Buffer | null> {
    const r = await this.pool.query(`SELECT data FROM starforge_snapshots WHERE name='latest'`);
    return r.rows[0]?.data ?? null;
  }
  private backupAt = 0;
  async save(data: Buffer) {
    await this.pool.query(`INSERT INTO starforge_snapshots(name,data,saved_at) VALUES('latest',$1,now()) ON CONFLICT(name) DO UPDATE SET data=excluded.data, saved_at=now()`, [data]);
    // 日ごとの控え（8日分）は1時間に1回だけ書く（毎回書くとデータベースの負担が倍になる）
    if (Date.now() - this.backupAt >= 3600_000) {
      const day = 'day-' + new Date().toISOString().slice(0, 10);
      await this.pool.query(`INSERT INTO starforge_snapshots(name,data,saved_at) VALUES($1,$2,now()) ON CONFLICT(name) DO UPDATE SET data=excluded.data, saved_at=now()`, [day, data]);
      await this.pool.query(`DELETE FROM starforge_snapshots WHERE name LIKE 'day-%' AND saved_at < now() - interval '8 days'`);
      this.backupAt = Date.now();
    }
  }
  close() { return this.pool.end(); }
}
