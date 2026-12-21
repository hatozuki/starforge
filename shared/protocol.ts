// 通信メッセージの形。JSON で送る。`t` が種類。
import type { Marks } from './constants';
import type { Cargo, Equip } from './defs';
import type { RoomLayout } from './rooms';

// ---- 画面 → サーバー ----
export interface CHello { t: 'hello'; v: number; token?: string; code?: string; name: string; color: string; hull?: string; dev?: 'pc' | 'mo'; login?: { id: string; pw: string }; register?: { id: string; pw: string } }
/** ログインID・パスワードの操作（ゲーム中） */
export interface CAcct { t: 'acct'; k: 'status' | 'register' | 'passwd' | 'logoutOthers' | 'logoutThis' | 'changeId'; id?: string; pw?: string; old?: string }
/** 1/30秒ぶんの操作。w=押している武器ボタン（武器の種類ごと、ビット） b=ブースト */
export interface CInput { t: 'in'; s: number; mx: number; my: number; a: number; w: number; b: 0 | 1; }
/** その場での行動: ダンジョンに入る/出る、宝箱を開ける、積荷を安全保持欄へ出し入れ */
/** その場での行動。equip/unequip/move/drop は持ち物欄の操作（どこでも。倉庫が関わる move は拠点の中だけ） */
export interface CAct { t: 'act'; k: 'enter' | 'exit' | 'open' | 'protect' | 'unprotect' | 'equip' | 'unequip' | 'move' | 'drop' | 'placeBox' | 'openBox' | 'packBox' | 'openDrop' | 'takeAll' | 'lootAll' | 'use' | 'marks' | 'skin' | 'pet' | 'petName' | 'petDeco' | 'pemote' | 'rename' | 'coopReq' | 'coopAns' | 'coopEnd'; /** 協力: 相手のアカウント・承認するか */ acc?: number; yes?: boolean; /** petDeco: 飾り */ deco?: unknown; id?: number; /** petName: ペットの名前 */ name?: string; marks?: Marks; def?: string; slot?: string; from?: string; to?: string; n?: number; }
/** 拠点での操作（入庫できる場所にいるときだけ） */
export interface CStation {
  t: 'st'; k: 'equip' | 'unequip' | 'craft' | 'sell' | 'buy' | 'list' | 'buyl' | 'cancel' | 'market' | 'queue' | 'unqueue' | 'code' | 'move' | 'fuel' | 'depositAll' | 'restock' | 'loadSet' | 'nameSet' | 'buyCos';
  def?: string; slot?: string; n?: number; price?: number; id?: number; mode?: '1v1' | '2v2'; from?: string; to?: string; name?: string; /** buyCos: スキン・ペット・アクセサリー・エモート */ cos?: 'skin' | 'pet' | 'acc' | 'emote';
}
export interface CChat { t: 'chat'; m: string; }
export interface CPing { t: 'ping'; c: number; lag?: number }
/** ランキングを見る・報酬を受け取る */
export interface CRank { t: 'rank' }
export interface CClaim { t: 'claim'; id: number }
export type ClientMsg = CHello | CInput | CAct | CStation | CChat | CPing | CRank | CClaim | CAcct;

// ---- サーバー → 画面 ----
export interface SWelcome { t: 'welcome'; id: number; token: string; name: string; color: string; acc?: number }
export interface SRoom { t: 'room'; layout: RoomLayout; dungeon?: number; team?: number; }
/** 持ち物と装備（変わったときに送る） */
/** boxes = 自分の保管箱 [id, x, y, 中身の数, 偽装が解けていれば回収可能になるまでの秒(なければ-1)] */
export interface SProf { t: 'prof'; credits: number; storage: Cargo; /** 自分の保管箱の中身の合計（製作に使える） */ boxItems: Cargo; /** 地図のピンとスタンプ */ marks?: Marks; equip: Equip; wins: number; losses: number; queued: string; fuelLoad: number; boxes: [number, number, number, number, number][]; shopDay: number; /** アウトフィッターの機体のセット（部品ごとしまってある。今乗っているセットは activeSet） */ sets: { i: number; name: string; equip: Equip }[]; activeSet: number;  /** レベルと、今のレベル内の経験値・次までに必要な量 */ lv: number; xp: number; next: number; /** 持っているスキン・選んでいるスキン(-1=標準) */ skins: number[]; /** [スキン, 輝く個体(0/1), 通し番号] */ pets: number[]; /** ペットにつけた名前 */ petNames: Record<number, string>; /** 持っているアクセサリー・ペットに付けた飾り */ accs: number[]; petDecos: Record<number, unknown>; /** ペットの好感度・覚えたエモート */ petAff: Record<number, number>; emotes: number[]; pet: number; skinInfo: [number, number, number][]; skin: number; /** 実績の数と達成済み */ stats: Record<string, number>; ach: string[]; }
/** 開いている保管箱の中身（id=0 で閉じた） */
/** 開いているドロップ品（残骸）の中身。id=0 で閉じる */
export interface SDrop { t: 'drop'; id: number; items: Cargo; }
export interface SBox { t: 'box'; id: number; items: Cargo; /** 自分の保管箱か（ほかの人のチェストは持っていくだけ） */ mine?: 0 | 1; }
export interface YouState {
  /** 撃墜された時のロストボックス [x, y, 消えるまでの秒(-1=ダンジョンのリセットまで), ダンジョン番号] */ lost?: [number, number, number, number];
  x: number; y: number; vx: number; vy: number; a: number; en: number; fuel: number; bp?: number; /** ブーストを使い切って回復待ち */ lk?: number; hp: number;
  alive: 0 | 1; rs: number; safe: 0 | 1; docked: 0 | 1; /** 放置中で無敵 */ afk?: 0 | 1; /** ミシックの進化段階 1〜3 */ stg?: number; /** シールド [残り, 最大, 割れている, 回復まで秒] */ sh?: [number, number, 0 | 1, number]; inv: number; cb: number; stun: number; /** 武器ボタンごとの残りの待ち時間(秒) */ wcd: number[];
  /** まとめて回収できる物が近くにある */ lt?: number;
  /** ワープをためている残り秒 */ wc?: number;
  /** アドレナリン回路で速くなっている残り秒・全方位シールドの残り */ ad?: number; os?: number;
  /** 拠点の外であと何回使えるか [修理キット, 燃料缶] */ uc?: [number, number];
  /** セーフティにいる時だけ: 透明化までの秒数（0=透明化中） */ ck?: number;
  cargo: Cargo; ammo: Cargo; safeHold: Cargo; near: string; /** いる施設（拠点の中） */ fac: string; ar?: { s0: number; s1: number; left: number; goal: number };
}
/** 実体: [id, 種類, x, y, ...種類ごとの値]
 *  1 プレイヤー: [id,1,x,y,a,hp%,bst,バリアの向き(1前 2右 4後ろ 8左),team]（初めて見えたときだけ末尾に 'frame',color,name）
 *  2 弾: [id,2,x,y,vx,vy,owner]  ※発射時に1回だけ。以後は各自が直進させる
 *  3 敵: [id,3,x,y,a,hp%,種類(0ドローン 1狙撃 2重装 3ボス)]
 *  8 保管箱: [id,8,x,y,見た目,向き,偽装が解けた?(0/1),自分の?(0/1),開けられるまでの秒]（偽装中はほかの人には宇宙施設の残骸、解けたらチェストに見える）
 *  4 残骸コンテナ: [id,4,x,y,個数]   5 地雷: [id,5,x,y,owner]   6 ミサイル: [id,6,x,y,a,owner,見た目(0ミサイル 1ホーミングレーザー 2リッパー 3魚雷)]   7 宝箱: [id,7,x,y,開いた?] */
export type Ent = (number | string)[];
export type GameEvent =
  | { k: 'kill'; a: string; v: string; x: number; y: number }
  /** 撃墜ログ（全員に届く）。ap = 撃墜した側がプレイヤーなら1、w = 場所 */
  | { k: 'kf'; a: string; al: number; ap: number; v: string; vl: number; w: string }
  | { k: 'hit'; x: number; y: number; me?: 1 }
  | { k: 'boom'; x: number; y: number; big?: 1; /** 倒した人のスキン（レジェンダリー以上の撃墜エフェクト） */ sk?: number }
  | { k: 'warp'; x: number; y: number; sk: number }
  | { k: 'emp'; x: number; y: number; r: number }
  /** 敵の攻撃の予告線（狙撃・突進・なぎ払い）: 向き a・長さ len・秒 t・なぎ払いの扇 arc・太さ wd */
  | { k: 'tele'; x: number; y: number; a: number; len: number; t: number; arc?: number; wd?: number }
  /** ボスが本気モードになった */
  | { k: 'rage'; x: number; y: number; r: number }
  | { k: 'zap'; x: number; y: number; x2: number; y2: number; /** 見た目（0 電撃 1 迎撃ドローン 2 吸収） */ v?: number }
  // ---- 2026-12-19 追加の装備の演出 ----
  /** 照射ビーム: 撃った人・枠(-1左 0中央 1右)・届いた長さ・何かに当たったか */
  | { k: 'bm'; id: number; s: number; l: number; h?: 1 }
  /** 残る場（0 炎 1 重力）: 中心・半径・秒 */
  | { k: 'zone'; x: number; y: number; r: number; t: number; z: 0 | 1 }
  /** 重力の渦が最後に弾けた */
  | { k: 'zend'; x: number; y: number; r: number }
  /** ノヴァブラストの衝撃波 */
  | { k: 'nova'; x: number; y: number; r: number; id: number }
  /** 弾を跳ね返した（デフレクター）・攻撃を位相でかわした・カウンター装甲が爆発した */
  | { k: 'dfl'; x: number; y: number; a: number }
  | { k: 'phs'; id: number; x: number; y: number }
  | { k: 'rct'; x: number; y: number; r: number }
  /** 全方位シールドが受け止めた（b=割れた） */
  | { k: 'osh'; id: number; x: number; y: number; b?: 1 }
  /** 会心・体当たり */
  | { k: 'crit'; x: number; y: number }
  | { k: 'ram'; x: number; y: number; a: number }
  /** ダッシュ・ロケットの加速（ブースターの見た目 t）・アドレナリン */
  | { k: 'dash'; id: number; x: number; y: number; a: number; t: number }
  | { k: 'adr'; id: number }
  | { k: 'heal'; x: number; y: number; id: number }
  | { k: 'pemote'; id: number; /** エモートの番号 */ e: number }
  | { k: 'rch'; id: number; /** どの枠から（-1 左 0 中央 1 右） */ s: number; /** ためる秒 */ t: number }
  | { k: 'wtg'; id: number; /** ワープの狙い（機体から） */ dx: number; dy: number }
  | { k: 'wch'; id: number; /** ため終わるまでの秒（0=やめた）・ワープの距離 */ t: number; d?: number }
  | { k: 'tp'; id: number; x: number; y: number; x2: number; y2: number }
  | { k: 'flare'; x: number; y: number; /** 機体の向き・撃った人 */ a?: number; id?: number }
  | { k: 'guard'; x: number; y: number; d: number; id: number }
  | { k: 'shbreak' | 'shup'; x: number; y: number; id: number }
  | { k: 'lvup'; lv: number; id: number; x: number; y: number }
  | { k: 'ach'; name: string; desc: string; skin: number }
  | { k: 'skin'; id: number }
  | { k: 'msg'; m: string }
  | { k: 'chat'; n: string; lv?: number; m: string; at?: number; d?: string; /** アカウント */ a?: number };
/** you は前回から変わった所だけ（毎回あるのは位置など）。e も変わった実体だけで、x は見えなくなった実体 */
export interface SSnap { t: 'snap'; k: number; ack: number; you: YouState; e: Ent[]; g?: number[]; x?: number[]; ev?: GameEvent[]; }
export interface SMarket { t: 'market'; list: { id: number; name: string; def: string; qty: number; price: number; mine: boolean }[]; }
export interface SToast { t: 'toast'; m: string; ok: boolean; }
export interface RankRow { acc: number; name: string; color: string; /** プレイヤーレベル */ lv?: number; rating: number; kills: number; deaths: number; dmg: number }
/** 週間ランキング。list は上位50人、me は自分（順位外なら rank 0） */
export interface SRank { t: 'rank'; week: string; endsAt: number; list: RankRow[]; players: number; me: RankRow & { rank: number }; rewards: { id: number; week: string; rank: number; credits: number; items: Record<string, number> }[]; last: { week: string; list: RankRow[] } }
/** 1分ごとのプレイヤーの位置（1時間ぶん）。[アカウント, 名前, 色, [[x, y, 場所, 何分前]...]] */
export interface SPings { t: 'pings'; list: [number, string, string, [number, number, string, number][]][] }
/** いまサーバーにいるプレイヤー。[アカウント, 名前, 色, 場所(safe/hazard/dungeon/arena/down), 今週の強さ] */
/** [アカウント, 名前, 色, 場所, レート, レベル] */
/** 協力の申請が届いた */
/** 協力の申請が届いた（n = 申請した人のグループの人数） */
export interface SCoopAsk { t: 'coopAsk'; acc: number; name: string; lv: number; color: string; n: number }
/** 協力の状態（相手・終わる時刻・今の位置。place: space/safe/hazard/dungeon/arena/down/off）。id = 同じ部屋にいる時の機体の番号 */
export interface CoopMate { acc: number; name: string; color: string; lv: number; on: boolean; x: number; y: number; place: string; id: number }
/** 協力グループ（最大4人）: 終わる時刻と、自分以外の仲間 */
export interface CoopState { until: number; m: CoopMate[] }
export interface SCoop { t: 'coop'; c: CoopState | null }
export interface SOnline { t: 'online'; list: [number, string, string, string, number, number, string?][] }
/** 口座の状態。loginId が無ければID・パスワード未登録。sessions = ログインしている端末の数 */
export interface SAcct { t: 'acct'; loginId: string | null; sessions: number; ok?: boolean; m?: string; k?: string }
/** ランキング1位の今の位置（いつでも見える）。いなければ null */
export interface STop { t: 'top'; p: { acc: number; name: string; color: string; rating: number; x: number; y: number; place: string } | null }
/** 製作でできた物（画面で演出して見せる）。items: [アイテム, 個数] */
/** 名前・ログインIDに使えない言葉がある時: 直すまで遊べない（両方なければ遊べる） */
export interface SFix { t: 'fix'; name?: string; id?: string; cur: string; }
export interface SFixErr { t: 'fixErr'; k: 'name' | 'id'; m: string; }
export interface SRenamed { t: 'renamed'; name: string; }
export interface SMade { t: 'made'; items: [string, number][]; dest: 'storage' | 'cargo'; /** buy = 購入・reward = 報酬（なければ製作） */ why?: 'buy' | 'reward' }
export interface SCode { t: 'code'; code: string; exp: number; }
/** 発見済みのダンジョン一覧: [id, 入ったことがある(0/1), 攻略した回数] */
export interface SMap { t: 'map'; found: [number, number, number][]; /** 攻略済みのダンジョン [id, リセットされる時刻(ms)] */ cl?: [number, number][]; }
/** 24時間分のチャット [時刻, 名前, レベル, 本文] */
export interface SChatLog { t: 'chatlog'; list: ChatRow[] }
/** チャット1行: [時刻, 名前, レベル, 発言, 端末 'PC' | 'MO' | ''(記録が古い)] */
export type ChatRow = [number, string, number, string, string?, number?];
/** 個人チャット: [時刻, 送った人のアカウント, 送った人の名前, 受け取る人のアカウント, 受け取る人の名前, 本文, 端末] */
export type DmRow = [number, number, string, number, string, string, string];
export interface SDm { t: 'dm'; r: DmRow }
/** 入力中のお知らせ。公開チャット = a（アカウント）・n（名前）、個人チャット = f（送り主のアカウント）。on=0 で終わり */
export interface STyping { t: 'typ'; a?: number; n?: string; f?: number; on: 0 | 1 }
/** 保管箱の危ない知らせ（偽装が解けた・中身を抜かれた） */
export interface SAlert { t: 'alert'; list: { at: number; m: string }[] }
export interface SDmLog { t: 'dmlog'; list: DmRow[] }
export interface SPong { t: 'pong'; c: number; s: number; }
export interface SErr { t: 'err'; m: string; }
export type ServerMsg = SWelcome | SRoom | SProf | SBox | SDrop | SFix | SFixErr | SRenamed | SSnap | SMarket | SToast | SMade | SRank | SPings | STop | SOnline | SAcct | SCode | SMap | SPong | SChatLog | SDm | SDmLog | SAlert | STyping | SCoopAsk | SCoop | SErr;
