// 格納庫（出撃準備）・製作・ショップ・取引所・コロシアム・飛行中の積荷パネル・チャット・お知らせ
import { CHEST_SLOTS, FUEL_KG, ITEMS, RECIPES, SHOP_ALWAYS, dailyShop, fuelKg, isAmmo, itemName, shipStats, shopPrice } from '../shared/defs';
import { S, el } from './state';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let tab = 'ship';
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
const TABS: [string, string][] = [['ship', 'アウトフィッター'], ['craft', 'ファブリケーター'], ['shop', 'ショップ'], ['sell', '売る'], ['market', '取引所'], ['arena', 'コロシアム']];
/** 施設ごとに開けるタブ */
const FAC_TABS: Record<string, string[]> = { outfit: ['ship'], fab: ['craft'], trade: ['shop', 'sell', 'market'], arena: ['arena'] };
let facNow = '';
export function openMenu(fac: string, t?: string) {
  facNow = fac; const ok = FAC_TABS[fac] ?? [];
  tab = t && ok.includes(t) ? t : ok.includes(tab) ? tab : ok[0];
  if (!tab) return;
  $('#menu').classList.remove('hide');
  if (tab === 'market') st('market');
  renderMenu();
}
export function closeMenu() { $('#menu').classList.add('hide'); closeSheet(); }

export function renderMenu() {
  if (!menuOpen()) return;
  const tabs = $('#menuTabs'); tabs.textContent = '';
  for (const [k, label] of TABS) if (FAC_TABS[facNow]?.includes(k)) tabs.append(el('button', { class: k === tab ? 'on' : '', onclick: () => openMenu(facNow, k) }, label));
  $('#menuCredits').textContent = `${S.prof.credits.toLocaleString()} cr`;
  const body = $('#menuBody'); body.textContent = ''; body.className = 'pbody';
  if (tab === 'ship') return renderShipTab(body);
  const P = S.prof, store = P.storage;
  const owned = Object.entries(store).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b));
  if (tab === 'craft') {
    body.append(el('p', { class: 'note' }, `ファブリケーター：物資保管倉庫の素材から作ります。作った物は倉庫に入ります（倉庫は${CHEST_SLOTS}マス）。`));
    for (const r of RECIPES) {
      const can = (k: number) => Object.entries(r.need).every(([d, n]) => (store[d] ?? 0) >= n * k);
      const need = Object.entries(r.need).map(([d, n]) => `${itemName(d)} ${store[d] ?? 0}/${n}`).join('、');
      body.append(row(el('b', {}, `${itemName(r.out)}${r.n > 1 ? ` ×${r.n}` : ''}`), el('small', { class: 'desc' }, need),
        btn('作る', () => st('craft', { def: r.id, n: 1 }), '', !can(1)), btn('×5', () => st('craft', { def: r.id, n: 5 }), '', !can(5))));
    }
  } else if (tab === 'shop') {
    const today = dailyShop(P.shopDay || undefined), daily = new Set(today.slice(SHOP_ALWAYS.length));
    body.append(el('p', { class: 'note' }, `トレーディングポスト：品ぞろえは毎日（日本時間の0時）入れ替わります。★は今日だけの品。買った物は物資保管倉庫に入ります（${CHEST_SLOTS}マス）。`));
    for (const id of today) {
      const it = ITEMS[id], price = shopPrice(id);
      body.append(row(el('b', {}, `${daily.has(id) ? '★ ' : ''}${it.name}`), el('small', { class: 'desc' }, `${it.desc ?? (isAmmo(it.id) ? '弾薬' : '')}　${it.weight}kg`), el('span', { class: 'qtyv' }, `${price} cr`),
        btn('買う', () => st('buy', { def: it.id, n: 1 }), '', P.credits < price), isAmmo(it.id) ? btn('×10', () => st('buy', { def: it.id, n: 10 }), '', P.credits < price * 10) : null));
    }
  } else if (tab === 'sell') {
    body.append(el('p', { class: 'note' }, '物資保管倉庫の中身を店に売るか、取引所に出品します。'));
    if (!owned.length) body.append(el('p', { class: 'note' }, '物資保管倉庫は空です。'));
    for (const [d, n] of owned) {
      const it = ITEMS[d];
      body.append(row(el('b', {}, `${it?.name ?? d} ×${n}`), el('span', { class: 'qtyv' }, it?.price ? `1個 ${it.price} cr` : '売れない'),
        btn('売る', () => sheet(it.name, `店に売る（1個 ${it.price} cr）`, [{ label: '売る', run: k => st('sell', { def: d, n: k }), cls: 'pri' }], n), '', !it?.price),
        btn('出品…', () => sheet(it.name, '取引所に出品する数', [{ label: '次へ', run: k => setTimeout(() => listPrompt(d, k), 0), cls: 'pri' }], n))));
    }
  } else if (tab === 'market') {
    body.append(row(el('span', { class: 'note' }, 'プレイヤー同士の取引所。出品は「売る」タブから。'), btn('更新', () => st('market'))));
    if (!S.market.length) body.append(el('p', { class: 'note' }, 'いまは出品がありません。'));
    for (const l of S.market) body.append(row(el('b', {}, `${itemName(l.def)} ×${l.qty}`), el('small', { class: 'desc' }, `出品: ${l.name}`), el('span', { class: 'qtyv' }, `${l.price} cr`),
      l.mine ? btn('取り下げ', () => st('cancel', { id: l.id })) : btn('買う', () => st('buyl', { id: l.id }), '', P.credits < l.price)));
  } else if (tab === 'arena') {
    body.append(el('p', { class: 'note' }, `コロシアム：持ち物を失わない対人戦。勝つと120クレジット。戦績 ${P.wins}勝 ${P.losses}敗`));
    body.append(el('p', { class: 'note' }, P.queued ? `${P.queued} の参加者を待っています…（拠点の中にいてください）` : '人数がそろうと自動で始まります。'));
    body.append(row(btn('1v1 に参加', () => st('queue', { mode: '1v1' }), 'pri'), btn('2v2 に参加', () => st('queue', { mode: '2v2' }), 'pri'), P.queued ? btn('やめる', () => st('unqueue')) : null));
  }
}

/** 整備 > 燃料: 拠点で補給する燃料の量（機体は全員共通なので乗り換えはない） */
function renderShipTab(body: HTMLElement) {
  const P = S.prof, s = shipStats(P.equip);
  const fuel = el('input', { type: 'range', min: '0', max: '100', step: '10', value: String(P.fuelLoad), 'aria-label': '補給する燃料の量' }) as HTMLInputElement;
  const lbl = el('b', {}, `${P.fuelLoad}%（${fuelKg(P.fuelLoad).toFixed(1)}kg）`);
  fuel.oninput = () => { lbl.textContent = `${fuel.value}%（${fuelKg(Number(fuel.value)).toFixed(1)}kg）`; };
  fuel.onchange = () => st('fuel', { n: Number(fuel.value) });
  body.append(el('h3', {}, '燃料の補給量'), el('p', { class: 'note' }, `貯蔵タンク（${s.tankCap}kg）は弾薬と燃料で分け合います。満タン（100%）は${FUEL_KG}kg。燃料を減らすと弾薬を多く積めます。`),
    el('div', { class: 'fuelset' }, lbl, fuel),
    el('h3', {}, '機体のカスタマイズ・チップ変更'), el('p', { class: 'note' }, '武器・防御・エンジン・カスタム（チップ）の付け替えは「持ち物」の機体図から。持ち物はどこでも開けます。'),
    btn('機体のカスタマイズを開く', () => (window as any).__openInv?.(), 'pri'));
}
export function listPrompt(def: string, n: number) {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  const price = el('input', { type: 'number', min: '1', value: String(Math.max(1, (ITEMS[def]?.price ?? 10) * 2 * n)), class: 'num', 'aria-label': '価格' }) as HTMLInputElement;
  body.append(el('h3', {}, `${itemName(def)} ×${n} を出品`), el('p', { class: 'note' }, '売れると代金が自動で入ります（出品は10件まで）。'),
    el('div', { class: 'qty' }, el('span', {}, '価格（合計）'), price, el('span', {}, 'cr')),
    el('div', { class: 'acts' }, btn('出品する', () => { st('list', { def, n, price: Number(price.value) }); closeSheet(); }, 'pri'), btn('やめる', closeSheet, 'ghost')));
  s.classList.remove('hide');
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
