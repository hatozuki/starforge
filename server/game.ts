import { NG_MSG, isNg, maskNg } from '../shared/ngwords';
import { AOI, BULLET_RADIUS, COLORS, COMBAT_FLAG_SEC, DT, INTERACT_RADIUS, SECTOR, SHIP, SNAP_EVERY, TICK_HZ } from '../shared/constants';
import { ADREN_MUL, GDRONE_R, bladeAng, gdroneAng, optionPos, WARP_COST, WARP_CD, warpAim, warpDest, angDiff, collide, inWall, stepShip, type Input, type MoveEnv, type ShipState } from '../shared/physics';
import { DUNGEONS, DUNGEON_LABEL, FAC_LABEL, STATIONS, WRECK_VARIANTS, facilityAt, propHit, propsNear, safeAt, cloakVis, sectorOf, type Dungeon, type FacKind } from '../shared/world';
import { REGEN_CAP, REGEN_POOL, bulletFx, SHIELD_REGEN_SEC, RARITY, rollRarity, item, rollKey, baseOf, RECIPES, BOX_REVEAL_MIN, BOX_SLOTS, CHEST_SLOTS, MAX_BOXES, dailyShop, shopDay, ITEMS, KIND_JA, LOADOUT_SLOTS, SLOT_JA, canFit, fitsSlot, fuelKg, isAmmo, itemName, kg, shipStats, slotsUsed, weaponGroups, type Cargo, type Equip, type ShipStats, type Slot, SLOTS, EXTRA_PARENT, isExpander, slotOpen, barrierBits, COOP_MIN, COOP_FF, COOP_ASK_SEC, COOP_MAX, pvpLvMul } from '../shared/defs';
import { ARENA, ARENA_SPAWNS, SPACE, STYLE_JA, dungeonLayout, findDungeon, freeNear, type RoomLayout } from '../shared/rooms';
import type { CAct, CoopMate, CStation, Ent, GameEvent, ServerMsg, YouState } from '../shared/protocol';
import { Grid } from './grid';
import { ENEMY_TYPES, ENEMY_INDEX, ROSTER, SPACE_ROSTER, GEAR, LEVEL, squadsFor, type Attack } from '../shared/enemies';
import { Nav } from './nav';
import { Refuse, type Store } from './db';
import rules from './rules.json' with { type: 'json' };
import { DUNGEON_LOOT, DUNGEON_PART_BIAS, ENEMY_DROP_CHANCE, ENEMY_LOOT, rollDrops } from '../shared/loot';
import { participated, ratingGain, rewardFor, weekEnd, weekKey, REWARD_XP } from '../shared/rank';
/** 報酬のうち倉庫に入らないもの（経験値・スキン） */
const rewardSpecial = (d: string) => d === REWARD_XP || d.startsWith('skin_');
import type { RankRow, STop } from '../shared/protocol';
import { TIER_JA, hasTracer, isMythic, stageOf, ACHIEVEMENTS, RARITY_LV, SKIN_DROP, XP, isSkinItem, levelOf, lvCredits, levelSkinsAt, levelPetsAt, levelAccsAt, levelEmotesAt, emoteDef, canEmote, affLevel, affPerMin, AFF_CLEAR, PET_EMOTES, accDef, accPrice, cleanDeco, type Deco, dailyCos, petDef, petPrice, skinPrice, rollDropSkin, safeFor, skinDef, skinItem, skinOfItem, SKINS, type StatKey } from '../shared/progress';

/** busy: 回線が詰まっている（まだ送れていないデータが多い）。そのときは古くなる画面更新を送らずに待つ */
export interface Conn { send(m: ServerMsg): void; close(): void; busy?(): boolean; }

/** 自分の状態のうち、あまり変わらない物（変わった時だけ送る） */
/** セーフティにこの秒数いると透明化 */
const CLOAK_SEC = 60;
const SLOW_YOU = ['uc', 'ck', 'lost', 'stg', 'sh', 'afk', 'wcd', 'cargo', 'ammo', 'safeHold', 'near', 'fac', 'safe', 'docked', 'alive', 'rs', 'inv', 'cb', 'stun', 'ar', 'hp'];
/** 敵の位置を覚えておくtick数（約0.5秒。ラグの補正はここまで） */
const HIST = 24;   // 過去の位置を覚えるティック数（0.8秒。遅い回線でも巻き戻せる）
/** 入力が途切れたとき、その機体の計算を待つ最大tick数（200ミリ秒） */
const HOLD_TICKS = 15;
export interface Player extends ShipState {
  dev?: string;   // 遊んでいる端末 PC / MO
  kind: 1; id: number; acc: number; name: string; color: string; room: Room;
  /** 2026-12-19 追加の装備: ガトリングの回転・オプションの間隔・全方位シールド（残り・最後に受けた時刻）・位相シールドの残り待ち・カウンター装甲（向きごと）・
   *  体当たり・刃が当たった時刻（相手ごと）・吸収した量・アドレナリンの残り・フェイズダッシュの無敵・迎撃ドローンの待ち・見た目の印 */
  spin?: Record<string, number>; optT?: number; oshV?: number; oshT?: number; phaseT?: number; reactT?: number[]; ramHit?: Map<number, number>; orbHit?: Map<number, number>;
  leechUsed?: number; adrT?: number; phaseDash?: number; gdT?: number; gearC?: number;
  hp: number; inv: number; alive: boolean; rs: number; wcd: Record<string, number>; chg?: Record<string, number>; flareCd: number; stun: number;
  cargo: Cargo; ammo: Cargo; safe: Cargo; equip: Equip; st: ShipStats; home: number; docked: boolean; fac: FacKind | ''; openBox: number; fuelLoad: number;
  inputs: Input[]; last: Input; ack: number; combat: number; conn: Conn | null; dcAt: number; ev: GameEvent[];
  knownB: Set<number>; knownP: Set<number>; team: number; /** 協力の状態を送ったか */ coopSent?: boolean; saveT: number; chatT: number; /** 最後に「入力中」を配った時刻 */ typT?: number; warnT: number; lastHitBy: number; credit: number; starve: number; owed?: number; idle?: number; rttMs?: number; bp?: number; /** 撃墜された時に残ったロストボックス（ドロップ品） */ lost?: { room: Room; id: number; x: number; y: number; exp: number; d: number }; pdCd?: number; autoT?: number; magT?: number; useCd?: Record<string, number>; openDrop?: number; /** 直してもらう必要がある名前・ID（あれば遊べない） */ fix?: { name?: string; id?: string }; renameT?: number; /** レベル・選んだスキン（輝く個体か）・出撃してからの撃墜数（ミシックの進化） */ lvl?: number; skin?: number; shiny?: boolean; streak?: number; /** 連れているペット（-1 なし）・その子につけた名前・付けているアクセサリー */ pet?: number; petNick?: string; petDeco?: Deco[]; /** 最後にペットのエモートをした時刻 */ emoT?: number; /** この1分で実際に操作していた秒（好感度は遊んでいる時だけ上がる） */ actSec?: number; /** この出撃で自己修復が直した量 */ regenUsed?: number; /** シールドの残り（undefined=満タン）・割れているか・最後に攻撃を受けた時刻 */ sh?: number; shBroke?: boolean; hitAt?: number; token?: string; lagMs?: number; /** セーフティに入った時刻・透明化しているか */ safeIn?: number; cloak?: boolean; /** ワープ: ためている残り秒・前にブーストを押していたか・次に使えるまで */ /** 戦闘中（攻撃した・受けた）の残り秒。この間は回復・燃料補給ができない */ fight?: number; /** 拠点の外で使った回数（修理キット・燃料缶）。拠点に戻ると0 */ uses?: { heal: number; fuel: number }; /** 過去の位置（弾の当たり判定の巻き戻し用） */ tr?: Float32Array; warpT?: number; warpEnd?: number; /** ワープの狙い（機体から）と、まわりに知らせた狙い */ wTx?: number; wTy?: number; wSent?: [number, number]; wSentT?: number; wbp?: number; warpCd?: number;
  /** 前回その人に送った中身（変わっていない物は送らない） */ sentE?: Map<number, string>; sentY?: Record<string, string>; snapN?: number;
}
/** lag = 撃った人の画面の遅れ（tick）。敵には、その人の画面に見えていた位置でも当たる（ラグの補正） */
interface Bullet { kind: 2; id: number; /** 見た目の種類（bulletFx） */ fx?: number; /** 曲がる・加速する弾: 曲がる速さ・加速・出た時の位置と速度・経過秒 */ w?: number; ac?: number; x0?: number; y0?: number; vx0?: number; vy0?: number; age?: number; /** 時間で破裂する弾 */ split?: { at: number; n: number; spd: number; fx: number; dmg: number; aoe?: number }; x: number; y: number; vx: number; vy: number; life: number; owner: number; fromPlayer: boolean; dmg: number; team: number; lag?: number;
  /** 貫通できる残り・爆発範囲・止める秒・連鎖の数・もう当たった相手 */ pierce?: number; aoe?: number; stun?: number; chain?: number; hit?: number[];
  /** 消えた所に残す場（ナパーム・重力弾） */ zone?: { z: 0 | 1; r: number; t: number; dps: number; knock: number }; }
interface Mine { kind: 5; id: number; x: number; y: number; owner: number; arm: number; life: number; dmg: number; r: number; team: number; }
interface Missile { kind: 6; id: number; x: number; y: number; vx: number; vy: number; a: number; life: number; owner: number; dmg: number; team: number; aoe?: number;
  /** 見た目と動き（0 ミサイル 1 ホーミングレーザー 2 リッパーディスク）・曲がる速さ・経過秒・戻り中・当たった時刻（相手ごと） */ v?: number; turn?: number; age?: number; back?: boolean; hits?: Map<number, number>; }
/** 残る場（ナパームの炎・重力の渦） */
interface Zone { x: number; y: number; r: number; t: number; dps: number; owner: number; z: 0 | 1; knock: number; tick: number; }
/** t = 敵の種類（shared/enemies.ts の番号）、gr = 使っている装備のレアリティ(0〜4)、cds = 攻撃ごとの待ち時間 */
interface Enemy { kind: 3; id: number; x: number; y: number; vx: number; vy: number; a: number; hp: number; max: number; cds: number[]; t: number; gr: number; sp: number; blink: number; shielded: boolean; spin: number; lvl: number; hx: number; hy: number; phase: number; stun: number; dungeon?: Dungeon; tr?: Float32Array;
  /** 遅れて出る弾（予告・なぎ払い）・突進（予告の残り・突進の残り・向き）・本気モード・呼んだ親・回りこむ向き・すれ違いの目標・動けていない時間 */
  pend?: { t: number; a: number; spd: number; dmg: number; fx: number }[]; dashW?: number; dashT?: number; dashA?: number; dashDmg?: number; rage?: boolean; parent?: number; side?: number; sx?: number; sy?: number; stT?: number; stuck?: number; lx?: number; ly?: number; }
/** roll = 敵の落とし物。部品は拾った瞬間にレアリティと個体値が決まる（値が大きいほど良い物が出やすい） */
interface Wreck { kind: 4; id: number; x: number; y: number; cargo: Cargo; expire: number; noPick?: number; noPickUntil?: number; roll?: number; seen?: Set<number>; }
interface Chest { kind: 7; id: number; x: number; y: number; opened: boolean; loot: Cargo; }
/** ハザードに置いた保管箱。ほかの人には宇宙施設の残骸に見える。攻撃されると偽装が解け、5分後に中身が残骸として出てくる */
export interface Box { kind: 8; id: number; acc: number; x: number; y: number; v: number; rot: number; exposedAt: number | null; n: number; }
type Entity = Player | Enemy | Wreck | Mine | Missile | Chest | Box;
const BOX_R = 46;
/** 保管箱の番号はDBの番号なので、ほかの実体の番号と重ならないようにずらして送る */
const BOX_ENT = 1_000_000_000;
/** 敵が落とす部品の候補 */
/** 拠点の外で使える回数（修理キット・燃料缶それぞれ） */
const USE_LIMIT = 3;
/** 攻撃した・受けたあと、回復・燃料補給・施設が使えない秒 */
const FIGHT_SEC = 8;
const fightLeft = (p: Player) => Math.max(p.combat, p.fight ?? 0);
const inFight = (p: Player) => fightLeft(p) > 0;
/** 1回の製作で作れる最大の回数 */
const CRAFT_MAX = 50;
const DROP_PARTS = Object.keys(ITEMS).filter(d => ITEMS[d].part && ITEMS[d].price > 0);
interface Match { mode: '1v1' | '2v2'; teams: Player[][]; score: [number, number]; endAt: number; goal: number; over: boolean; }

/** バリアを付けている方向（1前 2右 4後ろ 8左）。ほかのプレイヤーにも見える */
const IDLE: Input = { s: 0, mx: 0, my: 0, a: 0, w: 0, b: 0 };
/** この秒数のあいだ動かない（移動・攻撃・ブーストをしない）と、放置中として無敵になる */
export const AFK_SEC = 60;
const afk = (p: { idle?: number }) => (p.idle ?? 0) >= AFK_SEC;
const mustFix = (p: { fix?: { name?: string; id?: string } }) => !!(p.fix?.name !== undefined || p.fix?.id !== undefined);
/** 名前の形をそろえる（制御文字・タグの記号を取り、12文字まで） */
const cleanName = (raw: unknown) => String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12) || 'パイロット';
const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const R = Math.random;
/** チャット（公開・個人）を続けて送れる間隔 */
const CHAT_GAP_MS = 1000;
const DUNGEONS_BY_SECTOR = new Map<string, Dungeon[]>();
for (const d of DUNGEONS) { const k = sectorOf(d.x, d.y); (DUNGEONS_BY_SECTOR.get(k) ?? DUNGEONS_BY_SECTOR.set(k, []).get(k)!).push(d); }
/** 曲がる弾（w: 回る速さ）・加速する弾（ac: 1秒ごとに初速の何倍ずつ速くなるか）の、出てから t 秒後の位置 */
/** オーバードライブコア: HPが40%より少ない時 */
const pinch = (p: Player) => p.st.overdrive > 1 && p.hp < p.st.hp * 0.4;
function curvePos(b: { x0?: number; y0?: number; vx0?: number; vy0?: number; w?: number; ac?: number }, t: number): [number, number] {
  const x0 = b.x0!, y0 = b.y0!, vx = b.vx0!, vy = b.vy0!;
  if (b.w) { const w = b.w, s = Math.sin(w * t), c = 1 - Math.cos(w * t); return [x0 + (vx * s - vy * c) / w, y0 + (vy * s + vx * c) / w]; }
  const k = t + (b.ac ?? 0) * t * t / 2; return [x0 + vx * k, y0 + vy * k];
}
export class Room {
  players = new Set<Player>();
  bullets: Bullet[] = [];
  enemies = new Map<number, Enemy>();
  wrecks = new Map<number, Wreck>();
  mines = new Map<number, Mine>();
  missiles = new Map<number, Missile>();
  zones: Zone[] = [];
  chests = new Map<number, Chest>();
  grid = new Grid<Entity>();
  emptySince = 0; bornAt = Date.now();
  match?: Match;
  constructor(public key: string, public layout: RoomLayout, public dungeon?: Dungeon) {}
  get kind() { return this.layout.kind; }
  private _nav?: Nav;
  /** 壁を回りこむ道さがし（壁のある部屋だけ） */
  get nav() { return (this._nav ??= new Nav(this.layout.w, this.layout.h, this.layout.walls)); }
}

export class World {
  tick = 0; nextId = 1;
  players = new Map<number, Player>();
  byAccount = new Map<number, Player>();
  /** 協力グループ（番号 → メンバーと終わる時刻）と、アカウント → グループの番号 */
  coopG = new Map<number, { members: Set<number>; until: number }>(); coopOf = new Map<number, number>(); nextGid = 1;
  /** 届いている協力申請（申請された人 → 申請した人 → 期限） */
  coopAsk = new Map<number, Map<number, number>>();
  rooms = new Map<string, Room>();
  space: Room;
  nextSpawn = new Map<number, number>();
  sectorSeen = new Map<string, number>();
  queues: Record<'1v1' | '2v2', Player[]> = { '1v1': [], '2v2': [] };
  boxes = new Map<number, Box>();
  /** 週間ランキング: 今の週・1位（毎回DBを引かないよう覚えておく）・まだ書いていない与ダメージ */
  week = weekKey(); top1: RankRow | null = null; private dmgBuf = new Map<number, number>();
  constructor(private store: Store) {
    this.space = new Room('space', SPACE); this.rooms.set('space', this.space);
    { const n = this.store.scrubNames(); if (n) console.log(`使えない言葉の名前を ${n} 件、預かりの名前にしました`); }
    this.weekCheck(); this.refreshTop();
    this.loadWorld();
    for (const r of store.coopAll()) {
      let g = this.coopG.get(r.gid); if (!g) this.coopG.set(r.gid, g = { members: new Set(), until: r.until });
      g.members.add(r.acc); g.until = Math.max(g.until, r.until); this.coopOf.set(r.acc, r.gid); this.nextGid = Math.max(this.nextGid, r.gid + 1);
    }
    for (const b of store.boxes()) this.boxes.set(b.id, { kind: 8, id: b.id, acc: b.account_id, x: b.x, y: b.y, v: b.v, rot: b.rot, exposedAt: b.exposed_at, n: slotsUsed(store.get(b.account_id, 'box:' + b.id)) });
  }
  private id() { return this.nextId++; }

  // ======================= 接続 =======================
  join(conn: Conn, token: string | undefined, code: string | undefined, rawName: unknown, rawColor: unknown, rawHull: unknown, rawDev?: unknown) {
    const dev = rawDev === 'mo' ? 'MO' : 'PC';   // 遊んでいる端末（スマホ・タブレットは MO）
    const name0 = cleanName(rawName), badName = isNg(name0), name = badName ? 'パイロット' : name0;   // 使えない言葉の名前は預かりの名前にして、直すまで遊べない
    const color = (COLORS as readonly string[]).includes(String(rawColor)) ? String(rawColor) : 'blue';
    void rawHull;                                       // 機体は全員共通になった（古い画面から来ても無視）
    const acc = this.store.login(token, code, name, color, 'frame');
    let p = this.byAccount.get(acc.id);
    if (p) {
      // 同じ口座で別の端末から入ったら、前の端末は切る（自動でつなぎ直して取り合いにならないよう、理由を伝える）
      if (p.conn && p.conn !== conn) { p.conn.send({ t: 'err', m: 'ほかの端末で同じ口座にログインしたため、この端末は切断しました。こちらで続けるには「出撃」を押してください。' }); p.conn.close(); }
      // ack=0: 画面を開き直すと入力の通し番号が1から始まるので、受け取り済みの番号も戻す（戻さないと操作が全部捨てられる）
      Object.assign(p, { lvl: levelOf(this.store.xpOf(acc.id)).lv, skin: this.store.skinSel(acc.id), shiny: this.store.isShiny(acc.id, this.store.skinSel(acc.id)), pet: this.store.petSel(acc.id) }); p.petNick = this.store.petNick(acc.id, p.pet ?? -1); p.petDeco = cleanDeco(this.store.petDeco(acc.id, p.pet ?? -1));
      for (const q of this.players.values()) q.knownP.delete(p.id);   // 入り直したら（端末・名前・色が変わっているかも）周りの人へ名前などを送り直す
      Object.assign(p, { conn, dcAt: 0, dev, name, color, inputs: [], last: { ...IDLE, a: p.a }, ack: 0, knownB: new Set(), knownP: new Set(), credit: 1, starve: 0, idle: 0, openDrop: 0, sentE: new Map(), sentY: {} });
    } else {
      const row = this.store.account(acc.id);
      p = {
        kind: 1, id: this.id(), acc: acc.id, dev, name, color, room: this.space, x: 0, y: 0, vx: 0, vy: 0, a: 0, en: SHIP.energy, bst: 0, fuel: row.fuel ?? 100,
        hp: 1, inv: 3, alive: true, rs: 0, wcd: {}, flareCd: 0, stun: 0,
        cargo: this.store.get(acc.id, 'cargo'), ammo: this.store.get(acc.id, 'ammo'), safe: this.store.get(acc.id, 'safe'), equip: this.store.equip(acc.id),
        st: shipStats({}), home: row.home, docked: false, fac: '', openBox: 0, fuelLoad: row.fuel_load ?? 100, inputs: [], last: { ...IDLE }, ack: 0, combat: 0, conn, dcAt: 0, ev: [],
        knownB: new Set(), knownP: new Set(), team: 0, saveT: 0, chatT: 0, warnT: 0, lastHitBy: 0, credit: 1, starve: 0,
        lvl: levelOf(this.store.xpOf(acc.id)).lv, skin: this.store.skinSel(acc.id), shiny: this.store.isShiny(acc.id, this.store.skinSel(acc.id)), streak: 0, pet: this.store.petSel(acc.id), petNick: this.store.petNick(acc.id, this.store.petSel(acc.id)), petDeco: cleanDeco(this.store.petDeco(acc.id, this.store.petSel(acc.id))),
      };
      this.recalc(p);
      p.hp = Math.min(p.st.hp, row.hp ?? p.st.hp);
      this.players.set(p.id, p); this.byAccount.set(acc.id, p);
      { const L = this.pendingLost.get(acc.id), r = L && this.rooms.get(L.key); if (L && r?.wrecks.has(L.id)) p.lost = { room: r, id: L.id, x: L.x, y: L.y, exp: L.exp, d: L.d }; this.pendingLost.delete(acc.id); }   // 再起動の前のロストボックス
      this.space.players.add(p);
      if (row.pos_x != null && p.hp > 0) { p.x = row.pos_x; p.y = row.pos_y; } else this.spawnAtHome(p);
      this.broadcast({ k: 'msg', m: `${name} が接続しました` });
    }
    p.token = acc.token;
    conn.send({ t: 'welcome', id: p.id, token: acc.token, name, color, acc: p.acc });
    conn.send({ t: 'chatlog', list: this.store.chatLog() });   // 24時間分のチャット
    conn.send({ t: 'dmlog', list: this.store.dmsOf(p.acc) });   // 7日分の個人チャット
    { const al = this.store.takeAlerts(p.acc); if (al.length) conn.send({ t: 'alert', list: al }); }   // いない間に起きた保管箱のこと
    // 名前・ログインIDに使えない言葉があれば、直すまで遊べない
    p.fix = {}; if (badName) p.fix.name = name0; const lid = this.store.acctInfo(p.acc).loginId; if (lid && isNg(lid)) p.fix.id = lid;
    this.sendFix(p);
    this.syncRewards(p);
    this.sendRoom(p); this.sendProf(p); this.sendMap(p);
    this.onlineDirty = true;
    return p;
  }
  disconnect(p: Player, conn: Conn) {
    if (p.conn !== conn) return;
    p.conn = null; p.dcAt = Date.now(); p.inputs = []; p.last = { ...IDLE, a: p.a }; this.onlineDirty = true;
    this.leaveQueues(p);
  }
  input(p: Player, m: any) {
    const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const a = n(m.a, p.a), i: Input = { s: n(m.s, 0) | 0, mx: n(m.mx, 0), my: n(m.my, 0), a, w: n(m.w, 0) & 7, b: m.b ? 1 : 0, t: n(m.t2, a) };
    if (typeof m.wx === 'number' && typeof m.wy === 'number' && Number.isFinite(m.wx) && Number.isFinite(m.wy)) { i.wx = Math.max(-5000, Math.min(5000, m.wx)); i.wy = Math.max(-5000, Math.min(5000, m.wy)); }
    if (i.s <= p.ack) return;
    if (mustFix(p)) { i.mx = i.my = 0; i.w = 0; i.b = 0; }   // 名前・IDを直すまでは動けない
    p.inputs.push(i);
    if (p.inputs.length > 12) p.inputs.splice(0, p.inputs.length - 12);
  }
  chat(p: Player, raw: unknown) {
    if (mustFix(p)) return;
    const now = Date.now(); if (now - p.chatT < CHAT_GAP_MS) { this.toast(p, '送信が早すぎます。少し待ってから送ってください', false); return; } p.chatT = now;
    const m = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
    if (process.env.DEV === '1' && m.startsWith('/')) return this.devCommand(p, m);   // 開発用コマンド（本番では無効）
    if (!m) return;
    const mm = maskNg(m);   // 不適切な言葉は伏字にして残す・配る
    const at = Date.now();
    this.store.addChat(p.acc, p.name, p.lvl ?? 1, mm, at, p.dev ?? 'PC');
    this.broadcast({ k: 'chat', n: p.name, lv: p.lvl ?? 1, m: mm, at, d: p.dev ?? 'PC', a: p.acc });
  }
  /**
   * チャットの「入力中」: 公開チャットなら参加中の全員へ名前つきで、個人チャットなら相手にだけ配る（中身は送らない）。
   * 入力中は画面が数秒ごとに送り直し、届かなくなると相手の画面で消える。配るのは1.5秒に1回まで
   */
  typing(p: Player, toRaw: unknown, onRaw: unknown) {
    if (mustFix(p)) return;
    const on: 0 | 1 = onRaw ? 1 : 0, now = Date.now();
    if (on && now - (p.typT ?? 0) < 1500) return;
    p.typT = on ? now : 0;
    const to = Number(toRaw) || 0;
    if (to) { if (!Number.isInteger(to) || to === p.acc) return; for (const q of this.players.values()) if (q.acc === to && q.conn) q.conn.send({ t: 'typ', f: p.acc, on }); }
    else for (const q of this.players.values()) if (q !== p && q.acc !== p.acc && q.conn) q.conn.send({ t: 'typ', a: p.acc, n: p.name, on });
  }
  /** 個人チャット: 相手（アカウント）を指定して送る。相手がいなくても残しておき、次に来た時に読める */
  dm(p: Player, toRaw: unknown, raw: unknown) {
    if (mustFix(p)) return;
    const to = Number(toRaw); if (!Number.isInteger(to) || to <= 0) return;
    if (to === p.acc) return this.toast(p, '自分には送れません', false);
    const now = Date.now(); if (now - p.chatT < CHAT_GAP_MS) { this.toast(p, '送信が早すぎます。少し待ってから送ってください', false); return; } p.chatT = now;
    const m = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80); if (!m) return;
    // 送れる相手: いま参加中の人か、前に個人チャットをしたことがある人だけ（でたらめな番号で、知らない人へ送ったり名前を調べたりできないように）
    const on = [...this.players.values()].find(q => q.acc === to && q.conn), acc = on ? null : this.store.dmTalked(p.acc, to) ? this.store.account(to) : null;
    const toName = on?.name ?? acc?.name; if (!toName) return this.toast(p, '相手が見つかりません（参加中の人か、前に話したことのある人にだけ送れます）', false);
    const mm = maskNg(m), row: [number, number, string, number, string, string, string] = [now, p.acc, p.name, to, toName, mm, p.dev ?? 'PC'];
    this.store.addDm(p.acc, to, p.name, toName, mm, now, p.dev ?? 'PC');
    for (const q of this.players.values()) if (q.acc === p.acc || q.acc === to) q.conn?.send({ t: 'dm', r: row });
  }
  private devCommand(p: Player, m: string) {
    const [cmd, a, b] = m.slice(1).split(/\s+/);
    if (cmd === 'tp' && p.room === this.space) { const d = [...DUNGEONS].sort((x, y) => d2(p, x) - d2(p, y))[0]; Object.assign(p, { x: d.x - 200, y: d.y, vx: 0, vy: 0 }); this.toast(p, `${DUNGEON_LABEL[d.kind]} Lv${d.level} の前へ移動`); }
    else if (cmd === 'goto' && p.room === this.space && Number.isFinite(Number(a)) && Number.isFinite(Number(b))) Object.assign(p, { x: Number(a) * 100, y: Number(b) * 100, vx: 0, vy: 0 });
    else if (cmd === 'dg') { const d = DUNGEONS.filter(x => x.kind === a).sort((x, y) => Math.abs(x.level - (Number(b) || 3)) - Math.abs(y.level - (Number(b) || 3)))[0]; if (d) { this.store.setDungeonCleared(d.id, 0); this.rooms.delete(`d${d.id}`); const r = this.dungeonRoom(d); this.moveTo(p, r, r.layout.entry.x, r.layout.entry.y); } }
    else if (cmd === 'warp' && p.room !== this.space) { Object.assign(p, { x: Number(a), y: Number(b), vx: 0, vy: 0 }); }
    else if (cmd === 'expose') { const b = [...this.boxes.values()].sort((x, y) => d2(p, x) - d2(p, y))[0]; if (b) { b.exposedAt = Date.now() - (a === 'open' ? 6 * 60_000 : 0); this.store.setBoxExposed(b.id, b.exposedAt); } }
    else if (cmd === 'give' && ITEMS[a]) {   // 試験用: /give 品 数 [レア度] [cargo]（cargo を付けると手持ちへ）
      const ws = m.split(/\s+/), rr = ws[3] && ws[3] !== 'cargo' ? Number(ws[3]) : undefined, to = ws.includes('cargo') ? 'cargo' : 'storage', n = Number(b) || 1;
      if (to === 'cargo') { for (let i = 0; i < (ITEMS[a].part ? n : 1); i++) { const k = rollKey(a, R, 0, rr); p.cargo[k] = (p.cargo[k] ?? 0) + (ITEMS[a].part ? 1 : n); } this.store.setLoc(p.acc, 'cargo', p.cargo); this.recalc(p); }
      else this.store.tx(() => { if (ITEMS[a].part) for (let i = 0; i < n; i++) (this.store as any).add(p.acc, rollKey(a, R, 0, rr), 'storage', 1, 'dev'); else (this.store as any).add(p.acc, a, 'storage', n, 'dev'); });
      this.sendProf(p); this.toast(p, `${itemName(a)}×${n}を${to === 'cargo' ? '手持ち' : '倉庫'}へ`);
    }
    else if (cmd === 'drop') this.dropWreck(p.room, p.x + 60, p.y, { barrier: 1, laser_mk2: 1, scrap: 4, ore_iron: 6 }, 300, 3);
    else if (cmd === 'afk') p.idle = AFK_SEC;
    else if (cmd === 'xp') this.gainXp(p, Number(a) || 1000);
    else if (cmd === 'enemy') { this.spawnEnemy(p.room, p.x + 420, p.y - 100, Number(b) || 1, ENEMY_INDEX.has(a) ? a : 'sentry'); const e = [...p.room.enemies.values()].at(-1)!; if (m.includes('rage')) e.hp = e.max * 0.45; }
    else if (cmd === 'god') p.inv = 9999;
    else if (cmd === 'skin') { this.store.addSkin(p.acc, Number(a)); this.setSkin(p, Number(a)); this.sendProf(p); }
    else if (cmd === 'skins') { for (let i = 0; i < 300; i += 3) this.store.addSkin(p.acc, i); this.sendProf(p); }
    else if (cmd === 'aff') { const pt = p.pet ?? -1; if (pt >= 0) this.petAffGain(p, Number(a) || 100); }
    else if (cmd === 'acc') { for (const x of String(a) === 'all' ? Array.from({ length: 900 }, (_, i) => i) : [Number(a)]) this.store.addAcc(p.acc, x); this.sendProf(p); }
    else if (cmd === 'pet') { this.store.addPet(p.acc, Number(a)); this.store.setPet(p.acc, Number(a)); p.pet = Number(a); p.petNick = this.store.petNick(p.acc, p.pet); p.petDeco = cleanDeco(this.store.petDeco(p.acc, p.pet)); for (const q of this.players.values()) q.knownP.delete(p.id); this.sendProf(p); }
    else if (cmd === 'cr') { this.store.addCredits(p.acc, Number(a) || 10000); this.sendProf(p); }
    else if (cmd === 'hurt') { p.inv = 0; this.hurtPlayer(p.room, p, Number(a) || 10, null, { x: p.x + Math.cos(p.a) * 100, y: p.y + Math.sin(p.a) * 100 }); }
    else if (cmd === 'bar') { p.equip = { ...p.equip, defC: 'barrier' }; this.recalc(p); this.sendProf(p); }
    else if (cmd === 'ping') (this as any).everyMinute(Date.now());
    else this.toast(p, '開発用コマンド: /tp（近くのダンジョンへ） /give アイテムID 個数', false);
  }
  private recalc(p: Player) {
    p.st = shipStats(p.equip, p.lvl ?? 1);
    p.hp = Math.min(p.hp, p.st.hp);
    if (p.gearC !== p.st.gear) { if (p.gearC !== undefined) for (const q of this.players.values()) q.knownP.delete(p.id); p.gearC = p.st.gear; }   // 見た目の装備が変わったら、周りの画面へ配り直す
  }
  private sendProf(p: Player) {
    if (!p.conn) return;
    const a = this.store.account(p.acc);
    const queued = this.queues['1v1'].includes(p) ? '1v1' : this.queues['2v2'].includes(p) ? '2v2' : '';
    const now = Date.now(), boxes = [...this.boxes.values()].filter(b => b.acc === p.acc)
      .map(b => [b.id, Math.round(b.x), Math.round(b.y), b.n, b.exposedAt ? Math.max(0, Math.round((b.exposedAt + BOX_REVEAL_MIN * 60_000 - now) / 1000)) : -1] as [number, number, number, number, number]);
    const boxItems: Cargo = {};   // 自分の保管箱の中身の合計（製作の材料として使える数を画面に出す）
    for (const b of this.boxes.values()) if (b.acc === p.acc) for (const [d, n] of Object.entries(this.store.get(p.acc, 'box:' + b.id))) boxItems[d] = (boxItems[d] ?? 0) + n;
    p.conn.send({ t: 'prof', credits: a.credits, storage: this.store.get(p.acc, 'storage'), boxItems, marks: this.store.marksOf(p.acc), equip: p.equip, wins: a.wins, losses: a.losses, queued, fuelLoad: p.fuelLoad, boxes, shopDay: shopDay(), sets: this.store.sets(p.acc), activeSet: this.store.activeSet(p.acc) , ...this.growth(p) });
  }
  /** レベル・スキン・実績（プロフィールに付けて送る） */
  private growth(p: Player) {
    const L = levelOf(this.store.xpOf(p.acc));
    return { lv: L.lv, xp: L.xp, next: L.next, skins: this.store.skinsOf(p.acc), skinInfo: this.store.skinInfo(p.acc), skin: p.skin ?? -1, pets: this.store.petsOf(p.acc), petNames: this.store.petNicks(p.acc), accs: this.store.accsOf(p.acc), petDecos: this.store.petDecos(p.acc), petAff: this.store.petAffs(p.acc), emotes: this.store.emotesOf(p.acc), pet: p.pet ?? -1, stats: this.store.statsOf(p.acc), ach: this.store.achievedOf(p.acc) };
  }
  private sendMap(p: Player) { p.conn?.send({ t: 'map', found: this.store.discoveries(p.acc), cl: this.store.clearedDungeons() }); }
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
    Object.assign(p, { x, y, vx: 0, vy: 0, docked: false, fac: '', openBox: 0, openDrop: 0, inv: 3 });   // 部屋に入った直後は3秒無敵
    p.knownB = new Set(); p.knownP = new Set(); p.sentE = new Map(); p.sentY = {};
    this.sendRoom(p);
  }
  private spawnAtHome(p: Player) {
    const st = STATIONS.find(s => s.id === p.home) ?? STATIONS[0];
    if (p.room !== this.space) this.moveTo(p, this.space, st.x, st.y);
    const a = R() * Math.PI * 2, r = 200 + R() * 200;
    Object.assign(p, { x: st.x + Math.cos(a) * r, y: st.y + Math.sin(a) * r, vx: 0, vy: 0, hp: p.st.hp, en: SHIP.energy, lk: 0, alive: true, rs: 0, fuel: p.fuelLoad, stun: 0, inv: 3, sh: undefined, shBroke: false });
  }

  // ======================= その場の行動 =======================
  act(p: Player, m: CAct) {
    if (m.k === 'rename') {   // 名前を変える（使えない言葉はだめ）
      try { this.rename(p, (m as any).name); } catch (e) { if (e instanceof Refuse) { this.toast(p, e.message, false); p.conn?.send({ t: 'fixErr', k: 'name', m: e.message }); } else throw e; }
      return;
    }
    if (mustFix(p)) return;
    if (m.k === 'coopReq' || m.k === 'coopAns' || m.k === 'coopEnd') return this.coopAct(p, m.k, m.acc, m.yes);   // 撃墜中でもできる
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
      c.opened = true; this.progress(p, 'chests');
      if (R() < SKIN_DROP.chest) c.loot[skinItem(rollDropSkin(R))] = 1;   // まれにスキンデータ
      const left = this.loot(p, c.loot);
      if (Object.keys(left).length) this.dropWreck(room, c.x + 40, c.y, left);
      this.near(room, c, { k: 'boom', x: Math.round(c.x), y: Math.round(c.y) });
    } else if (m.k === 'pet') {   // 連れて歩くペットを選ぶ（-1 で連れない）
      const id = Math.floor(Number(m.id));
      if (id !== -1 && !this.store.petsOf(p.acc).includes(id)) this.toast(p, 'まだ持っていないペットです', false);
      else { this.store.setPet(p.acc, id); p.pet = id; p.petNick = this.store.petNick(p.acc, id); p.petDeco = cleanDeco(this.store.petDeco(p.acc, id)); for (const q of this.players.values()) q.knownP.delete(p.id); }
      this.sendProf(p);
    } else if (m.k === 'pemote') {   // ペットとエモート（好感度・持っているエモートで使える物だけ）
      const e = Math.floor(Number(m.id)), pet = p.pet ?? -1, now = Date.now();
      if (pet < 0) return this.toast(p, 'ペットを連れていません', false);
      if (!p.alive || now - (p.emoT ?? 0) < 2500) return;
      if (!canEmote(e, this.store.petAff(p.acc, pet), this.store.emotesOf(p.acc))) return this.toast(p, 'まだ使えないエモートです', false);
      p.emoT = now; this.near(p.room, p, { k: 'pemote', id: p.id, e });
    } else if (m.k === 'petDeco') {   // ペットにアクセサリーを付ける（位置・大きさ・向きもいっしょに保存）
      const id = Math.floor(Number(m.id));
      if (!this.store.petsOf(p.acc).includes(id)) { this.toast(p, 'まだ持っていないペットです', false); this.sendProf(p); return; }
      const deco = cleanDeco(m.deco, new Set(this.store.accsOf(p.acc)));
      this.store.setPetDeco(p.acc, id, deco);
      if (p.pet === id) { p.petDeco = deco; for (const q of this.players.values()) q.knownP.delete(p.id); }
      this.toast(p, deco.length ? `アクセサリーを保存しました（${deco.length}個）` : 'アクセサリーを外しました');
      this.sendProf(p);
    } else if (m.k === 'petName') {   // ペットに名前をつける（空にすると名前なし）
      const id = Math.floor(Number(m.id)), nick = String(m.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
      const now = Date.now(); if (now - (p.renameT ?? 0) < 1500) return; p.renameT = now;
      if (!this.store.petsOf(p.acc).includes(id)) this.toast(p, 'まだ持っていないペットです', false);
      else if (nick && isNg(nick)) this.toast(p, 'その名前は使えません', false);
      else {
        this.store.setPetNick(p.acc, id, nick);
        if (p.pet === id) { p.petNick = nick; for (const q of this.players.values()) q.knownP.delete(p.id); }
        this.toast(p, nick ? `ペットの名前を「${nick}」にしました` : 'ペットの名前を消しました');
      }
      this.sendProf(p);
    } else if (m.k === 'skin') {
      try { this.setSkin(p, Number(m.id)); } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else throw e; }
      this.sendProf(p);
    } else if (m.k === 'openDrop' || m.k === 'takeAll') {
      // ドロップ品（残骸）を開いて、中身を選んで回収する
      try {
        const w = room.wrecks.get(Number(m.id ?? p.openDrop));
        if (!w || d2(p, w) > (INTERACT_RADIUS + 80) ** 2) throw new Refuse('ドロップ品から離れています');
        this.rollDrop(w);
        if (m.k === 'openDrop') { if (p.openDrop !== w.id) this.progress(p, 'drops'); p.openDrop = w.id; this.sendDrop(p); return; }
        p.openDrop = w.id; w.cargo = this.loot(p, w.cargo); this.dropChanged(room, w);
      } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else { console.error(e); this.toast(p, 'うまくいきませんでした', false); } }
      this.sendProf(p);
    } else if (m.k === 'marks') {
      this.store.setMarks(p.acc, (m as any).marks);   // 地図のピン・スタンプ（画面がすでに表示しているので送り返さない）
    } else if (m.k === 'use') {
      try { this.useItem(p, String(m.def)); } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else throw e; }
      this.sendProf(p);
    } else if (m.k === 'lootAll') {
      // まとめて回収: 近くのドロップ品と宝箱を、開かずに全部取る（入らない分は残る）
      let n = 0;
      for (const c of room.chests.values()) {
        if (c.opened || d2(p, c) > INTERACT_RADIUS ** 2) continue;
        c.opened = true; this.progress(p, 'chests'); n++;
        if (R() < SKIN_DROP.chest) c.loot[skinItem(rollDropSkin(R))] = 1;
        const left = this.loot(p, c.loot);
        if (Object.keys(left).length) this.dropWreck(room, c.x + 40, c.y, left);
        this.near(room, c, { k: 'boom', x: Math.round(c.x), y: Math.round(c.y) });
      }
      for (const w of [...room.wrecks.values()]) {
        if (d2(p, w) > (INTERACT_RADIUS + 80) ** 2) continue;
        if (w.noPick === p.id && Date.now() < (w.noPickUntil ?? 0)) continue;   // 自分で捨てたばかりの物は拾い直さない
        this.rollDrop(w); n++;
        if (!w.seen?.has(p.acc)) { (w.seen ??= new Set()).add(p.acc); this.progress(p, 'drops'); }
        w.cargo = this.loot(p, w.cargo); this.dropChanged(room, w);
      }
      if (!n) this.toast(p, '近くに回収できる物がありません', false);
      this.sendProf(p);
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

  /** 置き場所 to に、あと何個入るか（自機の3つの欄と、拠点の倉庫・保管箱） */
  private fitIn(p: Player, to: string, def: string, n: number, boxLoc = '') {
    if (to === 'cargo') return canFit(p.cargo, def, n, p.st.cargoSlots, p.st.cargoCap);
    if (to === 'safe') return canFit(p.safe, def, n, p.st.bankSlots, p.st.bankCap);
    if (to === 'ammo') return canFit(p.ammo, def, n, p.st.tankSlots, p.st.tankCap - fuelKg(p.fuelLoad));
    if (to === 'storage') return canFit(this.store.get(p.acc, 'storage'), def, n, CHEST_SLOTS, 1e9);
    if (to === 'box' && boxLoc) return canFit(this.store.get(p.acc, boxLoc), def, n, BOX_SLOTS, 1e9);
    return 0;
  }
  private static fullMsg(to: string) {
    return to === 'ammo' ? '貯蔵タンクに空きがありません（燃料を減らすと弾薬を多く積めます）' : to === 'safe' ? 'メモリーバンクに空きがありません'
      : to === 'storage' ? `物資保管倉庫がいっぱいです（${CHEST_SLOTS}マス）。多い物はハザードの保管箱へ` : to === 'box' ? `保管箱がいっぱいです（${BOX_SLOTS}マス）` : '戦利品・物資保管庫に空きがありません';
  }
  /** 置き場所の間でアイテムを動かす: storage 拠点の倉庫 / cargo 戦利品・物資保管庫 / safe メモリーバンク / ammo 貯蔵タンク（弾薬） */
  private shipMove(p: Player, def: string, from: string, to: string, want: number) {
    if (from === 'drop') return this.takeDrop(p, def, to, want);
    const locs = ['storage', 'cargo', 'safe', 'ammo', 'box'];
    if (!item(def) || !locs.includes(from) || !locs.includes(to) || from === to) throw new Refuse('移せません');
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
    n = this.fitIn(p, to, def, n, boxLoc);
    if (n <= 0) throw new Refuse(World.fullMsg(to));
    this.store.tx(() => {
      this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setLoc(p.acc, 'safe', p.safe); this.store.setLoc(p.acc, 'ammo', p.ammo);
      if (boxOwner !== p.acc) this.store.takeFromBox(boxOwner, theBox!.id, def, n, p.acc, realTo);
      else this.store.transfer(p.acc, def, realFrom, realTo, n);
    });
    p.cargo = this.store.get(p.acc, 'cargo'); p.safe = this.store.get(p.acc, 'safe'); p.ammo = this.store.get(p.acc, 'ammo');
    this.recalc(p);
    if (theBox) {
      if (boxOwner !== p.acc) this.alertOwner(boxOwner, `保管箱（座標 ${Math.round(theBox.x / 100)}, ${Math.round(theBox.y / 100)}）から ${p.name} が ${itemName(def)}×${n} を持っていった`);
      if (from === 'box' && !slotsUsed(this.store.get(boxOwner, boxLoc))) {   // 中身を全部出して空になった保管箱は、自動で片付ける（持ち主が出しても、ほかの人が持っていっても）
        this.store.removeBox(boxOwner, theBox.id, 'box-emptied'); this.boxes.delete(theBox.id);
        for (const q of this.players.values()) if (q.openBox === theBox.id) { q.openBox = 0; q.conn?.send({ t: 'box', id: 0, items: {} }); }
        const owner = this.byAccount.get(boxOwner);
        if (owner) { if (owner === p) this.toast(p, '保管箱が空になったので片付けた'); this.sendProf(owner); }
        return n;
      }
      for (const q of this.players.values()) if (q.openBox === theBox.id) this.sendBox(q);   // 同じチェストを見ている人の画面も更新
    }
    return n;
  }
  /** 戦利品・物資保管庫にある部品を装備する（外れた部品は保管庫へ）。枠を省くと空いている合う枠に付ける */
  private equipFromCargo(p: Player, def: string, slotIn?: Slot) {
    const it = item(def);
    if (!it?.part) throw new Refuse('装備できないアイテムです');
    if (!p.alive) throw new Refuse('撃墜中は装備を変えられません');
    if (!((p.cargo[def] ?? 0) > 0)) throw new Refuse('戦利品・物資保管庫にありません');
    let slot: Slot | undefined = slotIn && SLOTS.includes(slotIn) ? slotIn : undefined;
    if (!slot) {
      const ok = SLOTS.filter(s => fitsSlot(def, s) && slotOpen(p.equip, s));
      slot = ok.find(s => !p.equip[s]) ?? ok[0];
      if (!slot) throw new Refuse('付けられる枠がありません');
    }
    if (!fitsSlot(def, slot)) throw new Refuse(it.rearOnly ? `${it.name}は後部の防御枠にだけ付けられます` : `その枠には${KIND_JA[it.part]}の部品を付けられません`);
    if (!slotOpen(p.equip, slot)) throw new Refuse('この枠は、上のカスタム枠に「カスタム増設ユニット」を付けると使えます');
    if (EXTRA_PARENT[slot] && isExpander(def)) throw new Refuse('増設した枠に、カスタム増設ユニットは付けられません');
    const cur = p.equip[slot];
    if (isExpander(cur) && !isExpander(def) && this.childrenUsed(p, slot)) throw new Refuse('下の増設枠に部品が付いています。先にそちらを外してください');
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
    if (isExpander(cur) && this.childrenUsed(p, slot)) throw new Refuse('下の増設枠に部品が付いています。先にそちらを外してください');
    const e = { ...p.equip }; delete e[slot]; const ns = shipStats(e);
    if (ns.equipKg > ns.equipCap + 1e-9) throw new Refuse(`外すと重量限界を超えます（${ns.equipKg}/${ns.equipCap}kg）。先にほかの部品を外してください`);
    if (canFit(p.cargo, cur, 1, p.st.cargoSlots, p.st.cargoCap + 99) < 1) throw new Refuse('戦利品・物資保管庫に空きがありません');
    this.checkHolds(p, ns, { ...p.cargo, [cur]: (p.cargo[cur] ?? 0) + 1 });
    p.cargo = { ...p.cargo, [cur]: (p.cargo[cur] ?? 0) + 1 }; p.equip = e;
    this.store.tx(() => { this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setEquip(p.acc, slot, null); this.store.log(p.acc, cur, 1, 'equip:' + slot, 'cargo', 'unequip'); });
    this.recalc(p);
  }
  /** 増設ユニットの下の枠に部品が付いているか */
  private childrenUsed(p: Player, parent: Slot) { return (Object.keys(EXTRA_PARENT) as Slot[]).some(s => EXTRA_PARENT[s] === parent && p.equip[s]); }
  /** 拡張チップを外すと持ち物欄が狭くなる。中身が入りきらなくなる変更は断る */
  private checkHolds(p: Player, ns: ShipStats, cargo: Cargo) {
    if (slotsUsed(cargo) > ns.cargoSlots || kg(cargo) > ns.cargoCap + 1e-9) throw new Refuse('戦利品・物資保管庫が入りきらなくなります。先に中身を減らしてください');
    if (slotsUsed(p.safe) > ns.bankSlots || kg(p.safe) > ns.bankCap + 1e-9) throw new Refuse('メモリーバンクが入りきらなくなります。先に中身を減らしてください');
    if (slotsUsed(p.ammo) > ns.tankSlots || kg(p.ammo) + fuelKg(p.fuelLoad) > ns.tankCap + 1e-9) throw new Refuse('貯蔵タンクが入りきらなくなります。先に弾薬を減らしてください');
  }
  /** アウトフィッター: 今の機体（付けている部品そのまま）をしまって、別のセットに乗り換える。部品を倉庫や保管庫に出し入れしないので、容量があふれない */
  private swapSet(p: Player, to: number) {
    if (!(to >= 0 && to < LOADOUT_SLOTS)) throw new Refuse('その番号はありません');
    if (to === this.store.activeSet(p.acc)) throw new Refuse('いま乗っているセットです');
    if (!p.alive) throw new Refuse('撃墜中は乗り換えられません');
    const target = this.store.sets(p.acc).find(x => x.i === to)?.equip ?? {};
    // 拡張チップが変わって持ち物が入りきらなくなる時は、あふれる分を物資保管倉庫へ移してから乗り換える（倉庫も入らなければ断る）
    const spilled = this.spillToStorage(p, shipStats(target, p.lvl ?? 1));
    const eq = this.store.swapSet(p.acc, to, p.equip);
    p.equip = { ...eq }; this.recalc(p);
    const name = this.store.sets(p.acc).find(x => x.i === to)?.name ?? `セット${to + 1}`;
    this.toast(p, (Object.keys(eq).length ? `「${name}」に乗り換えた` : `「${name}」（空の機体）に乗り換えた。部品を付けるとこのセットになります`) + (spilled.length ? `。入りきらない ${spilled.join('・')} は物資保管倉庫へ移した` : ''));
    this.sendProf(p);
  }
  /** 新しい機体の持ち物欄（戦利品・物資保管庫・メモリーバンク・貯蔵タンク）にあふれる分を、重い物から物資保管倉庫へ移す。移した物の名前を返す */
  private spillToStorage(p: Player, ns: ShipStats) {
    const out: string[] = [];
    const over: Record<'cargo' | 'safe' | 'ammo', () => boolean> = {
      cargo: () => slotsUsed(p.cargo) > ns.cargoSlots || kg(p.cargo) > ns.cargoCap + 1e-9,
      safe: () => slotsUsed(p.safe) > ns.bankSlots || kg(p.safe) > ns.bankCap + 1e-9,
      ammo: () => slotsUsed(p.ammo) > ns.tankSlots || kg(p.ammo) + fuelKg(p.fuelLoad) > ns.tankCap + 1e-9,
    };
    for (const loc of ['cargo', 'safe', 'ammo'] as const) {
      for (let guard = 0; over[loc]() && guard < 100; guard++) {
        const mem = loc === 'cargo' ? p.cargo : loc === 'safe' ? p.safe : p.ammo;
        const def = Object.keys(mem).filter(d => mem[d] > 0).sort((a, b) => kg({ [b]: mem[b] }) - kg({ [a]: mem[a] }))[0]; if (!def) break;
        const n = this.fitIn(p, 'storage', def, mem[def], '');
        if (n <= 0) throw new Refuse(`乗り換えると${{ cargo: '戦利品・物資保管庫', safe: 'メモリーバンク', ammo: '貯蔵タンク' }[loc]}に入りきらず、物資保管倉庫もいっぱいです。先に持ち物を減らしてください`);
        this.store.tx(() => { this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setLoc(p.acc, 'safe', p.safe); this.store.setLoc(p.acc, 'ammo', p.ammo); this.store.transfer(p.acc, def, loc, 'storage', n); });
        p.cargo = this.store.get(p.acc, 'cargo'); p.safe = this.store.get(p.acc, 'safe'); p.ammo = this.store.get(p.acc, 'ammo');
        out.push(`${itemName(def)}×${n}`);
      }
    }
    return out;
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

  /** ファブリケーター: 材料は 物資保管倉庫 → 保管箱 → 戦利品・物資保管庫 → メモリーバンク の順に使う。
   *  できた物は手元（戦利品・物資保管庫）へ。手元に入らなければ物資保管倉庫へ。部品は1つずつレアリティと個体値が決まる */
  private craft(p: Player, id: string, n: number) {
    const r = RECIPES.find(x => x.id === id); if (!r) throw new Refuse('レシピがありません');
    const times = Math.max(1, Math.min(CRAFT_MAX, n | 0));
    const storage = { ...this.store.get(p.acc, 'storage') }, cargo = { ...p.cargo }, safe = { ...p.safe };
    // 自分が置いた保管箱も、製作の時はつながっている（どこにあっても材料として使える）
    const myBoxes = [...this.boxes.values()].filter(b => b.acc === p.acc), boxC = new Map(myBoxes.map(b => [b, { ...this.store.get(p.acc, 'box:' + b.id) }]));
    const take = (c: Cargo, d: string, q: number) => { const t = Math.min(q, c[d] ?? 0); if (t > 0) { c[d] -= t; if (!c[d]) delete c[d]; } return t; };
    const used: Record<string, Record<string, number>> = { storage: {}, cargo: {}, safe: {} };
    const srcs: [string, Cargo][] = [['storage', storage], ...myBoxes.map(b => ['box:' + b.id, boxC.get(b)!] as [string, Cargo]), ['cargo', cargo], ['safe', safe]];
    for (const [d, q] of Object.entries(r.need)) {
      let left = q * times;
      for (const [loc, c] of srcs) { const t = take(c, d, left); if (t) (used[loc] ??= {})[d] = t; left -= t; }
      if (left > 0) throw new Refuse(`${itemName(d)}が足りません（あと${left}個）`);
    }
    const outs: string[] = ITEMS[r.out]?.part ? Array.from({ length: r.n * times }, () => rollKey(r.out, R, 1)) : [];
    const addTo = (c: Cargo) => { if (outs.length) for (const k of outs) c[k] = (c[k] ?? 0) + 1; else c[r.out] = (c[r.out] ?? 0) + r.n * times; };
    const fits = (c: Cargo, slots: number, kgCap: number) => { const t = { ...c }; addTo(t); return slotsUsed(t) <= slots && kg(t) <= kgCap + 1e-9; };
    const dest = fits(cargo, p.st.cargoSlots, p.st.cargoCap) ? 'cargo' : fits(storage, CHEST_SLOTS, 1e9) ? 'storage' : '';
    if (!dest) throw new Refuse(`できた物を入れる場所がありません（物資保管倉庫${CHEST_SLOTS}マスと戦利品・物資保管庫がいっぱい）`);
    addTo(dest === 'storage' ? storage : cargo);
    this.store.tx(() => {
      this.store.setStorage(p.acc, storage); this.store.setLoc(p.acc, 'cargo', cargo); this.store.setLoc(p.acc, 'safe', safe);
      for (const [b, c] of boxC) if (used['box:' + b.id]) this.store.setLoc(p.acc, `box:${b.id}`, c);
      for (const [loc, m] of Object.entries(used)) for (const [d, q] of Object.entries(m)) this.store.log(p.acc, d, q, loc, 'craft', `craft:${id}`);
      this.store.log(p.acc, r.out, r.n * times, 'craft', dest, `craft:${id}`);
    });
    p.cargo = cargo; p.safe = safe; this.recalc(p);
    // 材料を使い切って空になった保管箱は消える（手で空にした時と同じ）
    for (const [b, c] of boxC) {
      if (!used['box:' + b.id]) continue;
      if (!slotsUsed(c)) { this.store.removeBox(p.acc, b.id, 'box-emptied'); this.boxes.delete(b.id); for (const q of this.players.values()) if (q.openBox === b.id) { q.openBox = 0; q.conn?.send({ t: 'box', id: 0, items: {} }); } }
      else { b.n = slotsUsed(c); for (const q of this.players.values()) if (q.openBox === b.id) this.sendBox(q); }
    }
    const from = [...(['cargo', 'safe'] as const).filter(l => Object.keys(used[l]).length).map(l => l === 'cargo' ? '戦利品・物資保管庫' : 'メモリーバンク'),
      ...(Object.keys(used).some(k => k.startsWith('box:')) ? ['保管箱'] : [])];
    p.conn?.send({ t: 'made', items: outs.length ? outs.map(k => [k, 1] as [string, number]) : [[r.out, r.n * times]], dest: dest as 'storage' | 'cargo' });
    for (const k of outs) this.foundPart(p, k);
    this.progress(p, 'crafts', times); this.gainXp(p, XP.craft * times);
    this.toast(p, `製作: ${itemName(r.out)}×${r.n * times}` + (outs.length ? `（${outs.map(k => RARITY[item(k)?.rarity ?? 0]).join('・')}）` : '')
      + `${dest === 'cargo' ? '　→ 手元（戦利品・物資保管庫）へ' : '　→ 手元がいっぱいなので物資保管倉庫へ'}${from.length ? `（${from.join('・')}の材料も使った）` : ''}`);
  }
  /** 物資保管倉庫（20マス）に入るか。製作は材料が減る分も考える */
  /** 買った物を入れる場所: 物資保管倉庫に入ればそこ、いっぱいなら手持ちの戦利品・物資保管庫 */
  private buyDest(p: Player, items: [string, number][]): 'storage' | 'cargo' {
    const fits = (c: Cargo, slots: number, kgCap: number) => { const t = { ...c }; for (const [d, n] of items) t[d] = (t[d] ?? 0) + n; return slotsUsed(t) <= slots && kg(t) <= kgCap + 1e-9; };
    if (fits(this.store.get(p.acc, 'storage'), CHEST_SLOTS, 1e9)) return 'storage';
    if (fits(p.cargo, p.st.cargoSlots, p.st.cargoCap)) return 'cargo';
    throw new Refuse(`入れる場所がありません（物資保管倉庫${CHEST_SLOTS}マスと戦利品・物資保管庫がいっぱい）`);
  }


  // ======================= 名前・IDの見直し =======================
  /** 直してもらう物を画面に送る（なければ空＝遊べる） */
  sendFix(p: Player) { p.conn?.send({ t: 'fix', name: p.fix?.name, id: p.fix?.id, cur: p.name }); }
  /** 名前を変える。ランキング・参加者一覧・ほかの人の画面の名前も新しくなる */
  rename(p: Player, raw: unknown) {
    const now = Date.now();
    if (!mustFix(p) && now - (p.renameT ?? 0) < 10_000) throw new Refuse('名前は少し時間をおいてから変えてください');
    const name = cleanName(raw);
    if (!String(raw ?? '').trim()) throw new Refuse('名前を入力してください');
    if (isNg(name)) throw new Refuse(NG_MSG);
    p.renameT = now; p.name = name; this.store.setName(p.acc, name);
    if (p.fix) delete p.fix.name;
    for (const q of this.players.values()) q.knownP.delete(p.id);   // ほかの人の画面の名前を配り直す
    this.onlineDirty = true; this.sendTop();
    p.conn?.send({ t: 'renamed', name });
    this.toast(p, `名前を「${name}」にしました`);
    this.sendFix(p); this.sendProf(p);
  }
  /** ログインIDを直した（main.ts から） */
  fixed(p: Player, k: 'id') { if (p.fix) delete p.fix[k]; this.sendFix(p); }

  // ======================= レベル・スキン・実績 =======================
  /** 経験値を足す。レベルが上がったら、小さな報酬（クレジット・時々スキン）を渡す */
  gainXp(p: Player, n: number) {
    if (n <= 0) return;
    const before = p.lvl ?? 1, now = levelOf(this.store.addXp(p.acc, n)).lv;
    if (now > before) {
      p.lvl = now;
      for (let lv = before + 1; lv <= now; lv++) {
        this.store.addCredits(p.acc, lvCredits(lv));
        for (const sk of levelSkinsAt(lv)) this.giveSkin(p, sk, `レベル${lv}の報酬`);
        for (const pt of levelPetsAt(lv)) this.givePet(p, pt, `レベル${lv}の報酬`);
        for (const ac of levelAccsAt(lv)) this.giveAcc(p, ac, `レベル${lv}の報酬`);
        for (const em of levelEmotesAt(lv)) this.giveEmote(p, em, `レベル${lv}の報酬`);
      }
      this.recalc(p);
      p.ev.push({ k: 'lvup', lv: now, id: p.id, x: Math.round(p.x), y: Math.round(p.y) });
      p.ev.push({ k: 'msg', m: `レベル${now}になった！ 報酬 ${lvCredits(now)}クレジット・体力と燃料のもちが少しだけ上がった` });
      for (const q of this.players.values()) q.knownP.delete(p.id);   // 名前の横のレベル表示を配り直す
      this.progress(p, 'lv', now, true);
    }
    this.sendProf(p);
  }
  /** 実績の数を進める（max=true は「最高記録」）。届いた実績はスキンを渡す */
  progress(p: Player, k: StatKey, n = 1, max = false) { this.progressAcc(p.acc, p, k, n, max); }
  progressAcc(acc: number, p: Player | undefined, k: StatKey, n = 1, max = false) {
    const v = this.store.bump(acc, k, n, max);
    for (const a of ACHIEVEMENTS) if (a.stat === k && v >= a.need && this.store.markAch(acc, a.id)) {
      if (p) { p.ev.push({ k: 'msg', m: `実績「${a.name}」を達成！` }); p.ev.push({ k: 'ach', name: a.name, desc: a.desc, skin: a.skin }); }
      if (p) this.giveSkin(p, a.skin, `実績「${a.name}」`); else if (this.store.addSkin(acc, a.skin)) this.progressAcc(acc, undefined, 'skins');
      if (a.pet !== undefined) { if (p) this.givePet(p, a.pet, `実績「${a.name}」`); else if (this.store.addPet(acc, a.pet)) this.progressAcc(acc, undefined, 'pets'); }
      if (a.acc !== undefined) { if (p) this.giveAcc(p, a.acc, `実績「${a.name}」`); else this.store.addAcc(acc, a.acc); }
    }
  }
  /**
   * 入った時: もうそのレベル・実績に届いているのにまだ持っていない報酬（後から増えたスキン・ペットなど）を渡す。
   * 実績も、数がもう届いていれば達成にする（新しく増えた実績）
   */
  syncRewards(p: Player) {
    const lv = levelOf(this.store.xpOf(p.acc)).lv, st = this.store.statsOf(p.acc);
    let nS = 0, nP = 0; const quiet = true;
    let nA = 0;
    for (let l = 2; l <= lv; l++) { for (const sk of levelSkinsAt(l)) nS += this.giveSkin(p, sk, `レベル${l}の報酬`, quiet) ? 1 : 0; for (const pt of levelPetsAt(l)) nP += this.givePet(p, pt, `レベル${l}の報酬`, quiet) ? 1 : 0; for (const ac of levelAccsAt(l)) nA += this.giveAcc(p, ac, `レベル${l}の報酬`, quiet) ? 1 : 0; for (const em of levelEmotesAt(l)) this.giveEmote(p, em, `レベル${l}の報酬`, quiet); }
    if ((st.lv ?? 0) < lv) this.store.bump(p.acc, 'lv', lv, true);
    for (let round = 0; round < 3; round++) {   // スキン・ペットの数の実績は、渡した分で届くことがあるので数回
      const s2 = this.store.statsOf(p.acc), done = new Set(this.store.achievedOf(p.acc));
      let changed = false;
      for (const a of ACHIEVEMENTS) {
        if (!done.has(a.id) && (s2[a.stat] ?? 0) >= a.need && this.store.markAch(p.acc, a.id)) { changed = true; p.ev.push({ k: 'msg', m: `実績「${a.name}」を達成！` }); }
        if (done.has(a.id) || (s2[a.stat] ?? 0) >= a.need) {
          if (this.giveSkin(p, a.skin, `実績「${a.name}」`, quiet)) { nS++; changed = true; }
          if (a.pet !== undefined && this.givePet(p, a.pet, `実績「${a.name}」`, quiet)) { nP++; changed = true; }
          if (a.acc !== undefined && this.giveAcc(p, a.acc, `実績「${a.name}」`, quiet)) nA++;
        }
      }
      if (!changed) break;
    }
    if (nS || nP || nA) p.ev.push({ k: 'msg', m: `到達済みのレベル・実績の報酬を受け取りました: ${[nS ? `スキン${nS}種` : '', nP ? `ペット${nP}匹` : '', nA ? `アクセサリー${nA}個` : ''].filter(Boolean).join('・')}（アウトフィッターで使えます）` });
  }
  /** ペットのエモートを渡す（レベル報酬・ショップ。持っていなければ。渡したら true） */
  giveEmote(p: Player, id: number, why: string, quiet = false) {
    const e = emoteDef(id); if (!e || !this.store.addEmote(p.acc, id)) return false;
    if (!quiet) { p.ev.push({ k: 'msg', m: `ペットのエモート「${e.icon} ${e.name}」を覚えた（${why}）。どのペットとでも使えます` }); this.sendProf(p); }
    return true;
  }
  /** 連れているペットの好感度を足す。レベルが上がったら知らせる */
  petAffGain(p: Player, n: number) {
    const pet = p.pet ?? -1, d = petDef(pet); if (!d || n <= 0) return;
    const before = this.store.petAff(p.acc, pet), after = this.store.addAff(p.acc, pet, n); if (after < 0) return;
    const l0 = affLevel(before), l1 = affLevel(after);
    if (l1 > l0) {
      const nm = this.store.petNick(p.acc, pet) || d.name, news = PET_EMOTES.filter(e => e.src === 'aff' && e.need > l0 && e.need <= l1);
      p.ev.push({ k: 'msg', m: `♥ ${nm} との好感度がLv${l1}になった！${news.length ? ` 新しいエモート ${news.map(e => `${e.icon}${e.name}`).join('・')} が使えるようになった` : ''}` });
      this.sendProf(p);
    }
  }
  /** ペットのアクセサリーを渡す（持っていなければ。渡したら true） */
  giveAcc(p: Player, id: number, why: string, quiet = false) {
    if (!accDef(id) || !this.store.addAcc(p.acc, id)) return false;
    this.afterAcc(p, id, why, quiet); return true;
  }
  private afterAcc(p: Player, id: number, why: string, quiet = false) {
    const d = accDef(id)!;
    if (!quiet) p.ev.push({ k: 'msg', m: `ペットのアクセサリー「${d.name}」を手に入れた（${why}）。アウトフィッターの「ペット」で付けられます` });
    if (!quiet) this.sendProf(p);
  }
  /** ペットを渡す（持っていなければ。渡したら true） */
  givePet(p: Player, id: number, why: string, quiet = false) {
    if (!petDef(id) || !this.store.addPet(p.acc, id)) return false;
    this.afterPet(p, id, why, quiet); return true;
  }
  private afterPet(p: Player, id: number, why: string, quiet = false) {
    const d = petDef(id)!;
    if (!quiet) p.ev.push({ k: 'msg', m: `ペット「${d.name}」が仲間になった（${why}）。アウトフィッターの「ペット」で連れて歩けます` });
    if (!quiet && d.tier >= 3) for (const q of this.players.values()) if (q !== p) q.ev.push({ k: 'msg', m: `${p.name} が${TIER_JA[d.tier]}のペット「${d.name}」を手に入れた！` });
    this.progress(p, 'pets');
    if (!quiet) this.sendProf(p);
  }
  /** スキンを渡す（持っていなければ。渡したら true） */
  giveSkin(p: Player, id: number, why: string, quiet = false) {
    const s = skinDef(id); if (!s || !this.store.addSkin(p.acc, id)) return false;
    this.afterSkin(p, id, why, quiet); return true;
  }
  private afterSkin(p: Player, id: number, why: string, quiet = false) {
    const s = skinDef(id)!;
    const info = this.store.skinInfo(p.acc).find(r => r[0] === id), shiny = !!info?.[1];
    if (!quiet) p.ev.push({ k: 'msg', m: `${shiny ? '✦輝く個体✦ ' : ''}スキン「${s.name}」No.${String(info?.[2] ?? 0).padStart(4, '0')} を手に入れた（${why}）` });
    if (!quiet && (shiny || s.tier >= 3)) for (const q of this.players.values()) if (q !== p) q.ev.push({ k: 'msg', m: `${p.name} が${shiny ? '輝く個体の' : ''}${TIER_JA[s.tier]}スキン「${s.name}」を手に入れた！` });
    if (!quiet) p.ev.push({ k: 'skin', id });
    this.progress(p, 'skins');
    if (!quiet) this.sendProf(p);
  }
  /** レア度の高い部品を手に入れた */
  foundPart(p: Player, key: string) {
    const r = item(key)?.rarity; if (r === undefined) return;
    if (r >= 3) this.progress(p, 'epic', 1, true);
    if (r >= 4) this.progress(p, 'legend', 1, true);
    if (!safeFor(r, p.lvl ?? 1)) p.ev.push({ k: 'msg', m: `注意: ${RARITY[r]}はレベル${RARITY_LV[r]}未満だと、撃墜された時に30%の確率で落としてしまいます（メモリーバンクの中でも）` });
  }
  /** スキンを選ぶ（-1 で機体カラーの標準） */
  private setSkin(p: Player, id: number) {
    id = Math.floor(id);
    if (id !== -1 && !this.store.skinsOf(p.acc).includes(id)) throw new Refuse('まだ持っていないスキンです');
    this.store.setSkin(p.acc, id); p.skin = id; p.shiny = id >= 0 && this.store.isShiny(p.acc, id);
    for (const q of this.players.values()) q.knownP.delete(p.id);   // ほかの人の画面にも配り直す
  }

  // ======================= ドロップ品（残骸） =======================
  /** 敵の落とした部品は、開けた時にレアリティと個体値が決まる（中身を見てから選べる） */
  private rollDrop(w: Wreck) {
    if (w.roll === undefined) return;
    const c2: Cargo = {};
    for (const [def, qty] of Object.entries(w.cargo)) {
      if (ITEMS[def]?.part && !def.includes('~')) for (let i = 0; i < qty; i++) { const k = rollKey(def, R, w.roll); c2[k] = (c2[k] ?? 0) + 1; }
      else c2[def] = (c2[def] ?? 0) + qty;
    }
    w.cargo = c2; w.roll = undefined;
  }
  private sendDrop(p: Player) {
    const w = p.openDrop ? p.room.wrecks.get(p.openDrop) : undefined;
    if (!w) { p.openDrop = 0; p.conn?.send({ t: 'drop', id: 0, items: {} }); return; }
    p.conn?.send({ t: 'drop', id: w.id, items: w.cargo });
  }
  /** 中身が変わった → 空なら消して、開いている人の画面を更新 */
  private dropChanged(room: Room, w: Wreck) {
    if (!Object.keys(w.cargo).length) room.wrecks.delete(w.id);
    for (const q of room.players) if (q.openDrop === w.id) this.sendDrop(q);
  }
  private takeDrop(p: Player, def: string, to: string, want: number) {
    const w = p.openDrop ? p.room.wrecks.get(p.openDrop) : undefined;
    if (!w || d2(p, w) > (INTERACT_RADIUS + 80) ** 2) throw new Refuse('ドロップ品から離れています');
    if (isSkinItem(def) && w.cargo[def]) { delete w.cargo[def]; this.giveSkin(p, skinOfItem(def), 'ドロップ'); this.dropChanged(p.room, w); return 1; }
    if (!item(def) || !['cargo', 'safe', 'ammo'].includes(to)) throw new Refuse('そこには移せません');
    if (to === 'ammo' && !isAmmo(def)) throw new Refuse('貯蔵タンクには弾薬だけ入ります');
    const mem: Record<string, Cargo> = { cargo: p.cargo, safe: p.safe, ammo: p.ammo };
    let n = Math.min(Math.floor(want), w.cargo[def] ?? 0);
    if (n <= 0) throw new Refuse('移せる物がありません');
    n = this.fitIn(p, to, def, n);
    if (n <= 0) throw new Refuse(World.fullMsg(to));
    mem[to][def] = (mem[to][def] ?? 0) + n; w.cargo[def] -= n; if (w.cargo[def] <= 0) delete w.cargo[def];
    this.store.setLoc(p.acc, to as 'cargo' | 'safe' | 'ammo', mem[to]); this.store.log(p.acc, def, n, 'space', to, 'loot');
    this.recalc(p);
    if (item(def)?.rarity) p.ev.push({ k: 'msg', m: `部品を手に入れた: ${itemName(def)}［${RARITY[item(def)?.rarity ?? 0]}］` });
    this.foundPart(p, def);
    this.dropChanged(p.room, w);
    return n;
  }
  // ======================= ハザードの保管箱 =======================
  private boxAct(p: Player, m: CAct) {
    if (!p.alive) throw new Refuse('撃墜中はできません');
    if (m.k === 'placeBox') {
      if (p.room !== this.space || safeAt(p.x, p.y)) throw new Refuse('保管箱はハザードエリアにだけ置けます');
      const mine = [...this.boxes.values()].filter(b => b.acc === p.acc);
      if (mine.length >= MAX_BOXES) throw new Refuse(`保管箱は${MAX_BOXES}個までです（中身を全部出すと自動で片付きます）`);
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
  /** 保管箱の持ち主に、危ないことを知らせる（いればすぐ。いなければ次に入った時に） */
  // ======================= 協力（最大4人・30分） =======================
  /** acc が入っている協力グループ（時間切れなら無し） */
  groupOf(acc: number, now = Date.now()) { const g = this.coopG.get(this.coopOf.get(acc) ?? -1); return g && g.until > now ? g : undefined; }
  /** 2人が同じ協力グループか（コロシアムの試合中は関係なし） */
  ally(a: Player, b: Player) { if (a === b || a.room.match) return false; const g = this.groupOf(a.acc); return !!g && g.members.has(b.acc); }
  allyId(p: Player, id: number) { const o = this.players.get(id); return !!o && this.ally(p, o); }
  private coopName(acc: number) { const q = this.byAccount.get(acc); return q?.name ?? this.store.account(acc)?.name ?? '？'; }
  private saveGroup(gid: number) { const g = this.coopG.get(gid); this.store.setCoopGroup(gid, g ? [...g.members] : [], g?.until ?? 0); }
  /** グループの全員（とその場の人）に知らせる */
  private tellGroup(g: { members: Set<number> }, m: string, skip?: number) { for (const a of g.members) if (a !== skip) { const q = this.byAccount.get(a); if (q?.conn) { this.toast(q, m); this.sendCoop(q); } else this.store.addAlert(a, m); } }
  coopAct(p: Player, k: string, raw: unknown, yes?: unknown) {
    const acc = Number(raw), now = Date.now();
    if (k === 'coopEnd') {
      if (!this.groupOf(p.acc, now)) return this.toast(p, '協力中ではありません', false);
      this.leaveCoop(p.acc, `${p.name} が協力から抜けました`, 'あなたは協力から抜けました');
      return;
    }
    if (!Number.isInteger(acc) || acc === p.acc) return;
    const q = this.byAccount.get(acc), mine = this.groupOf(p.acc, now);
    if (k === 'coopReq') {
      if (!q?.conn) return this.toast(p, 'その人はいま参加していません', false);
      if (mine?.members.has(acc)) return this.toast(p, `${q.name} とはもう協力中です`, false);
      if (mine && mine.members.size >= COOP_MAX) return this.toast(p, `協力は${COOP_MAX}人までです`, false);
      if (this.groupOf(acc, now)) return this.toast(p, `${q.name} はほかの人たちと協力中です`, false);
      const box = this.coopAsk.get(acc) ?? new Map<number, number>();
      if ((box.get(p.acc) ?? 0) > now) return this.toast(p, `${q.name} の返事を待っています`, false);
      box.set(p.acc, now + COOP_ASK_SEC * 1000); this.coopAsk.set(acc, box);
      q.conn.send({ t: 'coopAsk', acc: p.acc, name: p.name, lv: p.lvl ?? 1, color: p.color, n: mine ? mine.members.size : 1 });
      this.toast(p, `${q.name} に協力を申請しました（${COOP_ASK_SEC}秒以内に返事がなければ取り消し）`);
      return;
    }
    if (k === 'coopAns') {
      const box = this.coopAsk.get(p.acc), exp = box?.get(acc) ?? 0; box?.delete(acc);
      if (exp <= now) return this.toast(p, 'この申請は期限が切れています', false);
      if (!yes) { if (q) this.toast(q, `${p.name} は協力の申請を断りました`, false); return; }
      if (this.groupOf(p.acc, now)) return this.toast(p, 'いまの協力から抜けてから承認してください', false);
      // 申請した人のグループに入る（いなければ2人で新しく作る）。入ると全員の残り時間が30分に戻る
      let gid = this.coopOf.get(acc), g = gid != null ? this.groupOf(acc, now) : undefined;
      if (g && g.members.size >= COOP_MAX) return this.toast(p, `${this.coopName(acc)} たちはもう${COOP_MAX}人で協力中です`, false);
      if (!g) { gid = this.nextGid++; g = { members: new Set([acc]), until: 0 }; this.coopG.set(gid, g); this.coopOf.set(acc, gid); }
      g.members.add(p.acc); this.coopOf.set(p.acc, gid!); g.until = now + COOP_MIN * 60_000; this.saveGroup(gid!);
      this.coopAsk.delete(p.acc); if (g.members.size >= COOP_MAX) for (const a of g.members) this.coopAsk.delete(a);
      for (const a of g.members) { const me = this.byAccount.get(a); if (!me) continue;
        this.toast(me, a === p.acc ? `🤝 ${[...g.members].filter(x => x !== a).map(x => this.coopName(x)).join('・')} と協力を始めました（${COOP_MIN}分間）` : `🤝 ${p.name} が協力に加わりました（${g.members.size}人・残り時間は${COOP_MIN}分に戻りました）`);
        this.sendCoop(me, now); }
    }
  }
  /** 協力から抜ける（解除）。残りが1人になったらグループはなくなる */
  leaveCoop(acc: number, toOthers: string, toMe: string) {
    const gid = this.coopOf.get(acc), g = gid != null ? this.coopG.get(gid) : undefined; if (!g) return;
    g.members.delete(acc); this.coopOf.delete(acc);
    const me = this.byAccount.get(acc); if (me?.conn) { this.toast(me, toMe); this.sendCoop(me); } else this.store.addAlert(acc, toMe);
    if (g.members.size <= 1) { this.coopG.delete(gid!); for (const a of g.members) this.coopOf.delete(a); this.tellGroup(g, toOthers + '（協力は終わりました）'); }
    else this.tellGroup(g, toOthers);
    this.saveGroup(gid!);
  }
  /** 協力の状態（仲間の名前・残り時間・今の位置）を本人へ */
  sendCoop(p: Player, now = Date.now()) {
    const g = this.groupOf(p.acc, now);
    if (!g) { if (p.coopSent) { p.coopSent = false; p.conn?.send({ t: 'coop', c: null }); } return; }
    const m: CoopMate[] = [];
    for (const a of g.members) {
      if (a === p.acc) continue;
      const q = this.byAccount.get(a), on = !!q?.conn, row = on ? null : this.store.account(a);
      let x = 0, y = 0, place = 'off';
      if (q && on) {   // 協力者には本当の位置（セーフティの中も）。ダンジョンの中は入口
        place = !q.alive ? 'down' : q.room.match ? 'arena' : q.room.dungeon ? 'dungeon' : safeAt(q.x, q.y) ? 'safe' : 'hazard';
        const at = q.room.dungeon ?? q; x = Math.round(at.x); y = Math.round(at.y);
      } else if (row && row.x != null) { x = Math.round(row.x); y = Math.round(row.y); }
      m.push({ acc: a, name: q?.name ?? row?.name ?? '？', color: q?.color ?? row?.color ?? 'cyan', lv: q?.lvl ?? 1, on, x, y, place, id: q && on && q.room === p.room ? q.id : 0 });
    }
    p.coopSent = true;
    p.conn?.send({ t: 'coop', c: { until: g.until, m } });
  }
  private coopTick(now: number) {
    for (const [gid, g] of [...this.coopG]) if (g.until <= now) {
      this.coopG.delete(gid); for (const a of g.members) this.coopOf.delete(a); this.saveGroup(gid);
      this.tellGroup(g, `🤝 協力の時間（${COOP_MIN}分）が終わりました`);
    }
    for (const [to, box] of this.coopAsk) { for (const [f, exp] of box) if (exp <= now) box.delete(f); if (!box.size) this.coopAsk.delete(to); }
  }
  alertOwner(acc: number, m: string) {
    const o = this.byAccount.get(acc), at = Date.now();
    if (o?.conn) o.conn.send({ t: 'alert', list: [{ at, m }] }); else this.store.addAlert(acc, m, at);
  }
  /** 他のプレイヤーの攻撃が当たった → 偽装が解ける */
  private exposeBox(b: Box, by: Player) {
    if (b.exposedAt || by.acc === b.acc) return;
    b.exposedAt = Date.now(); this.store.setBoxExposed(b.id, b.exposedAt);
    this.alertOwner(b.acc, `保管箱（座標 ${Math.round(b.x / 100)}, ${Math.round(b.y / 100)}）の偽装が ${by.name} の攻撃で解けた！ ${BOX_REVEAL_MIN}分後にはほかの人も開けられるようになる`);
    this.near(this.space, b, { k: 'msg', m: `残骸の偽装が解けてチェストが現れた！ ${BOX_REVEAL_MIN}分後に開けられる` });
    const owner = this.byAccount.get(b.acc);
    if (owner) { this.toast(owner, `保管箱（座標 ${Math.round(b.x / 100)}, ${Math.round(b.y / 100)}）が攻撃された！ ${BOX_REVEAL_MIN}分後にだれでも開けられるチェストになります`, false); this.sendProf(owner); }
  }
  // ======================= 拠点での操作 =======================
  station(p: Player, m: CStation) {
    if (mustFix(p)) return;
    if (m.k === 'code') { const c = this.store.makeTransferCode(p.acc); p.conn?.send({ t: 'code', ...c }); return; }   // 引き継ぎコードはどこでも
    if (m.k === 'market') return this.sendMarket(p);
    // 施設ごとにできることが違う。その施設の円の中にいるときだけ
    const need: Partial<Record<CStation['k'], FacKind>> = { move: 'storage', depositAll: 'storage', restock: 'storage', fuel: 'outfit', loadSet: 'outfit', nameSet: 'outfit', craft: 'fab',
      sell: 'trade', buy: 'trade', buyCos: 'trade', list: 'trade', buyl: 'trade', cancel: 'trade', queue: 'arena', unqueue: 'arena' };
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
        case 'nameSet': {
          const idx = Math.floor(Number(m.n)); if (!(idx >= 0 && idx < LOADOUT_SLOTS)) throw new Refuse('その番号はありません');
          const name = String(m.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) || `セット${idx + 1}`;
          this.store.nameSet(p.acc, idx, name); break;
        }
        case 'loadSet': this.swapSet(p, Math.floor(Number(m.n))); break;
        case 'craft': this.craft(p, String(m.def), Number(m.n) || 1); break;
        case 'sell': case 'list': {
          // 物資保管倉庫だけでなく、手持ち（戦利品・物資保管庫・メモリーバンク）からも売れる
          const from = ['cargo', 'safe'].includes(String(m.from)) ? String(m.from) : 'storage';
          if (from !== 'storage') { this.store.setLoc(p.acc, 'cargo', p.cargo); this.store.setLoc(p.acc, 'safe', p.safe); }
          if (m.k === 'sell') { const c = this.store.sell(p.acc, String(m.def), Number(m.n) || 1, from); this.progress(p, 'sold', c); this.toast(p, `${c}クレジットで売った`); }
          else { this.store.list(p.acc, String(m.def), Number(m.n) || 1, Number(m.price) || 0, from); this.toast(p, '取引所に出品した'); this.sendMarket(p); }
          if (from !== 'storage') { p.cargo = this.store.get(p.acc, 'cargo'); p.safe = this.store.get(p.acc, 'safe'); this.recalc(p); }
          break;
        }
        case 'buy': {
          const def = String(m.def), n = Math.max(1, Math.min(99, Number(m.n) | 0 || 1));
          if (!dailyShop().includes(def)) throw new Refuse('今日のショップにはありません（日本時間の0時に入れ替わり）');
          // 部品は先にレアリティ・個体値を決め、入る場所（倉庫 → いっぱいなら戦利品・物資保管庫）を確かめてから買う
          const keys = ITEMS[def]?.part ? Array.from({ length: n }, () => rollKey(def, R, 0, 0)) : undefined;
          const dest = this.buyDest(p, keys ? keys.map(k => [k, 1] as [string, number]) : [[def, n]]);
          this.store.setLoc(p.acc, 'cargo', p.cargo);
          this.store.buy(p.acc, def, n, dest, keys);
          if (dest === 'cargo') { p.cargo = this.store.get(p.acc, 'cargo'); this.recalc(p); }
          p.conn?.send({ t: 'made', items: keys ? keys.map(k => [k, 1] as [string, number]) : [[def, n]], dest, why: 'buy' });
          for (const k of keys ?? []) this.foundPart(p, k);
          this.toast(p, `${itemName(def)}×${n}を買った（${dest === 'cargo' ? '倉庫がいっぱいなので戦利品・物資保管庫へ' : '物資保管倉庫へ'}）`); break; }
        case 'buyCos': {   // スキン・ペットを買う（見た目だけ）
          const id = Math.floor(Number(m.id)), kind = m.cos === 'pet' ? 'pet' : m.cos === 'acc' ? 'acc' : m.cos === 'emote' ? 'emote' : 'skin';
          const em = kind === 'emote' ? emoteDef(id) : undefined, price = kind === 'pet' ? petPrice(id) : kind === 'acc' ? accPrice(id) : kind === 'emote' ? (em?.src === 'shop' ? em.need : 0) : skinPrice(id);
          if (!price) throw new Refuse('店では買えません');
          const today = dailyCos(); if (kind !== 'emote' && !(kind === 'pet' ? today.pets : kind === 'acc' ? today.accs : today.skins).includes(id)) throw new Refuse('今日は売っていません（品ぞろえは毎日0時に入れ替わります）');   // エモートはいつでも買える
          if (!this.store.buyCos(p.acc, kind, id, price)) throw new Refuse('もう持っています');
          const why = `${price.toLocaleString()}クレジットで購入`;
          if (kind === 'pet') this.afterPet(p, id, why); else if (kind === 'acc') this.afterAcc(p, id, why); else if (kind === 'emote') { p.ev.push({ k: 'msg', m: `ペットのエモート「${em!.icon} ${em!.name}」を覚えた（${why}）` }); this.sendProf(p); } else this.afterSkin(p, id, why);
          break; }
        case 'buyl': {
          const want = this.store.market().find((x: any) => x.id === Number(m.id)) as any;
          const dest = want ? this.buyDest(p, [[want.def, want.qty]]) : 'storage';
          this.store.setLoc(p.acc, 'cargo', p.cargo);
          const l = this.store.buyListing(p.acc, Number(m.id), dest); this.toast(p, `${itemName(l.def)}×${l.qty}を買った（${dest === 'cargo' ? '倉庫がいっぱいなので戦利品・物資保管庫へ' : '物資保管倉庫へ'}）`);
          if (dest === 'cargo') { p.cargo = this.store.get(p.acc, 'cargo'); this.recalc(p); }
          p.conn?.send({ t: 'made', items: [[l.def, l.qty]], dest, why: 'buy' });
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
  private leaveQueues(p: Player) { for (const q of Object.values(this.queues)) { const i = q.indexOf(p); if (i >= 0) q.splice(i, 1); } }
  private enqueue(p: Player, mode: '1v1' | '2v2') {
    this.leaveQueues(p);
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
      this.moveTo(x, room, sp.x, sp.y); Object.assign(x, { hp: x.st.hp, alive: true, combat: 0, inv: 2, sh: undefined, shBroke: false });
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
  /**
   * ダンジョンは全員で共通。倒した敵・落とし物・開けた宝箱はそのまま残る。
   * 作り直す（リセット）のは、だれもいない時に ①攻略されて復活時刻を過ぎた ②攻略されないまま60分だれも来なかった
   */
  private dungeonResetDue(room: Room, now: number) {
    const at = this.store.dungeonRespawnAt(room.dungeon!.id);
    if (at > room.bornAt) return now >= at;            // この部屋ができた後に攻略された → 復活時刻でリセット
    return now - room.emptySince > 60 * 60_000;
  }
  private dungeonRoom(d: Dungeon) {
    const key = `d${d.id}`; let r = this.rooms.get(key);
    if (r) return r;
    const L = dungeonLayout(d); r = new Room(key, { ...L, title: `${DUNGEON_LABEL[d.kind]} Lv${d.level}（${STYLE_JA[L.style as keyof typeof STYLE_JA] ?? ''}）` }, d);
    this.rooms.set(key, r);
    const cleared = this.store.dungeonRespawnAt(d.id) > Date.now();
    for (const c of L.chests) { const id = this.id(); r.chests.set(id, { kind: 7, id, x: c.x, y: c.y, opened: cleared, loot: this.chestLoot(d) }); }
    if (!cleared) {
      // ダンジョンの種類ごとの顔ぶれから、小隊（組み合わせ）を選んで置く。奥ほど強い装備を持っている
      // レベルが高いほど強い小隊が混ざり、小隊の人数も増える（Lv5で+1、Lv8で+2）
      const ros = ROSTER[d.kind], pool = squadsFor(d.kind, d.level), basic = [...new Set(ros.squads.flat())];
      L.spots.forEach(s => {
        const depth = s.x / L.w, squad = [...pool[Math.floor(R() * pool.length)]];
        for (let k = 0; k < (d.level >= 8 ? 2 : d.level >= 5 ? 1 : 0); k++) squad.push(basic[Math.floor(R() * basic.length)]);
        for (const id of squad) { const q = freeNear(r!.layout, s.x, s.y, R, 170); this.spawnEnemy(r!, q.x, q.y, d.level, id, d, depth * 1.5); }
      });
      this.spawnEnemy(r, L.boss.x, L.boss.y, d.level, ros.boss, d, 2.5);
    }
    return r;
  }
  private chestLoot(d: Dungeon): Cargo {
    const out: Cargo = {}; rollDrops(DUNGEON_LOOT[d.kind].chest, d.level, R, (k, n) => { if (n > 0) out[k] = (out[k] ?? 0) + n; });
    if (R() < 0.08 + d.level * 0.035) { const ps = DUNGEON_LOOT[d.kind].parts; out[rollKey(ps[Math.floor(R() * ps.length)], R, d.level * 0.45)] = 1; }   // 高レベルほど宝箱に部品が入っていることがある
    return out;
  }
  /** 敵を1体置く。装備のレアリティはレベルと luck（奥ほど・ボスほど大きい）で決まる */
  private spawnEnemy(room: Room, x: number, y: number, lvl: number, type: string, d?: Dungeon, luck = 0) {
    const t = ENEMY_INDEX.get(type) ?? 0, T = ENEMY_TYPES[t], gr = rollRarity(R, lvl * 0.2 + luck * 0.8);
    const id = this.id(), hp = Math.round(T.hp * LEVEL.hp(lvl) * GEAR.hp(gr));
    room.enemies.set(id, { kind: 3, id, x, y, vx: 0, vy: 0, a: R() * 6, hp, max: hp, cds: T.attacks.map(() => 0.8 + R() * 1.6), t, gr, sp: T.speed * (0.9 + R() * 0.2),
      blink: 3 + R() * 3, shielded: false, spin: R() * 6, lvl, hx: x, hy: y, phase: R() * 6, stun: 0, dungeon: d, tr: new Float32Array(HIST * 2) });
  }

  // ======================= 1 tick =======================
  step() {
    this.tick++;
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.kind === 'dungeon' && !room.players.size) continue;   // だれもいないダンジョンは止めておく
      room.grid.clear();
      for (const p of room.players) room.grid.add(p);
      for (const m of [room.enemies, room.wrecks, room.mines, room.missiles, room.chests]) for (const e of m.values()) room.grid.add(e as Entity);
    }
    for (const b of this.boxes.values()) this.space.grid.add(b);
    for (const p of [...this.players.values()]) { try { this.runPlayer(p, now); } catch (e) { console.error('stepPlayer', p.name, e); } }
    this.wakeSpace(now);
    for (const room of [...this.rooms.values()]) try {
      if (room.kind === 'dungeon' && !room.players.size) {   // だれもいないダンジョンは止めておく（敵も落とし物もそのまま。CPUも使わない）
        if (this.tick % TICK_HZ === 0 && this.dungeonResetDue(room, now)) this.rooms.delete(room.key);
        continue;
      }
      if (this.tick % 15 === 0) for (const e of room.enemies.values()) e.shielded = false;
      const hk = (this.tick % HIST) * 2;
      for (const e of room.enemies.values()) { this.stepEnemy(room, e); if (e.tr) { e.tr[hk] = e.x; e.tr[hk + 1] = e.y; } }   // 過去の位置を覚えておく（ラグの補正用）
      for (const p of room.players) { const t = (p.tr ??= new Float32Array(HIST * 2)); t[hk] = p.x; t[hk + 1] = p.y; }   // プレイヤーも（撃った人の画面では少し前の位置に見えている）
      this.stepMissiles(room); this.stepMines(room); this.stepBullets(room); this.stepZones(room);
      if (room.kind !== 'dungeon') for (const w of room.wrecks.values()) if (w.expire < now) { w.cargo = {}; this.dropChanged(room, w); }   // ダンジョンの落とし物はリセットまで残る
      if (room.match && (now > room.match.endAt || room.match.score.some(s => s >= room.match!.goal))) this.endMatch(room);
    } catch (e) { console.error('room', room.key, e); }
    if (this.tick % SNAP_EVERY === 0) this.sendSnapshots();
    if (this.tick % 10 === 0) this.sendTop();
    if (this.tick % 15 === 0) { this.coopTick(now); for (const p of this.players.values()) if (p.conn) this.sendCoop(p, now); }   // 協力の相手の位置は0.5秒ごと   // 1位の位置は1秒に3回
    if (this.tick % (TICK_HZ * 5) === 0 || this.onlineDirty) this.sendOnline();
    if (this.tick % (TICK_HZ * 60) === 0) this.everyMinute();
  }

  /** 1つの枠から撃つ。左翼・右翼の武器は翼の先から出る。手動照準砲だけは狙った方向へ、ほかは機首の向きへ */
  private fireSlot(p: Player, slot: Slot, def: string, i: Input, now: number) {
    const st = item(def)?.stats; if (!st) return;
    const room = p.room, side = slot === 'atkL' ? -1 : slot === 'atkR' ? 1 : 0;
    const c = Math.cos(p.a), s = Math.sin(p.a);
    const ox = p.x + c * (side ? 14 : 26) - s * side * 22, oy = p.y + s * (side ? 14 : 26) + c * side * 22;   // 翼の先端の位置
    if (st.ammo) {
      if ((p.ammo[st.ammo] ?? 0) <= 0) { if (now - p.warnT > 3000) { p.warnT = now; this.toast(p, `${itemName(st.ammo)}がありません（倉庫から貯蔵タンクへ）`, false); } return; }
      p.ammo[st.ammo]--; if (!p.ammo[st.ammo]) delete p.ammo[st.ammo];
      this.store.setLoc(p.acc, 'ammo', p.ammo);
    }
    const od = pinch(p);   // オーバードライブコア: HPが少ない時は威力と連射が上がる
    const spun = st.spinUp ? Math.min(1, (p.spin?.[slot] ?? 0) / st.spinUp) : 0;   // ガトリング: 回っているほど速い
    p.wcd[slot] = (st.spinUp ? (st.cd ?? 0.17) + ((st.cdMin ?? 0.05) - (st.cd ?? 0.17)) * spun : st.cd ?? 0.15) * (p.st.rofMul || 1) * (od ? 0.8 : 1);
    const dmg = (st.dmg ?? 8) * (p.st.dmgMul || 1) * (od ? p.st.overdrive : 1), n = Math.max(1, st.pellets ?? 1);
    if (st.kind === 'beam') { this.fireBeam(p, room, side, ox, oy, st.range ?? 560, dmg); return; }
    if (st.kind === 'nova') {   // 機体の周り全部へ衝撃波
      const r = st.radius ?? 270;
      this.near(room, p, { k: 'nova', x: Math.round(p.x), y: Math.round(p.y), r, id: p.id });
      for (const o of room.grid.near(p.x, p.y, r + 40)) {
        if (!(o.kind === 3 || (o.kind === 1 && o !== p && o.alive && this.canHurt(room, p, o)))) continue;
        const d = Math.sqrt(d2(p, o)), R0 = o.kind === 3 ? ENEMY_TYPES[o.t].r : SHIP.radius; if (d > r + R0) continue;
        const k = Math.max(0.45, 1 - d / (r * 1.4)), ax = (o.x - p.x) / (d || 1), ay = (o.y - p.y) / (d || 1);
        if (o.kind === 3) { const boss = !!ENEMY_TYPES[o.t].boss; this.hurtEnemy(room, o, this.critOf(p, dmg * k, o, room), p); if (!boss) { o.vx = ax * (st.knock ?? 500) * k; o.vy = ay * (st.knock ?? 500) * k; o.stun = Math.max(o.stun, 0.35); } }
        else this.hurtPlayer(room, o as Player, dmg * k, p, p);
      }
      return;
    }
    if (st.kind === 'homing' || st.kind === 'disc') {   // 曲がるレーザー・戻ってくるノコギリ（位置を毎回送る実体）
      for (let k = 0; k < n; k++) {
        const a = p.a + (n > 1 ? (k - (n - 1) / 2) * 0.4 : 0), id = this.id(), sp = st.speed ?? 800;
        room.missiles.set(id, { kind: 6, id, x: ox, y: oy, vx: Math.cos(a) * sp + p.vx * 0.3, vy: Math.sin(a) * sp + p.vy * 0.3, a, life: st.life ?? 1, owner: p.id, dmg, team: p.team, v: st.kind === 'disc' ? 2 : 1, turn: st.turn ?? 7, age: 0 });
      }
      return;
    }
    if (st.kind === 'bullet') {
      const base = st.aim && Number.isFinite(i.t ?? i.a) ? (i.t ?? i.a) : p.a;   // 手動照準砲だけ狙った方向、ほかは機首の向き
      const lag = Math.min(HIST - 1, Math.round(((p.lagMs ?? 0) / 1000) * TICK_HZ));
      for (let k = 0; k < n; k++) {
        // 複数の弾: twin は平行に並べる、それ以外は扇形に広げる
        const off = n > 1 ? k - (n - 1) / 2 : 0;
        const fan = n > 1 && !st.twin, a = base + (fan ? off * ((st.spread ?? 0.2) * 2 / (n - 1)) : 0) + (R() - 0.5) * 2 * (fan ? 0.03 : st.spread ?? 0);
        const ca = Math.cos(a), sa = Math.sin(a), sp = st.speed ?? 900, px = st.twin ? -Math.sin(base) * off * 9 : 0, py = st.twin ? Math.cos(base) * off * 9 : 0;
        const b: Bullet = { kind: 2, id: this.id(), x: ox + ca * 6 + px, y: oy + sa * 6 + py, vx: ca * sp + p.vx * 0.3, vy: sa * sp + p.vy * 0.3, life: st.life ?? 0.9, owner: p.id, fromPlayer: true, dmg, team: p.team, lag,
          pierce: st.pierce, aoe: st.aoe, stun: st.stunHit, chain: st.chain, fx: bulletFx(def) || undefined };
        if (st.acc) { b.ac = st.acc; b.age = 0; b.x0 = b.x; b.y0 = b.y; b.vx0 = b.vx; b.vy0 = b.vy; }   // ガウス: 飛ぶほど速くなる
        if (st.frag) { b.age = 0; b.split = { at: st.frag, n: st.fragN ?? 8, spd: 380, fx: 11, dmg: (st.fragDmg ?? 9) * (p.st.dmgMul || 1) * (od ? p.st.overdrive : 1), aoe: st.aoe }; }   // クラスター
        if (st.zone) b.zone = { z: st.zone === 'grav' ? 1 : 0, r: st.zoneR ?? 110, t: st.zoneT ?? 3, dps: (st.zoneDps ?? 12) * (p.st.dmgMul || 1), knock: st.knock ?? 0 };   // ナパーム・重力弾
        room.bullets.push(b);
      }
    } else if (st.kind === 'missile') {
      for (let k = 0; k < n; k++) {
        const a = p.a + (n > 1 ? (k - (n - 1) / 2) * 0.45 : 0), id = this.id();
        room.missiles.set(id, { kind: 6, id, x: ox, y: oy, vx: Math.cos(a) * (st.speed ?? 430), vy: Math.sin(a) * (st.speed ?? 430), a, life: st.life ?? 2.6, owner: p.id, dmg, team: p.team, aoe: st.aoe });
      }
    } else if (st.kind === 'mine') {
      const id = this.id(); room.mines.set(id, { kind: 5, id, x: p.x - c * 34 - s * side * 22, y: p.y - s * 34 + c * side * 22, owner: p.id, arm: 1, life: st.life ?? 60, dmg: st.dmg ?? 36, r: st.radius ?? 90, team: p.team });
    } else if (st.kind === 'emp') {
      const r2 = (st.radius ?? 380) ** 2;
      for (const e of room.enemies.values()) if (d2(p, e) < r2) e.stun = 3;
      for (const q of room.players) if (q !== p && q.alive && d2(p, q) < r2 && this.canHurt(room, p, q)) { q.stun = 2; this.mark(p, q); }
      this.near(room, p, { k: 'emp', x: Math.round(p.x), y: Math.round(p.y), r: st.radius ?? 380 });
    }
  }
  /** カスタム・防御部品の自動の効果（迎撃レーザー・自己修復・回収マグネット・自動砲塔） */
  private partEffects(p: Player, room: Room, now: number, safe: boolean) {
    const st = p.st;
    // 迎撃レーザー: 近くの他人のミサイル・地雷を1つ撃ち落とす
    if (st.pdCd && !safe) {
      p.pdCd = Math.max(0, (p.pdCd ?? 0) - DT);
      if (p.pdCd <= 0) {
        let best: Missile | Mine | null = null, bd = st.pdR ** 2;
        for (const o of room.grid.near(p.x, p.y, st.pdR)) {
          if ((o.kind !== 6 && o.kind !== 5) || (o.kind === 6 && o.v) || o.owner === p.id || (p.team && o.team === p.team) || this.allyId(p, o.owner)) continue;   // レーザー・ノコギリは撃ち落とせない
          const q = d2(p, o); if (q < bd) { bd = q; best = o; }
        }
        if (best) {
          p.pdCd = st.pdCd;
          if (best.kind === 6) room.missiles.delete(best.id); else room.mines.delete(best.id);
          this.near(room, p, { k: 'zap', x: Math.round(p.x), y: Math.round(p.y), x2: Math.round(best.x), y2: Math.round(best.y) });
          this.near(room, best, { k: 'boom', x: Math.round(best.x), y: Math.round(best.y) });
        }
      }
    }
    // 自己修復: 戦闘が終わったら（攻撃した・受けたから8秒）少しずつ回復
    if (st.regen && !inFight(p) && p.hp < st.hp * REGEN_CAP && (p.regenUsed ?? 0) < st.hp * REGEN_POOL) {   // 応急修理: 最大HPの40%まで・1回の出撃で25%まで
      const add = Math.min(st.regen * DT, st.hp * REGEN_CAP - p.hp, st.hp * REGEN_POOL - (p.regenUsed ?? 0)); p.hp += add; p.regenUsed = (p.regenUsed ?? 0) + add;
    }
    // 回収マグネット: 0.5秒ごとに近くのドロップ品を回収
    if (st.magnet && (p.magT = (p.magT ?? 0) - DT) <= 0) {
      p.magT = 0.5;
      for (const o of room.grid.near(p.x, p.y, st.magnet)) {
        if (o.kind !== 4 || d2(p, o) > st.magnet ** 2) continue;
        if (o.noPick === p.id && now < (o.noPickUntil ?? 0)) continue;
        this.rollDrop(o);
        if (!o.seen?.has(p.acc)) { (o.seen ??= new Set()).add(p.acc); this.progress(p, 'drops'); }
        const before = Object.keys(o.cargo).length;
        o.cargo = this.loot(p, o.cargo); this.dropChanged(room, o);
        if (before && Object.keys(o.cargo).length === before) break;   // 入らなかったらやめる（毎回試さない）
      }
    }
    const ts = now / 1000;
    // 体当たり（スパイク装甲・ラムブースターでブースト中）: ぶつかった相手を傷つけて押し返す
    const ramD = st.ram + (p.bst ? st.ramB : 0);
    if (ramD > 0 && !safe) {
      const hit = (p.ramHit ??= new Map());
      for (const o of room.grid.near(p.x, p.y, 90)) {
        if (!(o.kind === 3 || (o.kind === 1 && o !== p && o.alive && this.autoHurt(room, p, o)))) continue;
        const r = (o.kind === 3 ? ENEMY_TYPES[o.t].r : SHIP.radius) + SHIP.radius + 6; if (d2(p, o) > r * r || now - (hit.get(o.id) ?? 0) < 500) continue;
        hit.set(o.id, now);
        const d = Math.sqrt(d2(p, o)) || 1, ax = (o.x - p.x) / d, ay = (o.y - p.y) / d, dmg = ramD * (p.st.dmgMul || 1);
        if (o.kind === 3) { this.hurtEnemy(room, o, dmg, p); if (!ENEMY_TYPES[o.t].boss) { o.vx = ax * 380; o.vy = ay * 380; o.stun = Math.max(o.stun, 0.25); } }
        else this.hurtPlayer(room, o as Player, dmg, p, p);
        this.near(room, p, { k: 'ram', x: Math.round(p.x + ax * SHIP.radius), y: Math.round(p.y + ay * SHIP.radius), a: Math.round(Math.atan2(ay, ax) * 100) / 100 });
      }
    }
    // オービタルブレード: 3枚の刃が回り、触れた相手を切る（同じ相手には0.45秒に1回）
    if (st.orbit && !safe) {
      const hit = (p.orbHit ??= new Map()), R0 = st.orbitR;
      const blades = [0, 1, 2].map(k => { const a = bladeAng(ts, k); return { x: p.x + Math.cos(a) * R0, y: p.y + Math.sin(a) * R0 }; });
      for (const o of room.grid.near(p.x, p.y, R0 + 60)) {
        if (!(o.kind === 3 || (o.kind === 1 && o !== p && o.alive && this.autoHurt(room, p, o)))) continue;
        if (now - (hit.get(o.id) ?? 0) < 450) continue;
        const r = (o.kind === 3 ? ENEMY_TYPES[o.t].r : SHIP.radius) + 14;
        const bl = blades.find(b => (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < r * r); if (!bl) continue;
        hit.set(o.id, now);
        const dmg = this.critOf(p, st.orbit * (st.dmgMul || 1) * (pinch(p) ? st.overdrive : 1), o, room);
        if (o.kind === 3) this.hurtEnemy(room, o, dmg, p); else this.hurtPlayer(room, o as Player, dmg, p, bl);
        this.near(room, bl, { k: 'hit', x: Math.round(bl.x), y: Math.round(bl.y) });
      }
      if (hit.size > 64) for (const [k, t] of hit) if (now - t > 2000) hit.delete(k);
    }
    // 迎撃ドローン: 回っているドローンの近くに来た相手の弾を撃ち落とす
    if (st.gdCd && !safe && (p.gdT = (p.gdT ?? 0) - DT) <= 0) {
      const a = gdroneAng(ts), dx = p.x + Math.cos(a) * GDRONE_R, dy = p.y + Math.sin(a) * GDRONE_R, r2 = st.gdR ** 2;
      let bi = -1, bd = r2;
      for (let n = 0; n < room.bullets.length; n++) {
        const b = room.bullets[n]; if (b.owner === p.id) continue;
        if (b.fromPlayer) { const o = this.players.get(b.owner); if (!o || !this.autoHurt(room, o, p)) continue; }
        const q = (b.x - dx) ** 2 + (b.y - dy) ** 2; if (q < bd) { bd = q; bi = n; }
      }
      if (bi >= 0) {
        const b = room.bullets[bi]; room.bullets.splice(bi, 1); p.gdT = st.gdCd;
        this.near(room, p, { k: 'zap', x: Math.round(dx), y: Math.round(dy), x2: Math.round(b.x), y2: Math.round(b.y), v: 1 });
      } else p.gdT = 0.1;
    }
    // 自動砲塔: 近くの敵を自動で撃つ
    if (st.autoDmg && !safe && p.stun <= 0 && (p.autoT = (p.autoT ?? 0) - DT) <= 0) {
      let tg: Player | Enemy | null = null, bd = st.autoRange ** 2;
      for (const o of room.grid.near(p.x, p.y, st.autoRange)) {
        if (!(o.kind === 3 || (o.kind === 1 && o !== p && o.alive && this.autoHurt(room, p, o)))) continue;
        const q = d2(p, o); if (q < bd) { bd = q; tg = o as Player | Enemy; }
      }
      if (tg) {
        p.autoT = st.autoCd * (st.rofMul || 1);
        const t = Math.sqrt(bd) / 1000, a = Math.atan2(tg.y + tg.vy * t - p.y, tg.x + tg.vx * t - p.x), ca = Math.cos(a), sa = Math.sin(a);
        room.bullets.push({ kind: 2, id: this.id(), x: p.x + ca * 22, y: p.y + sa * 22, vx: ca * 1000, vy: sa * 1000, life: st.autoRange / 1000 + 0.05, owner: p.id, fromPlayer: true, dmg: st.autoDmg * (st.dmgMul || 1), team: p.team });
      } else p.autoT = 0.2;
    }
  }
  /** 使うアイテム（修理キット・燃料缶・シールドセル・エネルギーセル）。メモリーバンク → 戦利品・物資保管庫 → 貯蔵タンクの順に探す */
  useItem(p: Player, def: string) {
    const it = ITEMS[def], u = it?.use; if (!u) throw new Refuse('使えるアイテムではありません');
    if (!p.alive) throw new Refuse('撃墜されている間は使えません');
    const cd = p.useCd ??= {}, now = Date.now();
    if ((cd[u.kind] ?? 0) > now) throw new Refuse(`まだ使えません（あと${Math.ceil(((cd[u.kind] ?? 0) - now) / 1000)}秒）`);
    const from = (['safe', 'cargo', 'ammo'] as const).find(l => ((l === 'safe' ? p.safe : l === 'cargo' ? p.cargo : p.ammo)[def] ?? 0) > 0);
    if (!from) throw new Refuse(`${it.name}を持っていません`);
    const outside = !(p.room === this.space && safeAt(p.x, p.y)), lim = u.kind === 'heal' || u.kind === 'fuel' ? u.kind : null, uses = (p.uses ??= { heal: 0, fuel: 0 });
    if (lim && outside && uses[lim] >= USE_LIMIT) throw new Refuse(`${lim === 'heal' ? '修理キット' : '燃料缶'}は拠点の外では${USE_LIMIT}回までです。拠点に戻ると、また使えます`);
    if (u.kind !== 'energy' && inFight(p)) throw new Refuse(`戦闘中は${u.kind === 'fuel' ? '燃料補給' : '回復'}できません（あと${Math.ceil(fightLeft(p))}秒）`);
    if (u.kind === 'heal') { if (p.hp >= p.st.hp) throw new Refuse('HPは満タンです'); p.hp = Math.min(p.st.hp, p.hp + u.amount); }
    else if (u.kind === 'fuel') { if (p.fuel >= p.fuelLoad - 0.5) throw new Refuse(`燃料は積んでいる量（${p.fuelLoad}%）まで入っています`); p.fuel = Math.min(p.fuelLoad, p.fuel + u.amount); }
    else if (u.kind === 'shield') { if (!p.st.shield) throw new Refuse('バリアを付けていません'); if (p.sh === undefined && !p.shBroke) throw new Refuse('バリアは満タンです'); p.sh = undefined; p.shBroke = false; this.near(p.room, p, { k: 'shup', x: Math.round(p.x), y: Math.round(p.y), id: p.id }); }
    else { if (p.en >= SHIP.energy - 1) throw new Refuse('エネルギーは満タンです'); p.en = SHIP.energy; }
    const c = from === 'safe' ? p.safe : from === 'cargo' ? p.cargo : p.ammo;
    c[def]--; if (!c[def]) delete c[def];
    this.store.setLoc(p.acc, from, c); this.store.log(p.acc, def, 1, from, 'use', 'use');
    cd[u.kind] = now + (u.kind === 'heal' ? 6000 : 3000);
    if (lim && outside) uses[lim]++;
    this.recalc(p);
    if (u.kind === 'heal') this.near(p.room, p, { k: 'heal', x: Math.round(p.x), y: Math.round(p.y), id: p.id });
    this.toast(p, `${it.name}を使った`);
  }
  /** ワープドライブ: ブーストを押すとためはじめ、ため終わると機首の向きへ瞬間移動。ためている間にもう一度押すとやめる */
  private stepWarp(p: Player, room: Room, i: Input) {
    const press = !!i.b && !p.wbp; p.wbp = i.b ? 1 : 0;
    p.warpCd = Math.max(0, (p.warpCd ?? 0) - DT);   // 入力ごとに呼ばれるので短めに減ることがある（3秒ほど）
    const stop = () => { p.warpT = 0; this.near(room, p, { k: 'wch', id: p.id, t: 0 }); };
    if (press) {
      if (p.warpT) stop();
      else if (p.lk) this.toast(p, 'ブーストを使い切ったので、満タンに戻るまでワープできません', false);
      else if (p.warpCd <= 0 && p.en >= WARP_COST && p.stun <= 0 && p.fuel > 0 && !p.docked) { p.warpT = p.st.warpCharge || 2; p.warpEnd = Date.now() + p.warpT * 1000; this.near(room, p, { k: 'wch', id: p.id, t: Math.round(p.warpT * 100) / 100, d: Math.round(p.st.warp) }); }
      else if (p.en < WARP_COST) this.toast(p, `ワープのエネルギーが足りません（${WARP_COST}必要）`, false);
    }
    if (i.wx !== undefined && i.wy !== undefined) { p.wTx = i.wx; p.wTy = i.wy; } else if (!p.warpT || press) { p.wTx = p.wTy = undefined; }
    if (!p.warpT) return;
    if (p.stun > 0 || !p.alive) return stop();
    { // 狙いが動いたら、まわりの人にも行き先を知らせる（0.2秒に1回まで）
      const now = Date.now(), s = p.wSent;
      if (p.wTx !== undefined && p.wTy !== undefined && now - (p.wSentT ?? 0) > 200 && (!s || Math.hypot(s[0] - p.wTx, s[1] - p.wTy) > 30)) {
        p.wSent = [Math.round(p.wTx), Math.round(p.wTy)]; p.wSentT = now; this.near(room, p, { k: 'wtg', id: p.id, dx: p.wSent[0], dy: p.wSent[1] });
      }
    }
    p.warpT = Math.max(0.01, ((p.warpEnd ?? 0) - Date.now()) / 1000); if (Date.now() < (p.warpEnd ?? 0)) return;   // 時計で数える（入力が詰まっても同じ長さ）
    const L = room.layout, aim = warpAim(p.a, p.st.warp, p.wTx, p.wTy), dist = aim.d, mx = p.x + Math.cos(aim.a) * dist / 2, my = p.y + Math.sin(aim.a) * dist / 2;
    p.wSent = undefined; p.wTx = p.wTy = undefined;
    const d = warpDest(p.x, p.y, aim.a, dist, { w: L.w, h: L.h, walls: L.walls, rocks: room === this.space ? propsNear(mx, my, dist / 2 + 300).filter(o => o.kind === 0) : undefined });
    const x0 = Math.round(p.x), y0 = Math.round(p.y);
    p.warpT = 0; p.warpCd = WARP_CD; p.en = Math.max(0, p.en - WARP_COST); if (p.en <= 0) p.lk = 1;
    p.x = d.x; p.y = d.y; p.vx *= 0.3; p.vy *= 0.3;
    const ev = { k: 'tp' as const, id: p.id, x: x0, y: y0, x2: Math.round(d.x), y2: Math.round(d.y) };
    for (const q of room.players) if (d2(q, { x: x0, y: y0 }) < (AOI + 300) ** 2 || d2(q, d) < (AOI + 300) ** 2) q.ev.push(ev);   // 出た所・着いた所の近くの人へ
  }
  private env(p: Player): MoveEnv {
    const L = p.room.layout;
    const st = (p.adrT ?? 0) > 0 ? { ...p.st, speed: p.st.speed * ADREN_MUL, boostSpeed: p.st.boostSpeed * ADREN_MUL } : p.st;   // アドレナリン: 速くなる（画面の先読みも同じ式）
    return { w: L.w, h: L.h, walls: L.walls, st, burnFuel: p.room.kind === 'dungeon' || (p.room.kind === 'space' && !safeAt(p.x, p.y)), stunned: p.stun > 0,
      rocks: p.room === this.space ? propsNear(p.x, p.y, 260).filter(o => o.kind === 0) : undefined };
  }
  /**
   * モバイル回線のように入力がまとめて届いたり途切れたりしても、送られた入力を順番どおり1つずつ計算する
   * （画面側の先読みと同じ結果になり、引き戻されない）。
   * 入力が来ない間は最大 HOLD_TICKS だけその機体の計算を待ち、あとから届いたら1tickに最大4つまで追いつく。
   * 追いつける量は待った分だけなので、入力を多く送っても速くは動けない。
   */
  private runPlayer(p: Player, now: number) {
    if (!p.alive || !p.conn) { p.credit = 1; p.starve = 0; p.owed = 0; return this.stepPlayer(p, now); }
    p.credit = Math.min(HOLD_TICKS + 1, p.credit + 1);
    if (p.inputs.length) p.starve = 0;
    // 途切れている間に「前の入力のまま」進めた分は、遅れて届いた入力で同じ数だけ置き換え済みとみなす（二重に進まない＝引き戻しが出ない）
    while (p.owed && p.inputs.length) { const i = p.inputs.shift()!; p.last = i; p.ack = Math.max(p.ack, i.s); p.owed--; }
    let n = 0;
    while (p.inputs.length && p.credit >= 1 && n < 4) { this.stepPlayer(p, now); p.credit--; n++; if (!p.alive) return; }
    if (n || p.inputs.length) return;
    if (++p.starve > HOLD_TICKS) { this.stepPlayer(p, now); p.credit = 0; p.owed = Math.min(TICK_HZ, (p.owed ?? 0) + 1); }   // 長く途切れたら前の入力のまま進める
  }
  private stepPlayer(p: Player, now: number) {
    if (!p.conn && now - p.dcAt > rules.disconnectGraceSec * 1000) return this.remove(p);
    p.combat = Math.max(0, p.combat - DT); p.fight = Math.max(0, (p.fight ?? 0) - DT); p.stun = Math.max(0, p.stun - DT); p.inv = Math.max(0, p.inv - DT);
    if (!p.alive) { p.rs -= DT; if (p.rs <= 0) this.respawn(p); return; }
    const room = p.room;
    const i = p.inputs.shift() ?? p.last; p.last = i; p.ack = Math.max(p.ack, i.s);
    p.idle = i.mx || i.my || i.w || i.b ? 0 : (p.idle ?? 0) + DT;   // 動いていない時間（放置で無敵）
    this.recalc(p);                                   // 燃料が減ると軽くなるので毎回計算し直す（画面側の先読みと同じ条件にする）
    if (p.sh !== undefined && now - (p.hitAt ?? 0) >= SHIELD_REGEN_SEC * 1000) {   // 30秒攻撃を受けなければシールド回復
      if (p.shBroke) { this.toast(p, 'シールドが回復した'); this.near(p.room, p, { k: 'shup', x: Math.round(p.x), y: Math.round(p.y), id: p.id }); }
      p.sh = undefined; p.shBroke = false;
    }
    const dashed = stepShip(p, i, DT, this.env(p));
    if (dashed) {   // ダッシュ・ロケットの加速: 周りに見せる。フェイズダッシュは一瞬無敵
      if (p.st.phase) { p.inv = Math.max(p.inv, p.st.phase); p.phaseDash = p.st.phase; }
      this.near(room, p, { k: 'dash', id: p.id, x: Math.round(p.x), y: Math.round(p.y), a: Math.round(Math.atan2(p.vy, p.vx) * 100) / 100, t: ITEMS[baseOf(p.equip.booster ?? '')]?.look ?? 0 });
    }
    p.phaseDash = Math.max(0, (p.phaseDash ?? 0) - DT); p.phaseT = Math.max(0, (p.phaseT ?? 0) - DT); p.adrT = Math.max(0, (p.adrT ?? 0) - DT);
    if (p.reactT) for (let k = 0; k < 4; k++) p.reactT[k] = Math.max(0, p.reactT[k] - DT);
    if (p.st.osh && p.oshV !== undefined && now - (p.oshT ?? 0) >= p.st.oshDelay * 1000) { p.oshV = Math.min(p.st.osh, p.oshV + p.st.osh * 0.6 * DT); if (p.oshV >= p.st.osh) p.oshV = undefined; }   // オーバーシールド: すばやく回復
    if (p.st.warp) this.stepWarp(p, room, i);
    const safe = room === this.space ? safeAt(p.x, p.y) : null;
    const canFire = !safe && p.stun <= 0 && !(room.match?.over) && !(p.st.cruise && p.bst);   // クルーズドライブ: ブースト中は撃てない
    // セーフティに CLOAK_SEC 秒いると透明化（ほかの人の画面から消える）。出た瞬間に解除
    if (safe && p.alive) p.safeIn ??= now; else p.safeIn = undefined;
    if (safe && p.uses && (p.uses.heal || p.uses.fuel)) p.uses = { heal: 0, fuel: 0 };
    if (safe) { p.regenUsed = 0; p.leechUsed = 0; }   // 自己修復の残りも戻る   // 拠点に戻ると、修理キット・燃料缶の回数が戻る
    p.cloak = p.safeIn !== undefined && now - p.safeIn >= CLOAK_SEC * 1000;
    for (const k in p.wcd) p.wcd[k] = Math.max(0, p.wcd[k] - DT);
    if (i.mx || i.my || i.w || i.b) p.actSec = (p.actSec ?? 0) + DT;   // 動かす・撃つ・ブーストしている（放置ではない）
    // 武器の種類ごとにボタンが1つ。押されたボタンの武器を、付けている枠からそれぞれ撃つ
    weaponGroups(p.equip).forEach((g, gi) => {
      const chg = (p.chg ??= {});
      const spin = (p.spin ??= {});
      if (!(i.w & (1 << gi)) || !canFire) { for (const slot of g.slots) { delete chg[slot]; delete spin[slot]; } return; }
      for (const slot of g.slots) {
        spin[slot] = (spin[slot] ?? 0) + DT;   // ガトリング: 押している間だけ回り続ける
        if ((p.wcd[slot] ?? 0) > 0) continue;
        const def = p.equip[slot] ?? g.def, ch = item(def)?.stats?.charge;
        if (ch) {   // ためる武器（レールガン）: 押し続けてためてから撃つ。ため始めを周りに知らせて、光と音を出してもらう
          if (chg[slot] === undefined) { chg[slot] = 0; this.near(room, p, { k: 'rch', id: p.id, s: slot === 'atkL' ? -1 : slot === 'atkR' ? 1 : 0, t: ch }); }
          chg[slot] += DT; if (chg[slot] + 1e-6 < ch) continue;
          delete chg[slot];
        }
        this.fireSlot(p, slot, def, i, now);
      }
    });
    // オプション: 武器を撃っている間、両横の子機も光弾を撃つ
    if (p.st.options && canFire && i.w && (p.optT = (p.optT ?? 0) - DT) <= 0) {
      p.optT = p.st.optCd * (p.st.rofMul || 1);
      const c = Math.cos(p.a), s = Math.sin(p.a), d = p.st.optDmg * (p.st.dmgMul || 1) * (pinch(p) ? p.st.overdrive : 1);
      for (const [ox, oy] of optionPos(p.x, p.y, p.a)) room.bullets.push({ kind: 2, id: this.id(), x: ox + c * 8, y: oy + s * 8, vx: c * 1000 + p.vx * 0.3, vy: s * 1000 + p.vy * 0.3, life: 0.7, owner: p.id, fromPlayer: true, dmg: d, team: p.team, fx: 14 });
    }
    // 後部のフレア: 近づいてきたミサイルを自動で撃ち落とす
    p.flareCd = Math.max(0, p.flareCd - DT);
    if (p.st.flare && p.flareCd <= 0 && !safe) {
      const fs = ITEMS.flare.stats!, r2 = (fs.radius ?? 650) ** 2;
      const threat = [...room.missiles.values()].filter(m => !m.v && m.owner !== p.id && d2(p, m) < r2 && (m.team === 0 || m.team !== p.team || !p.team) && !this.allyId(p, m.owner));
      if (threat.length) {
        p.flareCd = fs.cd ?? 8;
        for (const m of threat) { room.missiles.delete(m.id); this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y) }); }
        this.near(room, p, { k: 'flare', x: Math.round(p.x), y: Math.round(p.y), a: Math.round(p.a * 100) / 100, id: p.id });
      }
    }
    this.partEffects(p, room, now, !!safe);
    // 拠点の中心に入ったら修理・給油。倉庫（チェスト）への出し入れは自分で行う
    const fac = safe && !inFight(p) ? facilityAt(p.x, p.y) : null;   // 戦闘中は施設（修理・給油も）を使えない
    p.fac = fac?.kind ?? '';
    const dockNow = fac?.kind === 'dock';
    if (dockNow && !p.docked) {
      if (p.home !== safe!.id) { p.home = safe!.id; this.store.setHome(p.acc, safe!.id); }
      p.hp = p.st.hp; p.fuel = p.fuelLoad; this.recalc(p);
      if (Object.keys(p.cargo).length) p.ev.push({ k: 'msg', m: '拠点に到着。「倉庫」から戦利品をしまえます' });
      this.sendProf(p);
    }
    p.docked = dockNow;
    if (room === this.space && this.tick % 15 === 0) this.discoverNear(p);
    // 位置とHPを10秒ごとに保存
    if ((p.saveT -= DT) <= 0) { p.saveT = 10; this.savePos(p); }
  }
  /** 積荷に入るだけ入れて、入らなかった分を返す */
  private loot(p: Player, c: Cargo, roll?: number): Cargo {
    let took = 0; const left: Cargo = {}, got: string[] = [];
    if (roll !== undefined) {                     // 敵の落とした部品は、拾ったときにレアリティと個体値が決まる
      const c2: Cargo = {};
      for (const [def, qty] of Object.entries(c)) {
        if (ITEMS[def]?.part && !def.includes('~')) for (let i = 0; i < qty; i++) { const k = rollKey(def, R, roll + (p.st.luck || 0)); c2[k] = (c2[k] ?? 0) + 1; got.push(k); }
        else c2[def] = (c2[def] ?? 0) + qty;
      }
      c = c2;
    }
    for (const [def, qty] of Object.entries(c)) {
      if (isSkinItem(def)) { this.giveSkin(p, skinOfItem(def), 'ドロップ'); continue; }   // スキンデータは拾うとすぐ使える
      const n = canFit(p.cargo, def, qty, p.st.cargoSlots, p.st.cargoCap);
      if (n > 0) { p.cargo[def] = (p.cargo[def] ?? 0) + n; took += n; this.store.log(p.acc, def, n, 'space', 'cargo', 'loot'); }
      if (qty - n > 0) left[def] = qty - n;
    }
    if (took) { this.store.setLoc(p.acc, 'cargo', p.cargo); this.recalc(p); p.ev.push({ k: 'msg', m: `回収 ${took}個` + (Object.keys(left).length ? '（戦利品・物資保管庫がいっぱい）' : '') }); }
    for (const k of got) if (!left[k]) { p.ev.push({ k: 'msg', m: `部品を手に入れた: ${itemName(k)}［${RARITY[item(k)?.rarity ?? 0]}］` }); this.foundPart(p, k); }
    for (const [k, n] of Object.entries(c)) if (!got.includes(k) && item(k)?.rarity !== undefined && (left[k] ?? 0) < n) this.foundPart(p, k);
    else if (Object.keys(left).length) p.ev.push({ k: 'msg', m: '戦利品・物資保管庫がいっぱいです' });
    return left;
  }
  /** life = 消えるまでの秒。プレイヤーが落とした物は10分、敵の戦利品は5分 */
  private dropWreck(room: Room, x: number, y: number, cargo: Cargo, life = rules.wreckLifetimeSec, roll?: number) {
    if (!Object.keys(cargo).length) return 0;
    const id = this.id(); room.wrecks.set(id, { kind: 4, id, x, y, cargo, expire: Date.now() + life * 1000, roll });
    return id;
  }
  private respawn(p: Player) {
    const m = p.room.match;
    if (m && !m.over) { const sp = ARENA_SPAWNS[p.team - 1][R() < 0.5 ? 0 : 1]; Object.assign(p, { x: sp.x, y: sp.y, vx: 0, vy: 0, hp: p.st.hp, alive: true, stun: 0, inv: 2, sh: undefined, shBroke: false }); return; }
    this.spawnAtHome(p);
    if (hasTracer(p.skin)) this.near(p.room, p, { k: 'warp', x: Math.round(p.x), y: Math.round(p.y), sk: p.skin! });   // 出撃ワープエフェクト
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
        const pool = [...squadsFor(dg.kind, dg.level).flat(), ...SPACE_ROSTER].filter(id => !ENEMY_TYPES[ENEMY_INDEX.get(id)!].boss && ENEMY_TYPES[ENEMY_INDEX.get(id)!].move !== 'turret');
        this.spawnEnemy(this.space, dg.x + Math.cos(a) * 600, dg.y + Math.sin(a) * 600, dg.level, pool[Math.floor(R() * pool.length)], dg);
      }
    }
  }
  private stepEnemy(room: Room, e: Enemy) {
    const T = ENEMY_TYPES[e.t], walls = room.layout.walls.length > 0, now = Date.now();
    if (e.stun > 0) { e.stun -= DT; e.vx *= 0.9; e.vy *= 0.9; e.x += e.vx * DT; e.y += e.vy * DT; e.dashT = 0; e.dashW = 0; collide(e, room.layout, T.r); return; }
    let tg: Player | null = null, best = T.range ** 2;
    for (const o of room.grid.near(e.x, e.y, T.range)) {
      if (o.kind !== 1 || !o.alive || o.inv > 0 || afk(o) || (room === this.space && safeAt(o.x, o.y))) continue;
      const q = d2(e, o); if (q < best) { best = q; tg = o; }
    }
    // ボスの本気モード: 体力が半分を切ったら技が増えて速くなる
    if (T.boss && T.phase2 && !e.rage && e.hp < e.max * 0.5) {
      e.rage = true; e.cds = [...e.cds, ...T.phase2.map(() => 0.6)];
      this.near(room, e, { k: 'rage', x: Math.round(e.x), y: Math.round(e.y), r: T.r });
      for (const p of room.players) p.ev.push({ k: 'msg', m: `${T.name}が本気になった！ 新しい技に気をつけろ` });
    }
    const atks: Attack[] = e.rage && T.phase2 ? [...T.attacks, ...T.phase2] : T.attacks;
    const lvSp = LEVEL.move(e.lvl) * (e.rage ? T.rage ?? 1.2 : 1);
    e.phase += DT * 0.6; e.spin += DT * 1.7;
    // ---- 突進（予告 → 一直線に突っ込む） ----
    if ((e.dashW ?? 0) > 0) {
      e.dashW! -= DT; e.vx *= 0.85; e.vy *= 0.85; e.x += e.vx * DT; e.y += e.vy * DT; collide(e, room.layout, T.r);
      if (tg) e.dashA = Math.atan2(tg.y - e.y, tg.x - e.x); e.a = e.dashA ?? e.a;
      if (e.dashW! <= 0) e.dashT = 0.55;
      return;
    }
    if ((e.dashT ?? 0) > 0) {
      e.dashT! -= DT; const sp = Math.max(700, e.sp * 3.2); e.vx = Math.cos(e.dashA!) * sp; e.vy = Math.sin(e.dashA!) * sp; e.a = e.dashA!;
      const x0 = e.x, y0 = e.y; e.x += e.vx * DT; e.y += e.vy * DT; collide(e, room.layout, T.r);
      if (Math.hypot(e.x - x0, e.y - y0) < sp * DT * 0.3) e.dashT = 0;   // 壁にぶつかったら止まる
      for (const o of room.grid.near(e.x, e.y, T.r + 40)) if (o.kind === 1 && o.alive && o.inv <= 0 && d2(o, e) < (T.r + SHIP.radius + 6) ** 2 && !(room === this.space && safeAt(o.x, o.y))) { this.hurtPlayer(room, o, e.dashDmg ?? 10, e, e); e.dashT = 0; }
      return;
    }
    // ---- 動き方: 目標の地点を決める ----
    let tx = e.hx + Math.cos(e.phase) * 300, ty = e.hy + Math.sin(e.phase) * 300, sp = e.sp * 0.5 * lvSp;
    if (tg) {
      const dist = Math.sqrt(best), ang = Math.atan2(tg.y - e.y, tg.x - e.x); e.a = ang; sp = e.sp * lvSp;
      e.side ??= R() < 0.5 ? 1 : -1;
      if (T.move === 'charge' || T.move === 'swarm') { tx = tg.x + (T.move === 'swarm' ? Math.cos(e.phase * 3) * 60 : 0); ty = tg.y + (T.move === 'swarm' ? Math.sin(e.phase * 3) * 60 : 0); }
      else if (T.move === 'kite') { const back = dist < T.keep ? -1 : dist > T.keep + 150 ? 1 : 0; tx = e.x + Math.cos(ang) * 200 * back + Math.cos(ang + Math.PI / 2) * 160 * e.side * Math.sin(e.phase * 2); ty = e.y + Math.sin(ang) * 200 * back + Math.sin(ang + Math.PI / 2) * 160 * e.side * Math.sin(e.phase * 2); }
      else if (T.move === 'flank') {   // 相手の背中側・横へ回りこむ（ときどき回る向きを変える）
        if (R() < DT * 0.15) e.side = -(e.side ?? 1);
        const back = tg.a + Math.PI + e.side * 0.9; tx = tg.x + Math.cos(back) * T.keep; ty = tg.y + Math.sin(back) * T.keep;
      } else if (T.move === 'strafe') {   // すれ違い: 相手の向こう側の地点へ飛び、着いたら折り返す
        if (e.sx === undefined || Math.hypot(e.sx - e.x, e.sy! - e.y) < 120 || (e.stT = (e.stT ?? 0) - DT) < -4) {
          const a2 = ang + (R() - 0.5) * 0.8, through = T.keep + 260; e.sx = tg.x + Math.cos(a2) * through; e.sy = tg.y + Math.sin(a2) * through; e.stT = 0;
        }
        tx = e.sx; ty = e.sy!; sp *= 1.15;
      }
      else { const a2 = e.phase * e.side; tx = tg.x + Math.cos(a2) * T.keep; ty = tg.y + Math.sin(a2) * T.keep; }
      if (T.move === 'blink' && (e.blink -= DT) <= 0) {            // 瞬間移動: 相手の周りの空いている場所へ
        e.blink = 4 + R() * 3; const a2 = R() * Math.PI * 2, q = walls ? room.nav.freeAround(tg.x + Math.cos(a2) * T.keep, tg.y + Math.sin(a2) * T.keep, T.r, R, 120) : { x: tg.x + Math.cos(a2) * T.keep, y: tg.y + Math.sin(a2) * T.keep };
        if (!walls || !inWall(room.layout.walls, q.x, q.y, T.r)) { this.near(room, e, { k: 'emp', x: Math.round(e.x), y: Math.round(e.y), r: 60 }); e.x = q.x; e.y = q.y; e.vx = e.vy = 0; }
      }
    } else e.a = Math.atan2(ty - e.y, tx - e.x);
    if (T.move !== 'turret') {
      // 壁の向こうなら道さがしで回りこむ（ボスも構造物に引っかからない）
      if (walls) { const wp = room.nav.steer(e.x, e.y, tx, ty, T.r, now); tx = wp.x; ty = wp.y; }
      const dx = tx - e.x, dy = ty - e.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, 3 * DT), slow = l < 40 ? l / 40 : 1;
      e.vx += (dx / l * sp * slow - e.vx) * k; e.vy += (dy / l * sp * slow - e.vy) * k;
      e.x += e.vx * DT; e.y += e.vy * DT;
      collide(e, room.layout, T.r);
      // 動けていない（壁に押しつけられている）なら、近くの空いている場所へ向きを変える
      if (this.tick % 15 === 0) {
        const moved = Math.hypot(e.x - (e.lx ?? e.x), e.y - (e.ly ?? e.y)); e.lx = e.x; e.ly = e.y;
        if (moved < 12 && l > 80) { e.stuck = (e.stuck ?? 0) + 1; if (e.stuck >= 3 && walls) { const q = room.nav.freeAround(e.x, e.y, T.r, R, 240); e.hx = q.x; e.hy = q.y; e.sx = q.x; e.sy = q.y; e.side = -(e.side ?? 1); e.stuck = 0; } } else e.stuck = 0;
      }
    }
    // 支援: 修理・シールド
    if (T.support && this.tick % 15 === 0) for (const o of room.grid.near(e.x, e.y, 350)) {
      if (o.kind !== 3 || o === e || d2(o, e) > 350 ** 2) continue;
      if (T.support === 'heal') o.hp = Math.min(o.max, o.hp + o.max * 0.05);
      else o.shielded = true;
    }
    for (let i = 0; i < e.cds.length; i++) e.cds[i] -= DT;
    const shot = (a: number, spd: number, dmg: number, life = 2.2, fx = 0, extra?: Partial<Bullet>) => {
      const b: Bullet = { kind: 2, id: this.id(), x: e.x + Math.cos(a) * (T.r + 6), y: e.y + Math.sin(a) * (T.r + 6), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, owner: e.id, fromPlayer: false, dmg, team: -1, fx: fx || undefined, ...extra };
      if (b.w || b.ac || b.split) { b.x0 = b.x; b.y0 = b.y; b.vx0 = b.vx; b.vy0 = b.vy; b.age = 0; }
      room.bullets.push(b); return b;
    };
    // 遅れて出る弾（狙撃の予告のあと・なぎ払いの帯）
    if (e.pend?.length) for (let i = e.pend.length - 1; i >= 0; i--) { const q = e.pend[i]; q.t -= DT; if (q.t <= 0) { shot(q.a, q.spd, q.dmg, 2.4, q.fx); e.pend.splice(i, 1); } }
    if (!tg || best > T.range ** 2) return;
    const dmgK = LEVEL.dmg(e.lvl) * GEAR.dmg(e.gr), cdK = GEAR.cd(e.gr) * LEVEL.cd(e.lvl) / (e.rage ? 1.15 : 1), spK = LEVEL.shot(e.lvl), dist = Math.sqrt(best);
    atks.forEach((at, i) => {
      if (e.cds[i] > 0) return;
      const dmg = Math.round(at.dmg * dmgK * 10) / 10, spd = (at.speed ?? 480) * spK, n = at.n ?? 1, fx = at.fx ?? 0;
      e.cds[i] = at.cd * cdK * (0.85 + R() * 0.3);
      if (at.kind === 'ram') { e.cds[i] = 0; if (dist < T.r + 24) { this.hurtPlayer(room, tg!, dmg, e, e); e.cds[i] = at.cd * cdK; } return; }
      if (at.kind === 'aim') shot(e.a, spd, dmg, 2.2, fx);
      else if (at.kind === 'lead') { const lead = dist / spd; shot(Math.atan2(tg!.y + tg!.vy * lead - e.y, tg!.x + tg!.vx * lead - e.x), spd, dmg, 2.2, fx); }
      else if (at.kind === 'spread') for (let k = 0; k < n; k++) shot(e.a + (k - (n - 1) / 2) * (at.arc ?? 0.15), spd, dmg, 2.2, fx);
      else if (at.kind === 'burst' || at.kind === 'beam') for (let k = 0; k < n; k++) { const bl = shot(e.a + (R() - 0.5) * (at.kind === 'beam' ? 0.02 : 0.08), spd, dmg, 2.2, fx); bl.x -= bl.vx * k * (at.kind === 'beam' ? 0.035 : 0.07); bl.y -= bl.vy * k * (at.kind === 'beam' ? 0.035 : 0.07); bl.life += k * 0.07; }
      else if (at.kind === 'ring') for (let k = 0; k < n; k++) shot(e.phase + k * Math.PI * 2 / n, spd, dmg, 2.2, fx);
      else if (at.kind === 'spiral') for (let k = 0; k < n; k++) shot(e.spin + k * Math.PI * 2 / n, spd, dmg, 2.6, fx);
      else if (at.kind === 'curve') for (let k = 0; k < n; k++) {   // 左右に開いてから曲がって相手を挟む
        const side = k % 2 ? 1 : -1, off = (at.arc ?? 0.6) * (1 + Math.floor(k / 2) * 0.5);
        shot(e.a + side * off, spd, dmg, 2.6, fx || 27, { w: -side * (at.w ?? 1.2) });
      }
      else if (at.kind === 'flower') { const base = e.spin; for (let k = 0; k < n; k++) shot(base + k * Math.PI * 2 / n, spd, dmg, 3, fx || 25, { w: (k % 2 ? 1 : -1) * (at.w ?? 1) }); }
      else if (at.kind === 'accel') { const ring = !at.arc; for (let k = 0; k < n; k++) shot(ring ? e.phase + k * Math.PI * 2 / n : e.a + (k - (n - 1) / 2) * (at.arc! / Math.max(1, n - 1)) * 2, spd * 0.25, dmg, 3, fx || 22, { ac: at.ac ?? 1.6 }); }
      else if (at.kind === 'nova') for (const [m, f] of [[1, 0], [0.72, 0.5], [0.5, 0]] as const) for (let k = 0; k < n; k++) shot(e.phase + (k + f) * Math.PI * 2 / n, spd * m, dmg, 2.8, fx || 22);
      else if (at.kind === 'scatter') for (let k = 0; k < n; k++) shot(e.a + (R() - 0.5) * 2 * (at.arc ?? 0.6), spd * (0.7 + R() * 0.5), dmg, 2.2, fx);
      else if (at.kind === 'wall') {   // 相手へ向かう弾の壁。真ん中あたりに1つすき間
        const gap = Math.floor(R() * (n - 2)) + 1, px = -Math.sin(e.a), py = Math.cos(e.a);
        for (let k = 0; k < n; k++) { if (k === gap) continue; const o = (k - (n - 1) / 2) * 34, b = shot(e.a, spd, dmg, 3, fx || 22); b.x += px * o; b.y += py * o; }
      }
      else if (at.kind === 'bomb') { const lead = Math.min(1.2, dist / Math.max(200, spd)); shot(Math.atan2(tg!.y + tg!.vy * lead * 0.5 - e.y, tg!.x + tg!.vx * lead * 0.5 - e.x), spd, dmg, 3, 28, { split: { at: Math.min(1.4, Math.max(0.6, dist / spd)), n, spd: 300 * spK, fx: fx && fx !== 28 ? fx : 0, dmg } }); }
      else if (at.kind === 'snipe') {   // 予告線（0.75秒）のあと、とても速い1発
        const a = Math.atan2(tg!.y - e.y, tg!.x - e.x); (e.pend ??= []).push({ t: 0.75, a, spd, dmg, fx: fx || 21 });
        this.near(room, e, { k: 'tele', x: Math.round(e.x), y: Math.round(e.y), a: Math.round(a * 100) / 100, len: Math.round(Math.min(1600, spd * 1.2)), t: 0.75 });
      }
      else if (at.kind === 'sweep') {   // なぎ払い: 扇の端から端へ、細かい弾を順に出す
        const arc = at.arc ?? 1.2, dir = R() < 0.5 ? 1 : -1;
        for (let k = 0; k < n; k++) (e.pend ??= []).push({ t: 0.25 + k * 0.05, a: e.a - dir * arc / 2 + dir * arc * (k / Math.max(1, n - 1)), spd, dmg, fx: fx || 26 });
        this.near(room, e, { k: 'tele', x: Math.round(e.x), y: Math.round(e.y), a: Math.round((e.a - dir * arc / 2) * 100) / 100, len: 500, t: 0.25, arc: Math.round(dir * arc * 100) / 100 });
      }
      else if (at.kind === 'dash') { if (dist > 140 && dist < 900) { e.dashW = 0.6; e.dashA = Math.atan2(tg!.y - e.y, tg!.x - e.x); e.dashDmg = dmg; this.near(room, e, { k: 'tele', x: Math.round(e.x), y: Math.round(e.y), a: Math.round(e.dashA * 100) / 100, len: Math.round(Math.min(900, dist + 200)), t: 0.6, wd: T.r * 2 }); } else e.cds[i] = 0.5; }
      else if (at.kind === 'summon') {   // 手下を呼ぶ（同時に出せる数に上限）
        let mine = 0; for (const o of room.enemies.values()) if (o.parent === e.id) mine++;
        for (let k = 0; k < n && mine < (at.max ?? 4); k++, mine++) {
          const a = R() * Math.PI * 2, q = walls ? room.nav.freeAround(e.x + Math.cos(a) * (T.r + 50), e.y + Math.sin(a) * (T.r + 50), 20, R, 60) : { x: e.x + Math.cos(a) * (T.r + 50), y: e.y + Math.sin(a) * (T.r + 50) };
          this.spawnEnemy(room, q.x, q.y, e.lvl, at.spawn ?? 'skitter', e.dungeon, 0); const c = [...room.enemies.values()].at(-1)!; c.parent = e.id; c.hx = e.x; c.hy = e.y;
          this.near(room, c, { k: 'emp', x: Math.round(c.x), y: Math.round(c.y), r: 40 });
        }
      }
      else if (at.kind === 'missile') for (let k = 0; k < n; k++) { const id = this.id(), a = e.a + (k - (n - 1) / 2) * 0.5; room.missiles.set(id, { kind: 6, id, x: e.x + Math.cos(a) * (T.r + 8), y: e.y + Math.sin(a) * (T.r + 8), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, a, life: 3.2, owner: e.id, dmg, team: -1 }); }
      else if (at.kind === 'mine') { const id = this.id(); room.mines.set(id, { kind: 5, id, x: e.x - Math.cos(e.a) * (T.r + 20), y: e.y - Math.sin(e.a) * (T.r + 20), owner: e.id, arm: 1, life: 40, dmg, r: 100, team: -1 }); }
    });
  }

  // ======================= 当たり判定 =======================
  /** attacker（プレイヤー）が victim（プレイヤー）にダメージを与えられるか */
  private canHurt(room: Room, a: Player, v: Player) {
    if (a === v) return false;
    if (room === this.space) return !safeAt(a.x, a.y) && !safeAt(v.x, v.y);
    if (room.match) return !room.match.over && a.team !== v.team;
    return true;                                     // ダンジョンの中は誰でも撃てる
  }
  /** 自動で攻撃する部品（自動砲塔・ブレード・スパイク・迎撃ドローン・追尾・地雷・反射・連鎖・カウンター装甲）が相手を狙えるか。協力者は狙わない */
  private autoHurt(room: Room, a: Player, v: Player) { return this.canHurt(room, a, v) && !this.ally(a, v); }
  private mark(a: Player, v: Player) { if (a.room !== this.space) return; a.combat = COMBAT_FLAG_SEC; v.combat = COMBAT_FLAG_SEC; }
  /** src = 攻撃が飛んできた位置。その方向のバリアがダメージを減らす */
  private hurtPlayer(room: Room, v: Player, dmg: number, by: Player | Enemy | null, src?: { x: number; y: number }) {
    if (!v.alive || v.inv > 0 || afk(v) || mustFix(v)) return;   // 放置中・名前の直し待ちは無敵
    if (by && by.kind === 1) { if (!this.canHurt(room, by, v)) return; if (this.ally(by, v)) dmg *= COOP_FF; dmg *= pvpLvMul(by.lvl ?? 1, v.lvl ?? 1); this.mark(by, v); v.lastHitBy = by.id; }   // 協力者どうしの攻撃は半分だけ届く
    else if (room === this.space && safeAt(v.x, v.y)) return;
    v.hitAt = Date.now(); v.fight = FIGHT_SEC; if (by && by.kind === 1) by.fight = FIGHT_SEC;
    // 位相シールド: 数秒に1回、その攻撃を丸ごと消す
    if (v.st.phaseCd && (v.phaseT ?? 0) <= 0) { v.phaseT = v.st.phaseCd; this.near(room, v, { k: 'phs', id: v.id, x: Math.round(v.x), y: Math.round(v.y) }); return; }
    // シールドブースター: ブースト中は軽減
    if (v.bst && v.st.bguard) dmg *= 1 - v.st.bguard;
    // オーバーシールド: どの向きの攻撃も先に受け止める
    if (v.st.osh && (v.oshV ?? v.st.osh) > 0) {
      const cur = v.oshV ?? v.st.osh, take = Math.min(cur, dmg); v.oshV = cur - take; v.oshT = Date.now(); dmg -= take;
      this.near(room, v, { k: 'osh', id: v.id, x: Math.round(v.x), y: Math.round(v.y), b: v.oshV <= 0 ? 1 : undefined });
      if (dmg <= 0) return;
    }
    if (src) {
      const rel = angDiff(Math.atan2(src.y - v.y, src.x - v.x), v.a);          // 0=前 +π/2=右 ±π=後ろ -π/2=左
      const dir = Math.abs(rel) < Math.PI / 4 ? 0 : Math.abs(rel) > Math.PI * 3 / 4 ? 2 : rel > 0 ? 1 : 3;
      const gk = v.st.gkind[dir], g = gk === 'armor' ? v.st.guard[dir] : v.shBroke ? 0 : v.st.guard[dir];
      // カウンター装甲: 強い一撃を受けた瞬間に表面が爆発して大きく減らし、周りへ反撃する
      const rc = v.st.react[dir], rt = (v.reactT ??= [0, 0, 0, 0]);
      if (rc?.cd && dmg >= 12 && rt[dir] <= 0) {
        rt[dir] = rc.cd; dmg *= 0.35;
        const fx = v.x + Math.cos(v.a + [0, Math.PI / 2, Math.PI, -Math.PI / 2][dir]) * 20, fy = v.y + Math.sin(v.a + [0, Math.PI / 2, Math.PI, -Math.PI / 2][dir]) * 20;
        this.near(room, v, { k: 'rct', x: Math.round(fx), y: Math.round(fy), r: rc.r });
        this.blast(room, { x: fx, y: fy }, rc.r, rc.dmg * (v.st.dmgMul || 1), v, undefined, true);
      }
      if (g && gk === 'armor') dmg *= 1 - g;   // 装甲は割れない
      else if (g) {
        // シールドは受けたダメージぶん削れ、なくなると割れる（30秒攻撃を受けなければ回復）
        v.sh = Math.min(v.sh ?? v.st.shield, v.st.shield) - dmg;
        const blocked = dmg * g;
        if (v.st.reflect[dir] && by && by !== v) { const back = dmg * v.st.reflect[dir]; if (by.kind === 3) this.hurtEnemy(room, by, back, v); else if (this.autoHurt(room, v, by)) this.hurtPlayer(room, by, back, v, v); }   // 反射
        if (v.st.absorb[dir]) v.en = Math.min(SHIP.energy, v.en + blocked * v.st.absorb[dir]);   // 吸収
        dmg *= 1 - g; this.near(room, v, { k: 'guard', x: Math.round(v.x), y: Math.round(v.y), d: dir, id: v.id });
        if (v.sh <= 0) { v.sh = 0; v.shBroke = true; this.near(room, v, { k: 'shbreak', x: Math.round(v.x), y: Math.round(v.y), id: v.id }); this.toast(v, `シールドが割れた！ ${SHIELD_REGEN_SEC}秒攻撃を受けなければ回復します`, false); }
      }
    }
    if (by && by.kind === 1 && by.acc !== v.acc && this.ranked(room, v)) this.dmgBuf.set(by.acc, (this.dmgBuf.get(by.acc) ?? 0) + Math.min(dmg, Math.max(0, v.hp)));
    if (by && by.kind === 1 && by !== v) this.leech(room, by, Math.min(dmg, Math.max(0, v.hp)), v);
    v.hp -= dmg;
    if (v.hp <= 0) { if (by && by.kind === 1 && by !== v) this.adrenaline(room, by); this.killPlayer(room, v, by); }
  }
  private hurtEnemy(room: Room, e: Enemy, dmg: number, by?: Player) {
    if (by) by.fight = FIGHT_SEC;
    if (e.shielded) dmg *= 0.5;                       // シールド発生機の近くにいる間は半減
    if (by) this.leech(room, by, Math.min(dmg, Math.max(0, e.hp)), e);
    e.hp -= dmg; if (e.hp > 0) return;
    if (by) this.adrenaline(room, by);
    room.enemies.delete(e.id);
    const T = ENEMY_TYPES[e.t];
    // 経験値: とどめを刺した人（ボスは部屋にいる全員）
    const xp = Math.round(XP.enemy(T.hp, e.lvl, !!T.boss) * (e.parent ? 0.25 : 1));   // 呼ばれた手下は経験値が少なく、物を落とさない
    if (T.boss) for (const q of room.players) { this.gainXp(q, xp); this.progress(q, 'bosses'); }
    else if (by) { this.gainXp(by, xp); this.progress(by, 'kills'); }
    if (by) by.streak = (by.streak ?? 0) + 1;   // ミシックの進化
    if (by && T.boss) this.progress(by, 'kills');
    if (e.parent) { this.near(room, e, { k: 'boom', x: Math.round(e.x), y: Math.round(e.y) }); return; }
    const L = e.lvl, loot: Cargo = {}, add = (k: string, n: number) => { if (n > 0) loot[k] = (loot[k] ?? 0) + n; };
    const DL = e.dungeon ? DUNGEON_LOOT[e.dungeon.kind] : undefined;
    if (T.boss) for (const o of room.enemies.values()) if (o.parent === e.id) { room.enemies.delete(o.id); this.near(room, o, { k: 'boom', x: Math.round(o.x), y: Math.round(o.y) }); }   // ボスが倒れたら呼んだ手下も消える
    if (T.boss && e.dungeon && room.dungeon) {
      rollDrops(DL!.boss, L, R, add);
      this.store.setDungeonCleared(e.dungeon!.id, Date.now() + rules.dungeonRespawnMin * 60_000);
      for (const p of room.players) { p.ev.push({ k: 'msg', m: `${T.name}を撃破！ ダンジョン攻略（${rules.dungeonRespawnMin}分後にリセット）` }); this.store.markCleared(p.acc, e.dungeon!.id); this.petAffGain(p, AFF_CLEAR); this.gainXp(p, XP.clear(L)); this.progress(p, 'clears'); this.progress(p, `clear_${e.dungeon!.kind}` as StatKey); }
      for (const p of this.players.values()) this.sendMap(p);   // 攻略済みとリセットまでの時間を全員の地図へ
    } else {
      if (R() < (T.hp >= 120 ? ENEMY_DROP_CHANCE.big : ENEMY_DROP_CHANCE.small)) rollDrops(ENEMY_LOOT[T.loot], L, R, add);   // ふつうの敵は半分くらいしか物を落とさない
      if (DL && room.dungeon) rollDrops(DL.special, L, R, add);   // ダンジョンの特産素材
    }
    // 部品を落とすことがある（ボスは必ず）。ダンジョンの中は、そのダンジョンの得意な部品が出やすい
    if (T.boss || R() < 0.012 + L * 0.004 + e.gr * 0.025) add(DL && room.dungeon && R() < DUNGEON_PART_BIAS ? DL.parts[Math.floor(R() * DL.parts.length)] : DROP_PARTS[Math.floor(R() * DROP_PARTS.length)], 1);
    if (R() < (T.boss ? SKIN_DROP.boss : SKIN_DROP.enemy)) add(skinItem(rollDropSkin(R)), 1);   // まれにスキンデータ
    if (!Object.keys(loot).length) { this.near(room, e, { k: 'boom', x: Math.round(e.x), y: Math.round(e.y), big: T.boss || T.r >= 30 ? 1 : undefined, sk: by && hasTracer(by.skin) ? by.skin : undefined }); return; }
    this.dropWreck(room, e.x, e.y, loot, rules.wreckLifetimeSec, (T.boss ? 2 : 0) + L * 0.45 + e.gr * 0.9);   // 部品のレア度: 高レベル・良い装備の敵・ボスほど上がる
    this.near(room, e, { k: 'boom', x: Math.round(e.x), y: Math.round(e.y), big: T.boss || T.r >= 30 ? 1 : undefined, sk: by && hasTracer(by.skin) ? by.skin : undefined });
  }
  // ======================= 週間ランキング =======================
  /** ランキングに数える場所: ハザードエリア（セーフティの外）とダンジョン。コロシアムは数えない */
  private ranked(room: Room, v: Player) { return !room.match && (room.kind === 'dungeon' || (room === this.space && !safeAt(v.x, v.y))); }
  private rankKill(room: Room, v: Player, by: Player | Enemy | null) {
    if (!this.ranked(room, v)) return;
    // 敵や事故で落ちても、直前まで撃ち合っていたプレイヤーがいればその人の撃墜にする
    const k = by && by.kind === 1 ? by : v.lastHitBy && v.combat > 0 ? this.players.get(v.lastHitBy) : undefined;
    if (!k || k.acc === v.acc) return;
    this.flushDmg();
    const w = this.week, top = this.top1?.acc, rk = this.store.rankOf(w, k.acc), rv = this.store.rankOf(w, v.acc), g = ratingGain(rk.rating, rv.rating);
    this.store.tx(() => { this.store.rankUpdate(w, k.acc, { rating: rk.rating + g, kills: 1 }); this.store.rankUpdate(w, v.acc, { rating: Math.max(0, rv.rating - g), deaths: 1 }); });
    k.ev.push({ k: 'msg', m: `撃墜 ＋${g}pt（ランキング ${Math.round(rk.rating + g)}pt）${g >= 30 ? '　格上を倒した！' : ''}` });
    v.ev.push({ k: 'msg', m: `撃墜された −${g}pt（ランキング ${Math.round(Math.max(0, rv.rating - g))}pt）` });
    this.refreshTop();
    if (top === v.acc && this.top1?.acc !== v.acc) this.broadcastAll(`👑 ランキング1位の ${v.name} が ${k.name} に撃墜された！`);
    if (this.top1 && this.top1.acc !== top && this.top1.acc === k.acc) this.broadcastAll(`👑 ${k.name} がランキング1位になった（位置がマップに公開されます）`);
  }
  private broadcastAll(m: string) { for (const p of this.players.values()) p.ev.push({ k: 'msg', m }); }
  private flushDmg() {
    if (!this.dmgBuf.size) return;
    const w = this.week; this.store.tx(() => { for (const [acc, d] of this.dmgBuf) this.store.rankUpdate(w, acc, { dmg: Math.round(d) }); }); this.dmgBuf.clear();
  }
  refreshTop() { this.top1 = this.store.rankList(this.week, 1)[0] ?? null; }
  /** 週が変わったら、先週の順位で報酬を配ってリセット（記録は週ごとなので、新しい週は0から） */
  weekCheck(now = Date.now()) {
    const cur = weekKey(now), prev = this.store.meta('week');
    if (prev === cur) return;
    if (prev) {
      this.flushDmg();
      const list = this.store.rankList(prev).filter(participated);
      this.store.tx(() => list.forEach((r, i) => {
        const rw = rewardFor(i + 1, list.length), items = { ...rw.items };
        if (rw.part !== undefined) for (let j = 0; j < (rw.parts ?? 1); j++) { const k = rollKey(DROP_PARTS[Math.floor(R() * DROP_PARTS.length)], R, 0, rw.part); items[k] = (items[k] ?? 0) + 1; }
        if (rw.xp) items[REWARD_XP] = rw.xp;
        if (rw.skinTier !== undefined) {   // 持っていないスキンを優先
          const have = new Set(this.store.skinInfo(r.acc).map(x => x[0])), pool = SKINS.filter(k => k.src === 'drop' && k.tier >= rw.skinTier!), free = pool.filter(k => !have.has(k.id));
          const pick = (free.length ? free : pool)[Math.floor(R() * (free.length ? free : pool).length)]; if (pick) items[skinItem(pick.id)] = 1;
        }
        this.store.addReward(r.acc, prev, i + 1, rw.credits, items);
      }));
      list.forEach((r, i) => { const q = this.byAccount.get(r.acc); if (i === 0) this.progressAcc(r.acc, q, 'top1'); if (i < Math.max(1, Math.ceil(list.length * 0.1))) this.progressAcc(r.acc, q, 'top10'); });
      for (const p of this.players.values()) { const i = list.findIndex(r => r.acc === p.acc); if (i >= 0) this.toast(p, `週間ランキングが終わりました（${i + 1}位）。ランキング画面で報酬を受け取れます`); }
    }
    this.store.setMeta('week', cur); this.week = cur; this.refreshTop();
  }
  /** 1分ごと: 位置を記録して全員に配る・与ダメージを書き込む・週の切り替わりを確かめる */
  everyMinute(now = Date.now()) {
    // ペットの好感度: 連れて遊んでいる間だけ、1分ごとに増える（その1分で操作していた時間の分だけ。放置・止まったままでは増えない）。レア度で少し差がつく
    for (const p of this.players.values()) {
      const act = Math.min(1, (p.actSec ?? 0) / 40); p.actSec = 0;
      if (p.conn && p.alive && !afk(p) && act > 0.05 && (p.pet ?? -1) >= 0) this.petAffGain(p, affPerMin(petDef(p.pet!)?.tier ?? 0) * act);
    }
    this.flushDmg(); this.weekCheck(now); this.saveWorld();
    const rows: { acc: number; x: number; y: number; place: string }[] = [];
    for (const p of this.players.values()) { const w = this.whereIs(p); if (w) rows.push({ acc: p.acc, ...w }); }
    if (rows.length) this.store.logPos(rows, Math.floor(now / 60_000) * 60_000);
    this.buildPings(now);
    for (const p of this.players.values()) p.conn?.send(this.pings!);
  }
  private buildPings(now: number) {
    const by = new Map<number, [number, string, string, [number, number, string, number][]]>();
    const online = new Set([...this.players.values()].filter(p => p.conn).map(p => p.acc));   // ログアウトした人は出さない
    for (const r of this.store.recentPos(Math.floor(now / 60_000) * 60_000 - 2 * 60_000)) {   // 今と2つ前まで（3回分）
      if (!online.has(r.acc)) continue;
      let e = by.get(r.acc); if (!e) { e = [r.acc, r.name, r.color, []]; by.set(r.acc, e); }
      if (e[3].length < 3) e[3].push([Math.round(r.x), Math.round(r.y), r.place, Math.round((now - r.at) / 60_000)]);
    }
    this.pings = { t: 'pings' as const, list: [...by.values()] };
  }
  pings: ServerMsg | null = null; onlineDirty = false;
  /** 画面の遅れ（通信の片道＋表示の遅れ、ミリ秒）。弾が敵に当たったかの補正に使う */
  /** 弾の当たり判定の巻き戻し量（画面の申告）。サーバーで測った往復時間から考えられる値より大きくはしない（ずるで当てやすくできないように） */
  setLag(p: Player, ms: unknown) { const v = Number(ms); if (Number.isFinite(v)) p.lagMs = Math.max(0, Math.min(700, p.rttMs ? p.rttMs + 320 : 500, v)); }   // 往復の時間＋表示の遅れまで（測った往復時間より大きくはできない）
  setRtt(p: Player, ms: number) { p.rttMs = p.rttMs ? p.rttMs * 0.6 + ms * 0.4 : ms; }
  /** 参加者の一覧（入った・出た・5秒ごと）。ログアウトしたら位置の共有からも外す */
  private sendOnline() {
    const was = this.onlineDirty; this.onlineDirty = false;
    const list = [...this.players.values()].filter(p => p.conn).map(p => {
      const place = !p.alive ? 'down' : p.room.match ? 'arena' : p.room.dungeon ? 'dungeon' : safeAt(p.x, p.y) ? 'safe' : 'hazard';
      return [p.acc, p.name, p.color, place, Math.round(this.store.rankOf(this.week, p.acc).rating), p.lvl ?? 1, p.dev ?? 'PC'] as [number, string, string, string, number, number, string];
    }).sort((a, b) => b[4] - a[4]);
    if (was) this.buildPings(Date.now());
    for (const p of this.players.values()) { p.conn?.send({ t: 'online', list }); if (was && this.pings) p.conn?.send(this.pings); }
  }
  /** 地図に出す位置（ダンジョンの中は入口、コロシアムは出さない） */
  private whereIs(p: Player) {
    if (!p.alive && p.room === this.space) return null;
    if (p.room === this.space) { const st = safeAt(p.x, p.y); return st ? { x: st.x, y: st.y, place: 'safe' } : { x: p.x, y: p.y, place: 'hazard' }; }   // セーフティの中は拠点の位置だけ（どこにいるかは出さない）
    if (p.room.dungeon) return { x: p.room.dungeon.x, y: p.room.dungeon.y, place: 'dungeon' };
    return null;
  }
  private sendTop() {
    const t = this.top1; let msg: STop = { t: 'top', p: null };
    if (t) for (const p of this.players.values()) if (p.acc === t.acc) { const w = this.whereIs(p); if (w) msg = { t: 'top', p: { acc: t.acc, name: t.name, color: t.color, rating: Math.round(t.rating), x: Math.round(w.x), y: Math.round(w.y), place: w.place } }; break; }
    for (const p of this.players.values()) p.conn?.send(msg);
  }
  sendRank(p: Player) {
    this.flushDmg();
    const all = this.store.rankList(this.week), i = all.findIndex(r => r.acc === p.acc), me = i >= 0 ? all[i] : { acc: p.acc, name: p.name, color: p.color, lv: p.lvl ?? 1, ...this.store.rankOf(this.week, p.acc) };
    const prevWeek = weekKey(weekEnd() - 8 * 86400_000);
    p.conn?.send({ t: 'rank', week: this.week, endsAt: weekEnd(), list: all.slice(0, 50), players: all.filter(participated).length, me: { ...me, rank: i + 1 }, rewards: this.store.rewardsOf(p.acc),
      last: { week: prevWeek, list: this.store.rankList(prevWeek, 10).filter(participated) } });
  }
  claim(p: Player, id: number) {
    try { this.claimIn(p, id); } catch (e) { if (e instanceof Refuse) this.toast(p, e.message, false); else throw e; }
  }
  private claimIn(p: Player, id: number) {
    const r = this.store.rewardsOf(p.acc).find(x => x.id === id); if (!r) throw new Refuse('その報酬はありません');
    const st = { ...this.store.get(p.acc, 'storage') }; for (const [d, n] of Object.entries(r.items)) if (!rewardSpecial(d)) st[d] = (st[d] ?? 0) + n;
    if (slotsUsed(st) > CHEST_SLOTS) throw new Refuse(`物資保管倉庫に入りきりません（${CHEST_SLOTS}マス）。倉庫を空けてから受け取ってください`);
    this.store.claimReward(p.acc, id); this.toast(p, `報酬を受け取った: ${r.credits}クレジットとアイテム（物資保管倉庫へ）`);
    for (const [d, n] of Object.entries(r.items)) { if (d === REWARD_XP) this.gainXp(p, n); else if (isSkinItem(d)) this.giveSkin(p, skinOfItem(d), `${r.week}の週 ${r.rank}位の報酬`); }
    this.sendProf(p); this.sendRank(p);
    p.conn?.send({ t: 'made', items: Object.entries(r.items).filter(([d]) => !rewardSpecial(d)), dest: 'storage', why: 'reward' });
  }
  private killPlayer(room: Room, v: Player, by: Player | Enemy | null) {
    v.alive = false; v.hp = 0; v.vx = v.vy = 0; v.stun = 0; v.fight = 0;
    const byName = !by ? '事故' : by.kind === 1 ? by.name : ENEMY_TYPES[by.t].name;
    this.near(room, v, { k: 'boom', x: Math.round(v.x), y: Math.round(v.y), big: 1, sk: by && by.kind === 1 && hasTracer(by.skin) ? by.skin : undefined });
    this.broadcastRoom(room, { k: 'kill', a: byName, v: v.name, x: Math.round(v.x), y: Math.round(v.y) });
    // 撃墜ログ: だれがだれを撃墜したかを全員に（場所とレベルつき）
    const where = room.match ? 'コロシアム' : room.dungeon ? `${DUNGEON_LABEL[room.dungeon.kind]} Lv${room.dungeon.level}` : 'ハザード';
    this.broadcast({ k: 'kf', a: byName, al: by ? (by.kind === 1 ? by.lvl ?? 1 : by.lvl) : 0, ap: by?.kind === 1 ? 1 : 0, v: v.name, vl: v.lvl ?? 1, w: where });
    if (room.match) {                                   // コロシアム: 何も失わず3秒後に復活
      v.rs = 3; if (by && by.kind === 1) room.match.score[by.team - 1]++;
      return;
    }
    this.rankKill(room, v, by);
    if (by && by.kind === 1 && by !== v) {
      this.gainXp(by, XP.player); this.progress(by, 'pvp'); by.streak = (by.streak ?? 0) + 1;
      if (isMythic(by.skin)) { const sd = skinDef(by.skin!)!; for (const q of this.players.values()) q.ev.push({ k: 'msg', m: `✦ ${by.name}［${sd.name}］が ${v.name} を撃墜した ✦` }); }   // ミシックの撃墜アナウンス
    }
    v.streak = 0;
    v.safeIn = undefined; v.cloak = false; v.rs = rules.respawnSec;
    const drop: Cargo = {};
    for (const [def, q] of Object.entries(v.cargo)) { const n = Math.floor(q * rules.cargoDropRate); if (n > 0) { drop[def] = n; this.store.log(v.acc, def, n, 'cargo', 'wreck', 'killed'); } }
    for (const [def, q] of Object.entries(v.ammo)) { const n = Math.floor(q * rules.ammoDropRate); if (n > 0) { drop[def] = (drop[def] ?? 0) + n; v.ammo[def] = q - n; if (!v.ammo[def]) delete v.ammo[def]; this.store.log(v.acc, def, n, 'ammo', 'wreck', 'killed'); } }
    v.cargo = {};
    // レベルが足りないレア度の部品は、装備中でもメモリーバンクの中でも、1つずつ30%の確率で落としてしまう
    const lost: string[] = [], lv = v.lvl ?? 1, P = (rules as any).unsafeDropChance ?? 0.3;
    for (const [slot, def] of Object.entries(v.equip) as [Slot, string][]) {
      if (def && !safeFor(item(def)?.rarity, lv) && Math.random() < P) { delete v.equip[slot]; this.store.setEquip(v.acc, slot, null); drop[def] = (drop[def] ?? 0) + 1; lost.push(def); this.store.log(v.acc, def, 1, `equip:${slot}`, 'wreck', 'killed-unsafe'); }
    }
    for (const [def, q] of Object.entries(v.safe)) {
      if (q > 0 && !safeFor(item(def)?.rarity, lv)) {
        let n = 0; for (let k = 0; k < q; k++) if (Math.random() < P) n++;
        if (!n) continue;
        if (n >= q) delete v.safe[def]; else v.safe[def] = q - n;
        drop[def] = (drop[def] ?? 0) + n; lost.push(def); this.store.log(v.acc, def, n, 'safe', 'wreck', 'killed-unsafe');
      }
    }
    this.store.tx(() => { this.store.setLoc(v.acc, 'cargo', v.cargo); this.store.setLoc(v.acc, 'ammo', v.ammo); this.store.setLoc(v.acc, 'safe', v.safe); this.store.savePos(v.acc, null, null, 0, v.fuel); });
    if (lost.length) v.ev.push({ k: 'msg', m: `レベルが足りない部品を落とした: ${lost.map(d => `${itemName(d)}［${RARITY[item(d)?.rarity ?? 0]}］`).join('、')}` });
    this.recalc(v);
    const wid = this.dropWreck(room, v.x, v.y, drop, rules.playerDropSec);
    // ロストボックスの場所と消える時刻を覚えておく（地図に出す）。ダンジョンの中なら入口の場所
    if (wid) { const d = room.dungeon; v.lost = { room, id: wid, x: d ? d.x : v.x, y: d ? d.y : v.y, exp: room.kind === 'dungeon' ? 0 : Date.now() + rules.playerDropSec * 1000, d: d?.id ?? 0 }; }
    v.ev.push({ k: 'msg', m: wid ? '撃墜された。戦利品はロストボックスとしてその場に残った（地図に場所と消えるまでの時間が出ます。メモリーバンクは無事）' : '撃墜された（メモリーバンクは無事）' });
  }
  /**
   * 弾の当たり判定: 弾がこの一歩で通った線分と、目標の丸が重なるか（点で調べると、かすった弾がすり抜ける）。
   * lag があれば、撃った人の画面に見えていた少し前の位置（とその前後1コマ）でも調べる
   */
  private hitTest(x0: number, y0: number, x1: number, y1: number, o: { x: number; y: number; tr?: Float32Array }, R: number, lag = 0) {
    const R2 = R * R, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
    const seg = (cx: number, cy: number) => { let t = L ? ((cx - x0) * dx + (cy - y0) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x0 + dx * t - cx, ey = y0 + dy * t - cy; return ex * ex + ey * ey <= R2; };
    if (seg(o.x, o.y)) return true;
    if (!lag || !o.tr) return false;
    for (let d = Math.max(1, lag - 2); d <= Math.min(HIST - 1, lag + 2); d++) {   // 回線のゆれの分、前後2ティックも見る
      const k = (((this.tick - d) % HIST) + HIST) % HIST * 2, hx = o.tr[k], hy = o.tr[k + 1];
      if ((hx || hy) && seg(hx, hy)) return true;
    }
    return false;
  }
  /** ドレインモジュール: 与えたダメージの一部でHPを回復（1回の出撃で最大HPの30%まで。拠点に戻ると戻る） */
  private leech(room: Room, by: Player, dealt: number, at: { x: number; y: number }) {
    if (!by.st.leech || !by.alive || dealt <= 0 || by.hp >= by.st.hp) return;
    const pool = by.st.hp * 0.3 - (by.leechUsed ?? 0); if (pool <= 0) return;
    const add = Math.min(dealt * by.st.leech, pool, by.st.hp - by.hp); by.hp += add; by.leechUsed = (by.leechUsed ?? 0) + add;
    if (R() < 0.25) this.near(room, by, { k: 'zap', x: Math.round(at.x), y: Math.round(at.y), x2: Math.round(by.x), y2: Math.round(by.y), v: 2 });
  }
  /** アドレナリン回路: 撃破するとエネルギーが回復して数秒間速くなる */
  private adrenaline(room: Room, by: Player) {
    if (!by.st.adren || !by.alive) return;
    by.adrT = by.st.adren; by.en = Math.min(SHIP.energy, by.en + 35);
    this.near(room, by, { k: 'adr', id: by.id });
  }
  /** デフレクター: 弾が来た向きの防御枠にあれば、確率で撃った相手の方へ跳ね返す（新しい弾にする）。跳ね返したら true */
  private deflect(room: Room, b: Bullet, v: Player) {
    if (b.owner === v.id || v.shBroke || v.inv > 0) return false;
    const rel = angDiff(Math.atan2(-b.vy, -b.vx), v.a), dir = Math.abs(rel) < Math.PI / 4 ? 0 : Math.abs(rel) > Math.PI * 3 / 4 ? 2 : rel > 0 ? 1 : 3;
    const ch = v.st.deflect[dir]; if (!ch || R() >= ch) return false;
    const src = b.fromPlayer ? this.players.get(b.owner) : room.enemies.get(b.owner), sp = Math.max(700, Math.hypot(b.vx, b.vy));
    const a = src ? Math.atan2(src.y - v.y, src.x - v.x) + (R() - 0.5) * 0.12 : Math.atan2(-b.vy, -b.vx);
    room.bullets.push({ kind: 2, id: this.id(), x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, owner: v.id, fromPlayer: true, dmg: b.dmg * 0.8, team: v.team, fx: 15, hit: [v.id] });
    this.near(room, b, { k: 'dfl', x: Math.round(b.x), y: Math.round(b.y), a: Math.round(a * 100) / 100 });
    return true;
  }
  /** 会心（照準コンピューター）: たまに2倍。会心が出たら周りに知らせる */
  private critOf(by: Player | undefined, dmg: number, at: { x: number; y: number }, room: Room) {
    if (!by?.st.crit || R() >= by.st.crit) return dmg;
    this.near(room, at, { k: 'crit', x: Math.round(at.x), y: Math.round(at.y) });
    return dmg * 2;
  }
  /**
   * 照射ビーム: 機体の向きへまっすぐ伸ばし、最初に当たった相手（敵・ほかのプレイヤー）に当てる。壁・小惑星で止まる。
   * 長さを周りに知らせて、画面はその長さの光線を描く
   */
  private fireBeam(p: Player, room: Room, side: number, ox: number, oy: number, range: number, dmg: number) {
    const ca = Math.cos(p.a), sa = Math.sin(p.a);
    let len = range;
    for (let t = 16; t < range; t += 16) {   // 壁・小惑星
      const x = ox + ca * t, y = oy + sa * t;
      if (x < 0 || y < 0 || x > room.layout.w || y > room.layout.h || (room.layout.walls.length > 0 && inWall(room.layout.walls, x, y)) || (room === this.space && propHit(x, y))) { len = t; break; }
    }
    let best: Player | Enemy | null = null, bt = len;
    for (const o of room.grid.near(ox + ca * len / 2, oy + sa * len / 2, len / 2 + 90)) {
      if (!(o.kind === 3 || (o.kind === 1 && o !== p && o.alive && this.canHurt(room, p, o)))) continue;
      const rx = o.x - ox, ry = o.y - oy, t = rx * ca + ry * sa; if (t < 0 || t > bt + 40) continue;
      const perp = Math.abs(-rx * sa + ry * ca), r = (o.kind === 3 ? ENEMY_TYPES[o.t].r : SHIP.radius) + 6; if (perp > r) continue;
      const tt = Math.max(0, t - Math.sqrt(Math.max(0, r * r - perp * perp))); if (tt < bt) { bt = tt; best = o as Player | Enemy; }
    }
    if (best) {
      len = bt;
      if (best.kind === 3) this.hurtEnemy(room, best, this.critOf(p, dmg, best, room), p);
      else this.hurtPlayer(room, best, this.critOf(p, dmg, best, room), p, { x: ox, y: oy });
    }
    this.near(room, p, { k: 'bm', id: p.id, s: side, l: Math.round(len), h: best ? 1 : undefined });
  }
  /** 残る場: 炎は中の相手を燃やし続け、重力の渦は引き寄せて押しつぶし、最後に弾ける */
  private addZone(room: Room, owner: number, x: number, y: number, z: NonNullable<Bullet['zone']>) {
    if (room.zones.length > 40) return;
    room.zones.push({ x, y, r: z.r, t: z.t, dps: z.dps, owner, z: z.z, knock: z.knock, tick: 0 });
    this.near(room, { x, y }, { k: 'zone', x: Math.round(x), y: Math.round(y), r: Math.round(z.r), t: z.t, z: z.z });
  }
  private stepZones(room: Room) {
    for (let n = room.zones.length - 1; n >= 0; n--) {
      const z = room.zones[n], by = this.players.get(z.owner);
      z.t -= DT; z.tick -= DT;
      const hurt = z.tick <= 0; if (hurt) z.tick = 0.25;
      if (by) for (const o of room.grid.near(z.x, z.y, z.r + 40)) {
        if (!(o.kind === 3 || (o.kind === 1 && o !== by && o.alive && this.canHurt(room, by, o)))) continue;
        const d = Math.sqrt(d2(z, o)); if (d > z.r) continue;
        if (z.z === 1 && o.kind === 3 && !ENEMY_TYPES[o.t].boss && d > 12) {   // 重力: 中心へ引き寄せる（ボスは引き寄せない）
          const k = z.knock * (0.35 + 0.65 * (1 - d / z.r)); o.vx = (z.x - o.x) / d * k; o.vy = (z.y - o.y) / d * k; o.stun = Math.max(o.stun, 0.12);
        }
        if (hurt) { if (o.kind === 3) this.hurtEnemy(room, o, z.dps * 0.25, by); else this.hurtPlayer(room, o as Player, z.dps * 0.25, by, z); }
      }
      if (z.t <= 0 || !by) {
        room.zones.splice(n, 1);
        if (z.z === 1 && by) { this.near(room, z, { k: 'zend', x: Math.round(z.x), y: Math.round(z.y), r: Math.round(z.r) }); this.blast(room, z, z.r * 0.6, z.dps * 2, by); }   // 渦が弾ける
      }
    }
  }
  private stepBullets(room: Room) {
    for (let n = room.bullets.length - 1; n >= 0; n--) {
      const b = room.bullets[n];
      // 速い弾（レールガンなど）は1回で進む距離が当たり判定より長いので、細かく分けて調べる（すり抜けない）
      // 曲がる・加速する弾: 出た時の位置と速度から、その時刻の位置を計算する（画面と同じ式）
      let ax = 0, ay = 0;
      if (b.age !== undefined) {
        b.age += DT;
        if (b.split && b.age >= b.split.at) {   // 破裂: その場から輪になって飛び散る
          const sp = b.split; room.bullets.splice(n, 1);
          // 敵の破裂弾は輪になって遠くまで、プレイヤーのクラスター砲は小爆弾が近くに散らばって爆発する
          for (let k = 0; k < sp.n; k++) {
            const a = (k / sp.n) * Math.PI * 2 + b.age + (b.fromPlayer ? (R() - 0.5) * 0.5 : 0), v = sp.spd * (b.fromPlayer ? 0.65 + R() * 0.5 : 1);
            room.bullets.push({ kind: 2, id: this.id(), x: b.x, y: b.y, vx: Math.cos(a) * v + b.vx * 0.25, vy: Math.sin(a) * v + b.vy * 0.25, life: b.fromPlayer ? 0.3 + R() * 0.12 : 1.6, owner: b.owner, fromPlayer: b.fromPlayer, dmg: sp.dmg, team: b.fromPlayer ? b.team : -1, fx: sp.fx || undefined, aoe: sp.aoe });
          }
          this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) });
          continue;
        }
        if (b.w || b.ac) { const p = curvePos(b, b.age); ax = p[0]; ay = p[1]; b.vx = (ax - b.x) / DT; b.vy = (ay - b.y) / DT; }
      }
      const subs = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * DT / 28));
      b.life -= DT;
      let dead = false;
      for (let si = 0; si < subs && !dead; si++) {
      const x0 = b.x, y0 = b.y;
      b.x += b.vx * DT / subs; b.y += b.vy * DT / subs;
      dead = (b.life <= 0 && si === subs - 1) || b.x < 0 || b.y < 0 || b.x > room.layout.w || b.y > room.layout.h || (room.layout.walls.length > 0 && inWall(room.layout.walls, b.x, b.y));
      if (!dead && room === this.space) {
        if (propHit(b.x, b.y)) dead = true;                       // 小惑星・残骸は弾を止める（遮蔽物）
        else for (const o of room.grid.near(b.x, b.y, 60)) if (o.kind === 8 && d2(b, o) < BOX_R ** 2) {
          dead = true; const by = b.fromPlayer ? this.players.get(b.owner) : undefined; if (by) this.exposeBox(o, by); break;
        }
        if (dead && b.life > 0) this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) });
      }
      if (!dead) for (const e of room.grid.near(b.x, b.y, 60 + (b.lag ?? 0) * 14)) {
        if (e.id === b.owner) continue;
        if (e.kind === 1) {
          if (!e.alive || !this.hitTest(x0, y0, b.x, b.y, e, SHIP.radius + BULLET_RADIUS, b.fromPlayer ? b.lag : 0)) continue;
          if (b.hit?.includes(e.id)) continue;
          if (b.fromPlayer) { const a = this.players.get(b.owner); if (!a || !this.canHurt(room, a, e)) continue; }
          if (this.deflect(room, b, e)) { dead = true; break; }   // デフレクター: 撃った相手へ跳ね返す
          if (b.fromPlayer) { const a = this.players.get(b.owner)!; this.hurtPlayer(room, e, this.critOf(a, b.dmg, e, room), a, { x: b.x - b.vx, y: b.y - b.vy }); }
          else this.hurtPlayer(room, e, b.dmg, room.enemies.get(b.owner) ?? null, { x: b.x - b.vx, y: b.y - b.vy });
          this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) });
          if (this.bulletHit(room, b, e)) { dead = true; break; } continue;
        }
        if (e.kind === 3 && b.fromPlayer) {
          if (!this.hitTest(x0, y0, b.x, b.y, e, ENEMY_TYPES[e.t].r + BULLET_RADIUS, b.lag)) continue;
          if (b.hit?.includes(e.id)) continue;
          { const by = this.players.get(b.owner); this.hurtEnemy(room, e, this.critOf(by, b.dmg, e, room), by); } this.near(room, b, { k: 'hit', x: Math.round(b.x), y: Math.round(b.y) });
          if (this.bulletHit(room, b, e)) { dead = true; break; } continue;
        }
      }
      }
      if (dead) { if (b.aoe && !b.hit?.length) this.blast(room, b, b.aoe, b.dmg * 0.8, b.fromPlayer ? this.players.get(b.owner) : undefined); if (b.zone) this.addZone(room, b.owner, b.x, b.y, b.zone); room.bullets.splice(n, 1); }   // フラックは届いた所でも炸裂
    }
  }
  /**
   * 弾が当たった後の特徴（止める・連鎖・爆発・貫通）。弾が消えるなら true
   */
  private bulletHit(room: Room, b: Bullet, e: Player | Enemy): boolean {
    const by = b.fromPlayer ? this.players.get(b.owner) : undefined;
    (b.hit ??= []).push(e.id);
    if (b.stun) { if (e.kind === 3) e.stun = Math.max(e.stun, b.stun * 1.6); else e.stun = Math.max(e.stun, b.stun); }
    if (b.chain && by) {
      // 電撃が近くの敵へ飛び移る（1回ごとに7割に弱まる）
      let from: { x: number; y: number; id: number } = e, d = b.dmg; const done = new Set([e.id]);
      for (let k = 0; k < b.chain; k++) {
        let best: Player | Enemy | null = null, bd = 230 ** 2;
        for (const o of room.grid.near(from.x, from.y, 230)) {
          if (done.has(o.id) || !(o.kind === 3 || (o.kind === 1 && o.alive && o !== by && this.autoHurt(room, by, o)))) continue;
          const q = d2(from, o); if (q < bd) { bd = q; best = o as Player | Enemy; }
        }
        if (!best) break;
        d *= 0.7; done.add(best.id);
        this.near(room, best, { k: 'zap', x: Math.round(from.x), y: Math.round(from.y), x2: Math.round(best.x), y2: Math.round(best.y) });
        if (best.kind === 3) this.hurtEnemy(room, best, d, by); else this.hurtPlayer(room, best, d, by, from);
        from = best;
      }
    }
    if (b.aoe) { this.blast(room, b, b.aoe, b.dmg * 0.6, by, e.id); return true; }
    if (b.pierce && b.pierce > 0) { b.pierce--; return false; }
    return true;
  }
  /** 爆発: 範囲の中の相手に、中心から離れるほど弱いダメージ（skip = もう当たった相手） */
  /** auto = 自動で起きる爆発（カウンター装甲など）。協力者は巻き込まない */
  private blast(room: Room, at: { x: number; y: number }, r: number, dmg: number, by: Player | undefined, skip?: number, auto = false) {
    this.near(room, at, { k: 'boom', x: Math.round(at.x), y: Math.round(at.y), big: r >= 100 ? 1 : undefined });
    for (const o of room.grid.near(at.x, at.y, r)) {
      if (o.id === skip) continue;
      const d = Math.sqrt(d2(at, o)); if (d > r) continue;
      const v = Math.round(dmg * (1 - d / (r * 1.6)));
      if (o.kind === 3 && by) this.hurtEnemy(room, o, v, by);
      else if (o.kind === 1 && by && o !== by && o.alive && (auto ? this.autoHurt(room, by, o) : this.canHurt(room, by, o))) this.hurtPlayer(room, o, v, by, at);
    }
  }
  private stepMissiles(room: Room) {
    for (const m of room.missiles.values()) {
      const owner = this.players.get(m.owner);
      if (m.v === 2) { this.stepDisc(room, m, owner); continue; }
      let tg: Entity | null = null, best = 700 ** 2; const h = Math.atan2(m.vy, m.vx);
      for (const o of room.grid.near(m.x, m.y, 700)) {
        const ok = m.team === -1 ? (o.kind === 1 && o.alive && !(room === this.space && safeAt(o.x, o.y))) : (o.kind === 3) || (o.kind === 1 && o.alive && owner && this.autoHurt(room, owner, o));   // 追尾は協力者を狙わない
        if (!ok) continue;
        const q = d2(m, o); if (o.kind === 1 && o.st.jam && q > o.st.jam ** 2) continue;   // ジャマー: 近づかれるまで狙われない
        if (q < best && Math.abs(angDiff(Math.atan2(o.y - m.y, o.x - m.x), h)) < (m.v === 1 ? 2.4 : 1.3)) { best = q; tg = o; }
      }
      const tr = (m.turn ?? 3) * DT;   // ホーミングレーザーはよく曲がる
      if (tg) { const nh = h + Math.max(-tr, Math.min(tr, angDiff(Math.atan2(tg.y - m.y, tg.x - m.x), h))), sp = Math.hypot(m.vx, m.vy); m.vx = Math.cos(nh) * sp; m.vy = Math.sin(nh) * sp; }
      m.x += m.vx * DT; m.y += m.vy * DT; m.life -= DT; m.a = Math.atan2(m.vy, m.vx);
      const hitWall = room.layout.walls.length > 0 && inWall(room.layout.walls, m.x, m.y);
      const hit = tg && d2(m, tg) < 30 ** 2;
      if (m.life <= 0 || hitWall || hit) {
        room.missiles.delete(m.id);
        if (m.v === 1) { if (hit) this.near(room, m, { k: 'hit', x: Math.round(m.x), y: Math.round(m.y) }); }   // レーザーは小さく弾けるだけ
        else this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y) });
        if (m.aoe && owner) this.blast(room, m, m.aoe, m.dmg * 0.6, owner, hit ? tg!.id : undefined);   // 魚雷は大爆発
        if (hit && tg!.kind === 3) this.hurtEnemy(room, tg as Enemy, m.v === 1 ? this.critOf(owner ?? undefined, m.dmg, tg!, room) : m.dmg, owner ?? undefined);
        if (hit && tg!.kind === 1) this.hurtPlayer(room, tg as Player, m.dmg, m.team === -1 ? room.enemies.get(m.owner) ?? null : owner ?? null, { x: m.x - m.vx, y: m.y - m.vy });
      }
    }
  }
  /**
   * リッパーディスク: まっすぐ飛んで減速し、0.5秒たつと持ち主の所へ戻ってくる。行きも帰りも触れた相手を切りつける（同じ相手には0.3秒に1回）。
   * 持ち主に戻るか、時間が来たら消える
   */
  private stepDisc(room: Room, m: Missile, owner: Player | undefined) {
    m.age = (m.age ?? 0) + DT; m.life -= DT;
    if (!owner || !owner.alive || owner.room !== room || m.life <= 0) { room.missiles.delete(m.id); this.near(room, m, { k: 'hit', x: Math.round(m.x), y: Math.round(m.y) }); return; }
    const sp = Math.hypot(m.vx, m.vy);
    if (!m.back && m.age > 0.5) m.back = true;
    if (m.back) {   // 持ち主の所へ（だんだん速く、よく曲がる）
      const want = Math.atan2(owner.y - m.y, owner.x - m.x), h = Math.atan2(m.vy, m.vx), nh = h + Math.max(-9 * DT, Math.min(9 * DT, angDiff(want, h))), ns = Math.min(1100, sp + 1600 * DT);
      m.vx = Math.cos(nh) * ns; m.vy = Math.sin(nh) * ns;
      if (d2(m, owner) < 34 ** 2) { room.missiles.delete(m.id); return; }
    } else { const k = Math.max(0, 1 - 1.4 * DT); m.vx *= k; m.vy *= k; }
    m.x += m.vx * DT; m.y += m.vy * DT; m.a = (m.a ?? 0) + 18 * DT;   // 見た目はくるくる回る
    if ((room.layout.walls.length > 0 && inWall(room.layout.walls, m.x, m.y)) || (room === this.space && propHit(m.x, m.y))) {   // 壁に当たったら火花を出してすぐ戻る
      if (!m.back) { m.back = true; m.vx = -m.vx * 0.6; m.vy = -m.vy * 0.6; this.near(room, m, { k: 'hit', x: Math.round(m.x), y: Math.round(m.y) }); }
    }
    const hits = (m.hits ??= new Map()), now = Date.now();
    for (const o of room.grid.near(m.x, m.y, 70)) {
      if (!(o.kind === 3 || (o.kind === 1 && o !== owner && o.alive && this.canHurt(room, owner, o)))) continue;
      const r = (o.kind === 3 ? ENEMY_TYPES[o.t].r : SHIP.radius) + 16; if (d2(m, o) > r * r || now - (hits.get(o.id) ?? 0) < 300) continue;
      hits.set(o.id, now);
      const dmg = this.critOf(owner, m.dmg, o, room);
      if (o.kind === 3) this.hurtEnemy(room, o, dmg, owner); else this.hurtPlayer(room, o as Player, dmg, owner, m);
      this.near(room, m, { k: 'hit', x: Math.round(m.x), y: Math.round(m.y) });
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
        if (m.team === -1 ? (o.kind === 1 && o.alive) : (o.kind === 3 || (o.kind === 1 && o.alive && owner && this.autoHurt(room, owner, o)))) { trig = true; break; }   // 地雷は協力者では起動しない
      }
      if (!trig) continue;
      room.mines.delete(m.id);
      this.near(room, m, { k: 'boom', x: Math.round(m.x), y: Math.round(m.y), big: 1 });
      for (const o of room.grid.near(m.x, m.y, m.r)) {
        const d = Math.sqrt(d2(m, o)); if (d > m.r) continue;
        const dmg = Math.round(m.dmg * (1 - d / (m.r * 1.6)));
        if (m.team === -1) { if (o.kind === 1) this.hurtPlayer(room, o, dmg, room.enemies.get(m.owner) ?? null, m); }
        else if (o.kind === 3) this.hurtEnemy(room, o, dmg, owner ?? undefined);
        else if (o.kind === 1 && owner && this.autoHurt(room, owner, o)) this.hurtPlayer(room, o, dmg, owner, m);
      }
    }
  }

  // ======================= 送信 =======================
  private near(room: Room, at: { x: number; y: number }, ev: GameEvent) { for (const p of room.players) if (d2(p, at) < (AOI + 300) ** 2) p.ev.push(ev); }
  private broadcastRoom(room: Room, ev: GameEvent) { for (const p of room.players) p.ev.push(ev); }
  private broadcast(ev: GameEvent) { for (const p of this.players.values()) p.ev.push(ev); }
  private remove(p: Player) {
    this.savePos(p);
    p.room.players.delete(p); if (!p.room.players.size) p.room.emptySince = Date.now();
    this.players.delete(p.id); this.byAccount.delete(p.acc);
    this.broadcast({ k: 'msg', m: `${p.name} が離脱しました` });
  }
  /** まとめて回収できる物が近くにあるか（入口や保管箱の近くでも、ボタンを出すため「調べる」とは別に見る） */
  private canLootAll(p: Player) {
    const room = p.room;
    for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS + 80)) {
      if (o.kind === 7 && !o.opened && d2(p, o) < INTERACT_RADIUS ** 2) return true;
      if (o.kind === 4 && d2(p, o) < (INTERACT_RADIUS + 80) ** 2 && !(o.noPick === p.id && Date.now() < (o.noPickUntil ?? 0))) return true;
    }
    return false;
  }
  private nearHint(p: Player): string {
    const room = p.room;
    if (room === this.space) for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS)) if (o.kind === 8 && this.canOpenBox(p, o) && d2(p, o) < INTERACT_RADIUS ** 2) return `box:${o.id}`;
    if (room === this.space) { for (const d of DUNGEONS) if (Math.abs(d.x - p.x) < INTERACT_RADIUS && Math.abs(d.y - p.y) < INTERACT_RADIUS && d2(p, d) < INTERACT_RADIUS ** 2) return `enter:${d.id}`; }
    else if (room.layout.exit && d2(p, room.layout.exit) < INTERACT_RADIUS ** 2) return 'exit';
    for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS)) if (o.kind === 7 && !o.opened && d2(p, o) < INTERACT_RADIUS ** 2) return `open:${o.id}`;
    let best = '', bd = INTERACT_RADIUS ** 2;   // いちばん近いドロップ品（開いて回収）
    for (const o of room.grid.near(p.x, p.y, INTERACT_RADIUS)) if (o.kind === 4) { const q = d2(p, o); if (q < bd) { bd = q; best = `drop:${o.id}`; } }
    return best;
  }
  /** ロストボックス [x, y, 消えるまでの秒(-1=ダンジョンのリセットまで), ダンジョン番号]。回収された・消えたら送らない */
  private lostOf(p: Player): [number, number, number, number] | undefined {
    const L = p.lost; if (!L) return undefined;
    if (!L.room.wrecks.has(L.id) || (L.room.kind === 'dungeon' && !this.rooms.has(L.room.key))) { p.lost = undefined; return undefined; }
    return [Math.round(L.x), Math.round(L.y), L.exp ? Math.max(0, Math.ceil((L.exp - Date.now()) / 1000)) : -1, L.d];   // 残り秒（-1 = ダンジョンのリセットまで残る）
  }
  /** 画面に送る実体の形（見る人 p によって変わるのは保管箱だけ） */
  private entOf(o: any, p: Player): Ent {
    const X = Math.round(o.x), Y = Math.round(o.y), A = o.a === undefined ? 0 : Math.round(Math.atan2(Math.sin(o.a), Math.cos(o.a)) * 100) / 100;   // 向きは -π〜π に（桁を減らす）
    switch (o.kind) {
      case 1: return [o.id, 1, X, Y, A, Math.ceil(100 * o.hp / o.st.hp), (o.bst ? 1 : 0) | (afk(o) ? 2 : 0) | (isMythic(o.skin) ? stageOf(o.streak ?? 0) << 2 : 0) | (o.cloak ? 32 : 0) | (o.st.osh && (o.oshV ?? o.st.osh) > 0 ? 64 : 0) | ((o.adrT ?? 0) > 0 ? 128 : 0) | ((o.phaseDash ?? 0) > 0 ? 256 : 0) | (pinch(o) ? 512 : 0), o.shBroke ? 0 : barrierBits(o.equip), o.team];
      case 3: return [o.id, 3, X, Y, A, Math.ceil(100 * o.hp / o.max), o.t, o.gr, (o.shielded ? 1 : 0) | (o.rage ? 2 : 0) | ((o.dashW ?? 0) > 0 ? 4 : 0) | ((o.dashT ?? 0) > 0 ? 8 : 0)];   // ビット: 1=シールド 2=本気モード 4=突進の予告 8=突進中
      case 4: { let n = 0; for (const k in o.cargo) n += o.cargo[k]; return [o.id, 4, X, Y, n]; }
      case 5: return [o.id, 5, X, Y, o.owner];
      case 6: return [o.id, 6, X, Y, A, o.owner, o.v ?? (o.aoe ? 3 : 0)];
      case 7: return [o.id, 7, X, Y, o.opened ? 1 : 0];
      default: {
        const left = o.exposedAt ? Math.max(0, Math.round((o.exposedAt + BOX_REVEAL_MIN * 60_000 - Date.now()) / 1000)) : 0;
        return [BOX_ENT + o.id, 8, X, Y, o.v, Math.round(o.rot * 100) / 100, o.exposedAt ? 1 : 0, o.acc === p.acc ? 1 : 0, left];
      }
    }
  }
  private sendSnapshots() {
    for (const room of this.rooms.values()) {
      const bgrid = new Grid<Bullet>(); for (const b of room.bullets) bgrid.add(b);
      const cache = new Map<object, [Ent, string]>();   // 同じ物の送る形は、見る人が違っても1回だけ作る
      for (const p of room.players) {
        if (!p.conn) { p.ev.length = 0; continue; }
        if (p.conn.busy?.()) { if (p.ev.length > 100) p.ev.splice(0, p.ev.length - 100); continue; }   // 詰まっている間は送らない（出来事は次の更新でまとめて届く）
        const e: Ent[] = [], keys: string[] = [], seenP = new Set<number>();
        for (const o of room.grid.near(p.x, p.y, AOI)) {
          if (o === p || d2(p, o) > AOI ** 2) continue;
          if (o.kind === 1 && (!o.alive || (o.cloak && cloakVis(o.x, o.y) <= 0))) continue;   // 透明化中の人はほかの人に送らない（拠点の中心の近くでは見える）
          let c = cache.get(o);
          if (!c) { const en = this.entOf(o, p); c = [en, o.kind === 8 ? '' : en.join('|')]; if (o.kind !== 8) cache.set(o, c); }   // 保管箱は見る人で中身が変わる
          let en = c[0];
          if (o.kind === 1) { seenP.add(o.id); if (!p.knownP.has(o.id)) en = [...en, 'frame', o.color, o.name, (o.skin ?? -1) >= 0 ? (o.skin ?? 0) + (o.shiny ? 1000 : 0) : -1, o.lvl ?? 1, o.dev === 'MO' ? 1 : 0, o.pet ?? -1, o.petNick ?? '', (o.petDeco ?? []).map(d => d.join(',')).join(';'), o.st.gear]; }   // 初めて見る相手だけ名前など。輝く個体は +1000
          e.push(en); keys.push(en === c[0] && c[1] ? c[1] : en.join('|'));
        }
        const now = new Set<number>(), g: number[] = [];
        for (const b of bgrid.near(p.x, p.y, AOI + 300)) {
          now.add(b.id);
          if (!p.knownB.has(b.id)) { p.knownB.add(b.id); e.push(b.w || b.ac ? [b.id, 2, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.fromPlayer ? b.owner : 0, b.fx ?? 0, Math.round((b.w ?? 0) * 100), Math.round(((b.ac ?? 0) / (1 + (b.ac ?? 0) * (b.age ?? 0))) * 100), Math.round(b.life * 10)] : [b.id, 2, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.fromPlayer ? b.owner : 0, b.fx ?? 0, 0, 0, Math.round(b.life * 10)]); keys.push(''); }
        }
        for (const id of p.knownB) if (!now.has(id)) { p.knownB.delete(id); g.push(id); }
        p.knownP = seenP;
        const m = room.match;
        const you: YouState = {
          x: +p.x.toFixed(2), y: +p.y.toFixed(2), vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), a: +p.a.toFixed(3), en: +p.en.toFixed(2), fuel: +p.fuel.toFixed(2), bp: p.bp ? 1 : 0, lk: p.lk ? 1 : 0,
          hp: Math.ceil(p.hp), alive: p.alive ? 1 : 0, rs: +p.rs.toFixed(1), safe: room === this.space && safeAt(p.x, p.y) ? 1 : 0,
          docked: p.docked ? 1 : 0, afk: afk(p) ? 1 : 0, stg: isMythic(p.skin) ? stageOf(p.streak ?? 0) : 1,
          sh: [Math.ceil(Math.min(p.sh ?? p.st.shield, p.st.shield)), p.st.shield, p.shBroke ? 1 : 0, p.sh === undefined ? 0 : Math.max(0, Math.ceil(SHIELD_REGEN_SEC - (Date.now() - (p.hitAt ?? 0)) / 1000))], inv: +p.inv.toFixed(1), cb: +fightLeft(p).toFixed(1), stun: +p.stun.toFixed(1), wcd: weaponGroups(p.equip).map(g => +Math.max(...g.slots.map(s => p.wcd[s] ?? 0)).toFixed(1)),
          uc: [USE_LIMIT - (p.uses?.heal ?? 0), USE_LIMIT - (p.uses?.fuel ?? 0)],
          wc: p.warpT ? Math.round(p.warpT * 100) / 100 : 0, ad: (p.adrT ?? 0) > 0 ? Math.round((p.adrT ?? 0) * 10) / 10 : 0, os: p.st.osh ? Math.ceil(p.oshV ?? p.st.osh) : 0,
          ck: p.safeIn === undefined ? undefined : p.cloak ? 0 : Math.ceil(CLOAK_SEC - (Date.now() - p.safeIn) / 1000),
          cargo: p.cargo, ammo: p.ammo, safeHold: p.safe, near: this.nearHint(p), lt: this.canLootAll(p) ? 1 : 0, fac: p.fac, lost: this.lostOf(p),
          ar: m ? { s0: m.score[0], s1: m.score[1], left: Math.max(0, Math.round((m.endAt - Date.now()) / 1000)), goal: m.goal } : undefined,
        };
        // 通信を軽くする: 前回と同じ実体・同じ値は送らない（画面側は前回の値を使い続ける）
        const sentE = (p.sentE ??= new Map()), out: Ent[] = [], vis = new Set<number>();
        for (let i = 0; i < e.length; i++) {
          const en = e[i];
          if (en[1] === 2) { out.push(en); continue; }
          const id = en[0] as number, js = keys[i]; vis.add(id);
          if (sentE.get(id) !== js) { sentE.set(id, js); out.push(en); }
        }
        const x: number[] = []; for (const id of sentE.keys()) if (!vis.has(id)) { sentE.delete(id); x.push(id); }
        const sentY = (p.sentY ??= {}), yo = you as any;
        if ((p.snapN = (p.snapN ?? 0) + 1) % 45 === 0) for (const k in sentY) delete sentY[k];   // 3秒ごとに全部送り直す（念のため）
        for (const k of SLOW_YOU) { const js = JSON.stringify(yo[k] ?? null); if (sentY[k] === js) delete yo[k]; else { sentY[k] = js; if (yo[k] === undefined) yo[k] = null; } }
        const msg: any = { t: 'snap', k: this.tick, ack: p.ack, you, e: out };
        if (g.length) msg.g = g; if (x.length) msg.x = x; if (p.ev.length) msg.ev = p.ev.splice(0);
        p.conn.send(msg);
      }
    }
  }
  /** 終了前に全員の位置とHPを保存 */
  saveAll() { for (const p of this.players.values()) this.savePos(p); this.saveWorld(); }
  /** 入り直した人のロストボックスの場所（再起動の前に撃墜された分） */
  private pendingLost = new Map<number, { key: string; id: number; x: number; y: number; exp: number; d: number }>();
  /**
   * 再起動（アップデート）でも消えないように、ダンジョンの中（残っている敵・宝箱・落とし物）と
   * 宇宙の落とし物、だれのロストボックスがどれか を保存する（1分ごとと、止める時）
   */
  saveWorld() {
    try {
      const rooms: any[] = [];
      for (const r of this.rooms.values()) {
        const wrecks = [...r.wrecks.values()].filter(w => Object.keys(w.cargo).length).map(w => [w.id, Math.round(w.x), Math.round(w.y), w.cargo, w.expire, w.roll ?? null]);
        if (r === this.space) { rooms.push({ key: 'space', wrecks }); continue; }
        if (r.kind !== 'dungeon' || !r.dungeon) continue;
        rooms.push({ key: r.key, d: r.dungeon.id, born: r.bornAt, wrecks,
          enemies: [...r.enemies.values()].filter(e => !e.parent).map(e => [ENEMY_TYPES[e.t].id, Math.round(e.x), Math.round(e.y), Math.round(e.hp), e.max, e.lvl, e.gr, Math.round(e.hx), Math.round(e.hy)]),
          chests: [...r.chests.values()].map(c => [Math.round(c.x), Math.round(c.y), c.opened ? 1 : 0, c.loot]) });
      }
      const lost: any[] = [];
      for (const p of this.players.values()) if (p.lost) lost.push([p.acc, p.lost.room.key, p.lost.id, Math.round(p.lost.x), Math.round(p.lost.y), p.lost.exp, p.lost.d]);
      for (const [acc, L] of this.pendingLost) if (!lost.some(x => x[0] === acc)) lost.push([acc, L.key, L.id, L.x, L.y, L.exp, L.d]);
      this.store.setMeta('world', JSON.stringify({ at: Date.now(), rooms, lost }));
    } catch (e) { console.error('saveWorld', e); }
  }
  private loadWorld() {
    const raw = this.store.meta('world'); if (!raw) return;
    try {
      const W = JSON.parse(raw), idMap = new Map<string, number>();
      for (const R0 of W.rooms ?? []) {
        let room: Room | undefined;
        if (R0.key === 'space') room = this.space;
        else {
          const d = findDungeon(Number(R0.d)); if (!d) continue;
          if (this.store.dungeonRespawnAt(d.id) > 0 && this.store.dungeonRespawnAt(d.id) <= Date.now() && this.store.dungeonRespawnAt(d.id) > (R0.born ?? 0)) continue;   // 止まっている間にリセットの時刻が来た
          const L = dungeonLayout(d); room = new Room(R0.key, { ...L, title: `${DUNGEON_LABEL[d.kind]} Lv${d.level}（${STYLE_JA[L.style as keyof typeof STYLE_JA] ?? ''}）` }, d);
          room.bornAt = R0.born ?? Date.now(); room.emptySince = Date.now(); this.rooms.set(R0.key, room);
          for (const [x, y, opened, loot] of R0.chests ?? []) { const id = this.id(); room.chests.set(id, { kind: 7, id, x, y, opened: !!opened, loot }); }
          for (const [type, x, y, hp, max, lvl, gr, hx, hy] of R0.enemies ?? []) {
            if (!ENEMY_INDEX.has(type)) continue; this.spawnEnemy(room, x, y, lvl, type, d, 0);
            const e = [...room.enemies.values()].at(-1)!; e.hp = Math.min(max, hp); e.max = max; e.gr = gr; e.hx = hx; e.hy = hy;
          }
        }
        for (const [oid, x, y, cargo, expire, roll] of R0.wrecks ?? []) { const id = this.id(); room.wrecks.set(id, { kind: 4, id, x, y, cargo, expire, roll: roll ?? undefined }); idMap.set(`${R0.key}:${oid}`, id); }
      }
      for (const [acc, key, oid, x, y, exp, d] of W.lost ?? []) { const id = idMap.get(`${key}:${oid}`); if (id) this.pendingLost.set(acc, { key, id, x, y, exp, d }); }
      console.log(`前回の世界を復元: 部屋${(W.rooms ?? []).length}・ロストボックス${this.pendingLost.size}`);
    } catch (e) { console.error('loadWorld', e); }
  }
  /** 今の位置を保存（ダンジョンの中なら、そのダンジョンの入口の横。撃墜中・コロシアムは拠点から） */
  private savePos(p: Player) {
    const d = p.room.dungeon, alive = p.alive && p.hp > 0;
    const x = !alive ? null : p.room === this.space ? p.x : d ? d.x + 90 : null, y = !alive ? null : p.room === this.space ? p.y : d ? d.y : null;
    this.store.savePos(p.acc, x, y, alive ? p.hp : 0, p.fuel);
  }
  stats() {
    let enemies = 0; for (const r of this.rooms.values()) enemies += r.enemies.size;
    return { tick: this.tick, players: this.players.size, rooms: this.rooms.size, enemies, awakeSectors: this.sectorSeen.size };
  }
}
