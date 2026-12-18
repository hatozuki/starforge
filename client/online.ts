/** サーバーの参加者（いまログインしている人）の一覧 */
import { COLOR_CSS as HEX, S, el } from './state';
import { sfx } from './audio';
import { dmWith } from './ui';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const PLACE: Record<string, [string, string]> = { safe: ['セーフティ', '#5be37d'], hazard: ['ハザード', '#ff6b6b'], dungeon: ['ダンジョン', '#b38cff'], arena: ['コロシアム', '#c77dff'], down: ['撃墜中', '#8a909a'] };
export const onlineOpen = () => !$('#online').classList.contains('hide');
export function setupOnline() {
  $('#onlineBtn').onclick = () => { if (onlineOpen()) closeOnline(); else { $('#online').classList.remove('hide'); sfx('ui_open'); renderOnline(); } };
  $('#onlineClose').onclick = closeOnline;
}
export function closeOnline() { $('#online').classList.add('hide'); sfx('ui_close'); }
export function renderOnline() {
  $('#onlineN').textContent = String(S.online.length);
  if (!onlineOpen()) return;
  $('#onlineSub').textContent = `いま ${S.online.length}人が参加中（強さの順）`;
  const b = $('#onlineBody'); b.textContent = '';
  for (const [acc, name, color, place, rating, lv, dev] of S.online) {
    const [pj, pc] = PLACE[place] ?? ['—', '#8a909a'];
    b.append(el('div', { class: 'orow' + (acc === S.myAcc ? ' me' : '') }, el('i', { style: `background:${HEX[color] ?? '#7fd4ff'}` }),
      el('span', { class: 'on' }, ...(dev === 'PC' || dev === 'MO' ? [el('b', { class: 'dvb ' + dev.toLowerCase() }, dev)] : []), el('b', { class: 'lvb' }, `Lv${lv ?? 1}`), name + (acc === S.myAcc ? '（あなた）' : '') + (S.top?.acc === acc ? ' 👑' : '')),
      el('span', { class: 'op', style: `color:${pc};border-color:${pc}` }, pj), el('span', { class: 'orp' }, `${rating}pt`),
      ...(acc !== S.myAcc ? [Object.assign(el('button', { class: 'odm', title: `${name} と個人チャット` }, '💬'), { onclick: () => { closeOnline(); dmWith(acc, name); } })] : [])));
  }
  // 撃墜ログ（だれがだれを撃墜したか。参加してから見た分）
  b.append(el('h3', { class: 'okh' }, '撃墜ログ'));
  if (!S.kills.length) b.append(el('p', { class: 'note' }, 'まだありません。'));
  for (const k of S.kills) b.append(el('div', { class: 'okr' }, el('time', {}, new Date(k.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })),
    el('span', { style: `color:${k.ap ? '#ffb547' : '#ff8a8a'}` }, `${k.al ? `Lv${k.al} ` : ''}${k.a}`), ' ⟶ ', el('b', {}, `Lv${k.vl} ${k.v}`), el('small', {}, k.w)));
}
