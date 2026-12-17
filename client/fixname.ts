/**
 * 名前・ログインIDに使えない言葉があるプレイヤー向けの画面。
 * 直すまで閉じられず、遊べない（サーバー側でも動き・攻撃・チャットを止めている）。
 */
import { NG_MSG, isNg } from '../shared/ngwords';
import type { SFix } from '../shared/protocol';
import { S, el } from './state';
import { sfx } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
let cur: SFix | null = null;

export function showFix(m: SFix) {
  cur = m;
  let box = document.getElementById('fixDlg');
  if (m.name === undefined && m.id === undefined) {   // 全部直った
    if (box) { box.remove(); sfx('ui_ok'); }
    return;
  }
  if (!box) { box = el('div', { id: 'fixDlg', role: 'dialog', 'aria-modal': 'true' }); document.body.append(box); sfx('ui_error'); }
  box.textContent = '';
  const card = el('div', { class: 'fixcard' },
    el('h2', {}, '名前・IDの変更をお願いします'),
    el('p', {}, '公序良俗に反する言葉や、人を傷つける言葉は名前・ログインIDに使えません。変更するまで遊ぶことはできません。'));
  if (m.name !== undefined) {
    const inp = el('input', { id: 'fixName', maxlength: '12', placeholder: '新しいパイロット名（12文字まで）', autocomplete: 'off' }) as HTMLInputElement;
    const err = el('p', { class: 'fixerr', id: 'fixNameErr' });
    const go = el('button', { class: 'pri', onclick: () => {
      const v = inp.value.trim();
      if (!v) { err.textContent = '名前を入力してください'; sfx('ui_error'); return; }
      if (isNg(v)) { err.textContent = NG_MSG; sfx('ui_error'); return; }
      err.textContent = '変更しています…'; S.send({ t: 'act', k: 'rename', name: v } as never);
    } }, '名前を変更する');
    inp.addEventListener('input', () => { err.textContent = inp.value && isNg(inp.value) ? NG_MSG : ''; });
    card.append(el('section', {}, el('h3', {}, 'パイロット名'), el('p', { class: 'note' }, `いまの名前は使えません（ランキングなどには新しい名前で表示されます）`), inp, err, go));
  }
  if (m.id !== undefined) {
    const inp = el('input', { id: 'fixId', maxlength: '20', placeholder: '新しいログインID（4〜20文字の英数字・_・-）', autocomplete: 'off', autocapitalize: 'off' }) as HTMLInputElement;
    const err = el('p', { class: 'fixerr', id: 'fixIdErr' });
    const go = el('button', { class: 'pri', onclick: () => {
      const v = inp.value.trim().toLowerCase();
      if (!/^[a-z0-9_-]{4,20}$/.test(v)) { err.textContent = 'ログインIDは4〜20文字の英数字（_ と - も使えます）にしてください'; sfx('ui_error'); return; }
      if (isNg(v)) { err.textContent = NG_MSG; sfx('ui_error'); return; }
      err.textContent = '変更しています…'; S.send({ t: 'acct', k: 'changeId', id: v });
    } }, 'ログインIDを変更する');
    inp.addEventListener('input', () => { err.textContent = inp.value && isNg(inp.value) ? NG_MSG : ''; });
    card.append(el('section', {}, el('h3', {}, 'ログインID'), el('p', { class: 'note' }, 'いまのログインIDは使えません。パスワードはそのままです。次からは新しいIDでログインしてください。'), inp, err, go));
  }
  box.append(card);
  (box.querySelector('input') as HTMLInputElement | null)?.focus();
}
export function fixErr(k: 'name' | 'id', m: string) { const e = document.getElementById(k === 'name' ? 'fixNameErr' : 'fixIdErr'); if (e) { e.textContent = m; sfx('ui_error'); } }
export function fixAcct(ok: boolean, m: string) { if (!ok) fixErr('id', m); void cur; }
export const fixOpen = () => !!document.getElementById('fixDlg');
void $;
