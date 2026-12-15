// 格納庫（出撃準備）・製作・ショップ・取引所・コロシアム・飛行中の積荷パネル・チャット・お知らせ
import { FUEL_KG, HULLDEFS, ITEMS, RECIPES, SLOT_JA, fitsSlot, fuelKg, isAmmo, itemName, kg, shipStats, type Cargo, type Slot } from '../shared/defs';
import { S, el } from './state';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let tab = 'hangar';
let storeView: 'ship' | 'base' = 'base';
export const menuOpen = () => !$('#menu').classList.contains('hide');

/* ---------- お知らせ（ベル） ---------- */
const NEWS = [
  { t: 'v1.1', m: 'タイトル画面と格納庫を新しくしました。重さはkgで、区画ごとに上限があります。' },
  { t: 'v1.1', m: '貯蔵タンクは弾薬と燃料で重さを分け合います。燃料を減らすと弾薬を多く積めます。' },
  { t: 'v1.1', m: '拡張チップを2枚まで付けられるようになりました。' },
];
const logKey = 'sf_log';
const readLog = (): { at: number; m: string }[] => { try { return JSON.parse(localStorage.getItem(logKey) || '[]'); } catch { return []; } };
function pushLog(m: string) {
  try { const l = readLog(); l.unshift({ at: Date.now(), m }); localStorage.setItem(logKey, JSON.stringify(l.slice(0, 40))); localStorage.setItem('sf_unread', '1'); } catch { /* 保存できなくても続ける */ }
  document.querySelectorAll('.bell').forEach(b => b.classList.add('dot'));
}
export function renderNews() {
  const box = $('#newsBody'); box.textContent = '';
  box.append(el('h3', {}, '運営からのお知らせ'));
  for (const n of NEWS) box.append(el('div', { class: 'nrow' }, el('b', {}, n.t), n.m));
  box.append(el('h3', {}, 'あなたへのお知らせ'));
  const l = readLog();
  if (!l.length) box.append(el('p', { class: 'note' }, 'まだありません。取引所での売買やコロシアムの結果などがここに残ります。'));
  for (const x of l) box.append(el('div', { class: 'nrow' }, el('b', {}, new Date(x.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })), x.m));
  try { localStorage.removeItem('sf_unread'); } catch { /* 無視 */ }
  document.querySelectorAll('.bell').forEach(b => b.classList.remove('dot'));
}
export const hasUnread = () => { try { return !!localStorage.getItem('sf_unread'); } catch { return false; } };

export function feed(text: string, kind: '' | 'ok' | 'bad' | 'chat' = '') {
  const f = $('#feed'), d = el('div', { class: kind }, text); f.prepend(d);
  while (f.children.length > 6) f.lastElementChild!.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, kind === 'chat' ? 9000 : 5000);
  if (kind === 'ok' && /売れた|勝利|敗北|引き分け/.test(text)) pushLog(text);
}

/* ---------- 共通の部品 ---------- */
const btn = (label: string, on: () => void, cls = '', disabled = false) => el('button', { class: cls, onclick: on, disabled }, label);
const st = (k: string, extra: object = {}) => S.send({ t: 'st', k, ...extra });
const row = (...kids: (Node | string | null | false)[]) => el('div', { class: 'mrow' }, ...kids);
const fmt = (x: number) => x.toFixed(1);
/** 見出し＋右上の重さバー（ワイヤーフレームの「1.2/5.0kg」） */
function panel(title: string, used: number | null, cap: number | null, cls = '') {
  const head = el('div', { class: 'phd' }, el('span', {}, title));
  if (used != null && cap != null) {
    const over = used > cap + 1e-9;
    head.append(el('span', { class: 'kgbar' + (over ? ' over' : '') }, `${fmt(used)}/${fmt(cap)}kg`, el('i', {}, el('b', { style: `width:${Math.min(100, (100 * used) / Math.max(cap, 0.01))}%` }))));
  }
  const body = el('div', { class: 'pbx' });
  return { box: el('section', { class: 'hp ' + cls }, head, body), body };
}
function itemList(c: Cargo, onTap: (def: string, n: number) => void, empty: string) {
  const list = el('div', { class: 'ilist' });
  const ent = Object.entries(c).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b));
  if (!ent.length) list.append(el('p', { class: 'empty' }, empty));
  for (const [d, n] of ent) list.append(el('button', { class: 'item', onclick: () => onTap(d, n) }, el('span', {}, itemName(d)), el('small', {}, `×${n}　${fmt((ITEMS[d]?.weight ?? 1) * n)}kg`)));
  return list;
}

/* ---------- 選択シート（アイテムをタップしたときの操作） ---------- */
export function sheet(title: string, sub: string, actions: { label: string; run: (n: number) => void; max?: number; cls?: string }[], maxN = 1) {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  let n = 1;
  body.append(el('h3', {}, title), el('p', { class: 'note' }, sub));
  const qty = el('div', { class: 'qty' });
  if (maxN > 1) {
    const out = el('b', {}, '1');
    const set = (v: number) => { n = Math.max(1, Math.min(maxN, v)); out.textContent = String(n); };
    qty.append(el('span', {}, '数'), btn('−', () => set(n - 1)), out, btn('＋', () => set(n + 1)), btn('10', () => set(10)), btn('全部', () => set(maxN)));
    body.append(qty);
  }
  const acts = el('div', { class: 'acts' });
  for (const a of actions) acts.append(btn(a.label, () => { a.run(n); closeSheet(); }, a.cls ?? ''));
  acts.append(btn('やめる', closeSheet, 'ghost'));
  body.append(acts);
  s.classList.remove('hide');
}
export function closeSheet() { $('#sheet').classList.add('hide'); }

/* ---------- 格納庫と拠点メニュー ---------- */
const TABS: [string, string][] = [['hangar', '格納庫'], ['craft', '製作'], ['shop', 'ショップ'], ['market', '取引所'], ['arena', 'コロシアム']];
export function openMenu(t?: string) {
  if (t) tab = t;
  $('#menu').classList.remove('hide');
  if (tab === 'market') st('market');
  renderMenu();
}
export function closeMenu() { $('#menu').classList.add('hide'); closeSheet(); }
const moveTo = (def: string, from: string, to: string, n: number) => st('move', { def, from, to, n });

export function renderMenu() {
  if (!menuOpen()) return;
  const tabs = $('#menuTabs'); tabs.textContent = '';
  for (const [k, label] of TABS) tabs.append(el('button', { class: k === tab ? 'on' : '', onclick: () => openMenu(k) }, label));
  $('#menuCredits').textContent = `${S.prof.credits.toLocaleString()} cr`;
  const body = $('#menuBody'); body.textContent = ''; body.className = tab === 'hangar' ? 'hangar' : 'pbody';
  if (tab === 'hangar') return renderHangar(body);
  const P = S.prof, store = P.storage;
  const owned = Object.entries(store).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b));
  if (tab === 'craft') {
    body.append(el('p', { class: 'note' }, 'ファブリケーター：倉庫の素材から作ります。作った物は倉庫に入ります。'));
    for (const r of RECIPES) {
      const can = (k: number) => Object.entries(r.need).every(([d, n]) => (store[d] ?? 0) >= n * k);
      const need = Object.entries(r.need).map(([d, n]) => `${itemName(d)} ${store[d] ?? 0}/${n}`).join('、');
      body.append(row(el('b', {}, `${itemName(r.out)}${r.n > 1 ? ` ×${r.n}` : ''}`), el('small', { class: 'desc' }, need),
        btn('作る', () => st('craft', { def: r.id, n: 1 }), '', !can(1)), btn('×5', () => st('craft', { def: r.id, n: 5 }), '', !can(5))));
    }
  } else if (tab === 'shop') {
    body.append(el('p', { class: 'note' }, 'トレーディングポスト：買った物は倉庫に入ります。素材は格納庫の「拠点の倉庫」から売れます。'));
    for (const it of Object.values(ITEMS).filter(i => i.buy)) {
      body.append(row(el('b', {}, it.name), el('small', { class: 'desc' }, `${it.desc ?? (isAmmo(it.id) ? '弾薬' : '')}　${it.weight}kg`), el('span', { class: 'qtyv' }, `${it.buy} cr`),
        btn('買う', () => st('buy', { def: it.id, n: 1 }), '', P.credits < it.buy!), isAmmo(it.id) ? btn('×10', () => st('buy', { def: it.id, n: 10 }), '', P.credits < it.buy! * 10) : null));
    }
  } else if (tab === 'market') {
    body.append(row(el('span', { class: 'note' }, 'プレイヤー同士の取引所。出品は格納庫の「拠点の倉庫」でアイテムをタップ。'), btn('更新', () => st('market'))));
    if (!S.market.length) body.append(el('p', { class: 'note' }, 'いまは出品がありません。'));
    for (const l of S.market) body.append(row(el('b', {}, `${itemName(l.def)} ×${l.qty}`), el('small', { class: 'desc' }, `出品: ${l.name}`), el('span', { class: 'qtyv' }, `${l.price} cr`),
      l.mine ? btn('取り下げ', () => st('cancel', { id: l.id })) : btn('買う', () => st('buyl', { id: l.id }), '', P.credits < l.price)));
  } else if (tab === 'arena') {
    body.append(el('p', { class: 'note' }, `コロシアム：持ち物を失わない対人戦。勝つと120クレジット。戦績 ${P.wins}勝 ${P.losses}敗`));
    body.append(el('p', { class: 'note' }, P.queued ? `${P.queued} の参加者を待っています…（拠点の中にいてください）` : '人数がそろうと自動で始まります。'));
    body.append(row(btn('1v1 に参加', () => st('queue', { mode: '1v1' }), 'pri'), btn('2v2 に参加', () => st('queue', { mode: '2v2' }), 'pri'), P.queued ? btn('やめる', () => st('unqueue')) : null));
  }
  void owned;
}

function renderHangar(root: HTMLElement) {
  const P = S.prof, y = S.you; if (!y) return;
  const cargo = y.cargo, bank = y.safeHold, ammo = y.ammo, store = P.storage;
  const loadKg = kg(cargo) + kg(bank) + kg(ammo) + fuelKg(P.fuelLoad);
  const s = shipStats(P.hull, P.equip, loadKg), h = HULLDEFS[P.hull];
  const hulls = Object.keys(HULLDEFS), hi = hulls.indexOf(P.hull);

  // ---- 左: 機体プレビュー ＋ 拡張チップ ----
  const left = el('div', { class: 'hcol' });
  const pv = panel('機体プレビュー', s.load, s.maxLoad, 'grow');
  const slotBtn = (slot: Slot, short: string) => {
    const cur = P.equip[slot];
    return el('button', { class: 'slot' + (cur ? ' on' : ''), onclick: () => pickPart(slot) }, el('small', {}, short), el('b', {}, cur ? itemName(cur) : '空き'));
  };
  pv.body.append(
    el('div', { class: 'ship' },
      el('button', { class: 'arrow', 'aria-label': '前の機体', onclick: () => st('hull', { def: hulls[(hi + hulls.length - 1) % hulls.length] }) }, '‹'),
      el('div', { class: 'shipimg' }, el('img', { alt: h.name, src: `assets/ships/${P.hull}_${S.color}_128.png` }), el('b', {}, h.name), el('small', {}, h.desc)),
      el('button', { class: 'arrow', 'aria-label': '次の機体', onclick: () => st('hull', { def: hulls[(hi + 1) % hulls.length] }) }, '›')),
    el('div', { class: 'stats' }, el('span', {}, `HP ${s.hp}`), el('span', {}, `速度 ${Math.round(s.speed)}`), el('span', {}, `旋回 ${s.turn.toFixed(1)}`), el('span', {}, `ブースト ${Math.round(s.boostSpeed)}`)),
    el('div', { class: 'slots' }, slotBtn('primary', 'メイン'), slotBtn('secondary', 'サブ'), slotBtn('utility', '補助'), slotBtn('engine', 'エンジン'), slotBtn('booster', 'ブースター')));
  const chips = panel('拡張チップ', null, null);
  chips.body.append(el('div', { class: 'chips' }, ...(['chip', 'chip2'] as Slot[]).map(slot => {
    const cur = P.equip[slot];
    return el('button', { class: 'chip' + (cur ? ' on' : ''), onclick: () => pickPart(slot) }, el('b', {}, cur ? itemName(cur) : '＋ 付ける'), el('small', {}, cur ? ITEMS[cur].desc ?? '' : '空き'));
  })));
  left.append(pv.box, chips.box);

  // ---- 中央: 貯蔵タンク（上=弾薬、下=燃料） ＋ メモリーバンク ----
  const mid = el('div', { class: 'hcol' });
  const tankUsed = kg(ammo) + fuelKg(P.fuelLoad);
  const tank = panel('貯蔵タンク', tankUsed, s.tankCap, 'grow');
  const ammoBox = el('div', { class: 'tank-a' }, el('div', { class: 'sub' }, `弾薬 ${fmt(kg(ammo))}kg`));
  for (const a of ['ammo_missile', 'ammo_mine']) {
    const n = ammo[a] ?? 0, inStore = store[a] ?? 0;
    ammoBox.append(el('div', { class: 'arow' }, el('span', {}, itemName(a), el('small', {}, `　倉庫${inStore}`)), el('b', {}, `${n}`),
      el('div', { class: 'abtn' }, btn('−', () => moveTo(a, 'ammo', 'storage', 1), 'sm', n <= 0), btn('＋', () => moveTo(a, 'storage', 'ammo', 1), 'sm', inStore <= 0),
        btn('+5', () => moveTo(a, 'storage', 'ammo', 5), 'sm', inStore <= 0))));
  }
  const fuel = el('input', { type: 'range', min: '0', max: '100', step: '10', value: String(P.fuelLoad), 'aria-label': '燃料の積み込み量' }) as HTMLInputElement;
  const fuelLbl = el('b', {}, `${P.fuelLoad}%（${fmt(fuelKg(P.fuelLoad))}kg）`);
  fuel.oninput = () => { fuelLbl.textContent = `${fuel.value}%（${fmt(fuelKg(Number(fuel.value)))}kg）`; };
  fuel.onchange = () => st('fuel', { n: Number(fuel.value) });
  const fuelBox = el('div', { class: 'tank-f' }, el('div', { class: 'sub' }, `燃料（満タン${FUEL_KG}kg）`), fuelLbl, fuel,
    el('small', { class: 'note' }, '燃料はハザードとダンジョンで減り、切れると速度が半分。拠点に戻るとこの量まで補給。'));
  tank.body.append(ammoBox, fuelBox);
  const mem = panel('メモリーバンク', kg(bank), s.bankCap);
  mem.body.append(itemList(bank, (d, n) => sheet(itemName(d), '撃墜されても失わない区画です。', [
    { label: '倉庫へ戻す', run: k => moveTo(d, 'safe', 'storage', k) },
    { label: '保管庫へ移す', run: k => moveTo(d, 'safe', 'cargo', k) }], n), 'ここに入れた物は撃墜されても失いません。'));
  mid.append(tank.box, mem.box);

  // ---- 右: 戦利品・物資保管庫（船）／拠点の倉庫 ----
  const right = el('div', { class: 'hcol' });
  const hold = panel('戦利品・物資保管庫', kg(cargo), s.cargoCap, 'grow');
  const seg = el('div', { class: 'seg' },
    el('button', { class: storeView === 'ship' ? 'on' : '', onclick: () => { storeView = 'ship'; renderMenu(); } }, `船内 ${Object.keys(cargo).length}`),
    el('button', { class: storeView === 'base' ? 'on' : '', onclick: () => { storeView = 'base'; renderMenu(); } }, `拠点の倉庫 ${Object.keys(store).length}`));
  hold.body.append(seg);
  if (storeView === 'ship') {
    hold.body.append(itemList(cargo, (d, n) => sheet(itemName(d), '撃墜されると全部その場に落とします。', [
      { label: '倉庫へ降ろす', run: k => moveTo(d, 'cargo', 'storage', k) },
      { label: 'メモリーバンクへ', run: k => moveTo(d, 'cargo', 'safe', k) }], n), '戦利品はここに入ります。拠点の内側の円に戻ると自動で倉庫へ。'));
  } else {
    hold.body.append(itemList(store, (d, n) => {
      const it = ITEMS[d], acts: { label: string; run: (k: number) => void; cls?: string }[] = [];
      if (it.slot) acts.push({ label: '装備する', run: () => st('equip', { def: d }), cls: 'pri' });
      if (isAmmo(d)) acts.push({ label: '貯蔵タンクへ', run: k => moveTo(d, 'storage', 'ammo', k), cls: 'pri' });
      acts.push({ label: '船に積む', run: k => moveTo(d, 'storage', 'cargo', k) }, { label: 'メモリーバンクへ', run: k => moveTo(d, 'storage', 'safe', k) });
      if (it.price) acts.push({ label: `売る（1個${it.price}cr）`, run: k => st('sell', { def: d, n: k }) });
      acts.push({ label: '取引所に出品…', run: k => listPrompt(d, k) });
      sheet(itemName(d), `${it.desc ?? ''}　1個 ${it.weight}kg`, acts, n);
    }, '倉庫は空です。ダンジョンで集めて持ち帰りましょう。'));
  }
  right.append(hold.box);
  root.append(left, mid, right);
}

function pickPart(slot: Slot) {
  const P = S.prof, cur = P.equip[slot];
  const cands = Object.keys(P.storage).filter(d => P.storage[d] > 0 && fitsSlot(ITEMS[d]?.slot, slot));
  const acts = cands.map(d => ({ label: `${itemName(d)}（${ITEMS[d].weight}kg）`, run: () => st('equip', { def: d, slot }) }));
  if (cur && slot !== 'primary') acts.push({ label: '外して倉庫へ', run: () => st('unequip', { slot }) });
  sheet(SLOT_JA[slot], cur ? `いま: ${itemName(cur)}　${ITEMS[cur].desc ?? ''}` : (cands.length ? '付ける部品を選んでください' : '倉庫に付けられる部品がありません。製作やショップで手に入ります。'), acts);
}
function listPrompt(def: string, n: number) {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  const price = el('input', { type: 'number', min: '1', value: String(Math.max(1, (ITEMS[def]?.price ?? 10) * 2 * n)), class: 'num', 'aria-label': '価格' }) as HTMLInputElement;
  body.append(el('h3', {}, `${itemName(def)} ×${n} を出品`), el('p', { class: 'note' }, '売れると代金が自動で入ります（出品は10件まで）。'),
    el('div', { class: 'qty' }, el('span', {}, '価格（合計）'), price, el('span', {}, 'cr')),
    el('div', { class: 'acts' }, btn('出品する', () => { st('list', { def, n, price: Number(price.value) }); closeSheet(); }, 'pri'), btn('やめる', closeSheet, 'ghost')));
  s.classList.remove('hide');
}

/* ---------- 飛行中の積荷パネル ---------- */
export function renderCargo() {
  const box = $('#cargoBody'), y = S.you; if (!y || $('#cargoPanel').classList.contains('hide')) return;
  box.textContent = '';
  const s = shipStats(S.prof.hull, S.prof.equip, 0);
  const hold = panel('戦利品・物資保管庫', kg(y.cargo), s.cargoCap), mem = panel('メモリーバンク', kg(y.safeHold), s.bankCap);
  hold.body.append(itemList(y.cargo, (d, n) => sheet(itemName(d), '撃墜されると全部その場に落とします。', [{ label: 'メモリーバンクへ（守る）', run: k => S.send({ t: 'act', k: 'protect', def: d }), cls: 'pri' }], n), '空です'));
  mem.body.append(itemList(y.safeHold, (d, n) => sheet(itemName(d), '撃墜されても失いません。', [{ label: '保管庫へ戻す', run: () => S.send({ t: 'act', k: 'unprotect', def: d }) }], n), '空です'));
  const ammo = Object.entries(y.ammo).map(([d, n]) => `${itemName(d)}×${n}`).join('、');
  box.append(hold.box, mem.box, el('p', { class: 'note' }, `貯蔵タンク: ${ammo || '弾薬なし'}　燃料 ${Math.round(y.fuel)}%`));
}

/* ---------- チャット ---------- */
export function setupChat() {
  const input = $('#chatIn') as HTMLInputElement;
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter') { if (input.value.trim()) S.send({ t: 'chat', m: input.value }); input.value = ''; input.blur(); $('#chat').classList.add('hide'); }
    if (e.key === 'Escape') { input.blur(); $('#chat').classList.add('hide'); }
  };
}
export function openChat() { $('#chat').classList.remove('hide'); ($('#chatIn') as HTMLInputElement).focus(); }
