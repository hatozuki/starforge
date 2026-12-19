/**
 * タッチ操作のボタン配置（CoD・原神のような「配置の編集」）
 * ボタンをドラッグで動かし、タップで選んで大きさを変える。保存すると端末に残る
 */
import { $, el } from './state';
import { appSize, viewSize } from './viewport';
import { CTL_JA, DEFAULT_LAYOUT, comboOn, saveSettings, settings, type Ctl, type Place } from './settings';
import { sfx } from './audio';

const ELS: Record<Ctl, string> = { stick: '#stickL', atk0: '#atk0', atk1: '#atk1', atk2: '#atk2', cmb0: '#cmb0', cmb1: '#cmb1', boost: '#boostBtn', act: '#hudB', use: '#useBar' };
let rotatedFn = () => false;
export function setupLayout(isRotated: () => boolean) { rotatedFn = isRotated; addEventListener('resize', () => applyLayout()); }
const appW = () => appSize()[0], appH = () => appSize()[1];
/** スマホの小さい画面では全体を少し小さくする */
const base = () => (document.body.classList.contains('phone') ? 0.86 : 1);

/**
 * 「PC版の画面で表示」の時は画面全体を縮めている（body の zoom）。操作ボタン（#tact・スティック）はその縮小を打ち消して
 * 実際の大きさのままだが、メニューのボタン（#hudB）・アイテムの棚（#useBar）は縮んだまま。
 * その分だけ位置を割り戻さないと、画面の左上の一部にしか置けず、指より遅く動いてしまう
 */
const shrink = (e: HTMLElement) => (e.closest('#tact,#stickL,#touch') ? 1 : Number(document.body.style.zoom) || 1);
/** ボタンを設定どおりの位置・大きさに置く（スティックは「休んでいる位置」） */
export function applyLayout(L: Record<Ctl, Place> = settings.touch.layout) {
  document.body.style.setProperty('--ctlop', String(settings.touch.opacity));
  if (!document.body.classList.contains('touch')) return;
  for (const k of Object.keys(ELS) as Ctl[]) {
    const e = $(ELS[k]); if (!e) continue; const p = L[k];
    if (k === 'stick' && e.classList.contains('active')) continue;     // 指で動かしている最中は触らない
    const z = shrink(e); e.style.left = `${p.x * appW() / z}px`; e.style.top = `${p.y * appH() / z}px`;
    e.style.setProperty('--s', String(p.s * base()));
  }
}
export const stickRest = () => { const p = settings.touch.layout.stick; return { x: p.x * appW(), y: p.y * appH(), s: p.s * base() }; };

let editing: { L: Record<Ctl, Place>; sel: Ctl | null; done: () => void; added: boolean; shown: HTMLElement[] } | null = null;
export const layoutEditing = () => !!editing;

export function openLayoutEditor(done: () => void) {
  const added = !document.body.classList.contains('touch');
  document.body.classList.add('touch', 'layedit');
  const shown: HTMLElement[] = [];
  for (const k of Object.keys(ELS) as Ctl[]) {    // 隠れているボタンも、編集中は全部見せる（使っていない統合ボタンは出さない）
    const e = $(ELS[k]); if (k.startsWith('cmb') && !comboOn(settings.touch.combos[Number(k.slice(3))])) continue; if (e.classList.contains('hide')) { e.classList.remove('hide'); shown.push(e); }
    e.dataset.ctl = k; e.dataset.label = CTL_JA[k];
  }
  for (const id of ['#tact', '#actBtn']) { const e = $(id); if (e.classList.contains('hide')) { e.classList.remove('hide'); shown.push(e); } }
  if (!$('#actBtn').textContent?.trim()) $('#actBtn').textContent = '調べる';
  if ($('#lootBtn').classList.contains('hide')) { $('#lootBtn').classList.remove('hide'); shown.push($('#lootBtn')); }
  // 使うアイテムを持っていない時も、置き場所が分かるように見本を出す
  const ub = $('#useBar'); if (!ub.children.length) { for (const t of ['修理', '燃料', 'シールド', 'エネルギー']) ub.append(el('button', { class: 'lesample' }, el('span', {}, t))); }
  editing = { L: JSON.parse(JSON.stringify(settings.touch.layout)), sel: null, done, added, shown };
  const ov = el('div', { id: 'layEd' },
    el('div', { class: 'lebar' },
      el('b', {}, 'ボタン配置の編集'), el('span', { class: 'lehint' }, 'ドラッグで移動・タップで選んで大きさを変える'),
      el('button', { onclick: () => { editing!.L = JSON.parse(JSON.stringify(DEFAULT_LAYOUT)); editing!.sel = null; sfx('ui_click'); refresh(); } }, '初期配置'),
      el('button', { onclick: () => close(false) }, 'やめる'),
      el('button', { class: 'pri', onclick: () => close(true) }, '保存')),
    el('div', { class: 'lepanel hide', id: 'lePanel' }));
  document.body.append(ov);
  document.addEventListener('pointerdown', down, true);
  sfx('ui_open'); refresh();
}
function close(save: boolean) {
  if (!editing) return;
  const ed = editing; editing = null;
  if (save) { settings.touch.layout = ed.L; saveSettings(); sfx('ui_ok'); } else sfx('ui_close');
  document.removeEventListener('pointerdown', down, true);
  document.getElementById('layEd')?.remove();
  for (const e of ed.shown) e.classList.add('hide');
  document.querySelectorAll('#useBar .lesample').forEach(b => b.remove());
  for (const k of Object.keys(ELS) as Ctl[]) $(ELS[k]).classList.remove('lesel');
  document.body.classList.remove('layedit'); if (ed.added) document.body.classList.remove('touch');
  applyLayout(); ed.done();
}
function refresh() {
  if (!editing) return;
  applyLayout(editing.L);
  for (const k of Object.keys(ELS) as Ctl[]) $(ELS[k]).classList.toggle('lesel', editing.sel === k);
  const pn = $('#lePanel'), k = editing.sel; pn.classList.toggle('hide', !k); pn.textContent = '';
  if (!k) return;
  const p = editing.L[k];
  const r = el('input', { type: 'range', min: 50, max: 170, step: 5, value: Math.round(p.s * 100), 'aria-label': '大きさ' }) as HTMLInputElement, v = el('span', { class: 'rv' }, `${Math.round(p.s * 100)}%`);
  r.oninput = () => { p.s = Number(r.value) / 100; v.textContent = `${r.value}%`; applyLayout(editing!.L); };
  pn.append(el('b', {}, CTL_JA[k]), el('span', {}, '大きさ'), r, v,
    el('button', { onclick: () => { editing!.L[k] = { ...DEFAULT_LAYOUT[k] }; refresh(); } }, 'このボタンを戻す'));
}
function down(e: PointerEvent) {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-ctl]');
  if (!editing || !t || (e.target as HTMLElement).closest('#layEd')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const k = t.dataset.ctl as Ctl, p = editing.L[k], W = appW(), H = appH();
  const to = (ev: PointerEvent) => rotatedFn() ? { x: ev.clientY, y: viewSize()[0] - ev.clientX } : { x: ev.clientX, y: ev.clientY };
  const s0 = to(e), px = p.x, py = p.y; let moved = false;
  // 画面からはみ出さない範囲（ボタンの見た目の半分の大きさ）。端末によって getBoundingClientRect が縮小の分を正しく返さないことがあるので、大きさから計算する
  const sc = p.s * base() * shrink(t), hw = Math.min(0.45, t.offsetWidth * sc / 2 / W), hh = Math.min(0.45, t.offsetHeight * sc / 2 / H);
  editing.sel = k; refresh(); sfx('ui_click');
  const mv = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return; const c = to(ev);
    if (Math.hypot(c.x - s0.x, c.y - s0.y) > 4) moved = true;
    p.x = Math.min(1 - hw, Math.max(hw, px + (c.x - s0.x) / W)); p.y = Math.min(1 - hh, Math.max(hh, py + (c.y - s0.y) / H));
    applyLayout(editing!.L);
  };
  const up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (moved) sfx('ui_click', { rate: 0.8 }); };
  addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
