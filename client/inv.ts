// 持ち物欄（マイクラのインベントリ）と、拠点の倉庫（チェスト）
import { confirmEquip } from './iteminfo';
import { RARITY_LV, safeFor } from '../shared/progress';
import { skinUrl } from './skins';
import { isExpander, BOX_SLOTS, MAX_BOXES, RARITY, RARITY_COLOR, item, KIND_JA, KIND_OF, CHIP_SLOTS, PART_KG, SLOT_JA, CHEST_SLOTS, fitsSlot, fuelKg, itemName, kg, shipStats, slotsUsed, stackOf, weaponGroups, type Cargo, type Slot } from '../shared/defs';
import { icon } from './icons';
import { S, act, el, moveItem as move, stn as st } from './state';
import { closeSheet, sheet } from './ui';
import { clearPick, dropZone, paint, pickCell, setSlotMenu, setupPick, type Loc } from './pick';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const fmt = (x: number) => x.toFixed(1);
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
function grid(c: Cargo, slots: number, loc: Loc, cls = '') {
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
    pickCell(b, d, loc);
    g.append(b);
  }
  return g;
}
/** マス目の入れ物（移動先になる） */
const zone = (loc: Loc, ...kids: (Node | null)[]) => { const z = el('div', { class: 'pbx' }, ...kids); dropZone(z, loc); return z; };
/* ---------- 機体カスタマイズ図（ノートの図のとおり。機首が上） ----------
 * 座標は 160×100 の枠の中。枠のまとまりごとに、機体の付け根へ線を引く */
const GROUPS: { slots: Slot[]; x: number; y: number; to: [number, number] }[] = [
  { slots: ['defL', 'atkL'], x: 6, y: 30, to: [62.6, 42] },       // 左の翼の先端
  { slots: ['atkC', 'defC'], x: 100, y: 3, to: [80, 30] },        // 機首
  { slots: ['atkR', 'defR'], x: 124, y: 24, to: [97.4, 42] },     // 右の翼の先端
  { slots: ['cusR'], x: 130, y: 53, to: [97.4, 58] },             // 右の翼の胴
  { slots: ['cusL'], x: 16, y: 53, to: [62.6, 58] },              // 左の翼の胴
  { slots: ['engine', 'booster', 'defB'], x: 57.5, y: 79, to: [80, 70] },   // 中央の下
];
const CELL = 14;   // 枠1つの幅（160分率）
/** 機体プレビューの枠のまとまり。カスタム増設ユニットを付けた枠の下には、増えた2つの枠を出す */
function shipGroups() {
  const eq = S.prof.equip, out = [...GROUPS];
  if (isExpander(eq.cusL)) out.push({ slots: ['cusL1', 'cusL2'], x: 9, y: 74, to: [23, 60] });
  if (isExpander(eq.cusR)) out.push({ slots: ['cusR1', 'cusR2'], x: 123, y: 74, to: [137, 60] });
  return out;
}
function slotCell(slot: Slot) {
  const cur = S.prof.equip[slot], kind = KIND_OF[slot];
  const rr = cur ? item(cur)?.rarity : undefined;
  const b = el('button', { class: 'cell eq k-' + kind + (cur ? ' full' : ''), title: `${SLOT_JA[slot]}${cur ? '：' + itemName(cur) + (rr !== undefined ? `［${RARITY[rr]}］` : '') : '（空き）'}`, 'aria-label': `${SLOT_JA[slot]} ${cur ? itemName(cur) : '空き'}`,
    style: rr !== undefined ? `border-color:${RARITY_COLOR[rr]};box-shadow:inset 0 -3px 0 ${RARITY_COLOR[rr]}` : undefined },
    cur ? el('img', { src: icon(cur, itemName(cur)), alt: '' }) : el('i', { class: 'ki' }, KIND_JA[kind].slice(0, 1)));
  if (cur && !safeFor(rr, S.prof.lv ?? 1)) { b.classList.add('unsafe'); b.append(el('span', { class: 'unsafe-m', title: `安全レベル${RARITY_LV[rr!]}未満: 撃墜されると30%の確率で落とします` }, '!')); }
  if (cur) pickCell(b, cur, 'equip', slot);
  dropZone(b, 'equip', slot, () => pickPart(slot));   // 何も選んでいないときに空の枠を押す → 付けられる部品の一覧
  return el('div', { class: 'slotw' }, b, kind === 'chip' ? null : el('small', {}, `${cur ? PART_KG.toFixed(1) : '0.0'}kg`));
}
function shipDiagram() {
  const P = S.prof, s = shipStats(P.equip, P.lv), left = Math.max(0, s.equipCap - s.equipKg);
  const box = el('div', { class: 'diag' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'dlines');
  const groups = shipGroups();
  const shipImg = el('img', { class: 'dship', alt: '機体', src: `assets/ships/frame_${S.color}_256.png` }) as HTMLImageElement;
  if ((S.prof.skin ?? -1) >= 0) void skinUrl(S.prof.skin, 256).then(u => { shipImg.src = u; });   // 選んでいるスキン
  box.append(shipImg, svg);
  for (const g of groups) { const d = el('div', { class: 'dgrp' }, ...g.slots.map(slotCell)); (d as any)._g = g; box.append(d); }
  const over = s.equipKg > s.equipCap + 1e-9;
  box.append(el('div', { class: 'dkg' + (over ? ' over' : '') }, el('b', {}, `${fmt(s.equipKg)}/${fmt(s.equipCap)}kg`),
    el('i', {}, el('b', { style: `width:${Math.min(100, (100 * s.equipKg) / s.equipCap)}%` })), el('small', {}, `残り${fmt(left)}kg`)));
  return box;
}
/**
 * 機体の図を置き直す（入れ物の大きさに合わせて）。図の設計は 横160×縦100。
 * 機体の絵は縦に収まる大きさ（k）のまま真ん中に置き、横に余裕があれば枠のまとまりを左右に広げて、入れ物いっぱいを使う
 */
function layoutDiagram(d: HTMLElement, W: number, H: number) {
  const k = Math.min(W / 160, H / 100), sx = Math.min(1.7, Math.max(1, W / 160 / k)), cx = W / 2, oy = (H - 100 * k) / 2;
  const sy = Math.min(1.45, Math.max(1, H / (100 * k) * 0.94));
  const X = (u: number) => cx + (u - 80) * k, GX = (u: number) => cx + (u - 80) * k * sx, Y = (u: number) => oy + u * k, GY = (u: number) => H / 2 + (u - 50) * k * sy;
  d.style.width = `${W}px`; d.style.height = `${H}px`; d.style.setProperty('--k', `${k}px`);
  d.classList.toggle('tiny', k < 3.3);   // 小さい時は「1.0kg」を出さない
  const img = d.querySelector<HTMLElement>('.dship')!;
  Object.assign(img.style, { left: `${X(44)}px`, top: `${Y(16)}px`, width: `${72 * k}px` });
  const svg = d.querySelector('svg')!; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.textContent = '';
  for (const g of d.querySelectorAll<HTMLElement>('.dgrp')) {
    const G = (g as any)._g as { slots: Slot[]; x: number; y: number; to: [number, number] }, n = G.slots.length;
    const w = n * CELL + (n - 1) * 1.5, gcx = GX(G.x + w / 2), left = gcx - (w * k) / 2, top = GY(G.y + CELL / 2) - (CELL * k) / 2;
    Object.assign(g.style, { left: `${left}px`, top: `${top}px` });
    const fx = gcx, fy = top + CELL * k * 0.55, tx = X(G.to[0]), ty = Y(G.to[1]);
    const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ln.setAttribute('d', `M${fx} ${fy} Q${(fx + tx) / 2} ${ty} ${tx} ${ty}`); svg.append(ln);
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('cx', String(tx)); dot.setAttribute('cy', String(ty)); dot.setAttribute('r', String(Math.max(2, k * 0.9))); svg.append(dot);
  }
}
/** 機体の図を、入れ物の幅と高さいっぱいに収める（はみ出して上下が切れないように・横の余白も使う） */
const fitObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => { for (const e of es) fitNow(e.target as HTMLElement); }) : null;
function fitNow(box: HTMLElement) {
  const d = box.querySelector<HTMLElement>('.diag'), st = box.querySelector<HTMLElement>('.stats'); if (!d) return;
  const cs = getComputedStyle(box), padV = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), padH = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const h = box.clientHeight - padV - (st?.offsetHeight ?? 0) - 6, w = box.clientWidth - padH;
  if (h <= 40 || w <= 40) return;
  layoutDiagram(d, Math.floor(w), Math.floor(Math.min(h, w / 1.1)));
}
function fitDiagram(box: HTMLElement) { fitObs?.observe(box); requestAnimationFrame(() => fitNow(box)); return box; }
/** 機体プレビューと拡張チップ（持ち物欄とアウトフィッターで同じものを出す） */
export function shipPanel() {
  return [el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, '機体プレビュー'), el('span', { class: 'note' }, '部品を選んで枠を押すと付け替え')),
      fitDiagram(el('div', { class: 'pbx shipbox' }, shipDiagram(), buildSummary()))),
    el('section', { class: 'hp' }, el('div', { class: 'phd' }, el('span', {}, '拡張チップ'), el('span', { class: 'note' }, '持ち物欄を広げる（重量限界に数えない）')),
      el('div', { class: 'pbx chips3' }, ...CHIP_SLOTS.map(s => {
        const cur = S.prof.equip[s], w = slotCell(s);
        // 長い説明は出さず、短い名前だけ（説明は長押し・選んだ時のカードで見られる）
        const short = cur ? itemName(cur).replace('戦利品保管庫', '保管庫').replace('メモリーバンク', 'バンク').replace('貯蔵タンク', 'タンク').replace(' スロット拡張', ' マス＋').replace(' 重量UP', ' 重さ＋') : '空き';
        const em = el('em', {}, short); if (cur) em.title = item(cur)?.desc ?? ''; w.append(em);
        return w;
      })))];
}
function buildSummary() {
  const s = shipStats(S.prof.equip, S.prof.lv), g = weaponGroups(S.prof.equip);
  const guard = s.guard.map((v, i) => (v ? ['前', '右', '後ろ', '左'][i] : '')).filter(Boolean).join('・');
  return el('div', { class: 'stats' },
    el('span', {}, `速度 ${Math.round(s.speed)}`), el('span', {}, `ブースト ${Math.round(s.boostSpeed)}`), el('span', {}, `旋回 ${s.turn.toFixed(1)}`),
    el('span', {}, `武器 ${g.length ? g.map(x => itemName(x.def) + (x.slots.length > 1 ? '×' + x.slots.length : '')).join('・') : 'なし'}`),
    el('span', {}, `バリア ${guard || 'なし'}${s.flare ? '　フレアあり' : ''}`));
}

/* =========================== 持ち物欄 =========================== */
export function openInv() { closeChest(); clearPick(); $('#inv').classList.remove('hide'); renderInv(); }
export function closeInv() { $('#inv').classList.add('hide'); closeSheet(); clearPick(); }
export function renderInv() {
  if (!invOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  const s = shipStats(P.equip, P.lv);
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
    zone('ammo', grid(y.ammo, s.tankSlots, 'ammo', 'tank2')),
    el('div', { class: 'sub' }, '燃料'), fuelBar,
    el('small', { class: 'note' }, `拠点のドックで ${S.prof.fuelLoad}% まで自動で補給（量はアウトフィッターで変更）。ハザードとダンジョンで減り、切れると速度が半分`)));
  const bank = el('section', { class: 'hp grow' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]),
    zone('safe', grid(y.safeHold, s.bankSlots, 'safe')));
  mid.append(tank, bank);

  // 右: 戦利品・物資保管庫
  const right = el('div', { class: 'hcol c3' });
  const hold = el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]), zone('cargo',
    grid(y.cargo, s.cargoSlots, 'cargo'),
    el('p', { class: 'note' }, '撃墜されると、ここの中身は全部その場に落ちます。大事な物はメモリーバンクへ。'),
    S.layout.kind === 'space' && !y.safe ? el('button', { class: 'boxbtn', onclick: () => act('placeBox'), disabled: (P.boxes?.length ?? 0) >= MAX_BOXES ? true : undefined },
      `ここに保管箱を置く（${P.boxes?.length ?? 0}/${MAX_BOXES}）`) : el('p', { class: 'note' }, `保管箱（${BOX_SLOTS}マス）はハザードエリアで、ここから置けます。置いた場所は自分のマップにだけ出ます。`)));
  right.append(hold);
  body.append(left, mid, right);
  setupPick($('#inv'), renderInv); paint();
}
setSlotMenu(s => pickPart(s));
function pickPart(slot: Slot) {
  const y = S.you, cur = S.prof.equip[slot]; if (!y) return;
  const cands = Object.keys(y.cargo).filter(d => y.cargo[d] > 0 && fitsSlot(d, slot) && d !== cur);
  const acts = cands.map(d => ({ label: `${itemName(d)}${item(d)?.rarity !== undefined ? `［${RARITY[item(d)!.rarity!]}］` : ''}${cur ? 'に付け替え' : 'を付ける'}`, run: () => { setTimeout(() => confirmEquip(d, slot, () => act('equip', { def: d, slot })), 0); }, cls: 'pri' }));
  if (cur) acts.push({ label: '外して保管庫へ', run: () => act('unequip', { slot }), cls: '' });
  const kind = KIND_OF[slot], hint = slot === 'defB' ? 'バリアかフレア' : kind === 'def' ? 'バリア（フレアは後部だけ）' : `${KIND_JA[kind]}の部品`;
  sheet(SLOT_JA[slot], cur ? `いま付けている: ${itemName(cur)}${cands.length ? '　（下のボタンで付け替え。付け替え候補の詳細は保管庫でタップ）' : ''}` :
    (cands.length ? `${hint}を選んでください（どれも${PART_KG.toFixed(1)}kg）` : `戦利品・物資保管庫に付けられる${hint}がありません（倉庫から保管庫へ移すと付けられます）`), acts, 1, cur);
}

/* =========================== 物資保管倉庫・ハザードの保管箱（チェスト） =========================== */
/** どちらを開いているか: 'storage' = 拠点の物資保管倉庫(20マス)、'box' = ハザードに置いた自分の保管箱(15マス) */
let chestMode: 'storage' | 'box' | 'drop' = 'storage';
export function openChest(mode: 'storage' | 'box' | 'drop' = 'storage') { chestMode = mode; closeInv(); clearPick(); $('#chest').classList.remove('hide'); renderChest(); }
export function closeChest() { $('#chest').classList.add('hide'); closeSheet(); clearPick(); }
export const chestIsBox = () => chestOpen() && chestMode === 'box';
export const chestIsDrop = () => chestOpen() && chestMode === 'drop';
export function renderChest() {
  if (!chestOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  if (chestMode === 'drop') return renderDrop();
  const isBox = chestMode === 'box';
  if (isBox && !S.box) return closeChest();
  const others = isBox && !S.box!.mine;          // ほかの人のチェスト（偽装が解けた保管箱）は持っていくだけ
  const s = shipStats(P.equip, P.lv), store = isBox ? S.box!.items : P.storage, loc = isBox ? 'box' : 'storage', cap = isBox ? BOX_SLOTS : CHEST_SLOTS;
  $('#chestTitle').textContent = others ? 'チェスト（ほかのプレイヤーの保管箱）' : isBox ? `ハザードの保管箱 #${S.box!.id}` : '物資保管倉庫';
  const body = $('#chestBody'); body.textContent = '';
  const over = slotsUsed(store) > cap;
  const chest = el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, others ? 'チェスト（持っていくだけ）' : isBox ? '保管箱（偽装中はほかの人には残骸に見える）' : '物資保管倉庫（少量だけ安全に保管）'),
      el('span', { class: 'kgbar' + (over ? ' over' : '') }, `${slotsUsed(store)}/${cap}マス`)),
    zone(loc, grid(store, cap, loc, 'big'),
    others ? el('p', { class: 'note' }, '偽装が解けた保管箱です。中身を持っていけます（空になると消えます）。') : isBox ? el('p', { class: 'note' }, 'ほかのプレイヤーに撃たれると偽装が解けてチェストになり、5分後にだれでも開けられるようになります。サーバーから離れても残ります。中身を全部出すと自動で片付きます。') : el('p', { class: 'note' }, `たくさんの物は、ハザードエリアに置く保管箱（${BOX_SLOTS}マス・最大${MAX_BOXES}個）へ。持ち物欄から置けます。`)));
  const { tank, bank, hold } = myHolds(y, P, s);
  const btns = others ? [] : isBox
    ? [el('button', { class: 'pri', onclick: () => { for (const [d, q] of Object.entries(y.cargo)) move(d, 'cargo', 'box', q); } }, '保管庫の中身を全部しまう'),
       el('button', { onclick: () => act('packBox', { id: S.box!.id }), disabled: slotsUsed(store) > 0 ? true : undefined }, '保管箱を片付ける（空のとき）')]
    : [el('button', { class: 'pri', onclick: () => st('depositAll') }, '保管庫の中身を全部しまう'), el('button', { onclick: () => st('restock') }, '弾薬を補充')];
  body.append(el('div', { class: 'cside' }, chest), el('div', { class: 'cside' }, el('div', { class: 'crow' }, tank, bank), hold, el('div', { class: 'cbtns' }, ...btns)));
  setupPick($('#chest'), renderChest, l => !(others && l === loc)); paint();
}
/** 倉庫・保管箱・ドロップ品の画面の右側に並べる、自分の貯蔵タンク・メモリーバンク・戦利品保管庫 */
function myHolds(y: NonNullable<typeof S.you>, P: typeof S.prof, s: ReturnType<typeof shipStats>) {
  return {
    tank: el('section', { class: 'hp' }, head('貯蔵タンク', kg(y.ammo) + fuelKg(P.fuelLoad), s.tankCap), zone('ammo', grid(y.ammo, s.tankSlots, 'ammo', 'tank2'))),
    bank: el('section', { class: 'hp' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]), zone('safe', grid(y.safeHold, s.bankSlots, 'safe'))),
    hold: el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]), zone('cargo', grid(y.cargo, s.cargoSlots, 'cargo'))),
  };
}
/** ドロップ品（敵の落とし物・撃墜された機体の積荷）: 中身を見て、選んだ物を回収する */
function renderDrop() {
  const y = S.you, P = S.prof, d = S.drop; if (!y) return;
  if (!d) return closeChest();
  const s = shipStats(P.equip, P.lv);
  $('#chestTitle').textContent = 'ドロップ品';
  const body = $('#chestBody'); body.textContent = '';
  const n = slotsUsed(d.items);
  const drop = el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, 'ドロップ品（回収するだけ。空になると消えます）'), el('span', { class: 'kgbar' }, `${n}種類`)),
    zone('drop', grid(d.items, Math.max(6, n), 'drop', 'big')),
    el('p', { class: 'note' }, 'アイテムを選んで、移したい場所（戦利品・物資保管庫など）を押すと回収できます。'));
  const { tank, bank, hold } = myHolds(y, P, s);
  const btns = [el('button', { class: 'pri', onclick: () => act('takeAll', { id: d.id }) }, 'すべて回収（戦利品・物資保管庫へ）')];
  body.append(el('div', { class: 'cside' }, drop), el('div', { class: 'cside' }, el('div', { class: 'crow' }, tank, bank), hold, el('div', { class: 'cbtns' }, ...btns)));
  setupPick($('#chest'), renderChest, l => l !== 'drop'); paint();
}
