import Database from 'better-sqlite3';
import { createHash, randomBytes } from 'node:crypto';
import { DEFAULT_EQUIP, ITEMS, RECIPES, SLOTS, START_CREDITS, fitsSlot, type Cargo, type Equip, type Slot } from '../shared/defs';
import { HULLDEFS } from '../shared/defs';

/** 失敗したときに画面へ出す理由つきの例外 */
export class Refuse extends Error {}

// DBを触るコードはこのファイルだけに置く（あとでPostgreSQLへ移るときの差し替え口）。
// アイテムの出入りは必ずトランザクションの中で「数を確かめてから」動かす。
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
    for (const r of this.db.prepare("SELECT id, def FROM items WHERE loc='equip'").all() as any[]) {
      const slot = ITEMS[r.def]?.slot ?? 'primary';
      this.db.prepare('UPDATE items SET loc=? WHERE id=?').run('equip:' + slot, r.id);
    }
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
      const fresh = randomBytes(24).toString('base64url');
      this.db.prepare('UPDATE accounts SET token_hash=?, transfer_hash=NULL, transfer_exp=NULL, last_seen=? WHERE id=?').run(Store.hash(fresh), now, row.id);
      return { id: row.id as number, token: fresh, fresh: false };
    }
    if (token) {
      const row = this.db.prepare('SELECT id FROM accounts WHERE token_hash=?').get(Store.hash(token)) as any;
      if (row) {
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
      return acc;
    });
    return { id, token: fresh, fresh: true };
  }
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
  setHull(acc: number, hull: string) {
    if (!HULLDEFS[hull]) throw new Refuse('その機体はありません');
    this.db.prepare('UPDATE accounts SET hull=? WHERE id=?').run(hull, acc);
  }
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
    if (this.qty(acc, def, loc) < n) throw new Refuse(`${ITEMS[def]?.name ?? def}が足りません`);
    this.db.prepare('UPDATE items SET qty=qty-? WHERE account_id=? AND def=? AND loc=?').run(n, acc, def, loc);
    this.db.prepare('DELETE FROM items WHERE account_id=? AND def=? AND loc=? AND qty=0').run(acc, def, loc);
  }
  private move(acc: number, def: string, from: string, to: string, n: number, reason: string) { this.take(acc, def, from, n); this.add(acc, def, to, n, reason, from); }
  log(acc: number, def: string, qty: number, from: string, to: string, reason: string) {
    this.db.prepare('INSERT INTO item_log(account_id,def,qty,from_loc,to_loc,reason,at) VALUES(?,?,?,?,?,?,?)').run(acc, def, qty, from, to, reason, Date.now());
  }
  /** 積荷・弾薬・安全保持欄のように、宇宙で中身が変わる置き場所を丸ごと書き換える（拾った・落としたその場で呼ぶ） */
  setLoc(acc: number, loc: 'cargo' | 'ammo' | 'safe', c: Cargo) {
    this.tx(() => {
      this.db.prepare('DELETE FROM items WHERE account_id=? AND loc=?').run(acc, loc);
      const ins = this.db.prepare('INSERT INTO items(account_id,def,qty,loc) VALUES(?,?,?,?)');
      for (const [def, q] of Object.entries(c)) if (q > 0) ins.run(acc, def, q, loc);
    });
  }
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
  setFuelLoad(acc: number, pct: number) { this.db.prepare('UPDATE accounts SET fuel_load=? WHERE id=?').run(pct, acc); }
  /** 置き場所の間でアイテムを動かす（倉庫・戦利品保管庫・メモリーバンク・弾薬）。容量の確認は呼ぶ側で行う */
  transfer(acc: number, def: string, from: string, to: string, n: number) {
    const ok = ['storage', 'cargo', 'safe', 'ammo'];
    if (!ok.includes(from) || !ok.includes(to) || from === to || !(n > 0)) throw new Refuse('移せません');
    this.tx(() => this.move(acc, def, from, to, n | 0, 'hangar'));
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
  /** slot を省くと、アイテムの種類の枠（拡張チップは空いている方）に付ける */
  doEquip(acc: number, def: string, slotIn?: string) {
    const it = ITEMS[def]; if (!it?.slot) throw new Refuse('装備できないアイテムです');
    this.tx(() => {
      const eq = this.equip(acc);
      let slot = (SLOTS as string[]).includes(slotIn ?? '') ? slotIn as Slot : it.slot!;
      if (!slotIn && it.slot === 'chip' && eq.chip && !eq.chip2) slot = 'chip2';
      if (!fitsSlot(it.slot, slot)) throw new Refuse('その枠には付けられません');
      const cur = eq[slot];
      if (cur === def) return;
      if (cur) this.move(acc, cur, 'equip:' + slot, 'storage', 1, 'unequip');
      this.move(acc, def, 'storage', 'equip:' + slot, 1, 'equip');
    });
  }
  doUnequip(acc: number, slot: Slot) {
    if (!SLOTS.includes(slot)) throw new Refuse('その枠はありません');
    if (slot === 'primary') throw new Refuse('メイン武器は外せません（付け替えてください）');
    this.tx(() => { const cur = this.equip(acc)[slot]; if (cur) this.move(acc, cur, 'equip:' + slot, 'storage', 1, 'unequip'); });
  }
  craft(acc: number, recipeId: string, times: number) {
    const r = RECIPES.find(x => x.id === recipeId); if (!r) throw new Refuse('レシピがありません');
    times = Math.max(1, Math.min(20, times | 0));
    this.tx(() => {
      for (const [d, n] of Object.entries(r.need)) this.take(acc, d, 'storage', n * times);
      this.add(acc, r.out, 'storage', r.n * times, 'craft');
    });
    return r.n * times;
  }
  sell(acc: number, def: string, n: number) {
    const it = ITEMS[def]; n = n | 0; if (!it || !it.price || n <= 0) throw new Refuse('売れません');
    this.tx(() => { this.take(acc, def, 'storage', n); this.log(acc, def, n, 'storage', 'shop', 'sell'); this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(it.price * n, acc); });
    return it.price * n;
  }
  buy(acc: number, def: string, n: number) {
    const it = ITEMS[def]; n = n | 0; if (!it?.buy || n <= 0 || n > 99) throw new Refuse('店では買えません');
    this.tx(() => {
      const cost = it.buy! * n;
      if ((this.account(acc).credits as number) < cost) throw new Refuse('クレジットが足りません');
      this.db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(cost, acc);
      this.add(acc, def, 'storage', n, 'buy', 'shop');
    });
  }
  // 取引所: 出品した品は market 表に「預かり」として移り、売れた瞬間に代金と品を1つのトランザクションで入れ替える
  list(acc: number, def: string, n: number, price: number) {
    n = n | 0; price = Math.round(price);
    if (!ITEMS[def] || n <= 0 || price <= 0 || price > 1_000_000) throw new Refuse('出品の内容が正しくありません');
    this.tx(() => {
      if ((this.db.prepare('SELECT COUNT(*) c FROM market WHERE seller=?').get(acc) as any).c >= 10) throw new Refuse('出品は10件までです');
      this.take(acc, def, 'storage', n);
      this.db.prepare('INSERT INTO market(seller,def,qty,price,created_at) VALUES(?,?,?,?,?)').run(acc, def, n, price, Date.now());
      this.log(acc, def, n, 'storage', 'market', 'list');
    });
  }
  buyListing(acc: number, id: number) {
    return this.tx(() => {
      const l = this.db.prepare('SELECT * FROM market WHERE id=?').get(id) as any;
      if (!l) throw new Refuse('もう売れてしまいました');
      if (l.seller === acc) throw new Refuse('自分の出品は買えません');
      if ((this.account(acc).credits as number) < l.price) throw new Refuse('クレジットが足りません');
      this.db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(l.price, acc);
      this.db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(l.price, l.seller);
      this.db.prepare('DELETE FROM market WHERE id=?').run(id);
      this.add(acc, l.def, 'storage', l.qty, 'market-buy', 'market');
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
  dungeonRespawnAt(id: number) { return ((this.db.prepare('SELECT respawn_at FROM dungeons WHERE id=?').get(id) as any)?.respawn_at ?? 0) as number; }
  setDungeonCleared(id: number, respawnAt: number) { this.db.prepare('INSERT INTO dungeons(id,respawn_at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET respawn_at=excluded.respawn_at').run(id, respawnAt); }
  /** 前回から変更があったか（スナップショット保存の判定用） */
  changeCount() { return (this.db.prepare('SELECT total_changes() AS n').get() as any).n as number; }
  serialize() { return this.db.serialize(); }
  close() { this.db.close(); }
}
