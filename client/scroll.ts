import { evZoom } from './viewport';
/**
 * スマホのスクロール（ファブリケーター・ショップ・設定など）
 * 縦持ちで画面を90度回している時でも、指の動き（画面の向きに合わせて変換）どおりに滑らかに動かす。
 * 指を離した後も少し滑る（慣性）。スクロールした時は、指を離してもボタンを押したことにしない
 */
type ToApp = (x: number, y: number) => { x: number; y: number };
const AREA = '.ovl,#menu,.setp,#sheet,.modal,#reveal';
const SKIP = 'input,textarea,select,#mapCanvas,#touch,#tact,.stick,#layEd,.pih,[data-noscroll]';

function canScroll(e: HTMLElement, axis: 'x' | 'y') {
  const cs = getComputedStyle(e), o = axis === 'y' ? cs.overflowY : cs.overflowX;
  if (o !== 'auto' && o !== 'scroll') return false;
  return axis === 'y' ? e.scrollHeight > e.clientHeight + 1 : e.scrollWidth > e.clientWidth + 1;
}
function scrollerFor(t: HTMLElement, axis: 'x' | 'y') {
  for (let e: HTMLElement | null = t; e && e !== document.body; e = e.parentElement) if (canScroll(e, axis)) return e;
  return null;
}

export function setupTouchScroll(toApp: ToApp) {
  let s: { id: number; x: number; y: number; t: HTMLElement; axis: '' | 'x' | 'y'; el: HTMLElement | null; v: number; last: number; moved: boolean } | null = null;
  let anim = 0, block = false;
  const stop = () => { cancelAnimationFrame(anim); anim = 0; };
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const t = e.target as HTMLElement;
    if (!t.closest(AREA) || t.closest(SKIP)) return;
    stop(); block = false;
    const p = toApp(e.clientX, e.clientY);
    s = { id: e.pointerId, x: p.x, y: p.y, t, axis: '', el: null, v: 0, last: performance.now(), moved: false };
  }, { capture: true, passive: true });
  addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    if (s.t.closest('.armed') || document.querySelector('.dragghost')) { s = null; return; }   // 持ち物をつかんでいる間はスクロールしない
    const p = toApp(e.clientX, e.clientY), dx = p.x - s.x, dy = p.y - s.y;
    if (!s.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      s.el = scrollerFor(s.t, s.axis) ?? scrollerFor(s.t, s.axis === 'x' ? 'y' : 'x');
      if (s.el && !canScroll(s.el, s.axis)) s.axis = s.axis === 'x' ? 'y' : 'x';
      s.moved = true;
      s.t.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId, bubbles: true }));   // 長押しの判定を止める
    }
    if (!s.el) return;
    const d = (s.axis === 'y' ? dy : dx) / evZoom(), now = performance.now(), dt = Math.max(1, now - s.last);
    if (s.axis === 'y') s.el.scrollTop -= d; else s.el.scrollLeft -= d;
    s.v = s.v * 0.4 + (-d / dt) * 0.6; s.last = now; s.x = p.x; s.y = p.y;
  }, { capture: true, passive: true });
  const end = (e: PointerEvent) => {
    if (!s || e.pointerId !== s.id) return;
    const { el, axis, moved } = s; let v = performance.now() - s.last > 80 ? 0 : s.v; s = null;
    if (moved) block = true, setTimeout(() => { block = false; }, 350);
    if (!el || !axis || Math.abs(v) < 0.05) return;
    let prev = performance.now();
    const step = () => {   // 慣性: 少しずつ遅くなる
      const now = performance.now(), dt = now - prev; prev = now;
      if (axis === 'y') el.scrollTop += v * dt; else el.scrollLeft += v * dt;
      v *= Math.pow(0.94, dt / 16);
      if (Math.abs(v) > 0.02) anim = requestAnimationFrame(step); else anim = 0;
    };
    anim = requestAnimationFrame(step);
  };
  addEventListener('pointerup', end, true); addEventListener('pointercancel', e => { if (e.isTrusted) end(e); }, true);
  // スクロールした直後の「押した」は無視する
  addEventListener('click', e => { if (block) { block = false; e.preventDefault(); e.stopPropagation(); } }, true);
}
