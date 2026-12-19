/**
 * アイテムの移動（すべての画面で同じやり方）
 *   1. アイテムを押して選ぶ（光る）
 *   2. 移動先（別の欄・装備の枠）を押す → 数を選んで移動
 *      移動先をすばやく2回押すと、全部移動
 *   長押し・右クリック = 詳しい説明。選んだ物をもう一度押す・Esc = 選ぶのをやめる
 *   ドラッグ&ドロップでも動かせる（マウスはそのまま引っぱる。スマホは少し押さえてから引っぱる）。落とした先の扱いは押した時と同じ
 */
import { item, itemName, isAmmo, fitsSlot, slotOpen, RARITY, RARITY_COLOR, SLOT_JA, type Slot } from '../shared/defs';
import { icon } from './icons';
import { S, act, el, moveItem as move } from './state';
import { viewSize } from './viewport';
import { closeSheet, itemInfo, sheet } from './ui';
import { confirmEquip, slotFor } from './iteminfo';
import { sfx } from './audio';

export type Loc = 'cargo' | 'safe' | 'ammo' | 'storage' | 'box' | 'drop' | 'equip';
export const LOC_JA: Record<Loc, string> = { cargo: '戦利品・物資保管庫', safe: 'メモリーバンク', ammo: '貯蔵タンク', storage: '物資保管倉庫', box: '保管箱', drop: 'ドロップ品', equip: '装備' };
interface Sel { def: string; loc: Loc; slot?: Slot }
let sel: Sel | null = null, root: HTMLElement | null = null, rerender = () => {};
let lastTap = { key: '', t: 0 }, pendingTap = 0, infoHidden = '';
/** 移動先として受け付けない組み合わせ（null なら受け付ける） */
let canPut: (loc: Loc) => boolean = () => true;
let slotMenu: (slot: Slot) => void = () => {};
/** 装備の枠の「付け替え候補」一覧を出す処理（inv.ts から登録） */
export function setSlotMenu(f: (slot: Slot) => void) { slotMenu = f; }

/** 画面を描き直したあとに呼ぶ（選んでいる物の光・移動先の印・下のバー） */
export function setupPick(r: HTMLElement, redraw: () => void, accept: (loc: Loc) => boolean = () => true) { root = r; rerender = redraw; canPut = accept; }
export function clearPick() { sel = null; clearTimeout(pendingTap); paint(); }

function amount(def: string, loc: Loc, slot?: Slot) {
  const y = S.you; if (!y) return 0;
  if (loc === 'equip') return slot && S.prof.equip[slot] === def ? 1 : 0;
  const c = loc === 'cargo' ? y.cargo : loc === 'safe' ? y.safeHold : loc === 'ammo' ? y.ammo : loc === 'storage' ? S.prof.storage : loc === 'drop' ? S.drop?.items ?? {} : S.box?.items ?? {};
  return c[def] ?? 0;
}
function accepts(loc: Loc, slot?: Slot) {
  if (!sel) return false;
  if (loc === 'equip') return !!slot && !!item(sel.def)?.part && fitsSlot(sel.def, slot) && slotOpen(S.prof.equip, slot) && !(sel.loc === 'equip' && sel.slot === slot);
  if (loc === sel.loc) return false;
  if (loc === 'ammo' && !isAmmo(sel.def)) return false;
  return canPut(loc);
}

// ---- ドラッグ&ドロップ ----
let drag: { def: string; loc: Loc; slot?: Slot; ghost: HTMLElement; over: HTMLElement | null } | null = null;
let dragArmed = false, justDragged = 0;
// スマホ: 押さえて「つかんだ」後は、指を動かしても画面がスクロールしないようにする
document.addEventListener('touchmove', e => { if (dragArmed || drag) e.preventDefault(); }, { passive: false });
/** 指・マウスの下にある移動先（中身のあるマス or 欄・枠） */
function dropAt(x: number, y: number): { cell: HTMLElement | null; zone: HTMLElement | null } {
  const t = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!t || !root?.contains(t)) return { cell: null, zone: null };
  return { cell: t.closest<HTMLElement>('.cell.full'), zone: t.closest<HTMLElement>('[data-zone]') };
}
function startDrag(def: string, loc: Loc, slot: Slot | undefined, x: number, y: number) {
  sel = { def, loc, slot }; infoHidden = def; paint();   // 動かしている間は説明のカードを出さない
  const ghost = el('div', { class: 'dragghost' }, el('img', { src: icon(def, itemName(def)), alt: '' }));
  document.body.append(ghost); drag = { def, loc, slot, ghost, over: null }; moveDrag(x, y);
  sfx('ui_click'); if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* 振動できない */ }
}
function moveDrag(x: number, y: number) {
  if (!drag) return;
  const P = toApp(x, y), z = uz(); drag.ghost.style.left = P.x / z + 'px'; drag.ghost.style.top = P.y / z + 'px';
  const { cell, zone } = dropAt(x, y), over = cell?.dataset.loc === 'equip' ? cell : zone;
  if (over !== drag.over) { drag.over?.classList.remove('dragover'); over?.classList.add('dragover'); drag.over = over; }
}
function endDrag(x: number, y: number) {
  if (!drag) return;
  const d = drag; drag = null; d.ghost.remove(); d.over?.classList.remove('dragover'); justDragged = performance.now();
  // 離した直後の「クリック」は無視する（離した場所の外側の欄が「選ぶのをやめる」と受け取らないように）
  const eat = (e: Event) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
  const { cell, zone } = dropAt(x, y);
  infoHidden = '';
  if (cell && cell.dataset.loc === 'equip' && cell.dataset.slot) { onEquipped(cell.dataset.def!, cell.dataset.slot as Slot); return; }   // 付けている部品の上に落とした
  if (cell && cell.dataset.def === d.def && cell.dataset.loc === d.loc) { paint(); return; }   // 元の場所に戻した
  const loc = (cell?.dataset.loc as Loc | undefined) ?? (zone?.dataset.zone as Loc | undefined), slot = zone?.dataset.slot as Slot | undefined;
  if (!loc || (loc === d.loc && !slot)) { paint(); return; }   // 何もない所・同じ欄 → 選んだままにする
  if (accepts(loc, slot)) target(loc, slot);
  else { sfx('ui_error'); paint(); hint(loc === 'ammo' ? '貯蔵タンクには弾薬だけ入ります' : slot ? 'この枠には付けられません' : 'ここには移せません'); }
}
/** 付けている部品（枠 slot の def）を移動先に選んだ時: 付けられるなら、どう変わるかを見せて「入れ替え／置き換え」を選ぶ */
function onEquipped(def: string, slot: Slot) {
  if (!sel) return select(def, 'equip', slot);
  if (sel.loc === 'equip' && sel.slot === slot) return clearPick();
  if (accepts('equip', slot)) return target('equip', slot);
  // 付けられない枠 → 理由を見せ、押した部品を選び直すか聞く
  const s = sel, body = document.getElementById('sheetBody')!; body.textContent = ''; sfx('ui_error');
  body.append(el('div', { class: 'eqc' }, el('h3', {}, 'この枠には付けられません'),
    el('p', { class: 'note' }, `${itemName(s.def)} は、${itemName(def)} が付いている枠（${SLOT_JA[slot]}）には付けられません。`),
    el('div', { class: 'acts' }, el('button', { class: 'pri', onclick: () => { closeSheet(); select(def, 'equip', slot); } }, `${itemName(def)} を選ぶ`), el('button', { class: 'ghost', onclick: () => closeSheet() }, 'やめる'))));
  document.getElementById('sheet')!.classList.remove('hide');
}

/** 中身のあるマス */
export function pickCell(b: HTMLElement, def: string, loc: Loc, slot?: Slot) {
  b.dataset.def = def; b.dataset.loc = loc; if (slot) b.dataset.slot = slot;
  let timer = 0, held = false, sx = 0, sy = 0, down = false, touch = false, armT = 0, pid = -1;
  // 動かす・離すは画面全体で受ける（持ち物の画面は途中で描き直されることがあるので、マス自体には頼らない）
  const clr = () => { clearTimeout(timer); clearTimeout(armT); };
  // 指・マウスが動いた（PCはポインター、スマホはタッチで受ける）
  const moveAt = (x: number, y: number) => {
    if (!down) return;
    if (!drag && Math.hypot(x - sx, y - sy) > 7) {
      if (touch && !dragArmed) { clr(); end(); return; }   // つかむ前に動かした = スクロール
      clr(); startDrag(def, loc, slot, x, y);
    }
    if (drag) moveDrag(x, y);
  };
  const upAt = (x: number, y: number) => { clr(); const was = !!drag; end(); if (was) endDrag(x, y); };
  const abort = () => { clr(); end(); if (drag) { drag.ghost.remove(); drag.over?.classList.remove('dragover'); drag = null; infoHidden = ''; paint(); } };
  const move = (e: PointerEvent) => { if (e.pointerId !== pid || touch) return; moveAt(e.clientX, e.clientY); if (drag) e.preventDefault(); };
  const up = (e: PointerEvent) => { if (e.pointerId !== pid || touch) return; upAt(e.clientX, e.clientY); };
  const cancel = (e: PointerEvent) => { if (e.pointerId !== pid || touch) return; abort(); };
  const end = () => { down = false; dragArmed = false; b.classList.remove('armed'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); };
  // スマホ: タッチはマス自体で受ける。つかむと持ち物の画面が描き直されてマスが入れ替わり、
  // そのあとの指の動きは画面全体には届かなくなる（スクロールが始まってドラッグが切れていた）。
  // 指が触れたマスには、描き直されたあとも最後まで届くので、ここで止めて動かす
  const tp = (e: TouchEvent) => { const t = [...e.changedTouches].find(q => q.identifier === tid) ?? null; return t; };
  let tid = -1;
  b.addEventListener('touchstart', e => { if (e.touches.length === 1) tid = e.changedTouches[0].identifier; }, { passive: true });
  b.addEventListener('touchmove', e => {
    const t = tp(e); if (!t || !down || !touch) return;
    if (dragArmed || drag) e.preventDefault();   // つかんだ後は画面をスクロールさせない
    moveAt(t.clientX, t.clientY);
  }, { passive: false });
  b.addEventListener('touchend', e => { const t = tp(e); if (!t || !down || !touch) return; if (drag) e.preventDefault(); upAt(t.clientX, t.clientY); });
  b.addEventListener('touchcancel', e => { if (tp(e) && down && touch) abort(); });
  b.onpointerdown = e => {
    if (e.button > 0) return;
    held = false; down = true; sx = e.clientX; sy = e.clientY; pid = e.pointerId; touch = e.pointerType === 'touch';
    timer = window.setTimeout(() => { if (!drag) { held = true; dragArmed = false; b.classList.remove('armed'); details(def); } }, 480);
    if (touch) armT = window.setTimeout(() => { if (down) { dragArmed = true; b.classList.add('armed'); } }, 200);   // スマホは少し押さえるとつかめる
    else { addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); }
  };
  b.onpointerleave = () => { if (!drag) clearTimeout(timer); };
  b.oncontextmenu = e => { e.preventDefault(); clr(); held = true; details(def); };
  b.ondragstart = e => e.preventDefault();
  b.onclick = e => {
    e.stopPropagation(); if (held || performance.now() - justDragged < 250) return;
    if (!sel) return select(def, loc, slot);
    if (sel.def === def && sel.loc === loc && sel.slot === slot) return clearPick();
    if (loc === 'equip' && slot) return onEquipped(def, slot);   // 付けている部品を押した: 付け替え（入れ替え・置き換え）を選ぶ
    if (loc !== sel.loc && accepts(loc)) return target(loc, slot);
    select(def, loc, slot);   // 同じ欄の別の物 → そちらを選び直す
  };
}

/** 欄（マス目の入れ物）や空いている装備の枠 = 移動先 */
export function dropZone(z: HTMLElement, loc: Loc, slot?: Slot, empty?: () => void) {
  z.dataset.zone = loc; if (slot) z.dataset.slot = slot;
  z.addEventListener('click', e => {
    if (performance.now() - justDragged < 250) return;
    if ((e.target as HTMLElement).closest('.cell.full') && !slot) return;   // 中身のあるマスはそちらで処理
    if (!sel) { empty?.(); return; }
    e.stopPropagation();
    if (accepts(loc, slot)) target(loc, slot); else if (!(loc === sel.loc && !slot)) { sfx('ui_error'); hint(loc === 'ammo' ? '貯蔵タンクには弾薬だけ入ります' : slot ? 'この枠には付けられません' : 'ここには移せません'); }
  });
}
function select(def: string, loc: Loc, slot?: Slot) { sel = { def, loc, slot }; infoHidden = ''; paint(); }
function target(loc: Loc, slot?: Slot) {
  if (!sel) return;
  const s = sel, have = amount(s.def, s.loc, s.slot), key = loc + (slot ?? ''), now = performance.now();
  if (loc === 'equip' || s.loc === 'equip' || have <= 1) { clearTimeout(pendingTap); doMove(s, loc, 1, slot); return; }
  // すばやく2回 = 全部。1回だけなら少し待ってから数を選ぶ
  if (lastTap.key === key && now - lastTap.t < 320) { clearTimeout(pendingTap); lastTap = { key: '', t: 0 }; doMove(s, loc, have, slot); return; }
  lastTap = { key, t: now };
  clearTimeout(pendingTap);
  pendingTap = window.setTimeout(() => qty(s, loc, have), 300);
}
function doMove(s: Sel, to: Loc, n: number, slot?: Slot, ok = false, swap = false): void {
  if (to === 'equip' && slot && !ok) {   // 付ける前に、何がどう変わるかを見せて確認
    const s0 = s, cur = S.prof.equip[slot];
    // 付けている部品どうし: 外れる部品を元の枠へ戻す「入れ替え」か、保管庫へ送る「置き換え」かを選べる
    const canSwap = s.loc === 'equip' && !!s.slot && !!cur && fitsSlot(cur, s.slot);
    return confirmEquip(s.def, slot, () => doMove(s0, to, n, slot, true, canSwap), canSwap ? {
      main: '入れ替える', note: `入れ替え: ${itemName(cur!)} は元の枠（${SLOT_JA[s.slot!]}）へ移ります`,
      alt: { label: '置き換える（外した方は保管庫へ）', run: () => doMove(s0, to, n, slot, true, false) },
    } : s.loc === 'equip' && cur ? { note: `${itemName(cur)} は戦利品・物資保管庫へ移ります` } : undefined);
  }
  if (to === 'equip' && slot) {
    if (s.loc === 'equip' && s.slot) {   // 枠から枠へ
      const old = S.prof.equip[slot];
      act('unequip', { slot: s.slot }); act('equip', { def: s.def, slot });
      if (swap && old) act('equip', { def: old, slot: s.slot });   // 入れ替え: 外れた部品を元の枠へ
    }
    else { if (s.loc !== 'cargo') move(s.def, s.loc, 'cargo', 1); act('equip', { def: s.def, slot }); }            // 付けるのは保管庫を通す
  } else if (s.loc === 'equip' && s.slot) { act('unequip', { slot: s.slot }); if (to !== 'cargo') move(s.def, 'cargo', to, 1); }
  else move(s.def, s.loc, to, n);
  sfx('equip'); sel = null; closeSheet(); paint();
}
function qty(s: Sel, to: Loc, max: number) {
  const body = document.getElementById('sheetBody')!; body.textContent = '';
  let n = max;
  const out = el('b', { class: 'qn' }, String(n));
  const r = el('input', { type: 'range', min: 1, max, step: 1, value: n, 'aria-label': '数' }) as HTMLInputElement;
  const set = (v: number) => { n = Math.max(1, Math.min(max, Math.round(v))); out.textContent = String(n); r.value = String(n); r.style.setProperty('--p', `${((n - 1) / Math.max(1, max - 1)) * 100}%`); };
  r.oninput = () => set(Number(r.value));
  body.append(el('div', { class: 'qpop' },
    el('h3', {}, itemName(s.def)),
    el('p', { class: 'qmove' }, `${LOC_JA[s.loc]} → ${LOC_JA[to]}（${max}個あります）`),
    el('div', { class: 'qrow' }, el('button', { onclick: () => set(n - 1), 'aria-label': '1つ減らす' }, '−'), r, el('button', { onclick: () => set(n + 1), 'aria-label': '1つ増やす' }, '＋'), out),
    el('div', { class: 'qq' }, el('button', { onclick: () => set(1) }, '1個'), el('button', { onclick: () => set(Math.ceil(max / 2)) }, '半分'), el('button', { onclick: () => set(max) }, '全部')),
    el('div', { class: 'acts' }, el('button', { class: 'pri', onclick: () => doMove(s, to, n) }, `${n === max ? '全部' : ''}移動する`), el('button', { class: 'ghost', onclick: () => { closeSheet(); } }, 'やめる'))));
  r.addEventListener('input', () => { (body.querySelector('.acts .pri') as HTMLElement).textContent = `${n === max ? '全部' : n + '個'}移動する`; });
  set(max);
  document.getElementById('sheet')!.classList.remove('hide');
}
function details(def: string) { sfx('ui_open'); sheet(itemName(def), '', [], 1, def); }
function hint(t: string) { const h = root?.querySelector('#pickbar .ph'); if (h) { h.textContent = t; (h as HTMLElement).style.color = '#ff8a8a'; } }

/** 見た目に反映（選んでいる物・移動できる先・下のバー） */
export function paint() {
  if (!root) return;
  if (sel && amount(sel.def, sel.loc, sel.slot) <= 0) sel = null;          // もう無い（移した・落とした）
  root.classList.toggle('picking', !!sel);
  for (const c of root.querySelectorAll<HTMLElement>('.cell.full')) c.classList.toggle('sel', !!sel && c.dataset.def === sel.def && c.dataset.loc === sel.loc && (c.dataset.slot ?? '') === (sel.slot ?? ''));
  for (const z of root.querySelectorAll<HTMLElement>('[data-zone]')) {
    const loc = z.dataset.zone as Loc, slot = z.dataset.slot as Slot | undefined, ok = !!sel && accepts(loc, slot);
    z.classList.toggle('dropok', ok); z.classList.toggle('dropno', !!sel && !ok && !(loc === sel.loc && !slot));
  }
  // 同じ物を選んだままなら、下のバーと詳細カードは作り直さない（HPや燃料が変わるたびに描き直すと、カードがちかちかする）
  const k = sel ? `${sel.def}|${sel.loc}|${sel.slot ?? ''}|${amount(sel.def, sel.loc, sel.slot)}|${infoHidden ?? ''}` : '';
  const bar = root.querySelector<HTMLElement>('#pickbar');
  if (k && bar?.dataset.k === k && (infoHidden === sel!.def || root.querySelector('#pickinfo'))) return;
  const again = k && k === lastPickKey; lastPickKey = k;
  root.querySelector('#pickbar')?.remove(); root.querySelector('#pickinfo')?.remove();
  if (!sel) return;
  const s = sel, it = item(s.def), n = amount(s.def, s.loc, s.slot), r = it?.rarity;
  root.append(el('div', { id: 'pickbar' },
    el('img', { src: icon(s.def, itemName(s.def)), alt: '' }),
    el('b', {}, `${itemName(s.def)}${r !== undefined ? `［${RARITY[r]}］` : ''}${n > 1 ? ` ×${n}` : ''}`),
    el('span', { class: 'ph' }, s.loc === 'equip' ? '移す先（保管庫・ほかの枠）を押す' : '移す先を押す（2回押すと全部）'),
    s.loc === 'equip' && s.slot ? el('button', { onclick: () => { const sl = s.slot!; clearPick(); slotMenu(sl); } }, '付け替え') : null,
    s.loc === 'equip' && s.slot ? el('button', { onclick: () => { act('unequip', { slot: s.slot }); sfx('equip'); clearPick(); } }, '外す') : null,
    it?.part && s.loc === 'cargo' ? el('button', { onclick: () => { const sl = slotFor(s.def); if (!sl) { act('equip', { def: s.def }); clearPick(); return; } confirmEquip(s.def, sl, () => { act('equip', { def: s.def, slot: sl }); sfx('equip'); clearPick(); }); } }, '装備') : null,
    it?.use && ['cargo', 'safe', 'ammo'].includes(s.loc) ? el('button', { class: 'pri', onclick: () => { act('use', { def: s.def }); clearPick(); } }, '使う') : null,
    s.loc === 'cargo' ? el('button', { onclick: () => sheet(itemName(s.def), '宇宙に捨てる数（拾われることがあります）', [{ label: '捨てる', run: k => { act('drop', { def: s.def, n: k }); clearPick(); } }], n, s.def) }, '捨てる') : null,
    el('button', { onclick: clearPick, 'aria-label': '選ぶのをやめる' }, '✕')));
  // 選んだ物の説明を全部そのまま見せる（動かせるカード。移す操作はそのまま続けられる）
  if (infoHidden !== s.def) {
    const ivs = Object.values(it?.iv ?? {}) as number[], avg = ivs.length ? Math.round(ivs.reduce((a, b) => a + b, 0) / ivs.length) : null;
    const card = el('div', { id: 'pickinfo', style: `--rc:${r !== undefined ? RARITY_COLOR[r] : '#8fb4d8'}` },
      el('div', { class: 'pih' }, el('img', { src: icon(s.def, itemName(s.def)), alt: '' }),
        el('div', {}, el('b', {}, itemName(s.def)), el('span', { class: 'rbadge' }, r !== undefined ? RARITY[r] : it?.part ? '標準品' : it?.use ? '消耗品' : '素材')),
        avg !== null ? el('div', { class: 'piv' }, el('small', {}, '個体値'), el('b', {}, String(avg))) : null,
        el('button', { class: 'pix', onclick: () => { infoHidden = s.def; paint(); }, 'aria-label': '詳細を閉じる' }, '✕')),
      itemInfo(s.def));
    if (again) card.classList.add('noanim');   // 画面の描き直しで作り直した時は、出てくる動きをしない
    root.append(card); placeInfo(card); dragInfo(card);
  }
  root.querySelector<HTMLElement>('#pickbar')!.dataset.k = k;
  void rerender;
}
let lastPickKey = '';
/* ---------- 詳細カードは好きな場所へ動かせる（動かした場所をずっと使う） ---------- */
const POS_KEY = 'sf_pickinfo';
/** 画面（UI）を縮めている倍率（PC版の見た目の時。指の位置を画面の中の位置に直すのに使う） */
const uz = () => Number(document.body.style.zoom) || 1;
const rotated = () => document.documentElement.classList.contains('rot');
const toApp = (x: number, y: number) => (rotated() ? { x: y, y: viewSize()[0] - x } : { x, y });
function savedPos(): { x: number; y: number } | null { try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch { return null; } }
function placeInfo(c: HTMLElement) {
  const p = savedPos(); if (!p || !root) return;
  const W = root.clientWidth, H = root.clientHeight, w = c.offsetWidth, h = c.offsetHeight;
  c.style.right = 'auto'; c.style.left = `${Math.max(0, Math.min(W - w, p.x * W))}px`; c.style.top = `${Math.max(0, Math.min(H - Math.min(h, 60), p.y * H))}px`;
}
function dragInfo(c: HTMLElement) {
  const h = c.querySelector<HTMLElement>('.pih')!; h.title = 'ドラッグで好きな場所へ動かせます';
  h.onpointerdown = e => {
    if ((e.target as HTMLElement).closest('button') || !root) return;
    e.preventDefault(); e.stopPropagation();
    const s0 = toApp(e.clientX, e.clientY), l0 = c.offsetLeft, t0 = c.offsetTop, W = root.clientWidth, H = root.clientHeight;
    c.classList.add('dragging');
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return; const p = toApp(ev.clientX, ev.clientY);
      const z = uz(), x = Math.max(0, Math.min(W - c.offsetWidth, l0 + (p.x - s0.x) / z)), y = Math.max(0, Math.min(H - 40, t0 + (p.y - s0.y) / z));
      c.style.right = 'auto'; c.style.left = `${x}px`; c.style.top = `${y}px`;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true);
      c.classList.remove('dragging');
      try { localStorage.setItem(POS_KEY, JSON.stringify({ x: c.offsetLeft / W, y: c.offsetTop / H })); } catch { /* 保存できなくても動く */ }
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  };
}
addEventListener('keydown', e => { if (e.code === 'Escape' && sel) { e.stopPropagation(); clearPick(); } }, true);
// 関係のない所（欄の外・何もない所）を押したら、選ぶのをやめて説明のカードも閉じる（✕を押さなくてよい）
document.addEventListener('click', e => {
  if (!sel || !root) return;
  const t = e.target as HTMLElement;
  if (!root.contains(t) || t.closest('#pickinfo,#pickbar,[data-zone],.cell,#sheet,#reveal,button,input,select,a')) return;
  clearPick();
});
