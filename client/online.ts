/** サーバーの参加者（いまログインしている人）の一覧 */
import { COLOR_CSS as HEX, S, el } from './state';
import { sfx } from './audio';
import { dmWith } from './ui';
import { COOP_FF, COOP_MIN } from '../shared/defs';

/** 協力の残り時間 mm:ss */
export const coopLeft = () => { const c = S.coop; if (!c) return ''; const s = Math.max(0, Math.ceil((c.until - (Date.now() + S.clockSkew)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLACE_CO: Record<string, string> = { safe: 'セーフティ', hazard: 'ハザード', dungeon: 'ダンジョンの中', arena: 'コロシアム', down: '撃墜中', off: 'ログアウト中' };
/** 参加者一覧の上の「協力中」の帯 */
function coopBar() {
  const c = S.coop;
  if (!c) return el('div', { class: 'cobar' }, el('b', {}, '🤝 協力'), el('span', { class: 'note' }, `一覧の 🤝 ボタンで協力を申請できます。承認されると${COOP_MIN}分間いっしょに冒険（1人とだけ）。協力者どうしの攻撃は${Math.round(COOP_FF * 100)}%だけ届き、自動で攻撃する部品は協力者を狙いません。地図でいつでもおたがいの位置が見えます`));
  return el('div', { class: 'cobar on' }, el('b', {}, '🤝 協力中'), el('span', { class: 'con', style: `color:${HEX[c.color] ?? '#7fd4ff'}` }, `Lv${c.lv} ${c.name}`),
    el('span', { class: 'note' }, `${PLACE_CO[c.place] ?? ''}・残り `, el('b', { class: 'coleft' }, coopLeft())),
    Object.assign(el('button', { class: 'launch coend' }, '協力を解除'), { onclick: () => { if (confirm(`${c.name} との協力を解除しますか？`)) S.send({ t: 'act', k: 'coopEnd' }); } }));
}


const $ = (s: string) => document.querySelector(s) as HTMLElement;
const PLACE: Record<string, [string, string]> = { safe: ['セーフティ', '#5be37d'], hazard: ['ハザード', '#ff6b6b'], dungeon: ['ダンジョン', '#b38cff'], arena: ['コロシアム', '#c77dff'], down: ['撃墜中', '#8a909a'] };
export const onlineOpen = () => !$('#online').classList.contains('hide');
export function setupOnline() {
  $('#onlineBtn').onclick = () => { if (onlineOpen()) closeOnline(); else { $('#online').classList.remove('hide'); sfx('ui_open'); renderOnline(); } };
  $('#onlineClose').onclick = closeOnline;
}
/** 協力の申請が届いた: 承認・お断りのカード */
export function coopAsk(acc: number, name: string, lv: number, color: string) {
  document.querySelector(`.coask[data-acc="${acc}"]`)?.remove();
  const box = document.querySelector('#coasks') ?? document.body.appendChild(el('div', { id: 'coasks' }));
  const card = el('div', { class: 'coask', 'data-acc': acc },
    el('b', {}, '🤝 協力の申請'), el('p', {}, el('span', { style: `color:${HEX[color] ?? '#7fd4ff'};font-weight:700` }, `Lv${lv} ${name}`), ` から協力の申請が届きました。承認すると${COOP_MIN}分間いっしょに冒険できます（協力者どうしの攻撃は${Math.round(COOP_FF * 100)}%だけ届く・地図でおたがいの位置が見える）`),
    el('div', { class: 'cobtn' },
      Object.assign(el('button', { class: 'launch' }, '承認'), { onclick: () => { S.send({ t: 'act', k: 'coopAns', acc, yes: true }); card.remove(); } }),
      Object.assign(el('button', { class: 'launch ghost' }, '断る'), { onclick: () => { S.send({ t: 'act', k: 'coopAns', acc, yes: false }); card.remove(); } })));
  box.append(card); sfx('ui_open');
  setTimeout(() => card.remove(), 60_000);
}
/** 協力の状態が変わった */
export function onCoop() {
  const hud = document.querySelector('#coopHud') as HTMLElement | null;
  if (hud) { hud.classList.toggle('hide', !S.coop); if (S.coop) hud.textContent = `🤝 ${S.coop.name}　残り ${coopLeft()}${S.coop.on ? '' : '（ログアウト中）'}`; }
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
      acc === S.myAcc ? el('span') : S.coop?.acc === acc
        ? Object.assign(el('button', { class: 'odm oco on', title: `${name} との協力を解除` }, '解除'), { onclick: () => { if (confirm(`${name} との協力を解除しますか？`)) S.send({ t: 'act', k: 'coopEnd' }); } })
        : Object.assign(el('button', { class: 'odm oco', title: S.coop ? '協力は1人とだけ。いまの協力を解除すると申請できます' : `${name} に協力を申請（${COOP_MIN}分間）`, disabled: S.coop ? true : undefined }, '🤝'), { onclick: () => S.send({ t: 'act', k: 'coopReq', acc }) })));
  }
  // 撃墜ログ（だれがだれを撃墜したか。参加してから見た分）
  b.append(el('h3', { class: 'okh' }, '撃墜ログ'));
  if (!S.kills.length) b.append(el('p', { class: 'note' }, 'まだありません。'));
  for (const k of S.kills) b.append(el('div', { class: 'okr' }, el('time', {}, new Date(k.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })),
    el('span', { style: `color:${k.ap ? '#ffb547' : '#ff8a8a'}` }, `${k.al ? `Lv${k.al} ` : ''}${k.a}`), ' ⟶ ', el('b', {}, `Lv${k.vl} ${k.v}`), el('small', {}, k.w)));
}
