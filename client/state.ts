// 画面全体で共有する状態
import type { Cargo, Equip } from '../shared/defs';
import type { RoomLayout } from '../shared/rooms';
import type { CoopState, SMarket, SOnline, SPings, SRank, STop, YouState } from '../shared/protocol';
import { SPACE } from '../shared/rooms';

export const S = {
  myId: 0, name: '', color: 'blue',
  prof: { lv: 1, xp: 0, next: 100, skins: [] as number[], skinInfo: [] as [number, number, number][], skin: -1, pets: [] as number[], petNames: {} as Record<number, string>, accs: [] as number[], petDecos: {} as Record<number, unknown>, petAff: {} as Record<number, number>, emotes: [] as number[], pet: -1, stats: {} as Record<string, number>, ach: [] as string[], credits: 0, storage: {} as Cargo, boxItems: {} as Cargo, equip: {} as Equip, wins: 0, losses: 0, queued: '', fuelLoad: 100, boxes: [] as [number, number, number, number, number][], shopDay: 0, sets: [] as { i: number; name: string; equip: Equip }[], activeSet: 0 },
  /** 開いているドロップ品 */ drop: null as null | { id: number; items: Cargo },
  /** 開いている保管箱 */ box: null as null | { id: number; items: Cargo; mine: boolean },
  /** 発見したダンジョン: id → [入った回数>0?, 攻略した回数] */
  found: new Map<number, { e: number; c: number }>(),
  /** サーバーの時計との差(ms) */ clockSkew: 0,
  /** 攻略済みのダンジョン → リセットされる時刻(ms・サーバーの時計) */ cleared: new Map<number, number>(),
  /** 目的地（マップでタップした場所） */
  waypoint: null as { x: number; y: number; label: string } | null,
  you: null as YouState | null,
  layout: SPACE as RoomLayout, dungeon: 0, team: 0,
  market: [] as SMarket['list'],
  code: null as { code: string; exp: number } | null,
  /** 自分の口座番号・ほかのプレイヤーの最近の位置（1分ごと）・ランキング1位の今の位置・ランキング */
  online: [] as SOnline['list'],
  /** 撃墜ログ（最新50件） */ kills: [] as { at: number; a: string; al: number; ap: number; v: string; vl: number; w: string }[],
  /** 協力の相手（いなければ null） */ coop: null as CoopState | null,
  myAcc: 0, pings: [] as SPings['list'], pingsAt: 0, top: null as STop['p'], rank: null as SRank | null,
  send: (_m: object) => {},
};
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...kids: (Node | string | null | undefined | false)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) (e as any)[k] = v; else if (k === 'class') e.className = v; else if (v !== undefined && v !== false) e.setAttribute(k, String(v));
  }
  for (const k of kids) if (k != null && k !== false) e.append(k);   // 文字はテキストとして入る（HTMLとして解釈されない）
  return e;
};

/** 攻略済みならリセットまでの残り分（切り上げ）。攻略されていなければ 0 */
export function clearedLeftMin(id: number) {
  const at = S.cleared.get(id); if (!at) return 0;
  const left = at - (Date.now() + S.clockSkew); return left > 0 ? Math.ceil(left / 60_000) : 0;
}
export const clearedText = (id: number) => { const m = clearedLeftMin(id); return m ? `攻略済み・あと${m}分でリセット` : ''; };

/** 画面の部品を探す */
export const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
/** 機体カラーの色（数値と CSS の文字） */
export const COLOR_HEX: Record<string, number> = { red: 0xff5d5d, blue: 0x4fb3ff, green: 0x5be37d, yellow: 0xffcf3f, purple: 0xc77dff, pink: 0xff8fd0, cyan: 0x3fe0d0, orange: 0xff9a3c };
export const COLOR_CSS: Record<string, string> = Object.fromEntries(Object.entries(COLOR_HEX).map(([k, v]) => [k, '#' + v.toString(16).padStart(6, '0')]));
/** サーバーへ: その場での行動 / 拠点での操作 / 持ち物の移動 */
export const act = (k: string, extra: object = {}) => S.send({ t: 'act', k, ...extra });
export const stn = (k: string, extra: object = {}) => S.send({ t: 'st', k, ...extra });
export const moveItem = (def: string, from: string, to: string, n: number) => act('move', { def, from, to, n });

/** ロストボックスの残り秒（なければ null、ダンジョンの中でリセットまで残る物は -1）。サーバーから1秒ごとに届く値を、その間もなめらかに減らす */
let lostSeen = -2, lostT = 0;
export function lostLeft(): number | null {
  const L = S.you?.lost; if (!L) return null;
  if (L[2] < 0) return -1;
  if (L[2] !== lostSeen) { lostSeen = L[2]; lostT = performance.now(); }
  return Math.max(0, L[2] - (performance.now() - lostT) / 1000);
}
/** 秒 → 「4分32秒」 */
export const minSec = (sec: number) => `${Math.floor(sec / 60)}分${String(Math.floor(sec % 60)).padStart(2, '0')}秒`;
