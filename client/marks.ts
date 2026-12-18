/**
 * 地図のピンとスタンプ（ゼルダの伝説 ブレス オブ ザ ワイルドを参考）
 * - ピン: 5色。色ごとに1本だけ立てられる。地図・ミニマップ・機体のまわりの矢印に出る。その場所に着くと自動で消える
 * - スタンプ: 9種類の記号を100個まで。地図とミニマップ（近くだけ）に出る。メモ用
 * アカウントに残すので、PCとスマホで同じ物が見える
 */
import { MAX_STAMPS, PIN_COLORS, PIN_JA, STAMPS, type Marks } from '../shared/constants';
import { S } from './state';

export const marks: Marks = { p: PIN_COLORS.map(() => null), s: [] };
let editedAt = 0;
/** サーバーから届いた物（自分で直したばかりなら上書きしない） */
export function loadMarks(m: Marks | undefined) {
  if (!m || performance.now() - editedAt < 3000) return;
  marks.p = PIN_COLORS.map((_, i) => m.p?.[i] ?? null); marks.s = (m.s ?? []).slice(0, MAX_STAMPS);
}
let saveT = 0;
function save() {
  editedAt = performance.now(); clearTimeout(saveT);
  saveT = window.setTimeout(() => S.send({ t: 'act', k: 'marks', marks }), 400);   // まとめて送る
}
export function setPin(i: number, x: number, y: number) { marks.p[i] = [Math.round(x), Math.round(y)]; save(); }
export function removePin(i: number) { marks.p[i] = null; save(); }
/** スタンプを置く。いっぱいなら false */
export function addStamp(k: number, x: number, y: number) { if (marks.s.length >= MAX_STAMPS) return false; marks.s.push([k, Math.round(x), Math.round(y)]); save(); return true; }
export function removeStamp(idx: number) { marks.s.splice(idx, 1); save(); }
export function clearStamps() { marks.s = []; save(); }
/** 着いたピンを消す（ゼルダと同じ）。消した色の番号を返す */
export function reachPins(x: number, y: number, r = 320): number[] {
  const got: number[] = [];
  marks.p.forEach((p, i) => { if (p && (p[0] - x) ** 2 + (p[1] - y) ** 2 < r * r) { marks.p[i] = null; got.push(i); } });
  if (got.length) save();
  return got;
}
export const pinName = (i: number) => `${PIN_JA[i]}のピン`;
export const stampName = (k: number) => `${STAMPS[k][0]} ${STAMPS[k][1]}`;

/** 地図に描くピン（しずく形）。x, y = 先端 */
export function drawPin(g: CanvasRenderingContext2D, x: number, y: number, color: string, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -8, -10, -12, -10, -20); g.arc(0, -20, 10, Math.PI, 0); g.bezierCurveTo(10, -12, 3, -8, 0, 0); g.closePath();
  g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.75)'; g.stroke();
  g.beginPath(); g.arc(0, -20, 4, 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
  g.restore();
}
/** 地図に描くスタンプ（丸に記号） */
export function drawStamp(g: CanvasRenderingContext2D, x: number, y: number, k: number, r = 10) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(10,18,36,.88)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#ffd36a'; g.stroke();
  g.fillStyle = '#ffe7a8'; g.font = `bold ${Math.round(r * 1.25)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(STAMPS[k][0], x, y + 1); g.textBaseline = 'alphabetic';
}
