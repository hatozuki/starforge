/**
 * アカウント（ログインID・パスワード）。PCとスマホで同じ口座を使う
 * パスワードは画面に残さず、送ったらすぐ入力欄から消す
 */
import { NG_MSG, isNg } from '../shared/ngwords';
import type { SAcct } from '../shared/protocol';
import { $, S } from './state';
import { sfx } from './audio';

let acct: SAcct | null = null, inGame = () => false;
/** 次の接続で送るログイン情報（送ったら消す） */
export let loginReq: { id: string; pw: string } | null = null;
export const takeLogin = () => { const r = loginReq; loginReq = null; return r; };
/** タイトル画面での新規登録（入ってからすぐ登録する） */
let regReq: { id: string; pw: string } | null = null;
export const takeReg = () => { const r = regReq; regReq = null; return r; };
let nudged = false;

function msg(t: string, ok: boolean) { const m = $('#acctMsg'); m.textContent = t; m.className = 'note ' + (ok ? 'okm' : 'ng'); }
const idOk = (id: string) => /^[a-z0-9_-]{4,20}$/.test(id);
function pwProblem(pw: string, id: string) {
  if (pw.length < 8) return 'パスワードは8文字以上にしてください';
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'パスワードは英字と数字を両方まぜてください';
  if (id && pw.toLowerCase().includes(id)) return 'パスワードにログインIDを含めないでください';
  return '';
}

export function setupAccount(o: { inGame: () => boolean; start: () => void; go: (p: 'login' | 'reg') => void }) {
  inGame = o.inGame;
  $('#goLogin').onclick = () => o.go('login');
  $('#goReg').onclick = () => o.go('reg');
  $('#swReg').onclick = () => o.go('reg');
  $('#swLogin').onclick = () => o.go('login');
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const id = $<HTMLInputElement>('#loginId').value.trim().toLowerCase(), pw = $<HTMLInputElement>('#loginPw').value;
    if (!idOk(id) || !pw) { msg('ログインIDとパスワードを入れてください', false); sfx('ui_error'); return; }
    loginReq = { id, pw }; $<HTMLInputElement>('#loginPw').value = '';
    msg('ログインしています…', true); o.start();
  });
  $('#regForm').addEventListener('submit', e => {
    e.preventDefault();
    const id = $<HTMLInputElement>('#regId').value.trim().toLowerCase(), pw = $<HTMLInputElement>('#regPw').value, pw2 = $<HTMLInputElement>('#regPw2').value;
    if (!idOk(id)) { msg('ログインIDは4〜20文字の英数字（_ と - も使えます）にしてください', false); sfx('ui_error'); return; }
    if (isNg(id)) { msg(NG_MSG, false); sfx('ui_error'); return; }
    const p = pwProblem(pw, id); if (p) { msg(p, false); sfx('ui_error'); return; }
    if (pw !== pw2) { msg('2つのパスワードが違います', false); sfx('ui_error'); return; }
    $<HTMLInputElement>('#regPw').value = ''; $<HTMLInputElement>('#regPw2').value = '';
    if (inGame()) { S.send({ t: 'acct', k: 'register', id, pw }); msg('登録しています…', true); return; }
    // タイトル画面: 名前も必要。出撃したらすぐ登録する（この端末で遊んでいたデータはそのまま引き継ぐ）
    if (!$<HTMLInputElement>('#name').value.trim()) { msg('パイロット名も決めてください', false); sfx('ui_error'); $<HTMLInputElement>('#name').focus(); return; }
    if (isNg($<HTMLInputElement>('#name').value)) { msg(NG_MSG, false); sfx('ui_error'); $<HTMLInputElement>('#name').focus(); return; }
    regReq = { id, pw }; msg('登録して出撃します…', true); (document.querySelector('#playBtn') as HTMLElement).click();
  });
  $('#pwForm').addEventListener('submit', e => {
    e.preventDefault();
    const old = $<HTMLInputElement>('#pwOld').value, pw = $<HTMLInputElement>('#pwNew').value;
    const p = pwProblem(pw, acct?.loginId ?? ''); if (!old || p) { msg(p || '今のパスワードを入れてください', false); sfx('ui_error'); return; }
    S.send({ t: 'acct', k: 'passwd', old, pw }); $<HTMLInputElement>('#pwOld').value = ''; $<HTMLInputElement>('#pwNew').value = ''; msg('変えています…', true);
  });
  const twice = (b: HTMLButtonElement, label: string, run: () => void) => {
    b.onclick = () => { if (b.dataset.sure) { delete b.dataset.sure; b.textContent = label; run(); } else { b.dataset.sure = '1'; b.textContent = 'もう一度押すと実行'; sfx('ui_error'); setTimeout(() => { delete b.dataset.sure; b.textContent = label; }, 4000); } };
  };
  twice($('#outOthers') as HTMLButtonElement, 'ほかの端末からログアウト', () => S.send({ t: 'acct', k: 'logoutOthers' }));
  twice($('#outThis') as HTMLButtonElement, 'この端末からログアウト', () => S.send({ t: 'acct', k: 'logoutThis' }));
  renderAccount();
}
export function onAcct(m: SAcct, onLoggedOut: () => void) {
  acct = m;
  // ログイン中かどうかを覚えておき、次にタイトルを開いた時の表示に使う
  try { if (m.loginId) localStorage.setItem('sf_lid', m.loginId); else localStorage.removeItem('sf_lid'); } catch { /* 保存できなくても続ける */ }
  if (m.m) { msg(m.m, !!m.ok); sfx(m.ok ? 'ui_ok' : 'ui_error'); }
  if (m.ok && m.k === 'logoutThis') onLoggedOut();
  renderAccount();
}
/** ログインしていない人に、登録をすすめる（ゲーム中は画面の下に小さく。1回のプレイで1度だけ） */
function nudge() {
  document.getElementById('regNudge')?.remove();
  if (nudged || !inGame() || !acct || acct.loginId) return;
  nudged = true;
  const b = document.createElement('div'); b.id = 'regNudge'; b.setAttribute('role', 'status');
  const t = document.createElement('span'); t.textContent = 'アカウント未登録です。ログインIDを登録すると、PCとスマホで同じデータで遊べ、データを失う心配もありません。';
  const go = document.createElement('button'); go.className = 'pri'; go.textContent = '登録する'; go.onclick = () => { b.remove(); openAcct(); };
  const later = document.createElement('button'); later.textContent = 'あとで'; later.onclick = () => b.remove();
  b.append(t, go, later); document.body.append(b);
  setTimeout(() => b.remove(), 20_000);
}
let openAcct = () => {};
export function setOpenAcct(f: () => void) { openAcct = f; }
export function renderAccount() {
  const g = inGame();
  let lid = acct?.loginId ?? '';
  if (!acct) try { lid = localStorage.getItem('sf_lid') ?? ''; } catch { /* なし */ }
  // ログイン済みならログイン・新規登録のボタンは出さない
  const t = $('#titleAcct'); t.classList.toggle('in', !!lid);
  $('#tAcctNote').textContent = lid ? `ログイン中：${lid}` : '登録すると、PCとスマホで同じデータで遊べます。データが消える心配もありません。';
  $('#acctBtns').classList.toggle('hide', !!lid);
  $('#goLogin').classList.toggle('hide', g);   // ゲーム中のログイン切り替えはタイトルから
  $('#acctLogin').classList.toggle('hide', g);
  $('#acctReg').classList.toggle('hide', !!lid);
  $('#swLoginP').classList.toggle('hide', g);   // ゲーム中はログインの切り替えはしない
  $('#regGo').textContent = g ? '登録する' : '登録して出撃 ▷';
  document.getElementById('gearBtn')?.classList.toggle('dot', g && !!acct && !acct.loginId);
  document.getElementById('moreBtn')?.classList.toggle('dot', g && !!acct && !acct.loginId);   // たたんでいる時も見えるように
  if (g) nudge();
  $('#acctInfo').classList.toggle('hide', !g || !acct?.loginId);
  if (lid && !g) { $('#acctLogin').classList.add('hide'); }
  if (acct?.loginId) { $('#acctId').textContent = acct.loginId; $('#acctN').textContent = String(acct.sessions); }
}
