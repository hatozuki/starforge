// 画面全体で共有する状態
import type { Cargo, Equip } from '../shared/defs';
import type { RoomLayout } from '../shared/rooms';
import type { SMarket, SOnline, SPings, SRank, STop, YouState } from '../shared/protocol';
import { SPACE } from '../shared/rooms';

export const S = {
  myId: 0, name: '', color: 'blue',
  prof: { lv: 1, xp: 0, next: 100, skins: [] as number[], skinInfo: [] as [number, number, number][], skin: -1, stats: {} as Record<string, number>, ach: [] as string[], credits: 0, storage: {} as Cargo, equip: {} as Equip, wins: 0, losses: 0, queued: '', fuelLoad: 100, boxes: [] as [number, number, number, number, number][], shopDay: 0, sets: [] as { i: number; name: string; equip: Equip }[], activeSet: 0 },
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
