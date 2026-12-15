// 拠点メニュー・積荷パネル・チャット・お知らせ
import { HULLDEFS, ITEMS, RECIPES, SLOTS, SLOT_JA, cargoWeight, itemName, shipStats, type Slot } from '../shared/defs';
import { S, el } from './state';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let tab = 'storage';
export const menuOpen = () => !$('#menu').classList.contains('hide');

/* ---------- お知らせ ---------- */
export function feed(text: string, kind: '' | 'ok' | 'bad' | 'chat' = '') {
  const f = $('#feed'), d = el('div', { class: kind }, text); f.prepend(d);
  while (f.children.length > 6) f.lastElementChild!.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, kind === 'chat' ? 9000 : 5000);
}

/* ---------- 拠点メニュー ---------- */
const TABS: [string, string][] = [['storage', '倉庫'], ['outfit', '改造'], ['craft', '製作'], ['shop', 'ショップ'], ['market', '取引所'], ['arena', 'コロシアム'], ['account', '引き継ぎ']];
export function openMenu(t?: string) {
  if (t) tab = t;
  $('#menu').classList.remove('hide');
  if (tab === 'market') S.send({ t: 'st', k: 'market' });
  renderMenu();
}
export function closeMenu() { $('#menu').classList.add('hide'); }
const btn = (label: string, on: () => void, cls = '') => el('button', { class: cls, onclick: on }, label);
const st = (k: string, extra: object = {}) => S.send({ t: 'st', k, ...extra });
const row = (...kids: (Node | string | null | false)[]) => el('div', { class: 'mrow' }, ...kids);

export function renderMenu() {
  if (!menuOpen()) return;
  const body = $('#menuBody'), tabs = $('#menuTabs');
  tabs.textContent = '';
  for (const [k, label] of TABS) tabs.append(el('button', { class: k === tab ? 'on' : '', onclick: () => openMenu(k) }, label));
  $('#menuCredits').textContent = `${S.prof.credits.toLocaleString()} クレジット`;
  body.textContent = '';
  const P = S.prof, store = P.storage;
  const owned = Object.entries(store).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b));
  if (tab === 'storage') {
    body.append(el('p', { class: 'note' }, '入庫した素材や装備。売る・取引所に出す。'));
    if (!owned.length) body.append(el('p', { class: 'note' }, '倉庫は空です。宇宙やダンジョンで戦利品を集めて、拠点に持ち帰りましょう。'));
    for (const [def, n] of owned) {
      const it = ITEMS[def], price = el('input', { type: 'number', min: '1', value: String(Math.max(1, (it?.price ?? 10) * 2)), class: 'num', 'aria-label': '出品価格' }) as HTMLInputElement;
      body.append(row(el('b', {}, itemName(def)), el('span', { class: 'qty' }, `×${n}`),
        it?.price ? btn(`売る ${it.price}`, () => st('sell', { def, n: 1 })) : null,
        it?.price && n > 1 ? btn('全部売る', () => st('sell', { def, n })) : null,
        price, btn('1個出品', () => st('list', { def, n: 1, price: Number(price.value) }))));
    }
  } else if (tab === 'outfit') {
    const s = shipStats(P.hull, P.equip, 0);
    body.append(el('p', { class: 'note' }, `重さ ${s.equipWeight}/${s.weightCap}　速度 ${Math.round(s.speed)}　ブースト ${Math.round(s.boostSpeed)}　旋回 ${s.turn.toFixed(1)}　HP ${s.hp}　積荷 ${s.cargoCap}　安全保持欄 ${s.safeSlots}枠`));
    body.append(el('p', { class: 'note' }, '積荷も重さに入ります（積荷の重さ×0.5）。たくさん積むほど帰り道が遅くなります。'));
    const hulls = el('div', { class: 'hullgrid' });
    for (const h of Object.values(HULLDEFS)) hulls.append(el('button', { class: h.id === P.hull ? 'on' : '', onclick: () => st('hull', { def: h.id }) },
      el('img', { src: `assets/ships/${h.id}_${S.color}_128.png`, alt: '' }), el('b', {}, h.name), el('small', {}, `HP${h.hp} 重さ上限${h.weightCap} 積荷${h.cargoCap}`), el('small', {}, h.desc)));
    body.append(hulls);
    for (const slot of SLOTS) {
      const cur = P.equip[slot];
      const sel = el('select', { 'aria-label': SLOT_JA[slot] }) as HTMLSelectElement;
      sel.append(el('option', { value: '' }, cur ? '付け替える…' : '装備する…'));
      for (const [def] of owned) if (ITEMS[def]?.slot === slot) sel.append(el('option', { value: def }, `${itemName(def)}（重さ${ITEMS[def].weight}）`));
      sel.onchange = () => { if (sel.value) st('equip', { def: sel.value }); };
      body.append(row(el('span', { class: 'slot' }, SLOT_JA[slot]), el('b', {}, cur ? itemName(cur) : '（なし）'),
        el('small', { class: 'desc' }, cur ? ITEMS[cur].desc ?? '' : ''), sel.options.length > 1 ? sel : null,
        cur && slot !== 'primary' ? btn('外す', () => st('unequip', { slot })) : null));
    }
  } else if (tab === 'craft') {
    body.append(el('p', { class: 'note' }, 'ファブリケーター: 倉庫の素材から作る。作った物は倉庫に入る。'));
    for (const r of RECIPES) {
      const can = Object.entries(r.need).every(([d, n]) => (store[d] ?? 0) >= n);
      const need = Object.entries(r.need).map(([d, n]) => `${itemName(d)} ${store[d] ?? 0}/${n}`).join('、');
      body.append(row(el('b', {}, `${itemName(r.out)}${r.n > 1 ? ` ×${r.n}` : ''}`), el('small', { class: 'desc' }, need),
        el('button', { disabled: !can, onclick: () => st('craft', { def: r.id, n: 1 }) }, '作る'),
        el('button', { disabled: !Object.entries(r.need).every(([d, n]) => (store[d] ?? 0) >= n * 5), onclick: () => st('craft', { def: r.id, n: 5 }) }, '×5')));
    }
  } else if (tab === 'shop') {
    body.append(el('p', { class: 'note' }, 'トレーディングポスト: 弾薬と基本の装備を買える。素材は「倉庫」から売る。弾薬は入庫時に各10発まで自動で積む。'));
    for (const it of Object.values(ITEMS).filter(i => i.buy)) {
      const ammo = it.id.startsWith('ammo_');
      body.append(row(el('b', {}, it.name), el('small', { class: 'desc' }, it.desc ?? (ammo ? '弾薬' : '')), el('span', { class: 'qty' }, `${it.buy}`),
        el('button', { disabled: P.credits < it.buy!, onclick: () => st('buy', { def: it.id, n: 1 }) }, '買う'),
        ammo ? el('button', { disabled: P.credits < it.buy! * 10, onclick: () => st('buy', { def: it.id, n: 10 }) }, '×10') : null));
    }
  } else if (tab === 'market') {
    body.append(row(el('span', { class: 'note' }, 'プレイヤー同士の取引所。出品は「倉庫」から。'), btn('更新', () => st('market'))));
    if (!S.market.length) body.append(el('p', { class: 'note' }, 'いまは出品がありません。'));
    for (const l of S.market) body.append(row(el('b', {}, `${itemName(l.def)} ×${l.qty}`), el('small', { class: 'desc' }, `出品: ${l.name}`), el('span', { class: 'qty' }, `${l.price}`),
      l.mine ? btn('取り下げ', () => st('cancel', { id: l.id })) : el('button', { disabled: P.credits < l.price, onclick: () => st('buyl', { id: l.id }) }, '買う')));
  } else if (tab === 'arena') {
    body.append(el('p', { class: 'note' }, `コロシアム: 持ち物を失わない対人戦。勝つと120クレジット。戦績 ${P.wins}勝 ${P.losses}敗`));
    body.append(el('p', { class: 'note' }, P.queued ? `${P.queued} の参加者を待っています…（拠点の中にいてください）` : '人数がそろうと自動で始まります。'));
    body.append(row(btn('1v1 に参加', () => st('queue', { mode: '1v1' }), 'pri'), btn('2v2 に参加', () => st('queue', { mode: '2v2' }), 'pri'), P.queued ? btn('やめる', () => st('unqueue')) : null));
  } else if (tab === 'account') {
    body.append(el('p', { class: 'note' }, 'この口座を別の端末（PC⇔スマホなど）で使うためのコードです。発行から15分間、1回だけ使えます。別の端末のログイン画面で入力してください。'));
    body.append(btn('引き継ぎコードを発行', () => st('code'), 'pri'));
    if (S.code) body.append(el('p', { class: 'code' }, S.code.code), el('p', { class: 'note' }, `有効期限 ${new Date(S.code.exp).toLocaleTimeString()}`));
  }
}

/* ---------- 積荷パネル（どこでも開ける） ---------- */
export function renderCargo() {
  const box = $('#cargoBody'), y = S.you; if (!y || $('#cargoPanel').classList.contains('hide')) return;
  box.textContent = '';
  const cap = shipStats(S.prof.hull, S.prof.equip, 0).cargoCap, slots = shipStats(S.prof.hull, S.prof.equip, 0).safeSlots;
  box.append(el('p', { class: 'note' }, `積荷 ${cargoWeight(y.cargo) + cargoWeight(y.safeHold)}/${cap}。撃墜されると積荷は全部その場に落ちます。安全保持欄（${slots}枠・1枠10個まで）に入れた物は守られます。`));
  for (const [d, n] of Object.entries(y.safeHold)) box.append(row(el('span', { class: 'slot safe' }, '保護中'), el('b', {}, itemName(d)), el('span', { class: 'qty' }, `×${n}`), btn('戻す', () => S.send({ t: 'act', k: 'unprotect', def: d }))));
  for (const [d, n] of Object.entries(y.cargo)) box.append(row(el('span', { class: 'slot' }, '積荷'), el('b', {}, itemName(d)), el('span', { class: 'qty' }, `×${n}`), btn('保護する', () => S.send({ t: 'act', k: 'protect', def: d }))));
  const ammo = Object.entries(y.ammo).map(([d, n]) => `${itemName(d)}×${n}`).join('、');
  box.append(el('p', { class: 'note' }, `弾薬庫: ${ammo || 'なし'}（撃墜されると半分落とす）`));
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
