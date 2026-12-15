import { AOI, BULLET_RADIUS, COLORS, COMBAT_FLAG_SEC, DOCK_RADIUS, DT, INTERACT_RADIUS, SECTOR, SHIP, SNAP_EVERY } from '../shared/constants';
import { angDiff, collide, inWall, stepShip, type Input, type MoveEnv, type ShipState } from '../shared/physics';
import { DUNGEONS, DUNGEON_LABEL, FAC_LABEL, STATIONS, WRECK_VARIANTS, facilityAt, propHit, propsNear, safeAt, sectorOf, type Dungeon, type FacKind } from '../shared/world';
import { RECIPES, BOX_REVEAL_MIN, BOX_SLOTS, CHEST_SLOTS, MAX_BOXES, dailyShop, shopDay, shopPrice, DIR_SLOT, ITEMS, KIND_JA, LOADOUT_SLOTS, PART_KG, SLOT_JA, canFit, fitsSlot, fuelKg, isAmmo, itemName, kg, shipStats, slotsUsed, weaponGroups, type Cargo, type Equip, type ShipStats, type Slot, SLOTS } from '../shared/defs';
import { ARENA, ARENA_SPAWNS, SPACE, dungeonLayout, findDungeon, type RoomLayout } from '../shared/rooms';
import type { CAct, CStation, Ent, GameEvent, ServerMsg, YouState } from '../shared/protocol';
import { Grid } from './grid';
import { Refuse, type Store } from './db';
import rules from './rules.json' with { type: 'json' };

export interface Conn { send(m: ServerMsg): void; close(): void; }

export interface Player extends ShipState {
  kind: 1; id: number; acc: number; name: string; color: string; room: Room;
  hp: number; inv: number; alive: boolean; rs: number; wcd: Record<string, number>; flareCd: number; stun: number;
  cargo: Cargo; ammo: Cargo; safe: Cargo; equip: Equip; st: ShipStats; home: number; docked: boolean; fac: FacKind | ''; openBox: number; fuelLoad: number;
  inputs: Input[]; last: Input; ack: number; combat: number; conn: Conn | null; dcAt: number; ev: GameEvent[];
  knownB: Set<number>; knownP: Set<number>; team: number; saveT: number; chatT: number; warnT: number; lastHitBy: number;
}
interface Bullet { kind: 2; id: number; x: number; y: number; vx: number; vy: number; life: number; owner: number; fromPlayer: boolean; dmg: number; team: number; }
interface Mine { kind: 5; id: number; x: number; y: number; owner: number; arm: number; life: number; dmg: number; r: number; team: number; }
interface Missile { kind: 6; id: number; x: number; y: number; vx: number; vy: number; a: number; life: number; owner: number; dmg: number; team: number; }
interface Enemy { kind: 3; id: number; x: number; y: number; vx: number; vy: number; a: number; hp: number; max: number; cd: number; cd2: number; sub: number; lvl: number; hx: number; hy: number; phase: number; stun: number; dungeon?: Dungeon; }
interface Wreck { kind: 4; id: number; x: number; y: number; cargo: Cargo; expire: number; noPick?: number; noPickUntil?: number; }
interface Chest { kind: 7; id: number; x: number; y: number; opened: boolean; loot: Cargo; }
/** ハザードに置いた保管箱。ほかの人には宇宙施設の残骸に見える。攻撃されると偽装が解け、5分後に中身が残骸として出てくる */
export interface Box { kind: 8; id: number; acc: number; x: number; y: number; v: number; rot: number; exposedAt: number | null; n: number; }
type Entity = Player | Enemy | Wreck | Mine | Missile | Chest | Box;
const BOX_R = 46;
/** 保管箱の番号はDBの番号なので、ほかの実体の番号と重ならないようにずらして送る */
const BOX_ENT = 1_000_000_000;
interface Match { mode: '1v1' | '2v2'; teams: Player[][]; score: [number, number]; endAt: number; goal: number; over: boolean; }

/** バリアを付けている方向（1前 2右 4後ろ 8左）。ほかのプレイヤーにも見える */
const barrierBits = (eq: Equip) => DIR_SLOT.reduce((b, s, i) => b | (eq[s] === 'barrier' ? 1 << i : 0), 0);
const IDLE: Input = { s: 0, mx: 0, my: 0, a: 0, w: 0, b: 0 };
const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const R = Math.random;
const DUNGEONS_BY_SECTOR = new Map<string, Dungeon[]>();
for (const d of DUNGEONS) { const k = sectorOf(d.x, d.y); (DUNGEONS_BY_SECTOR.get(k) ?? DUNGEONS_BY_SECTOR.set(k, []).get(k)!).push(d); }
// 敵の種類: 0ドローン 1狙撃 2重装 3ボス
const ENEMY = [
  { name: 'ドローン', hp: (l: number) => 30 + 10 * l, speed: 220, range: 750, keep: 320, cd: (l: number) => Math.max(0.6, 1.1 - 0.05 * l), dmg: (l: number) => 3 + l, bs: 500 },
  { name: '狙撃機', hp: (l: number) => 25 + 8 * l, speed: 150, range: 1200, keep: 900, cd: () => 2.6, dmg: (l: number) => 9 + 2 * l, bs: 900 },
  { name: '重装機', hp: (l: number) => 90 + 25 * l, speed: 120, range: 650, keep: 260, cd: () => 1.6, dmg: (l: number) => 3 + l, bs: 430 },
  { name: 'ガーディアン', hp: (l: number) => 500 + 100 * l, speed: 90, range: 1300, keep: 500, cd: () => 0.8, dmg: (l: number) => 6 + l, bs: 480 },
];

export class Room {
  players = new Set<Player>();
  bullets: Bullet[] = [];
  enemies = new Map<number, Enemy>();
  wrecks = new Map<number, Wreck>();
  mines = new Map<number, Mine>();
  missiles = new Map<number, Missile>();
  chests = new Map<number, Chest>();
  grid = new Grid<Entity>();
  emptySince = 0;
  match?: Match;
  constructor(public key: string, public layout: RoomLayout, public dungeon?: Dungeon) {}
  get kind() { return this.layout.kind; }
}

export class World {
  tick = 0; nextId = 1;
  players = new Map<number, Player>();
  byAccount = new Map<number, Player>();
  rooms = new Map<string, Room>();
  space: Room;
  nextSpawn = new Map<number, number>();
  sectorSeen = new Map<string, number>();
  queues: Record<'1v1' | '2v2', Player[]> = { '1v1': [], '2v2': [] };
  boxes = new Map<number, Box>();
  constructor(private store: Store) {
    this.space = new Room('space', SPACE); this.rooms.set('space', this.space);
    for (const b of store.boxes()) this.boxes.set(b.id, { kind: 8, id: b.id, acc: b.account_id, x: b.x, y: b.y, v: b.v, rot: b.rot, exposedAt: b.exposed_at, n: slotsUsed(store.get(b.account_id, 'box:' + b.id)) });
  }
  private id() { return this.nextId++; }

  // ======================= 接続 =======================
  join(conn: Conn, token: string | undefined, code: string | undefined, rawName: unknown, rawColor: unknown, rawHull: unknown) {
    const name = String(rawName ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12) || 'パイロット';
    const color = (COLORS as readonly string[]).includes(String(rawColor)) ? String(rawColor) : 'blue';
    void rawHull;                                       // 機体は全員共通になった（古い画面から来ても無視）
    const acc = this.store.login(token, code, name, color, 'frame');
    let p = this.byAccount.get(acc.id);
    if (p) {
      if (p.conn && p.conn !== conn) p.conn.close();
      // ack=0: 画面を開き直すと入力の通し番号が1から始まるので、受け取り済みの番号も戻す（戻さないと操作が全部捨てられる）
      Object.assign(p, { conn, dcAt: 0, name, color, inputs: [], last: { ...IDLE, a: p.a }, ack: 0, knownB: new Set(), knownP: new Set() });
    } else {
      const row = this.store.account(acc.id);
      p = {
        kind: 1, id: this.id(), acc: acc.id, name, color, room: this.space, x: 0, y: 0, vx: 0, vy: 0, a: 0, en: SHIP.energy, bst: 0, fuel: row.fuel ?? 100,
        hp: 1, inv: 3, alive: true, rs: 0, wcd: {}, flareCd: 0, stun: 0,
        cargo: this.store.get(acc.id, 'cargo'), ammo: this.store.get(acc.id, 'ammo'), safe: this.store.get(acc.id, 'safe'), equip: this.store.equip(acc.id),
        st: shipStats({}), home: row.home, docked: false, fac: '', openBox: 0, fuelLoad: row.fuel_load ?? 100, inputs: [], last: { ...IDLE }, ack: 0, combat: 0, conn, dcAt: 0, ev: [],
        knownB: new Set(), knownP: new Set(), team: 0, saveT: 0, chatT: 0, warnT: 0, lastHitBy: 0,
      };
      this.recalc(p);
      p.hp = Math.min(p.st.hp, row.hp ?? p.st.hp);
      this.players.set(p.id, p); this.byAccount.set(acc.id, p);
      this.space.players.add(p);
      if (row.pos_x != null && p.hp > 0) { p.x = row.pos_x; p.y = row.pos_y; } else this.spawnAtHome(p);
      this.broadcast({ k: 'msg', m: `${name} が接続しました` });
    }
    conn.send({ t: 'welcome', id: p.id, token: acc.token, name, color });
    this.sendRoom(p); this.sendProf(p); this.sendMap(p);
    return p;
  }
  disconnect(p: Player, conn: Conn) {
    if (p.conn !== conn) return;
    p.conn = null; p.dcAt = Date.now(); p.inputs = []; p.last = { ...IDLE, a: p.a };
    for (const q of Object.values(this.queues)) { const i = q.indexOf(p); if (i >= 0) q.splice(i, 1); }
  }
  input(p: Player, m: any) {
    const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const i: Input = { s: n(m.s, 0) | 0, mx: n(m.mx, 0), my: n(m.my, 0), a: n(m.a, p.a), w: n(m.w, 0) & 7, b: m.b ? 1 : 0 };
    if (i.s <= p.ack) return;
    p.inputs.push(i);
    if (p.inputs.length > 8) p.inputs.splice(0, p.inputs.length - 8);
  }
  chat(p: Player, raw: unknown) {
    const now = Date.now(); if (now - p.chatT < 1500) return; p.chatT = now;
    const m = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
    if (process.env.DEV === '1' && m.startsWith('/')) return this.devCommand(p, m);   // 開発用コマンド（本番では無効）
    if (m) this.broadcast({ k: 'chat', n: p.name, m });
  }
  private devCommand(p: Player, m: string) {
    const [cmd, a, b] = m.slice(1).split(/\s+/);
    if (cmd === 'tp' && p.room === this.space) { const d = [...DUNGEONS].sort((x, y) => d2(p, x) - d2(p, y))[0]; Object.assign(p, { x: d.x - 200, y: d.y, vx: 0, vy: 0 }); this.toast(p, `${DUNGEON_LABEL[d.kind]} Lv${d.level} の前へ移動`); }
    else if (cmd === 'goto' && p.room === this.space) Object.assign(p, { x: Number(a) * 100, y: Number(b) * 100, vx: 0, vy: 0 });
    else if (cmd === 'expose') { const b = [...this.boxes.values()].sort((x, y) => d2(p, x) - d2(p, y))[0]; if (b) { b.exposedAt = Date.now() - (a === 'open' ? 6 * 60_000 : 0); this.store.setBoxExposed(b.id, b.exposedAt); } }
    else if (cmd === 'give' && ITEMS[a]) { this.store.tx(() => (this.store as any).add(p.acc, a, 'storage', Number(b) || 1, 'dev')); this.sendProf(p); this.toast(p, `${itemName(a)}×${Number(b) || 1}を倉庫へ`); }
    else this.toast(p, '開発用コマンド: /tp（近くのダンジョンへ） /give アイテムID 個数', false);
  }
  private recalc(p: Player) {
    p.st = shipStats(p.equip);
    p.hp = Math.min(p.hp, p.st.hp);
  }
  private sendProf(p: Player) {
    if (!p.conn) return;
    const a = this.store.account(p.acc);
    const queued = this.queues['1v1'].includes(p) ? '1v1' : this.queues['2v2'].includes(p) ? '2v2' : '';
    const now = Date.now(), boxes = [...this.boxes.values()].filter(b => b.acc === p.acc)
      .map(b => [b.id, Math.round(b.x), Math.round(b.y), b.n, b.exposedAt ? Math.max(0, Math.round((b.exposedAt + BOX_REVEAL_MIN * 60_000 - now) / 1000)) : -1] as [number, number, number, number, number]);
    p.conn.send({ t: 'prof', credits: a.credits, storage: this.store.get(p.acc, 'storage'), equip: p.equip, wins: a.wins, losses: a.losses, queued, fuelLoad: p.fuelLoad, boxes, shopDay: shopDay(), sets: this.store.loadouts(p.acc) });
  }
  private sendMap(p: Player) { p.conn?.send({ t: 'map', found: this.store.discoveries(p.acc) }); }
  /** 近づいたダンジョンを「発見」として記録する（1800以内） */
  private discoverNear(p: Player) {
    const sx = Math.floor(p.x / SECTOR), sy = Math.floor(p.y / SECTOR);
    let any = false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const d of DUNGEONS_BY_SECTOR.get(`${sx + dx},${sy + dy}`) ?? []) {
      if (d2(p, d) > 1800 ** 2 || !this.store.discover(p.acc, d.id)) continue;
      any = true;
      p.ev.push({ k: 'msg', m: `${DUNGEON_LABEL[d.kind]} Lv${d.level} を発見（座標 ${Math.round(d.x / 100)}, ${Math.round(d.y / 100)}）` });
    }
    if (any) this.sendMap(p);
  }
  private sendRoom(p: Player) {
    p.conn?.send({ t: 'room', layout: p.room.layout, dungeon: p.room.dungeon?.id, team: p.team });
  }
  private toast(p: Player, m: string, ok = true) { p.conn?.send({ t: 'toast', m, ok }); }

  private moveTo(p: Player, room: Room, x: number, y: number) {
    p.room.players.delete(p);
    if (!p.room.players.size) p.room.emptySince = Date.now();
    room.players.add(p); p.room = room;
    Object.assign(p, { x, y, vx: 0, vy: 0, docked: false, fac: '', openBox: 0, inv: 3 });   // 部屋に入った直後は3秒無敵
    p.knownB = new Set(); p.knownP = new Set();
    this.sendRoom(p);
  }
  private spawnAtHome(p: Player) {
    const st = STATIONS.find(s => s.id === p.home) ?? STATIONS[0];
    if (p.room !== this.space) this.moveTo(p, this.space, st.x, st.y);
    const a = R() * Math.PI * 2, r = 200 + R() * 200;
    Object.assign(p, { x: st.x + Math.cos(a) * r, y: st.y + Math.sin(a) * r, vx: 0, vy: 0, hp: p.st.hp, en: SHIP.energy, alive: true, rs: 0, fuel: p.fuelLoad, stun: 0, inv: 3 });
  }

  // ======================= その場の行動 =======================
  act(p: Player, m: CAct) {
    if (!p.alive) return;
    const room = p.room;
    if (m.k === 'enter' && room === this.space) {
      const d = findDungeon(Number(m.id)); if (!d || d2(p, d) > INTERACT_RADIUS ** 2) return;
      const r = this.dungeonRoom(d), L = r.layout;
      this.store.markEntered(p.acc, d.id); this.sendMap(p);
      this.moveTo(p, r, L.entry.x, L.entry.y);
      this.toast(p, `${DUNGEON_LABEL[d.kind]} Lv${d.level} に入った。左端の出口から宇宙へ戻れる`);
    } else if (m.k === 'exit' && room.kind === 'dungeon') {
      const L = room.layout; if (!L.exit || d2(p, L.exit) > INTERACT_RADIUS ** 2) return;
      const d = room.dungeon!; this.moveTo(p, this.space, d.x - 260, d.y);
    } else if (m.k === 'open') {
      const c = room.chests.get(Number(m.id)); if (!c || c.opened || d2(p, c) > INTERACT_RADIUS ** 2) return;
      c.opened = true;
      const left = this.loot(p, c.loot);
      if (Object.keys(left).length) this.dropWreck(room, c.x + 40, c.y, left);
      this.near(room, c, { k: 'boom', x: Math.round(c.x), y: Math.round(c.y) });
    } else if (m.k === 'placeBox' || m.k === 'openBox' || m.k === 'packBox') {
      try { this.boxAct(p, m); } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else { console.error(e); this.toast(p, 'うまくいきませんでした', false); } }
      this.sendProf(p);
    } else {
      // 持ち物欄の操作（宇宙でもどこでも）。倉庫(storage)が関わる移動は拠点の中だけ
      try {
        if (m.k === 'protect') this.shipMove(p, String(m.def), 'cargo', 'safe', Number(m.n) || Infinity);
        else if (m.k === 'unprotect') this.shipMove(p, String(m.def), 'safe', 'cargo', Number(m.n) || Infinity);
        else if (m.k === 'move') this.shipMove(p, String(m.def), String(m.from), String(m.to), Number(m.n) || 1);
        else if (m.k === 'equip') this.equipFromCargo(p, String(m.def), m.slot as Slot | undefined);
        else if (m.k === 'unequip') this.unequipToCargo(p, m.slot as Slot);
        else if (m.k === 'drop') this.dropItem(p, String(m.def), Number(m.n) || 1);
        else return;
      } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else { console.error(e); this.toast(p, 'うまくいきませんでした', false); } }
      this.sendProf(p);
    }
  }

  /** 置き場所の間でアイテムを動かす: storage 拠点の倉庫 / cargo 戦利品・物資保管庫 / safe メモリーバンク / ammo 貯蔵タンク（弾薬） */
  private shipMove(p: Player, def: string, from: string, to: string, want: number) {
    const locs = ['storage', 'cargo', 'safe', 'ammo', 'box'];
    if (!ITEMS[def] || !locs.includes(from) || !locs.includes(to) || from === to) throw new Refuse('移せません');
    if ((from === 'storage' || to === 'storage') && p.fac !== 'storage') throw new Refuse('物資保管倉庫は、拠点の「物資保管倉庫」でだけ使えます');
    let boxLoc = '', boxOwner = p.acc, theBox: Box | undefined;
    if (from === 'box' || to === 'box') {
      const b = theBox = this.boxes.get(p.openBox);
      if (!b || !this.canOpenBox(p, b) || p.room !== this.space || d2(p, b) > (INTERACT_RADIUS + 80) ** 2) throw new Refuse('チェストから離れています');
      boxLoc = 'box:' + b.id; boxOwner = b.acc;
      if (b.acc !== p.acc && to === 'box') throw new Refuse('ほかの人のチェストには入れられません（持っていくだけ）');
    }
    const realFrom = from === 'box' ? boxLoc : from, realTo = to === 'box' ? boxLoc : to;
    if ((to === 'ammo' || from === 'ammo') && !isAmmo(def)) throw new Refuse('貯蔵タンクには弾薬だけ入ります');
    const mem: Record<string, Cargo> = { cargo: p.cargo, safe: p.safe, ammo: p.ammo };
    const have = from === 'storage' || from === 'box' ? (this.store.get(from === 'box' ? boxOwner : p.acc, realFrom)[def] ?? 0) : (mem[from][def] ?? 0);
    let n = Math.min(Math.floor(want), have);
    if (n <= 0) throw new Refuse('移せる物がありません');
    if (to === 'cargo') n = canFit(p.cargo, def, n, p.st.cargoSlots, p.st.cargoCap);
    else if (to === 'safe') n = canFit(p.safe, def, n, p.st.bankSlots, p.st.bankCap);
    else if (to === 'ammo') n = canFit(p.ammo, def, n, p.st.tankSlots, p.st.tankCap - fuelKg(p.fuelLoad));
    else if (to === 'storage') n = canFit(this.store.get(p.acc, 'storage'), def, n, CHEST_SLOTS, 1e9);
    else if (to === 'box') n = canFit(this.store.get(p.acc, boxLoc), def, n, BOX_SLOTS, 1e9);
    if (n <= 0) throw new Refuse(to === 'ammo' ? '貯蔵タンクに空きがありません（燃料を減らすと弾薬を多く積めます）' : to === 'safe' ? 'メモリーバンクに空きがありません'
      : to === 'storage' ? `物資保管倉庫がいっぱいです（${CHEST_SLOTS}マス）。多い物はハザードの保管箱へ` : to === 'box' ? `保管箱がいっぱいです（${BOX_SLOTS}マス）` : '戦利品・物資保管庫に空きがありません');
    this.store.tx(() => {
      this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setLoc(p.acc, 'safe', p.safe); this.store.setLoc(p.acc, 'ammo', p.ammo);
      if (boxOwner !== p.acc) this.store.takeFromBox(boxOwner, theBox!.id, def, n, p.acc, realTo);
      else this.store.transfer(p.acc, def, realFrom, realTo, n);
    });
    p.cargo = this.store.get(p.acc, 'cargo'); p.safe = this.store.get(p.acc, 'safe'); p.ammo = this.store.get(p.acc, 'ammo');
    this.recalc(p);
    if (theBox) {
      if (boxOwner !== p.acc) {
        const owner = this.byAccount.get(boxOwner);
        if (owner) this.toast(owner, `保管箱（座標 ${Math.round(theBox.x / 100)}, ${Math.round(theBox.y / 100)}）から ${p.name} が ${itemName(def)}×${n} を持っていった`, false);
        if (!slotsUsed(this.store.get(boxOwner, boxLoc))) {            // 空になったチェストは消える
          this.store.removeBox(boxOwner, theBox.id, 'box-emptied'); this.boxes.delete(theBox.id);
          for (const q of this.players.values()) if (q.openBox === theBox.id) { q.openBox = 0; q.conn?.send({ t: 'box', id: 0, items: {} }); }
          if (owner) this.sendProf(owner);
          return n;
        }
      }
      for (const q of this.players.values()) if (q.openBox === theBox.id) this.sendBox(q);   // 同じチェストを見ている人の画面も更新
    }
    return n;
  }
  /** 戦利品・物資保管庫にある部品を装備する（外れた部品は保管庫へ）。枠を省くと空いている合う枠に付ける */
  private equipFromCargo(p: Player, def: string, slotIn?: Slot) {
    const it = ITEMS[def];
    if (!it?.part) throw new Refuse('装備できないアイテムです');
    if (!p.alive) throw new Refuse('撃墜中は装備を変えられません');
    if (!((p.cargo[def] ?? 0) > 0)) throw new Refuse('戦利品・物資保管庫にありません');
    let slot: Slot | undefined = slotIn && SLOTS.includes(slotIn) ? slotIn : undefined;
    if (!slot) {
      const ok = SLOTS.filter(s => fitsSlot(def, s));
      slot = ok.find(s => !p.equip[s]) ?? ok[0];
      if (!slot) throw new Refuse('付けられる枠がありません');
    }
    if (!fitsSlot(def, slot)) throw new Refuse(it.rearOnly ? `${it.name}は後部の防御枠にだけ付けられます` : `その枠には${KIND_JA[it.part]}の部品を付けられません`);
    const cur = p.equip[slot];
    const after = { ...p.cargo }; after[def]--; if (!after[def]) delete after[def];
    if (cur && canFit(after, cur, 1, p.st.cargoSlots, p.st.cargoCap + 99) < 1) throw new Refuse('外した部品を入れる空きがありません');
    const eq = { ...p.equip, [slot]: def }, ns = shipStats(eq);
    if (ns.equipKg > ns.equipCap + 1e-9) throw new Refuse(`重量限界を超えます（${ns.equipKg}/${ns.equipCap}kg）。先にほかの部品を外してください`);
    if (cur) after[cur] = (after[cur] ?? 0) + 1;
    this.checkHolds(p, ns, after);
    p.cargo = after; p.equip = eq;
    this.store.tx(() => { this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setEquip(p.acc, slot!, def); this.store.log(p.acc, def, 1, 'cargo', 'equip:' + slot, 'equip'); });
    this.recalc(p); this.toast(p, `${it.name}を${SLOT_JA[slot]}に付けた`);
  }
  private unequipToCargo(p: Player, slot: Slot) {
    if (!SLOTS.includes(slot)) throw new Refuse('その枠はありません');
    const cur = p.equip[slot]; if (!cur) return;
    if (!p.alive) throw new Refuse('撃墜中は装備を変えられません');
    const e = { ...p.equip }; delete e[slot]; const ns = shipStats(e);
    if (ns.equipKg > ns.equipCap + 1e-9) throw new Refuse(`外すと重量限界を超えます（${ns.equipKg}/${ns.equipCap}kg）。先にほかの部品を外してください`);
    if (canFit(p.cargo, cur, 1, p.st.cargoSlots, p.st.cargoCap + 99) < 1) throw new Refuse('戦利品・物資保管庫に空きがありません');
    this.checkHolds(p, ns, { ...p.cargo, [cur]: (p.cargo[cur] ?? 0) + 1 });
    p.cargo = { ...p.cargo, [cur]: (p.cargo[cur] ?? 0) + 1 }; p.equip = e;
    this.store.tx(() => { this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setEquip(p.acc, slot, null); this.store.log(p.acc, cur, 1, 'equip:' + slot, 'cargo', 'unequip'); });
    this.recalc(p);
  }
  /** 拡張チップを外すと持ち物欄が狭くなる。中身が入りきらなくなる変更は断る */
  private checkHolds(p: Player, ns: ShipStats, cargo: Cargo) {
    if (slotsUsed(cargo) > ns.cargoSlots || kg(cargo) > ns.cargoCap + 1e-9) throw new Refuse('戦利品・物資保管庫が入りきらなくなります。先に中身を減らしてください');
    if (slotsUsed(p.safe) > ns.bankSlots || kg(p.safe) > ns.bankCap + 1e-9) throw new Refuse('メモリーバンクが入りきらなくなります。先に中身を減らしてください');
    if (slotsUsed(p.ammo) > ns.tankSlots || kg(p.ammo) + fuelKg(p.fuelLoad) > ns.tankCap + 1e-9) throw new Refuse('貯蔵タンクが入りきらなくなります。先に弾薬を減らしてください');
  }
  /** アウトフィッター: 保存した機体のセットを呼び出す。足りない部品は保管庫→倉庫の順に探し、外れた部品は保管庫（入らなければ倉庫）へ */
  private loadSet(p: Player, idx: number) {
    const set = this.store.loadouts(p.acc).find(l => l.i === idx); if (!set) throw new Refuse('そのセットは空です');
    const cargo = { ...p.cargo }, storage = { ...this.store.get(p.acc, 'storage') }, eq: Equip = {}, missing: string[] = [];
    const take = (c: Cargo, d: string) => { if ((c[d] ?? 0) <= 0) return false; c[d]--; if (!c[d]) delete c[d]; return true; };
    const pool = { ...cargo }; for (const s of SLOTS) { const d = p.equip[s]; if (d) pool[d] = (pool[d] ?? 0) + 1; }   // 今付けている部品も使える
    const fromEquip: Cargo = {}; for (const s of SLOTS) { const d = p.equip[s]; if (d) fromEquip[d] = (fromEquip[d] ?? 0) + 1; }
    for (const s of SLOTS) {
      const want = set.equip[s]; if (!want || !fitsSlot(want, s)) continue;
      if (take(fromEquip, want) || take(cargo, want) || take(storage, want)) eq[s] = want; else missing.push(itemName(want));
    }
    for (const [d, n] of Object.entries(fromEquip)) cargo[d] = (cargo[d] ?? 0) + n;   // 使わなくなった部品は保管庫へ
    const ns = shipStats(eq);
    if (ns.equipKg > ns.equipCap + 1e-9) throw new Refuse('重量限界を超えるので呼び出せません');
    // 保管庫に入りきらない部品は倉庫へ
    for (const d of Object.keys(cargo).filter(d => ITEMS[d]?.part)) {
      while ((cargo[d] ?? 0) > 0 && (slotsUsed(cargo) > ns.cargoSlots || kg(cargo) > ns.cargoCap + 1e-9)) {
        if (canFit(storage, d, 1, CHEST_SLOTS, 1e9) < 1) break;
        take(cargo, d); storage[d] = (storage[d] ?? 0) + 1;
      }
    }
    this.checkHolds(p, ns, cargo);
    void pool;
    this.store.tx(() => {
      this.store.setLoc(p.acc, 'cargo', cargo); this.store.setStorage(p.acc, storage);
      for (const s of SLOTS) if (p.equip[s] !== eq[s]) this.store.setEquip(p.acc, s, eq[s] ?? null);
      this.store.log(p.acc, 'loadout', idx, 'outfit', 'equip', 'load-set');
    });
    p.cargo = cargo; p.equip = eq; this.recalc(p);
    this.toast(p, `「${set.name}」を呼び出した${missing.length ? `（足りない部品: ${missing.join('、')}）` : ''}`, !missing.length);
  }

  /** 宇宙に捨てる（残骸コンテナになって、だれでも拾える） */
  private dropItem(p: Player, def: string, n: number) {
    const from = (p.cargo[def] ?? 0) > 0 ? p.cargo : null;
    if (!from || !p.alive) throw new Refuse('捨てられる物がありません');
    n = Math.min(n, from[def]); from[def] -= n; if (!from[def]) delete from[def];
    this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.log(p.acc, def, n, 'cargo', 'wreck', 'drop');
    const id = this.id(), a = p.a + Math.PI;
    p.room.wrecks.set(id, { kind: 4, id, x: p.x + Math.cos(a) * 70, y: p.y + Math.sin(a) * 70, cargo: { [def]: n }, expire: Date.now() + rules.playerDropSec * 1000, noPick: p.id, noPickUntil: Date.now() + 3000 });
    this.recalc(p);
  }

  /** 物資保管倉庫（10マス）に入るか。製作は材料が減る分も考える */
  private storageRoom(p: Player, def: string, n: number, minus: Record<string, number> = {}) {
    const st = { ...this.store.get(p.acc, 'storage') };
    for (const [d, q] of Object.entries(minus)) { st[d] = (st[d] ?? 0) - q; if (st[d] <= 0) delete st[d]; }
    if (canFit(st, def, n, CHEST_SLOTS, 1e9) < n) throw new Refuse(`物資保管倉庫がいっぱいです（${CHEST_SLOTS}マス）。ハザードの保管箱などに移してください`);
  }

  // ======================= ハザードの保管箱 =======================
  private boxAct(p: Player, m: CAct) {
    if (!p.alive) throw new Refuse('撃墜中はできません');
    if (m.k === 'placeBox') {
      if (p.room !== this.space || safeAt(p.x, p.y)) throw new Refuse('保管箱はハザードエリアにだけ置けます');
      const mine = [...this.boxes.values()].filter(b => b.acc === p.acc);
      if (mine.length >= MAX_BOXES) throw new Refuse(`保管箱は${MAX_BOXES}個までです（中身を空にすれば片付けられます）`);
      const c = Math.cos(p.a), s = Math.sin(p.a), x = p.x - c * 90, y = p.y - s * 90;
      if ([...this.boxes.values()].some(b => d2(b, { x, y }) < 400 ** 2)) throw new Refuse('近くに別の保管箱があります');
      if (DUNGEONS.some(d => d2(d, { x, y }) < 700 ** 2) || propHit(x, y, BOX_R + 30)) throw new Refuse('ここには置けません（少し動いてください）');
      const v = Math.floor(R() * WRECK_VARIANTS), rot = R() * Math.PI * 2, id = this.store.addBox(p.acc, x, y, v, rot);
      this.boxes.set(id, { kind: 8, id, acc: p.acc, x, y, v, rot, exposedAt: null, n: 0 });
      this.toast(p, `保管箱を置いた（座標 ${Math.round(x / 100)}, ${Math.round(y / 100)}）。ほかの人には残骸に見えます`);
      return;
    }
    const b = this.boxes.get(Number(m.id));
    if (!b || !this.canOpenBox(p, b)) throw new Refuse('開けられません');
    if (p.room !== this.space || d2(p, b) > (INTERACT_RADIUS + 80) ** 2) throw new Refuse('チェストから離れています');
    if (m.k === 'openBox') { p.openBox = b.id; this.sendBox(p); return; }
    if (b.acc !== p.acc) throw new Refuse('自分の保管箱ではありません');
    if (m.k === 'packBox') {
      if (slotsUsed(this.store.get(p.acc, 'box:' + b.id))) throw new Refuse('中身を空にすると片付けられます');
      this.store.removeBox(p.acc, b.id, 'pack'); this.boxes.delete(b.id); p.openBox = 0; p.conn?.send({ t: 'box', id: 0, items: {} });
      this.toast(p, '保管箱を片付けた');
    }
  }
  /** 持ち主はいつでも。ほかの人は、偽装が解けて5分たった（ただのチェストになった）ら */
  private canOpenBox(p: Player, b: Box) { return b.acc === p.acc || (!!b.exposedAt && Date.now() >= b.exposedAt + BOX_REVEAL_MIN * 60_000); }
  private sendBox(p: Player) {
    const b = this.boxes.get(p.openBox);
    if (!b) { p.conn?.send({ t: 'box', id: 0, items: {} }); return; }
    const items = this.store.get(b.acc, 'box:' + b.id); b.n = slotsUsed(items);
    p.conn?.send({ t: 'box', id: b.id, items, mine: b.acc === p.acc ? 1 : 0 });
  }
  /** 他のプレイヤーの攻撃が当たった → 偽装が解ける */
  private exposeBox(b: Box, by: Player) {
    if (b.exposedAt || by.acc === b.acc) return;
    b.exposedAt = Date.now(); this.store.setBoxExposed(b.id, b.exposedAt);
    this.near(this.space, b, { k: 'msg', m: `残骸の偽装が解けてチェストが現れた！ ${BOX_REVEAL_MIN}分後に開けられる` });
    const owner = this.byAccount.get(b.acc);
    if (owner) { this.toast(owner, `保管箱（座標 ${Math.round(b.x / 100)}, ${Math.round(b.y / 100)}）が攻撃された！ ${BOX_REVEAL_MIN}分後にだれでも開けられるチェストになります`, false); this.sendProf(owner); }
  }
  // ======================= 拠点での操作 =======================
  station(p: Player, m: CStation) {
    if (m.k === 'code') { const c = this.store.makeTransferCode(p.acc); p.conn?.send({ t: 'code', ...c }); return; }   // 引き継ぎコードはどこでも
    if (m.k === 'market') return this.sendMarket(p);
    // 施設ごとにできることが違う。その施設の円の中にいるときだけ
    const need: Partial<Record<CStation['k'], FacKind>> = { move: 'storage', depositAll: 'storage', restock: 'storage', fuel: 'outfit', saveSet: 'outfit', loadSet: 'outfit', nameSet: 'outfit', delSet: 'outfit', craft: 'fab',
      sell: 'trade', buy: 'trade', list: 'trade', buyl: 'trade', cancel: 'trade', queue: 'arena', unqueue: 'arena' };
    const f = need[m.k];
    if (f && p.fac !== f) return this.toast(p, `拠点の「${FAC_LABEL[f]}」でだけ使えます`, false);
    try {
      switch (m.k) {
        case 'move': this.shipMove(p, String(m.def), String(m.from), String(m.to), Number(m.n) || 1); break;
        case 'depositAll': {          // 戦利品・物資保管庫の中身を全部倉庫へ（チェストの「全部入れる」）
          let total = 0, full = false;
          for (const [d, q] of Object.entries(p.cargo)) { try { total += this.shipMove(p, d, 'cargo', 'storage', q); } catch { full = true; } }
          this.toast(p, total ? `${total}個を倉庫に入れた${full ? '（入りきらない物は残した）' : ''}` : full ? `物資保管倉庫がいっぱいです（${CHEST_SLOTS}マス）` : '入れる物がありません', !!total); break;
        }
        case 'restock': {             // 貯蔵タンクに弾薬を入るだけ補充
          const stor = this.store.get(p.acc, 'storage'); let total = 0;
          for (const a of ['ammo_missile', 'ammo_mine']) if (stor[a]) { try { total += this.shipMove(p, a, 'storage', 'ammo', stor[a]); } catch { /* 入らなければ次へ */ } }
          this.toast(p, total ? `弾薬を${total}発積んだ` : '補充できる弾薬がありません（ショップで買えます）', !!total); break;
        }
        case 'fuel': {
          const pct = Math.max(0, Math.min(100, Math.round(Number(m.n) || 0)));
          if (kg(p.ammo) + fuelKg(pct) > p.st.tankCap + 1e-9) throw new Refuse(`貯蔵タンクに入りません（弾薬と燃料で${p.st.tankCap}kgまで）`);
          p.fuelLoad = pct; p.fuel = pct; this.store.setFuelLoad(p.acc, pct); this.recalc(p); break;
        }
        case 'saveSet': case 'nameSet': case 'delSet': {
          const idx = Math.floor(Number(m.n)); if (!(idx >= 0 && idx < LOADOUT_SLOTS)) throw new Refuse('その番号はありません');
          const cur = this.store.loadouts(p.acc).find(l => l.i === idx);
          const name = String(m.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) || cur?.name || `セット${idx + 1}`;
          if (m.k === 'delSet') { this.store.deleteLoadout(p.acc, idx); this.toast(p, `セット${idx + 1}を消した`); break; }
          if (m.k === 'nameSet') { if (!cur) throw new Refuse('先に保存してください'); this.store.saveLoadout(p.acc, idx, name, cur.equip); break; }
          this.store.saveLoadout(p.acc, idx, name, p.equip); this.toast(p, `今の機体を「${name}」に保存した`); break;
        }
        case 'loadSet': this.loadSet(p, Math.floor(Number(m.n))); break;
        case 'craft': {
          const r = RECIPES.find(x => x.id === String(m.def)); if (!r) throw new Refuse('レシピがありません');
          const times = Math.max(1, Math.min(20, (Number(m.n) || 1) | 0));
          this.storageRoom(p, r.out, r.n * times, Object.fromEntries(Object.entries(r.need).map(([d, q]) => [d, q * times])));
          const n = this.store.craft(p.acc, String(m.def), Number(m.n) || 1); this.toast(p, `製作: ${itemName(String(m.def))}×${n}`); break; }
        case 'sell': { const c = this.store.sell(p.acc, String(m.def), Number(m.n) || 1); this.toast(p, `${c}クレジットで売った`); break; }
        case 'buy':
          if (!dailyShop().includes(String(m.def))) throw new Refuse('今日のショップにはありません（日本時間の0時に入れ替わり）');
          this.storageRoom(p, String(m.def), Number(m.n) || 1);
          this.store.buy(p.acc, String(m.def), Number(m.n) || 1); this.toast(p, `${itemName(String(m.def))}を買った（倉庫へ）`); break;
        case 'list': this.store.list(p.acc, String(m.def), Number(m.n) || 1, Number(m.price) || 0); this.toast(p, '取引所に出品した'); this.sendMarket(p); break;
        case 'buyl': {
          const want = this.store.market().find((x: any) => x.id === Number(m.id)) as any; if (want) this.storageRoom(p, want.def, want.qty);
          const l = this.store.buyListing(p.acc, Number(m.id)); this.toast(p, `${itemName(l.def)}×${l.qty}を買った`);
          const seller = this.byAccount.get(l.seller); if (seller) { this.toast(seller, `取引所で${itemName(l.def)}×${l.qty}が${l.price}クレジットで売れた`); this.sendProf(seller); }
          this.sendMarket(p); break; }
        case 'cancel': this.store.cancelListing(p.acc, Number(m.id)); this.sendMarket(p); break;
        case 'queue': this.enqueue(p, m.mode === '2v2' ? '2v2' : '1v1'); break;
        case 'unqueue': for (const q of Object.values(this.queues)) { const i = q.indexOf(p); if (i >= 0) q.splice(i, 1); } break;
      }
    } catch (e) {
      if (e instanceof Refuse) this.toast(p, e.message, false); else { console.error(e); this.toast(p, 'うまくいきませんでした', false); }
    }
    this.sendProf(p);
  }
  private sendMarket(p: Player) {
    p.conn?.send({ t: 'market', list: this.store.market().map(l => ({ id: l.id, name: l.name, def: l.def, qty: l.qty, price: l.price, mine: l.seller === p.acc })) });
  }

  // ======================= コロシアム =======================
  private enqueue(p: Player, mode: '1v1' | '2v2') {
    for (const q of Object.values(this.queues)) { const i = q.indexOf(p); if (i >= 0) q.splice(i, 1); }
    const q = this.queues[mode]; q.push(p);
    const need = mode === '1v1' ? 2 : 4;
    this.toast(p, `コロシアム ${mode} の参加待ち（${q.length}/${need}人）`);
    const ready = q.filter(x => x.conn && x.alive && x.room === this.space && x.combat <= 0);
    if (ready.length < need) return;
    const ps = ready.slice(0, need);
    for (const x of ps) q.splice(q.indexOf(x), 1);
    const room = new Room(`arena${this.id()}`, ARENA);
    this.rooms.set(room.key, room);
    const teams: Player[][] = mode === '1v1' ? [[ps[0]], [ps[1]]] : [[ps[0], ps[3]], [ps[1], ps[2]]];
    room.match = { mode, teams, score: [0, 0], endAt: Date.now() + 180_000, goal: mode === '1v1' ? 5 : 8, over: false };
    teams.forEach((t, ti) => t.forEach((x, i) => {
      x.team = ti + 1; const sp = ARENA_SPAWNS[ti][i % 2];
      this.moveTo(x, room, sp.x, sp.y); Object.assign(x, { hp: x.st.hp, alive: true, combat: 0, inv: 2 });
      this.toast(x, `コロシアム開始！ 先に${room.match!.goal}撃墜したチームの勝ち（持ち物は失いません）`); this.sendProf(x);
    }));
  }
  private endMatch(room: Room) {
    const m = room.match!; if (m.over) return; m.over = true;
    const win = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1;
    m.teams.forEach((t, ti) => t.forEach(x => {
      if (!this.players.has(x.id)) return;
      const w = ti === win; this.store.addResult(x.acc, w, w ? 120 : 20);
      this.toast(x, win < 0 ? '引き分け（20クレジット）' : w ? '勝利！ 120クレジット獲得' : '敗北… 20クレジット');
      x.team = 0; this.spawnAtHome(x); this.sendProf(x);
    }));
    this.rooms.delete(room.key);
  }

  // ======================= ダンジョン =======================
  private dungeonRoom(d: Dungeon) {
    const key = `d${d.id}`; let r = this.rooms.get(key);
    if (r) return r;
    const L = dungeonLayout(d); r = new Room(key, { ...L, title: `${DUNGEON_LABEL[d.kind]} Lv${d.level}` }, d);
    this.rooms.set(key, r);
    const cleared = this.store.dungeonRespawnAt(d.id) > Date.now();
    for (const c of L.chests) { const id = this.id(); r.chests.set(id, { kind: 7, id, x: c.x, y: c.y, opened: cleared, loot: this.chestLoot(d) }); }
    if (!cleared) {
      L.spots.forEach((s, i) => this.spawnEnemy(r!, s.x, s.y, d.level, i % 5 === 4 ? 2 : i % 3 === 2 ? 1 : 0, d));
      this.spawnEnemy(r, L.boss.x, L.boss.y, d.level, 3, d);
    }
    return r;
  }
  private chestLoot(d: Dungeon): Cargo {
    const L = d.level, out: Cargo = {}, add = (k: string, n: number) => { if (n > 0) out[k] = (out[k] ?? 0) + n; };
    const tbl: Record<string, () => void> = {
      planet: () => { add('ore_iron', 4 + L * 2); add('ore_crystal', 1 + (L >> 1)); },
      mining: () => { add('ore_iron', 6 + L * 2); add('ore_crystal', 2 + (L >> 1)); },
      station: () => { add('scrap', 3 + L); add('alloy', 1 + (L >> 2)); },
      military: () => { add('scrap', 2 + L); add('ammo_missile', 3); add('ammo_mine', 2); },
      research: () => { add('circuit', 1 + (L >> 2)); add('core_chip', R() < 0.4 + L * 0.05 ? 1 : 0); },
      derelict: () => { add('scrap', 4 + L); add('ore_iron', 2 + L); },
    };
    tbl[d.kind](); return out;
  }
  private spawnEnemy(room: Room, x: number, y: number, lvl: number, sub: number, d?: Dungeon) {
    const id = this.id(), hp = ENEMY[sub].hp(lvl);
    room.enemies.set(id, { kind: 3, id, x, y, vx: 0, vy: 0, a: R() * 6, hp, max: hp, cd: 1 + R(), cd2: 2, sub, lvl, hx: x, hy: y, phase: R() * 6, stun: 0, dungeon: d });
  }

  // ======================= 1 tick =======================
  step() {
    this.tick++;
    const now = Date.now();
    for (const room of this.rooms.values()) {
      room.grid.clear();
      for (const p of room.players) room.grid.add(p);
      for (const m of [room.enemies, room.wrecks, room.mines, room.missiles, room.chests]) for (const e of m.values()) room.grid.add(e as Entity);
    }
    for (const b of this.boxes.values()) this.space.grid.add(b);
    for (const p of [...this.players.values()]) { try { this.stepPlayer(p, now); } catch (e) { console.error('stepPlayer', p.name, e); } }
    this.wakeSpace(now);
    for (const room of [...this.rooms.values()]) try {
      for (const e of room.enemies.values()) this.stepEnemy(room, e);
      this.stepMissiles(room); this.stepMines(room); this.stepBullets(room);
      for (const w of room.wrecks.values()) if (w.expire < now) room.wrecks.delete(w.id);
      if (room.match && (now > room.match.endAt || room.match.score.some(s => s >= room.match!.goal))) this.endMatch(room);
      if (room.kind === 'dungeon' && !room.players.size && now - room.emptySince > 60_000) this.rooms.delete(room.key);
    } catch (e) { console.error('room', room.key, e); }
    if (this.tick % SNAP_EVERY === 0) this.sendSnapshots();
  }

  /** 1つの枠から撃つ。左翼・右翼の武器は翼の先から出る。手動照準砲だけは狙った方向へ、ほかは機首の向きへ */
  private fireSlot(p: Player, slot: Slot, def: string, i: Input, now: number) {
    const st = ITEMS[def]?.stats; if (!st) return;
    const room = p.room, side = slot === 'atkL' ? -1 : slot === 'atkR' ? 1 : 0;
    const c = Math.cos(p.a), s = Math.sin(p.a);
    const ox = p.x + c * (side ? 14 : 26) - s * side * 22, oy = p.y + s * (side ? 14 : 26) + c * side * 22;   // 翼の先端の位置
    if (st.ammo) {
      if ((p.ammo[st.ammo] ?? 0) <= 0) { if (now - p.warnT > 3000) { p.warnT = now; this.toast(p, `${itemName(st.ammo)}がありません（倉庫から貯蔵タンクへ）`, false); } return; }
      p.ammo[st.ammo]--; if (!p.ammo[st.ammo]) delete p.ammo[st.ammo];
      this.store.setLoc(p.acc, 'ammo', p.ammo);
    }
    p.wcd[slot] = st.cd ?? 0.15;
    if (st.kind === 'bullet') {
      const base = st.aim && Number.isFinite(i.a) ? i.a : p.a;
      const a = base + (R() - 0.5) * 2 * (st.spread ?? 0), ca = Math.cos(a), sa = Math.sin(a), sp = st.speed ?? 900;
      room.bullets.push({ kind: 2, id: this.id(), x: ox + ca * 6, y: oy + sa * 6, vx: ca * sp + p.vx * 0.3, vy: sa * sp + p.vy * 0.3, life: st.life ?? 0.9, owner: p.id, fromPlayer: true, dmg: st.dmg ?? 8, team: p.team });
    } else if (st.kind === 'missile') {
      const id = this.id(); room.missiles.set(id, { kind: 6, id, x: ox, y: oy, vx: c * (st.speed ?? 430), vy: s * (st.speed ?? 430), a: p.a, life: st.life ?? 2.6, owner: p.id, dmg: st.dmg ?? 28, team: p.team });
    } else if (st.kind === 'mine') {
      const id = this.id(); room.mines.set(id, { kind: 5, id, x: p.x - c * 34 - s * side * 22, y: p.y - s * 34 + c * side * 22, owner: p.id, arm: 1, life: st.life ?? 60, dmg: st.dmg ?? 36, r: st.radius ?? 90, team: p.team });
    } else if (st.kind === 'emp') {
      const r2 = (st.radius ?? 380) ** 2;
      for (const e of room.enemies.values()) if (d2(p, e) < r2) e.stun = 3;
      for (const q of room.players) if (q !== p && q.alive && d2(p, q) < r2 && this.canHurt(room, p, q)) { q.stun = 2; this.mark(p, q); }
      this.near(room, p, { k: 'emp', x: Math.round(p.x), y: Math.round(p.y), r: st.radius ?? 380 });
    }
  }
  private env(p: Player): MoveEnv {
    const L = p.room.layout;
    return { w: L.w, h: L.h, walls: L.walls, st: p.st, burnFuel: p.room.kind === 'dungeon' || (p.room.kind === 'space' && !safeAt(p.x, p.y)), stunned: p.stun > 0,
      rocks: p.room === this.space ? propsNear(p.x, p.y, 260).filter(o => o.kind === 0) : undefined };
  }
  private stepPlayer(p: Player, now: number) {
    if (!p.conn && now - p.dcAt > rules.disconnectGraceSec * 1000) return this.remove(p);
    p.combat = Math.max(0, p.combat - DT); p.stun = Math.max(0, p.stun - DT); p.inv = Math.max(0, p.inv - DT);
    if (!p.alive) { p.rs -= DT; if (p.rs <= 0) this.respawn(p); return; }
    const room = p.room;
    const i = p.inputs.shift() ?? p.last; p.last = i; p.ack = Math.max(p.ack, i.s);
    this.recalc(p);                                   // 燃料が減ると軽くなるので毎回計算し直す（画面側の先読みと同じ条件にする）
    stepShip(p, i, DT, this.env(p));
    const safe = room === this.space ? safeAt(p.x, p.y) : null;
    const canFire = !safe && p.stun <= 0 && !(room.match?.over);
    for (const k in p.wcd) p.wcd[k] = Math.max(0, p.wcd[k] - DT);
    // 武器の種類ごとにボタンが1つ。押されたボタンの武器を、付けている枠からそれぞれ撃つ
    weaponGroups(p.equip).forEach((g, gi) => {
      if (!(i.w & (1 << gi)) || !canFire) return;
      for (const slot of g.slots) if ((p.wcd[slot] ?? 0) <= 0) this.fireSlot(p, slot, g.def, i, now);
    });
    // 後部のフレア: 近づいてきたミサイルを自動で撃ち落とす
    p.flareCd = Math.max(0, p.flareCd - DT);
    if (p.st.flare && p.flareCd <= 0 && !safe) {
      const fs = ITEMS.flare.stats!, r2 = (fs.radius ?? 650) ** 2;
      const threat = [...room.missiles.values()].filter(m => m.owner !== p.id && d2(p, m) < r2 && (m.team === 0 || m.team !== p.team || !p.team));
      if (threat.length) {
        p.flareCd = fs.cd ?? 8;
        for (const m of threat) { room.missiles.delete(m.id); this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y) }); }
        this.near(room, p, { k: 'flare', x: Math.round(p.x), y: Math.round(p.y) });
      }
    }
    // 拠点の中心に入ったら修理・給油。倉庫（チェスト）への出し入れは自分で行う
    const fac = safe && p.combat <= 0 ? facilityAt(p.x, p.y) : null;
    p.fac = fac?.kind ?? '';
    const dockNow = fac?.kind === 'dock';
    if (dockNow && !p.docked) {
      if (p.home !== safe!.id) { p.home = safe!.id; this.store.setHome(p.acc, safe!.id); }
      p.hp = p.st.hp; p.fuel = p.fuelLoad; this.recalc(p);
      if (Object.keys(p.cargo).length) p.ev.push({ k: 'msg', m: '拠点に到着。「倉庫」から戦利品をしまえます' });
      this.sendProf(p);
    }
    p.docked = dockNow;
    // 残骸を拾う
    for (const e of room.grid.near(p.x, p.y, 60)) {
      if (e.kind !== 4 || d2(p, e) > 55 ** 2) continue;
      if (e.noPick === p.id && Date.now() < (e.noPickUntil ?? 0)) continue;     // 自分で捨てた直後は拾わない
      e.cargo = this.loot(p, e.cargo);
      if (!Object.keys(e.cargo).length) room.wrecks.delete(e.id);
    }
    if (room === this.space && this.tick % 15 === 0) this.discoverNear(p);
    // 位置とHPを10秒ごとに保存
    if ((p.saveT -= DT) <= 0) { p.saveT = 10; this.store.savePos(p.acc, room === this.space ? p.x : null, room === this.space ? p.y : null, p.hp, p.fuel); }
  }
  /** 積荷に入るだけ入れて、入らなかった分を返す */
  private loot(p: Player, c: Cargo): Cargo {
    let took = 0; const left: Cargo = {};
    for (const [def, qty] of Object.entries(c)) {
      const n = canFit(p.cargo, def, qty, p.st.cargoSlots, p.st.cargoCap);
      if (n > 0) { p.cargo[def] = (p.cargo[def] ?? 0) + n; took += n; this.store.log(p.acc, def, n, 'space', 'cargo', 'loot'); }
      if (qty - n > 0) left[def] = qty - n;
    }
    if (took) { this.store.setLoc(p.acc, 'cargo', p.cargo); this.recalc(p); p.ev.push({ k: 'msg', m: `回収 ${took}個` + (Object.keys(left).length ? '（戦利品・物資保管庫がいっぱい）' : '') }); }
    else if (Object.keys(left).length) p.ev.push({ k: 'msg', m: '戦利品・物資保管庫がいっぱいです' });
    return left;
  }
  /** life = 消えるまでの秒。プレイヤーが落とした物は10分、敵の戦利品は5分 */
  private dropWreck(room: Room, x: number, y: number, cargo: Cargo, life = rules.wreckLifetimeSec) {
    if (!Object.keys(cargo).length) return;
    const id = this.id(); room.wrecks.set(id, { kind: 4, id, x, y, cargo, expire: Date.now() + life * 1000 });
  }
  private respawn(p: Player) {
    const m = p.room.match;
    if (m && !m.over) { const sp = ARENA_SPAWNS[p.team - 1][R() < 0.5 ? 0 : 1]; Object.assign(p, { x: sp.x, y: sp.y, vx: 0, vy: 0, hp: p.st.hp, alive: true, stun: 0, inv: 2 }); return; }
    this.spawnAtHome(p);
  }

  // ======================= 宇宙の敵（眠っているセクターは動かさない） =======================
  private wakeSpace(now: number) {
    for (const p of this.space.players) {
      const sx = Math.floor(p.x / SECTOR), sy = Math.floor(p.y / SECTOR);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) this.sectorSeen.set(`${sx + dx},${sy + dy}`, now);
    }
    for (const [k, t] of this.sectorSeen) {
      if (now - t > 30_000) { this.sectorSeen.delete(k); for (const e of this.space.enemies.values()) if (e.dungeon && sectorOf(e.dungeon.x, e.dungeon.y) === k) this.space.enemies.delete(e.id); continue; }
      for (const dg of DUNGEONS_BY_SECTOR.get(k) ?? []) {
        let n = 0; for (const e of this.space.enemies.values()) if (e.dungeon === dg) n++;
        if (n >= rules.dronesPerDungeon || (this.nextSpawn.get(dg.id) ?? 0) > now) continue;
        this.nextSpawn.set(dg.id, now + 8000);
        const a = R() * Math.PI * 2;
        this.spawnEnemy(this.space, dg.x + Math.cos(a) * 600, dg.y + Math.sin(a) * 600, dg.level, n === 3 && dg.level >= 3 ? 1 : 0, dg);
      }
    }
  }
  private stepEnemy(room: Room, e: Enemy) {
    const T = ENEMY[e.sub];
    if (e.stun > 0) { e.stun -= DT; e.vx *= 0.9; e.vy *= 0.9; e.x += e.vx * DT; e.y += e.vy * DT; return; }
    let tg: Player | null = null, best = T.range ** 2;
    for (const o of room.grid.near(e.x, e.y, T.range)) {
      if (o.kind !== 1 || !o.alive || o.inv > 0 || (room === this.space && safeAt(o.x, o.y))) continue;
      const q = d2(e, o); if (q < best) { best = q; tg = o; }
    }
    e.phase += DT * 0.6;
    let tx: number, ty: number;
    if (tg) { tx = tg.x + Math.cos(e.phase) * T.keep; ty = tg.y + Math.sin(e.phase) * T.keep; e.a = Math.atan2(tg.y - e.y, tg.x - e.x); }
    else { tx = e.hx + Math.cos(e.phase) * 300; ty = e.hy + Math.sin(e.phase) * 300; e.a = Math.atan2(ty - e.y, tx - e.x); }
    const dx = tx - e.x, dy = ty - e.y, l = Math.hypot(dx, dy) || 1, sp = tg ? T.speed : T.speed * 0.5, k = Math.min(1, 3 * DT);
    e.vx += (dx / l * sp - e.vx) * k; e.vy += (dy / l * sp - e.vy) * k;
    e.x += e.vx * DT; e.y += e.vy * DT;
    collide(e, room.layout, e.sub === 3 ? 50 : 22);
    e.cd -= DT; e.cd2 -= DT;
    if (!tg || best > T.range ** 2) return;
    const dmg = T.dmg(e.lvl), shot = (a: number, spd = T.bs) => room.bullets.push({ kind: 2, id: this.id(), x: e.x + Math.cos(a) * 26, y: e.y + Math.sin(a) * 26, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 2, owner: e.id, fromPlayer: false, dmg, team: -1 });
    if (e.cd <= 0) {
      e.cd = T.cd(e.lvl) * (0.85 + R() * 0.3);
      if (e.sub === 2) for (let n = -2; n <= 2; n++) shot(e.a + n * 0.14);
      else if (e.sub === 3) for (let n = -1; n <= 1; n++) shot(e.a + n * 0.1);
      else { const lead = Math.sqrt(best) / T.bs; shot(Math.atan2(tg.y + tg.vy * lead - e.y, tg.x + tg.vx * lead - e.x)); }
    }
    if (e.sub === 3 && e.cd2 <= 0) { e.cd2 = 2.6; for (let n = 0; n < 18; n++) shot(e.phase + n * Math.PI / 9, 380); }
  }

  // ======================= 当たり判定 =======================
  /** attacker（プレイヤー）が victim（プレイヤー）にダメージを与えられるか */
  private canHurt(room: Room, a: Player, v: Player) {
    if (a === v) return false;
    if (room === this.space) return !safeAt(a.x, a.y) && !safeAt(v.x, v.y);
    if (room.match) return !room.match.over && a.team !== v.team;
    return true;                                     // ダンジョンの中は誰でも撃てる
  }
  private mark(a: Player, v: Player) { if (a.room !== this.space) return; a.combat = COMBAT_FLAG_SEC; v.combat = COMBAT_FLAG_SEC; }
  /** src = 攻撃が飛んできた位置。その方向のバリアがダメージを減らす */
  private hurtPlayer(room: Room, v: Player, dmg: number, by: Player | Enemy | null, src?: { x: number; y: number }) {
    if (!v.alive || v.inv > 0) return;
    if (by && by.kind === 1) { if (!this.canHurt(room, by, v)) return; this.mark(by, v); v.lastHitBy = by.id; }
    else if (room === this.space && safeAt(v.x, v.y)) return;
    if (src) {
      const rel = angDiff(Math.atan2(src.y - v.y, src.x - v.x), v.a);          // 0=前 +π/2=右 ±π=後ろ -π/2=左
      const dir = Math.abs(rel) < Math.PI / 4 ? 0 : Math.abs(rel) > Math.PI * 3 / 4 ? 2 : rel > 0 ? 1 : 3;
      const g = v.st.guard[dir]; if (g) { dmg *= 1 - g; this.near(room, v, { k: 'guard', x: Math.round(v.x), y: Math.round(v.y), d: dir, id: v.id }); }
    }
    v.hp -= dmg;
    if (v.hp <= 0) this.killPlayer(room, v, by);
  }
  private hurtEnemy(room: Room, e: Enemy, dmg: number) {
    e.hp -= dmg; if (e.hp > 0) return;
    room.enemies.delete(e.id);
    const L = e.lvl, loot: Cargo = {}, add = (k: string, n: number) => { if (n > 0) loot[k] = (loot[k] ?? 0) + n; };
    const kind = e.dungeon?.kind ?? 'derelict';
    if (e.sub === 3) {
      add('boss_core', 1); add('core_chip', 1 + (L >> 2)); add('circuit', 2); add('alloy', 3 + L);
      this.store.setDungeonCleared(e.dungeon!.id, Date.now() + rules.dungeonRespawnMin * 60_000);
      for (const p of room.players) { p.ev.push({ k: 'msg', m: `${ENEMY[3].name}を撃破！ ダンジョン攻略（${rules.dungeonRespawnMin}分後に復活）` }); this.store.markCleared(p.acc, e.dungeon!.id); this.sendMap(p); }
    } else if (kind === 'mining' || kind === 'planet') { add('ore_iron', 2 + Math.floor(R() * 3) + L); add('ore_crystal', Math.floor(R() * (1 + L / 3))); }
    else if (kind === 'research') { add('scrap', 1 + Math.floor(R() * 2)); add('core_chip', R() < 0.12 + L * 0.03 ? 1 : 0); }
    else { add('scrap', 1 + Math.floor(R() * (2 + L / 2))); add('ore_iron', Math.floor(R() * 3)); if (e.sub === 2) add('alloy', 1); }
    this.dropWreck(room, e.x, e.y, loot);
    this.near(room, e, { k: 'boom', x: Math.round(e.x), y: Math.round(e.y), big: e.sub === 3 ? 1 : undefined });
  }
  private killPlayer(room: Room, v: Player, by: Player | Enemy | null) {
    v.alive = false; v.hp = 0; v.vx = v.vy = 0; v.stun = 0;
    const byName = !by ? '事故' : by.kind === 1 ? by.name : ENEMY[by.sub].name;
    this.near(room, v, { k: 'boom', x: Math.round(v.x), y: Math.round(v.y), big: 1 });
    this.broadcastRoom(room, { k: 'kill', a: byName, v: v.name, x: Math.round(v.x), y: Math.round(v.y) });
    if (room.match) {                                   // コロシアム: 何も失わず3秒後に復活
      v.rs = 3; if (by && by.kind === 1) room.match.score[by.team - 1]++;
      return;
    }
    v.rs = rules.respawnSec;
    const drop: Cargo = {};
    for (const [def, q] of Object.entries(v.cargo)) { const n = Math.floor(q * rules.cargoDropRate); if (n > 0) { drop[def] = n; this.store.log(v.acc, def, n, 'cargo', 'wreck', 'killed'); } }
    for (const [def, q] of Object.entries(v.ammo)) { const n = Math.floor(q * rules.ammoDropRate); if (n > 0) { drop[def] = (drop[def] ?? 0) + n; v.ammo[def] = q - n; if (!v.ammo[def]) delete v.ammo[def]; this.store.log(v.acc, def, n, 'ammo', 'wreck', 'killed'); } }
    v.cargo = {};
    this.store.tx(() => { this.store.setLoc(v.acc, 'cargo', v.cargo); this.store.setLoc(v.acc, 'ammo', v.ammo); this.store.savePos(v.acc, null, null, 0, v.fuel); });
    this.recalc(v);
    this.dropWreck(room, v.x, v.y, drop, rules.playerDropSec);
    v.ev.push({ k: 'msg', m: '撃墜された。戦利品はその場に残った（メモリーバンクは無事）' });
  }
  private stepBullets(room: Room) {
    for (let n = room.bullets.length - 1; n >= 0; n--) {
      const b = room.bullets[n];
      b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
      let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > room.layout.w || b.y > room.layout.h || (room.layout.walls.length > 0 && inWall(room.layout.walls, b.x, b.y));
      if (!dead && room === this.space) {
        if (propHit(b.x, b.y)) dead = true;                       // 小惑星・残骸は弾を止める（遮蔽物）
        else for (const o of room.grid.near(b.x, b.y, 60)) if (o.kind === 8 && d2(b, o) < BOX_R ** 2) {
          dead = true; const by = b.fromPlayer ? this.players.get(b.owner) : undefined; if (by) this.exposeBox(o, by); break;
        }
        if (dead && b.life > 0) this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) });
      }
      if (!dead) for (const e of room.grid.near(b.x, b.y, 60)) {
        if (e.id === b.owner) continue;
        if (e.kind === 1) {
          if (!e.alive || d2(b, e) > (SHIP.radius + BULLET_RADIUS) ** 2) continue;
          if (b.fromPlayer) { const a = this.players.get(b.owner); if (!a || !this.canHurt(room, a, e)) continue; this.hurtPlayer(room, e, b.dmg, a, { x: b.x - b.vx, y: b.y - b.vy }); }
          else this.hurtPlayer(room, e, b.dmg, room.enemies.get(b.owner) ?? null, { x: b.x - b.vx, y: b.y - b.vy });
          this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) }); dead = true; break;
        }
        if (e.kind === 3 && b.fromPlayer) {
          if (d2(b, e) > ((e.sub === 3 ? 50 : 22) + BULLET_RADIUS) ** 2) continue;
          this.hurtEnemy(room, e, b.dmg); this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) }); dead = true; break;
        }
      }
      if (dead) room.bullets.splice(n, 1);
    }
  }
  private stepMissiles(room: Room) {
    for (const m of room.missiles.values()) {
      const owner = this.players.get(m.owner);
      let tg: Entity | null = null, best = 700 ** 2; const h = Math.atan2(m.vy, m.vx);
      for (const o of room.grid.near(m.x, m.y, 700)) {
        const ok = (o.kind === 3) || (o.kind === 1 && o.alive && owner && this.canHurt(room, owner, o));
        if (!ok) continue;
        const q = d2(m, o); if (q < best && Math.abs(angDiff(Math.atan2(o.y - m.y, o.x - m.x), h)) < 1.3) { best = q; tg = o; }
      }
      if (tg) { const nh = h + Math.max(-3 * DT, Math.min(3 * DT, angDiff(Math.atan2(tg.y - m.y, tg.x - m.x), h))), sp = Math.hypot(m.vx, m.vy); m.vx = Math.cos(nh) * sp; m.vy = Math.sin(nh) * sp; }
      m.x += m.vx * DT; m.y += m.vy * DT; m.life -= DT; m.a = Math.atan2(m.vy, m.vx);
      const hitWall = room.layout.walls.length > 0 && inWall(room.layout.walls, m.x, m.y);
      const hit = tg && d2(m, tg) < 30 ** 2;
      if (m.life <= 0 || hitWall || hit) {
        room.missiles.delete(m.id);
        this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y) });
        if (hit && tg!.kind === 3) this.hurtEnemy(room, tg as Enemy, m.dmg);
        if (hit && tg!.kind === 1) this.hurtPlayer(room, tg as Player, m.dmg, owner ?? null, { x: m.x - m.vx, y: m.y - m.vy });
      }
    }
  }
  private stepMines(room: Room) {
    for (const m of room.mines.values()) {
      m.arm -= DT; m.life -= DT;
      if (m.life <= 0) { room.mines.delete(m.id); continue; }
      if (m.arm > 0) continue;
      const owner = this.players.get(m.owner);
      let trig = false;
      for (const o of room.grid.near(m.x, m.y, 60)) {
        if (d2(m, o) > 50 ** 2) continue;
        if (o.kind === 3 || (o.kind === 1 && o.alive && owner && this.canHurt(room, owner, o))) { trig = true; break; }
      }
      if (!trig) continue;
      room.mines.delete(m.id);
      this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y), big: 1 });
      for (const o of room.grid.near(m.x, m.y, m.r)) {
        const d = Math.sqrt(d2(m, o)); if (d > m.r) continue;
        const dmg = Math.round(m.dmg * (1 - d / (m.r * 1.6)));
        if (o.kind === 3) this.hurtEnemy(room, o, dmg);
        else if (o.kind === 1 && owner && this.canHurt(room, owner, o)) this.hurtPlayer(room, o, dmg, owner, m);
      }
    }
  }

  // ======================= 送信 =======================
  private near(room: Room, at: { x: number; y: number }, ev: GameEvent) { for (const p of room.players) if (d2(p, at) < (AOI + 300) ** 2) p.ev.push(ev); }
  private broadcastRoom(room: Room, ev: GameEvent) { for (const p of room.players) p.ev.push(ev); }
  private broadcast(ev: GameEvent) { for (const p of this.players.values()) p.ev.push(ev); }
  private remove(p: Player) {
    this.store.savePos(p.acc, p.room === this.space && p.alive ? p.x : null, p.room === this.space && p.alive ? p.y : null, p.hp, p.fuel);
    p.room.players.delete(p); if (!p.room.players.size) p.room.emptySince = Date.now();
    this.players.delete(p.id); this.byAccount.delete(p.acc);
    this.broadcast({ k: 'msg', m: `${p.name} が離脱しました` });
  }
  private nearHint(p: Player): string {
    const room = p.room;
    if (room === this.space) for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS)) if (o.kind === 8 && this.canOpenBox(p, o) && d2(p, o) < INTERACT_RADIUS ** 2) return `box:${o.id}`;
    if (room === this.space) { for (const d of DUNGEONS) if (Math.abs(d.x - p.x) < INTERACT_RADIUS && Math.abs(d.y - p.y) < INTERACT_RADIUS && d2(p, d) < INTERACT_RADIUS ** 2) return `enter:${d.id}`; }
    else if (room.layout.exit && d2(p, room.layout.exit) < INTERACT_RADIUS ** 2) return 'exit';
    for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS)) if (o.kind === 7 && !o.opened && d2(p, o) < INTERACT_RADIUS ** 2) return `open:${o.id}`;
    return '';
  }
  private sendSnapshots() {
    for (const room of this.rooms.values()) {
      const bgrid = new Grid<Bullet>(); for (const b of room.bullets) bgrid.add(b);
      for (const p of room.players) {
        if (!p.conn) { p.ev.length = 0; continue; }
        const e: Ent[] = [], seenP = new Set<number>();
        for (const o of room.grid.near(p.x, p.y, AOI)) {
          if (d2(p, o) > AOI ** 2) continue;
          const X = Math.round(o.x), Y = Math.round(o.y);
          if (o.kind === 1) {
            if (o === p || !o.alive) continue;
            const ent: Ent = [o.id, 1, X, Y, +o.a.toFixed(2), Math.ceil(100 * o.hp / o.st.hp), o.bst, barrierBits(o.equip), o.team];
            if (!p.knownP.has(o.id)) ent.push('frame', o.color, o.name);
            seenP.add(o.id); e.push(ent);
          } else if (o.kind === 3) e.push([o.id, 3, X, Y, +o.a.toFixed(2), Math.ceil(100 * o.hp / o.max), o.sub]);
          else if (o.kind === 4) e.push([o.id, 4, X, Y, Object.values(o.cargo).reduce((a, b) => a + b, 0)]);
          else if (o.kind === 5) e.push([o.id, 5, X, Y, o.owner]);
          else if (o.kind === 6) e.push([o.id, 6, X, Y, +o.a.toFixed(2), o.owner]);
          else if (o.kind === 7) e.push([o.id, 7, X, Y, o.opened ? 1 : 0]);
          else if (o.kind === 8) {
            const left = o.exposedAt ? Math.max(0, Math.round((o.exposedAt + BOX_REVEAL_MIN * 60_000 - Date.now()) / 1000)) : 0;
            e.push([BOX_ENT + o.id, 8, X, Y, o.v, +o.rot.toFixed(2), o.exposedAt ? 1 : 0, o.acc === p.acc ? 1 : 0, left]);
          }
        }
        const now = new Set<number>(), g: number[] = [];
        for (const b of bgrid.near(p.x, p.y, AOI + 300)) {
          now.add(b.id);
          if (!p.knownB.has(b.id)) { p.knownB.add(b.id); e.push([b.id, 2, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.fromPlayer ? b.owner : 0]); }
        }
        for (const id of p.knownB) if (!now.has(id)) { p.knownB.delete(id); g.push(id); }
        p.knownP = seenP;
        const m = room.match;
        const you: YouState = {
          x: +p.x.toFixed(2), y: +p.y.toFixed(2), vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), a: +p.a.toFixed(3), en: +p.en.toFixed(2), fuel: +p.fuel.toFixed(2),
          hp: Math.ceil(p.hp), alive: p.alive ? 1 : 0, rs: +p.rs.toFixed(1), safe: room === this.space && safeAt(p.x, p.y) ? 1 : 0,
          docked: p.docked ? 1 : 0, inv: +p.inv.toFixed(1), cb: +p.combat.toFixed(1), stun: +p.stun.toFixed(1), wcd: weaponGroups(p.equip).map(g => +Math.max(...g.slots.map(s => p.wcd[s] ?? 0)).toFixed(1)),
          cargo: p.cargo, ammo: p.ammo, safeHold: p.safe, near: this.nearHint(p), fac: p.fac,
          ar: m ? { s0: m.score[0], s1: m.score[1], left: Math.max(0, Math.round((m.endAt - Date.now()) / 1000)), goal: m.goal } : undefined,
        };
        p.conn.send({ t: 'snap', k: this.tick, ack: p.ack, you, e, g, ev: p.ev.splice(0) });
      }
    }
  }
  /** 終了前に全員の位置とHPを保存 */
  saveAll() { for (const p of this.players.values()) this.store.savePos(p.acc, p.room === this.space && p.alive ? p.x : null, p.room === this.space && p.alive ? p.y : null, p.hp, p.fuel); }
  stats() {
    let enemies = 0; for (const r of this.rooms.values()) enemies += r.enemies.size;
    return { tick: this.tick, players: this.players.size, rooms: this.rooms.size, enemies, awakeSectors: this.sectorSeen.size };
  }
}
