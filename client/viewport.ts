/**
 * 画面の大きさ（スマホを縦に持っていても横画面にするため、回した後の大きさも出す）
 * iPhone・iPad のホーム画面アプリ（全画面・ステータスバー透過）では innerHeight が
 * ステータスバーの分だけ短く返ってくることがあり、横に回した画面の端が見切れて黒い帯が出る。そこでは画面そのものの大きさを使う
 */
export const IOS_APP = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const STANDALONE = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;   // main.ts と同じ判定
/** 端末の画面の幅・高さ（回す前） */
export function viewSize(): [number, number] {
  const w = innerWidth, h = innerHeight;
  if (!(IOS_APP && STANDALONE)) return [w, h];
  const a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height);
  return h >= w ? [a, b] : [b, a];   // 縦持ち／横持ちに合わせる
}
/** 縦持ちを横画面に回しているか */
export const isRotated = () => { const [w, h] = viewSize(); return TOUCH && h > w; };
/** ゲーム画面としての幅・高さ（回した後） */
export function appSize(): [number, number] { const [w, h] = viewSize(); return isRotated() ? [h, w] : [w, h]; }
