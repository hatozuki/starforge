/** サーバーの参加者（いまログインしている人）の一覧 */
import { S, el } from './state';
import { sfx } from './audio';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const HEX: Record<string, string> = { red: '#ff5d5d', blue: '#4fb3ff', green: '#5be37d', yellow: '#ffcf3f', purple: '#c77dff', pink: '#ff8fd0', cyan: '#3fe0d0', orange: '#ff9a3c' };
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
  for (const [acc, name, color, place, rating] of S.online) {
    const [pj, pc] = PLACE[place] ?? ['—', '#8a909a'];
    b.append(el('div', { class: 'orow' + (acc === S.myAcc ? ' me' : '') }, el('i', { style: `background:${HEX[color] ?? '#7fd4ff'}` }),
      el('span', { class: 'on' }, name + (acc === S.myAcc ? '（あなた）' : '') + (S.top?.acc === acc ? ' 👑' : '')),
      el('span', { class: 'op', style: `color:${pc};border-color:${pc}` }, pj), el('span', { class: 'orp' }, `${rating}pt`)));
  }
}
