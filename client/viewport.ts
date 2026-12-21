/**
 * 画面の大きさ（スマホを縦に持っていても横画面にするため、回した後の大きさも出す）
 *
 * iOS 26 以降のホーム画面アプリには、実際に見えている範囲より大きな画面の大きさを伝えてくる不具合がある
 * （上にステータスバーの帯が重なり、その分だけ下端が切れて黒い帯になる。WebKit bug 301994）。
 * そこで、取れる値のうち一番小さい物を使い、それでも切れる端末のために設定で端を寄せられるようにする（trim）
 */
import { settings } from './settings';

export const IOS_APP = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const STANDALONE = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;   // main.ts と同じ判定
/** 端末の画面の幅・高さ（回す前）。trim の分だけ縦持ちの下端を詰める */
export function viewSize(): [number, number] {
  const vv = visualViewport, de = document.documentElement;
  const w = Math.min(innerWidth, vv ? vv.width : innerWidth, de.clientWidth || innerWidth);
  const h = Math.min(innerHeight, vv ? vv.height : innerHeight, de.clientHeight || innerHeight);
  return [Math.round(w), Math.round(h - (TOUCH ? settings.hud.trim : 0))];
}
/** 縦持ちを横画面に回しているか */
export const isRotated = () => { const [w, h] = viewSize(); return TOUCH && h > w; };
/** ゲーム画面としての幅・高さ（回した後） */
export function appSize(): [number, number] { const [w, h] = viewSize(); return isRotated() ? [h, w] : [w, h]; }
/** 画面の診断（設定に表示して、見切れる時の原因を調べる） */
/**
 * 指の位置（clientX/Y）の1点が、縮めた画面（「PC版の画面で表示」の zoom）の何点にあたるか。
 * ブラウザによって zoom の扱いが違う（Chrome は縮めた後の点、iPhone の Safari は縮める前の点で指の位置を出すことがある）ので、
 * 実際に画面に出ている大きさを測って決める
 */
export function evZoom() {
  const b = document.body; if (!b.style.zoom) return 1;
  const r = b.getBoundingClientRect(), ow = Math.max(b.offsetWidth, b.offsetHeight), rw = Math.max(r.width, r.height);
  return ow > 0 && rw > 0 ? rw / ow : 1;
}
/** いま描いている細かさ（main.ts が入れる。設定の画面に出す） */
export const RENDER = { res: 1, dpr: 1, drop: 0, buf: '' };
export function diagText() {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.documentElement.append(p); const cs = getComputedStyle(p);
  const ins = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(v => parseFloat(v) || 0).join('/'); p.remove();
  const vv = visualViewport, ios = /OS (\d+)_(\d+)/.exec(navigator.userAgent);
  return `window ${innerWidth}×${innerHeight} / 画面 ${screen.width}×${screen.height} / 見えている範囲 ${vv ? `${Math.round(vv.width)}×${Math.round(vv.height)}+${Math.round(vv.offsetTop)}` : '-'} / html ${document.documentElement.clientWidth}×${document.documentElement.clientHeight} / 端の余白(上右下左) ${ins} / ${STANDALONE ? 'ホーム画面アプリ' : 'ブラウザ'} ${ios ? `iOS ${ios[1]}.${ios[2]}` : ''} / 使用 ${viewSize().join('×')} / 描画 ${RENDER.buf}`;
}
