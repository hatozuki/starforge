/** サーバーの参加者（いまログインしている人）の一覧 */
import { COLOR_CSS as HEX, S, el } from './state';
import { sfx } from './audio';
import { dmWith } from './ui';
import { COOP_FF, COOP_MAX, COOP_MIN } from '../shared/defs';

/** 協力の残り時間 mm:ss */
export const coopLeft = () => { const c = S.coop; if (!c) return ''; const s = Math.max(0, Math.ceil((c.until - (Date.now() + S.clockSkew)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLACE_CO: Record<string, string> = { safe: 'セーフティ', hazard: 'ハザード', dungeon: 'ダンジョンの中', arena: 'コロシアム', down: '撃墜中', off: 'ログアウト中' };
/** 協力の仲間（自分以外）。いなければ空 */
export const coopMates = () => S.coop?.m ?? [];
export const isMate = (acc: number) => coopMates().some(c => c.acc === acc);
export const isMateId = (id: number) => !!id && coopMates().some(c => c.id === id);
/** 参加者一覧の上の「協力中」の帯 */
function coopBar() {
  const c = S.coop;
  if (!c) return el('div', { class: 'cobar' }, el('b', {}, '🤝 協力'), el('span', { class: 'note' }, `一覧の 🤝 ボタンで協力を申請できます。承認されると${COOP_MIN}分間いっしょに冒険（自分を入れて${COOP_MAX}人まで。仲間が呼んだ人とも仲間になる）。協力者どうしの攻撃は${Math.round(COOP_FF * 100)}%だけ届き、自動で攻撃する部品は協力者を狙いません。地図でいつでもおたがいの位置が見えます`));
  return el('div', { class: 'cobar on' }, el('b', {}, `🤝 協力中（${c.m.length + 1}/${COOP_MAX}人）`),
    ...c.m.map(x => el('span', { class: 'con', style: `color:${HEX[x.color] ?? '#7fd4ff'}` }, `Lv${x.lv} ${x.name}`, el('small', {}, `（${PLACE_CO[x.place] ?? ''}）`))),
    el('span', { class: 'note' }, '残り ', el('b', { class: 'coleft' }, coopLeft())),
    Object.assign(el('button', { class: 'launch coend' }, '協力から抜ける'), { onclick: () => { if (confirm('協力から抜けますか？（ほかの仲間どうしの協力は続きます）')) S.send({ t: 'act', k: 'coopEnd' }); } }));
}

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const PLACE: Record<string, [string, string]> = { safe: ['セーフティ', '#5be37d'], hazard: ['ハザード', '#ff6b6b'], dungeon: ['ダンジョン', '#b38cff'], arena: ['コロシアム', '#c77dff'], down: ['撃墜中', '#8a909a'] };
export const onlineOpen = () => !$('#online').classList.contains('hide');
export function setupOnline() {
  $('#onlineBtn').onclick = () => { if (onlineOpen()) closeOnline(); else { $('#online').classList.remove('hide'); sfx('ui_open'); renderOnline(); } };
  $('#onlineClose').onclick = closeOnline;
}
/** 協力の申請が届いた: 承認・お断りのカード */
export function coopAsk(acc: number, name: string, lv: number, color: string, n = 1) {
  document.querySelector(`.coask[data-acc="${acc}"]`)?.remove();
  const box = document.querySelector('#coasks') ?? document.body.appendChild(el('div', { id: 'coasks' }));
  const card = el('div', { class: 'coask', 'data-acc': acc },
    el('b', {}, '🤝 協力の申請'), el('p', {}, el('span', { style: `color:${HEX[color] ?? '#7fd4ff'};font-weight:700` }, `Lv${lv} ${name}`), n > 1 ? `（いま${n}人で協力中）` : '', ` から協力の申請が届きました。承認すると${COOP_MIN}分間いっしょに冒険できます（協力者どうしの攻撃は${Math.round(COOP_FF * 100)}%だけ届く・地図でおたがいの位置が見える）`),
    el('div', { class: 'cobtn' },
      Object.assign(el('button', { class: 'launch' }, '承認'), { onclick: () => { S.send({ t: 'act', k: 'coopAns', acc, yes: true }); card.remove(); } }),
      Object.assign(el('button', { class: 'launch ghost' }, '断る'), { onclick: () => { S.send({ t: 'act', k: 'coopAns', acc, yes: false }); card.remove(); } })));
  box.append(card); sfx('ui_open');
  setTimeout(() => card.remove(), 60_000);
}
/** 協力の状態が変わった */
export function onCoop() {
  const hud = document.querySelector('#coopHud') as HTMLElement | null;
  if (hud) { hud.classList.toggle('hide', !S.coop); if (S.coop) hud.textContent = `🤝 ${S.coop.m.map(c => c.name + (c.on ? '' : '(不在)')).join('・')}　残り ${coopLeft()}`; }
  if (onlineOpen()) { const l = document.querySelector('#onlineBody .coleft'); if (l) l.textContent = coopLeft(); }
}
export function closeOnline() { $('#online').classList.add('hide'); sfx('ui_close'); }
export function renderOnline() {
  $('#onlineN').textContent = String(S.online.length);
  if (!onlineOpen()) return;
  $('#onlineSub').textContent = `いま ${S.online.length}人が参加中（強さの順）`;
  const b = $('#onlineBody'); b.textContent = '';
  b.append(coopBar());
  for (const [acc, name, color, place, rating, lv, dev] of S.online) {
    const [pj, pc] = PLACE[place] ?? ['—', '#8a909a'];
    b.append(el('div', { class: 'orow' + (acc === S.myAcc ? ' me' : '') }, el('i', { style: `background:${HEX[color] ?? '#7fd4ff'}` }),
      el('span', { class: 'on' }, ...(dev === 'PC' || dev === 'MO' ? [el('b', { class: 'dvb ' + dev.toLowerCase() }, dev)] : []), el('b', { class: 'lvb' }, `Lv${lv ?? 1}`), name + (acc === S.myAcc ? '（あなた）' : '') + (S.top?.acc === acc ? ' 👑' : '')),
      el('span', { class: 'op', style: `color:${pc};border-color:${pc}` }, pj), el('span', { class: 'orp' }, `${rating}pt`),
      ...(acc !== S.myAcc ? [Object.assign(el('button', { class: 'odm', title: `${name} と個人チャット` }, '💬'), { onclick: () => { closeOnline(); dmWith(acc, name); } })] : [el('span')]),
      acc === S.myAcc ? (S.coop ? Object.assign(el('button', { class: 'odm oco on', title: '協力から抜ける' }, '解除'), { onclick: () => { if (confirm('協力から抜けますか？（ほかの仲間どうしの協力は続きます）')) S.send({ t: 'act', k: 'coopEnd' }); } }) : el('span'))
        : isMate(acc) ? el('span', { class: 'odm oco on', title: `${name} と協力中` }, '仲間')
        : (() => { const full = coopMates().length + 1 >= COOP_MAX;
            return Object.assign(el('button', { class: 'odm oco', title: full ? `協力は${COOP_MAX}人まで` : `${name} を協力に誘う（${COOP_MIN}分間）`, disabled: full ? true : undefined }, '🤝'), { onclick: () => S.send({ t: 'act', k: 'coopReq', acc }) }); })()));
  }
  // 撃墜ログ（だれがだれを撃墜したか。参加してから見た分）
  b.append(el('h3', { class: 'okh' }, '撃墜ログ'));
  if (!S.kills.length) b.append(el('p', { class: 'note' }, 'まだありません。'));
  for (const k of S.kills) b.append(el('div', { class: 'okr' }, el('time', {}, new Date(k.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })),
    el('span', { style: `color:${k.ap ? '#ffb547' : '#ff8a8a'}` }, `${k.al ? `Lv${k.al} ` : ''}${k.a}`), ' ⟶ ', el('b', {}, `Lv${k.vl} ${k.v}`), el('small', {}, k.w)));
}
