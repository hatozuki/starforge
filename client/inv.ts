// 持ち物欄（マイクラのインベントリ）と、拠点の倉庫（チェスト）
import { HULLDEFS, ITEMS, SLOT_JA, TANK_SLOTS, CHEST_SLOTS, fitsSlot, fuelKg, isAmmo, itemName, kg, shipStats, slotsUsed, stackOf, type Cargo, type Slot } from '../shared/defs';
import { icon } from './icons';
import { S, el } from './state';
import { closeSheet, listPrompt, sheet } from './ui';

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
    const b = el('button', { class: 'cell full', title: `${itemName(d)} ×${c[d]}`, 'aria-label': `${itemName(d)} ${c[d]}個` },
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
function equipCell(slot: Slot, short: string) {
  const cur = S.prof.equip[slot];
  const b = el('button', { class: 'cell eq' + (cur ? ' full' : ''), title: cur ? itemName(cur) : SLOT_JA[slot] },
    cur ? el('img', { src: icon(cur, itemName(cur)), alt: '' }) : null, el('small', {}, short));
  b.onclick = () => pickPart(slot);
  return b;
}

/* =========================== 持ち物欄 =========================== */
export function openInv() { closeChest(); $('#inv').classList.remove('hide'); renderInv(); }
export function closeInv() { $('#inv').classList.add('hide'); closeSheet(); }
export function renderInv() {
  if (!invOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  const load = kg(y.cargo) + kg(y.safeHold) + kg(y.ammo) + fuelKg(y.fuel);
  const s = shipStats(P.hull, P.equip, load), h = HULLDEFS[P.hull];
  $('#invLoad').textContent = `総重量 ${fmt(s.load)}/${fmt(s.maxLoad)}kg　速度 ${Math.round(s.speed)}`;
  $('#invLoad').classList.toggle('over', s.load > s.maxLoad);
  const body = $('#invBody'); body.textContent = '';

  // 左: 機体プレビュー（装備の枠）＋ 拡張チップ
  const left = el('div', { class: 'hcol' });
  const pv = el('section', { class: 'hp grow' }, head('機体プレビュー', s.load, s.maxLoad), el('div', { class: 'pbx shipbox' },
    el('div', { class: 'eqring' },
      el('div', { class: 'eqcol' }, equipCell('primary', 'メイン'), equipCell('secondary', 'サブ'), equipCell('utility', '補助')),
      el('div', { class: 'shipimg' }, el('img', { alt: h.name, src: `assets/ships/${P.hull}_${S.color}_128.png` }), el('b', {}, h.name)),
      el('div', { class: 'eqcol' }, equipCell('engine', 'エンジン'), equipCell('booster', 'ブースト'))),
    el('div', { class: 'stats' }, el('span', {}, `HP ${Math.ceil(y.hp)}/${s.hp}`), el('span', {}, `旋回 ${s.turn.toFixed(1)}`), el('span', {}, `ブースト ${Math.round(s.boostSpeed)}`))));
  const chips = el('section', { class: 'hp' }, el('div', { class: 'phd' }, el('span', {}, '拡張チップ')),
    el('div', { class: 'pbx', style: 'padding-bottom:20px' }, el('div', { class: 'grid chips2' }, equipCell('chip', 'チップ1'), equipCell('chip2', 'チップ2'))));
  left.append(pv, chips);

  // 中央: 貯蔵タンク（上=弾薬 下=燃料）＋ メモリーバンク
  const mid = el('div', { class: 'hcol' });
  const tankUsed = kg(y.ammo) + fuelKg(y.fuel);
  const fuelBar = el('div', { class: 'fuel' }, el('i', { style: `width:${y.fuel}%` }), el('span', {}, `燃料 ${Math.round(y.fuel)}%（${fmt(fuelKg(y.fuel))}kg）`));
  const tank = el('section', { class: 'hp' }, head('貯蔵タンク', tankUsed, s.tankCap), el('div', { class: 'pbx tank' },
    el('div', { class: 'sub' }, '弾薬'),
    grid(y.ammo, TANK_SLOTS, (d, n) => sheet(itemName(d), `貯蔵タンクの弾薬（撃墜されると半分落とす）　${n}発`, [
      { label: '保管庫へ', run: k => move(d, 'ammo', 'cargo', k) },
      ...(y.docked ? [{ label: '倉庫へ', run: (k: number) => move(d, 'ammo', 'storage', k) }] : [])], n), undefined, 'tank2'),
    el('div', { class: 'sub' }, '燃料'), fuelBar,
    el('small', { class: 'note' }, y.docked ? `拠点では ${S.prof.fuelLoad}% まで自動で補給（量は「整備」で変更）` : 'ハザードとダンジョンで減る。切れると速度が半分')));
  const bank = el('section', { class: 'hp grow' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]), el('div', { class: 'pbx' },
    grid(y.safeHold, s.bankSlots, (d, n) => sheet(itemName(d), '撃墜されても失わない区画', [
      { label: '保管庫へ', run: k => move(d, 'safe', 'cargo', k) },
      ...(y.docked ? [{ label: '倉庫へ', run: (k: number) => move(d, 'safe', 'storage', k) }] : [])], n))));
  mid.append(tank, bank);

  // 右: 戦利品・物資保管庫
  const right = el('div', { class: 'hcol' });
  const hold = el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]), el('div', { class: 'pbx' },
    grid(y.cargo, s.cargoSlots, (d, n) => cargoSheet(d, n)),
    el('p', { class: 'note' }, '撃墜されると、ここの中身は全部その場に落ちます。大事な物はメモリーバンクへ。')));
  right.append(hold);
  body.append(left, mid, right);
}
function cargoSheet(d: string, n: number) {
  const it = ITEMS[d], docked = !!S.you?.docked;
  const acts: { label: string; run: (k: number) => void; cls?: string }[] = [];
  if (it.slot) acts.push({ label: '装備する', run: () => act('equip', { def: d }), cls: 'pri' });
  if (isAmmo(d)) acts.push({ label: '貯蔵タンクへ', run: k => move(d, 'cargo', 'ammo', k), cls: 'pri' });
  acts.push({ label: 'メモリーバンクへ', run: k => move(d, 'cargo', 'safe', k) });
  if (docked) acts.push({ label: '倉庫へ', run: k => move(d, 'cargo', 'storage', k) });
  acts.push({ label: '宇宙に捨てる', run: k => act('drop', { def: d, n: k }) });
  sheet(it.name, `${it.desc ?? ''}　1個 ${it.weight}kg`, acts, n);
}
function pickPart(slot: Slot) {
  const y = S.you, cur = S.prof.equip[slot]; if (!y) return;
  const cands = Object.keys(y.cargo).filter(d => y.cargo[d] > 0 && fitsSlot(ITEMS[d]?.slot, slot));
  const acts = cands.map(d => ({ label: `${itemName(d)} に付け替え`, run: () => act('equip', { def: d, slot }), cls: 'pri' }));
  if (cur && slot !== 'primary') acts.push({ label: '外して保管庫へ', run: () => act('unequip', { slot }), cls: '' });
  sheet(SLOT_JA[slot], cur ? `いま: ${itemName(cur)}　${ITEMS[cur].desc ?? ''}（${ITEMS[cur].weight}kg）` :
    (cands.length ? '付ける部品を選んでください' : '戦利品・物資保管庫に付けられる部品がありません（倉庫から保管庫へ移すと付けられます）'), acts);
}

/* =========================== 拠点の倉庫（チェスト） =========================== */
export function openChest() { closeInv(); $('#chest').classList.remove('hide'); renderChest(); }
export function closeChest() { $('#chest').classList.add('hide'); closeSheet(); }
export function renderChest() {
  if (!chestOpen()) return;
  const y = S.you, P = S.prof; if (!y) return;
  const s = shipStats(P.hull, P.equip, 0), store = P.storage;
  const body = $('#chestBody'); body.textContent = '';
  // タップ = そのアイテムを全部向こう側へ（マイクラのシフトクリック）。長押し・右クリック = 数や行き先を選ぶ
  const toShip = (d: string) => isAmmo(d) ? 'ammo' : 'cargo';
  const chest = el('section', { class: 'hp grow' }, el('div', { class: 'phd' }, el('span', {}, '倉庫'), el('span', { class: 'kgbar' }, `${slotsUsed(store)}/${Math.max(CHEST_SLOTS, slotsUsed(store))}マス　${fmt(kg(store))}kg`)),
    el('div', { class: 'pbx' }, grid(store, CHEST_SLOTS, (d, n) => move(d, 'storage', toShip(d), n), (d, n) => {
      const it = ITEMS[d], acts: { label: string; run: (k: number) => void; cls?: string }[] = [
        { label: '保管庫へ', run: k => move(d, 'storage', 'cargo', k), cls: 'pri' }, { label: 'メモリーバンクへ', run: k => move(d, 'storage', 'safe', k) }];
      if (isAmmo(d)) acts.unshift({ label: '貯蔵タンクへ', run: k => move(d, 'storage', 'ammo', k), cls: 'pri' });
      if (it.price) acts.push({ label: `売る（1個${it.price}cr）`, run: k => st('sell', { def: d, n: k }) });
      acts.push({ label: '取引所に出品…', run: k => listPrompt(d, k) });
      sheet(it.name, `${it.desc ?? ''}　1個 ${it.weight}kg　倉庫に${n}個`, acts, n);
    }, 'big')));
  const tank = el('section', { class: 'hp' }, head('貯蔵タンク', kg(y.ammo) + fuelKg(P.fuelLoad), s.tankCap),
    el('div', { class: 'pbx' }, grid(y.ammo, TANK_SLOTS, (d, n) => move(d, 'ammo', 'storage', n), (d, n) => sheet(itemName(d), '', [{ label: '倉庫へ', run: k => move(d, 'ammo', 'storage', k) }], n), 'tank2')));
  const bank = el('section', { class: 'hp' }, head('メモリーバンク', kg(y.safeHold), s.bankCap, [slotsUsed(y.safeHold), s.bankSlots]),
    el('div', { class: 'pbx' }, grid(y.safeHold, s.bankSlots, (d, n) => move(d, 'safe', 'storage', n), (d, n) => sheet(itemName(d), '', [{ label: '倉庫へ', run: k => move(d, 'safe', 'storage', k) }, { label: '保管庫へ', run: k => move(d, 'safe', 'cargo', k) }], n))));
  const hold = el('section', { class: 'hp grow' }, head('戦利品・物資保管庫', kg(y.cargo), s.cargoCap, [slotsUsed(y.cargo), s.cargoSlots]),
    el('div', { class: 'pbx' }, grid(y.cargo, s.cargoSlots, (d, n) => move(d, 'cargo', 'storage', n), (d, n) => sheet(itemName(d), '', [
      { label: '倉庫へ', run: k => move(d, 'cargo', 'storage', k), cls: 'pri' }, { label: 'メモリーバンクへ', run: k => move(d, 'cargo', 'safe', k) },
      ...(ITEMS[d].slot ? [{ label: '装備する', run: () => act('equip', { def: d }) }] : [])], n))));
  body.append(el('div', { class: 'cside' }, chest),
    el('div', { class: 'cside' }, el('div', { class: 'crow' }, tank, bank), hold,
      el('div', { class: 'cbtns' }, el('button', { class: 'pri', onclick: () => st('depositAll') }, '保管庫の中身を全部しまう'), el('button', { onclick: () => st('restock') }, '弾薬を補充'))));
}
