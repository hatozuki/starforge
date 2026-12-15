// 持ち物欄（マイクラのインベントリ）と、拠点の倉庫（チェスト）
import { BOX_SLOTS, MAX_BOXES, RARITY, RARITY_COLOR, item, ITEMS, KIND_JA, KIND_OF, CHIP_SLOTS, PART_KG, SLOT_JA, CHEST_SLOTS, fitsSlot, fuelKg, isAmmo, itemName, kg, shipStats, slotsUsed, stackOf, weaponGroups, type Cargo, type Slot } from '../shared/defs';
import { icon } from './icons';
import { S, el } from './state';
import { closeSheet, sheet } from './ui';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const fmt = (x: number) => x.toFixed(1);
const act = (k: string, extra: object = {}) => S.send({ t: 'act', k, ...extra });
const st = (k: string, extra: object = {}) => S.send({ t: 'st', k, ...extra });
const move = (def: string, from: string, to: string, n: number) => act('move', { def, from, to, n });
export const invOpen = () => !$('#inv').classList.contains('hide');
export const chestOpen = () => !$('#chest').classList.contains('hide');

/* ---------- 部品: 重さバーつきの見出し ---------- */
function head(title: string, used: number, cap: number, slots?: [number, number]) {
  const over = used > cap + 1e-9;
  return el('div', { class: 'phd' }, el('span', {}, title),
    el('span', { class: 'kgbar' + (over ? ' over' : '') }, `${slots ? `${slots[0]}/${slots[1]}マス　` : ''}${fmt(used)}/${fmt(cap)}kg`,
      el('i', {}, el('b', { style: `width:${Math.min(100, (100 * used) / Math.max(cap, 0.01))}%` }))));
}
/* ---------- 部品: マス目（1マス = アイコン＋個数）。重ねられる数を超える分は次のマスへ ---------- */
type Tap = (def: string, total: number, e: Event) => void;
function grid(c: Cargo, slots: number, onTap: Tap, onHold?: Tap, cls = '') {
  const g = el('div', { class: 'grid ' + cls });
  const cells: [string, number][] = [];
  for (const [d, q] of Object.entries(c).sort(([a], [b]) => a.localeCompare(b))) { let left = q; const s = stackOf(d); while (left > 0) { cells.push([d, Math.min(s, left)]); left -= s; } }
  const n = Math.max(slots, cells.length);
  for (let i = 0; i < n; i++) {
    const cell = cells[i];
    if (!cell) { g.append(el('div', { class: 'cell' + (i >= slots ? ' over' : '') })); continue; }
    const [d, q] = cell;
    const rr = item(d)?.rarity;
    const b = el('button', { class: 'cell full', title: `${itemName(d)} ×${c[d]}${rr !== undefined ? `［${RARITY[rr]}］` : ''}`, 'aria-label': `${itemName(d)} ${c[d]}個`, style: rr !== undefined ? `border-color:${RARITY_COLOR[rr]};box-shadow:inset 0 -3px 0 ${RARITY_COLOR[rr]}` : undefined },
      el('img', { src: icon(d, itemName(d)), alt: '' }), q > 1 ? el('b', {}, String(q)) : null) as HTMLButtonElement;
    bindTap(b, e => onTap(d, c[d], e), onHold ? e => onHold(d, c[d], e) : undefined);
    g.append(b);
  }
  return g;
}
/** タップと長押し（スマホ）・右クリック（PC）を分ける */
function bindTap(b: HTMLElement, tap: (e: Event) => void, hold?: (e: Event) => void) {
  let timer = 0, held = false;
  b.onpointerdown = e => { held = false; if (hold) timer = window.setTimeout(() => { held = true; hold(e); }, 450); };
  const clear = () => clearTimeout(timer);
  b.onpointerup = clear; b.onpointerleave = clear; b.onpointercancel = clear;
  b.onclick = e => { if (held) return; tap(e); };
  b.oncontextmenu = e => { e.preventDefault(); clear(); if (hold) { held = true; hold(e); } };
}
/* ---------- 機体カスタマイズ図（ノートの図のとおり。機首が上） ----------
 * 座標は 160×100 の枠の中。枠のまとまりごとに、機体の付け根へ線を引く */
const GROUPS: { slots: Slot[]; x: number; y: number; to: [number, number] }[] = [
  { slots: ['defL', 'atkL'], x: 6, y: 30, to: [62.6, 42] },       // 左の翼の先端
  { slots: ['atkC', 'defC'], x: 100, y: 3, to: [80, 30] },        // 機首
  { slots: ['atkR', 'defR'], x: 124, y: 24, to: [97.4, 42] },     // 右の翼の先端
  { slots: ['cusR'], x: 130, y: 56, to: [97.4, 58] },             // 右の翼の胴
  { slots: ['cusL'], x: 22, y: 70, to: [62.6, 58] },              // 左の翼の胴
  { slots: ['engine', 'booster', 'defB'], x: 57.5, y: 79, to: [80, 70] },   // 中央の下
];
const CELL = 14;   // 枠1つの幅（160分率）
function slotCell(slot: Slot) {
  const cur = S.prof.equip[slot], kind = KIND_OF[slot];
  const rr = cur ? item(cur)?.rarity : undefined;
  const b = el('button', { class: 'cell eq k-' + kind + (cur ? ' full' : ''), title: `${SLOT_JA[slot]}${cur ? '：' + itemName(cur) + (rr !== undefined ? `［${RARITY[rr]}］` : '') : '（空き）'}`, 'aria-label': `${SLOT_JA[slot]} ${cur ? itemName(cur) : '空き'}`,
    style: rr !== undefined ? `border-color:${RARITY_COLOR[rr]};box-shadow:inset 0 -3px 0 ${RARITY_COLOR[rr]}` : undefined },
    cur ? el('img', { src: icon(cur, itemName(cur)), alt: '' }) : el('i', { class: 'ki' }, KIND_JA[kind].slice(0, 1)));
  b.onclick = () => pickPart(slot);
  return el('div', { class: 'slotw' }, b, kind === 'chip' ? null : el('small', {}, `${cur ? PART_KG.toFixed(1) : '0.0'}kg`));
}
function shipDiagram() {
  const P = S.prof, s = shipStats(P.equip), left = Math.max(0, s.equipCap - s.equipKg);
  const box = el('div', { class: 'diag' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 160 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'dlines');
  for (const g of GROUPS) {
    const w = g.slots.length * CELL + (g.slots.length - 1) * 1.5, fx = g.x + w / 2, fy = g.y + CELL * 0.55;
    const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    ln.setAttribute('d', `M${fx} ${fy} Q${(fx + g.to[0]) / 2} ${g.to[1]} ${g.to[0]} ${g.to[1]}`); svg.append(ln);
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', String(g.to[0])); dot.setAttribute('cy', String(g.to[1])); dot.setAttribute('r', '0.9'); svg.append(dot);
  }
  box.append(el('img', { class: 'dship', alt: '機体', src: `assets/ships/frame_${S.color}_256.png` }), svg);
  for (const g of GROUPS) box.append(el('div', { class: 'dgrp', style: `left:${g.x / 1.6}cqw;top:${g.y / 1.6}cqw` }, ...g.slots.map(slotCell)));
  const over = s.equipKg > s.equipCap + 1e-9;
  box.append(el('div', { class: 'dkg' + (over ? ' over' : '') }, el('b', {}, `${fmt(s.equipKg)}/${fmt(s.equipCap)}kg`),
    el('i', {}, el('b', { style: `width:${Math.min(100, (100 * s.equipKg) / s.equipCap)}%` })), el('small', {}, `残り${fmt(left)}kg`)));
  return box;
}
/** 機体プレビューと拡張チップ（持ち物欄とアウトフィッターで同じものを出す） */
export function shipPanel() {
  return [el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, '機体プレビュー'), el('span', { class: 'note' }, '枠をタップで付け替え')),
      el('div', { class: 'pbx shipbox' }, shipDiagram(), buildSummary())),
    el('section', { class: 'hp' }, el('div', { class: 'phd' }, el('span', {}, '拡張チップ'), el('span', { class: 'note' }, '持ち物欄を広げる（重量限界に数えない）')),
      el('div', { class: 'pbx chips3' }, ...CHIP_SLOTS.map(s => {
        const cur = S.prof.equip[s], w = slotCell(s);
        w.append(el('em', {}, cur ? item(cur)?.desc ?? '' : '空き'));
        return w;
      })))];
}
function buildSummary() {
  const s = shipStats(S.prof.equip), g = weaponGroups(S.prof.equip);
  const guard = s.guard.map((v, i) => (v ? ['前', '右', '後ろ', '左'][i] : '')).filter(Boolean).join('・');
  return el('div', { class: 'stats' },
    el('span', {}, `速度 ${Math.round(s.speed)}`), el('span', {}, `ブースト ${Math.round(s.boostSpeed)}`), el('span', {}, `旋回 ${s.turn.toFixed(1)}`),
    el('span', {}, `武器 ${g.length ? g.map(x => itemName(x.def) + (x.slots.length > 1 ? '×' + x.slots.length : '')).join('・') : 'なし'}`),
    el('span', {}, `バリア ${guard || 'なし'}${s.flare ? '　フレアあり' : ''}`));
}

/* =========================== 持ち物欄 =========================== */
export function openInv() { closeChest(); $('#inv').classList.remove('hide'); renderInv(); }
export function closeInv() { $('#inv').classList.add('hide'); closeSheet(); }
export function renderInv() {
  if (!invOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  const s = shipStats(P.equip);
  const body = $('#invBody'); body.textContent = '';

  // 左: 機体プレビュー（全員同じ機体。部品はどれも同じ重さで、何を付けるかで個性が出る）＋ 拡張チップ
  const left = el('div', { class: 'hcol c1' });
  left.append(...shipPanel());

  // 中央: 貯蔵タンク（上=弾薬 下=燃料）＋ メモリーバンク
  const mid = el('div', { class: 'hcol c2' });
  const tankUsed = kg(y.ammo) + fuelKg(y.fuel);
  const fuelBar = el('div', { class: 'fuel' }, el('i', { style: `width:${y.fuel}%` }), el('span', {}, `燃料 ${Math.round(y.fuel)}%（${fmt(fuelKg(y.fuel))}kg）`));
  const tank = el('section', { class: 'hp' }, head('貯蔵タンク', tankUsed, s.tankCap), el('div', { class: 'pbx tank' },
    el('div', { class: 'sub' }, '弾薬'),
    grid(y.ammo, s.tankSlots, (d, n) => sheet(itemName(d), `貯蔵タンクの弾薬（撃墜されると半分落とす）　${n}発`, [
      { label: '保管庫へ', run: k => move(d, 'ammo', 'cargo', k) },
      ...(y.fac === 'storage' ? [{ label: '倉庫へ', run: (k: number) => move(d, 'ammo', 'storage', k) }] : [])], n, d), undefined, 'tank2'),
    el('div', { class: 'sub' }, '燃料'), fuelBar,
    el('small', { class: 'note' }, `拠点のドックで ${S.prof.fuelLoad}% まで自動で補給（量はアウトフィッターで変更）。ハザードとダンジョンで減り、切れると速度が半分`)));
  const bank = el('section', { class: 'hp grow' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]), el('div', { class: 'pbx' },
    grid(y.safeHold, s.bankSlots, (d, n) => sheet(itemName(d), '撃墜されても失わない区画', [
      { label: '保管庫へ', run: k => move(d, 'safe', 'cargo', k) },
      ...(y.fac === 'storage' ? [{ label: '倉庫へ', run: (k: number) => move(d, 'safe', 'storage', k) }] : [])], n, d))));
  mid.append(tank, bank);

  // 右: 戦利品・物資保管庫
  const right = el('div', { class: 'hcol c3' });
  const hold = el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]), el('div', { class: 'pbx' },
    grid(y.cargo, s.cargoSlots, (d, n) => cargoSheet(d, n)),
    el('p', { class: 'note' }, '撃墜されると、ここの中身は全部その場に落ちます。大事な物はメモリーバンクへ。'),
    S.layout.kind === 'space' && !y.safe ? el('button', { class: 'boxbtn', onclick: () => act('placeBox'), disabled: (P.boxes?.length ?? 0) >= MAX_BOXES ? true : undefined },
      `ここに保管箱を置く（${P.boxes?.length ?? 0}/${MAX_BOXES}）`) : el('p', { class: 'note' }, `保管箱（${BOX_SLOTS}マス）はハザードエリアで、ここから置けます。置いた場所は自分のマップにだけ出ます。`)));
  right.append(hold);
  body.append(left, mid, right);
}
function cargoSheet(d: string, n: number) {
  const it = item(d)!, docked = S.you?.fac === 'storage';
  const acts: { label: string; run: (k: number) => void; cls?: string }[] = [];
  if (it.part) acts.push({ label: '装備する', run: () => act('equip', { def: d }), cls: 'pri' });
  if (isAmmo(d)) acts.push({ label: '貯蔵タンクへ', run: k => move(d, 'cargo', 'ammo', k), cls: 'pri' });
  acts.push({ label: 'メモリーバンクへ', run: k => move(d, 'cargo', 'safe', k) });
  if (docked) acts.push({ label: '倉庫へ', run: k => move(d, 'cargo', 'storage', k) });
  acts.push({ label: '宇宙に捨てる', run: k => act('drop', { def: d, n: k }) });
  sheet(it.name, '', acts, n, d);
}
function pickPart(slot: Slot) {
  const y = S.you, cur = S.prof.equip[slot]; if (!y) return;
  const cands = Object.keys(y.cargo).filter(d => y.cargo[d] > 0 && fitsSlot(d, slot) && d !== cur);
  const acts = cands.map(d => ({ label: `${itemName(d)}${item(d)?.rarity !== undefined ? `［${RARITY[item(d)!.rarity!]}］` : ''}${cur ? 'に付け替え' : 'を付ける'}`, run: () => act('equip', { def: d, slot }), cls: 'pri' }));
  if (cur) acts.push({ label: '外して保管庫へ', run: () => act('unequip', { slot }), cls: '' });
  const kind = KIND_OF[slot], hint = slot === 'defB' ? 'バリアかフレア' : kind === 'def' ? 'バリア（フレアは後部だけ）' : `${KIND_JA[kind]}の部品`;
  sheet(SLOT_JA[slot], cur ? `いま付けている: ${itemName(cur)}${cands.length ? '　（下のボタンで付け替え。付け替え候補の詳細は保管庫でタップ）' : ''}` :
    (cands.length ? `${hint}を選んでください（どれも${PART_KG.toFixed(1)}kg）` : `戦利品・物資保管庫に付けられる${hint}がありません（倉庫から保管庫へ移すと付けられます）`), acts, 1, cur);
}

/* =========================== 物資保管倉庫・ハザードの保管箱（チェスト） =========================== */
/** どちらを開いているか: 'storage' = 拠点の物資保管倉庫(10マス)、'box' = ハザードに置いた自分の保管箱(15マス) */
let chestMode: 'storage' | 'box' = 'storage';
export function openChest(mode: 'storage' | 'box' = 'storage') { chestMode = mode; closeInv(); $('#chest').classList.remove('hide'); renderChest(); }
export function closeChest() { $('#chest').classList.add('hide'); closeSheet(); }
export const chestIsBox = () => chestOpen() && chestMode === 'box';
export function renderChest() {
  if (!chestOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  const isBox = chestMode === 'box';
  if (isBox && !S.box) return closeChest();
  const others = isBox && !S.box!.mine;          // ほかの人のチェスト（偽装が解けた保管箱）は持っていくだけ
  const s = shipStats(P.equip), store = isBox ? S.box!.items : P.storage, loc = isBox ? 'box' : 'storage', cap = isBox ? BOX_SLOTS : CHEST_SLOTS;
  const name = others ? 'チェスト' : isBox ? '保管箱' : '物資保管倉庫';
  $('#chestTitle').textContent = others ? 'チェスト（ほかのプレイヤーの保管箱）' : isBox ? `ハザードの保管箱 #${S.box!.id}` : '物資保管倉庫';
  const body = $('#chestBody'); body.textContent = '';
  // タップ = そのアイテムを全部向こう側へ（マイクラのシフトクリック）。長押し・右クリック = 数や行き先を選ぶ
  const toShip = (d: string) => isAmmo(d) ? 'ammo' : 'cargo';
  const over = slotsUsed(store) > cap;
  const chest = el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, others ? 'チェスト（タップで持っていく）' : isBox ? '保管箱（偽装中はほかの人には残骸に見える）' : '物資保管倉庫（少量だけ安全に保管）'),
      el('span', { class: 'kgbar' + (over ? ' over' : '') }, `${slotsUsed(store)}/${cap}マス`)),
    el('div', { class: 'pbx' }, grid(store, cap, (d, n) => move(d, loc, toShip(d), n), (d, n) => {
      const it = item(d)!, acts: { label: string; run: (k: number) => void; cls?: string }[] = [
        { label: '保管庫へ', run: k => move(d, loc, 'cargo', k), cls: 'pri' }, { label: 'メモリーバンクへ', run: k => move(d, loc, 'safe', k) }];
      if (isAmmo(d)) acts.unshift({ label: '貯蔵タンクへ', run: k => move(d, loc, 'ammo', k), cls: 'pri' });
      sheet(it.name, `${name}に${n}個`, acts, n, d);
    }, 'big'),
    others ? el('p', { class: 'note' }, '偽装が解けた保管箱です。中身を持っていけます（空になると消えます）。') : isBox ? el('p', { class: 'note' }, 'ほかのプレイヤーに撃たれると偽装が解けてチェストになり、5分後にだれでも開けられるようになります。サーバーから離れても残ります。') : el('p', { class: 'note' }, `たくさんの物は、ハザードエリアに置く保管箱（${BOX_SLOTS}マス・最大${MAX_BOXES}個）へ。持ち物欄から置けます。`)));
  const put = (d: string, from: string, n: number) => { if (!others) move(d, from, loc, n); };
  const tank = el('section', { class: 'hp' }, head('貯蔵タンク', kg(y.ammo) + fuelKg(P.fuelLoad), s.tankCap),
    el('div', { class: 'pbx' }, grid(y.ammo, s.tankSlots, (d, n) => put(d, 'ammo', n), (d, n) => sheet(itemName(d), '', [{ label: `${name}へ`, run: k => move(d, 'ammo', loc, k) }], n, d), 'tank2')));
  const bank = el('section', { class: 'hp' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]),
    el('div', { class: 'pbx' }, grid(y.safeHold, s.bankSlots, (d, n) => put(d, 'safe', n), (d, n) => sheet(itemName(d), '', [{ label: `${name}へ`, run: k => move(d, 'safe', loc, k) }, { label: '保管庫へ', run: k => move(d, 'safe', 'cargo', k) }], n, d))));
  const hold = el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]),
    el('div', { class: 'pbx' }, grid(y.cargo, s.cargoSlots, (d, n) => put(d, 'cargo', n), (d, n) => sheet(itemName(d), '', [
      { label: `${name}へ`, run: k => move(d, 'cargo', loc, k), cls: 'pri' }, { label: 'メモリーバンクへ', run: k => move(d, 'cargo', 'safe', k) },
      ...(item(d)?.part ? [{ label: '装備する', run: () => act('equip', { def: d }) }] : [])], n, d))));
  const btns = others ? [] : isBox
    ? [el('button', { class: 'pri', onclick: () => { for (const [d, q] of Object.entries(y.cargo)) move(d, 'cargo', 'box', q); } }, '保管庫の中身を全部しまう'),
       el('button', { onclick: () => act('packBox', { id: S.box!.id }), disabled: slotsUsed(store) > 0 ? true : undefined }, '保管箱を片付ける（空のとき）')]
    : [el('button', { class: 'pri', onclick: () => st('depositAll') }, '保管庫の中身を全部しまう'), el('button', { onclick: () => st('restock') }, '弾薬を補充')];
  body.append(el('div', { class: 'cside' }, chest), el('div', { class: 'cside' }, el('div', { class: 'crow' }, tank, bank), hold, el('div', { class: 'cbtns' }, ...btns)));
}
