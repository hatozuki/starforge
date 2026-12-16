/**
 * アカウント（ログインID・パスワード）。PCとスマホで同じ口座を使う
 * パスワードは画面に残さず、送ったらすぐ入力欄から消す
 */
import type { SAcct } from '../shared/protocol';
import { S } from './state';
import { sfx } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
let acct: SAcct | null = null, inGame = () => false;
/** 次の接続で送るログイン情報（送ったら消す） */
export let loginReq: { id: string; pw: string } | null = null;
export const takeLogin = () => { const r = loginReq; loginReq = null; return r; };

function msg(t: string, ok: boolean) { const m = $('#acctMsg'); m.textContent = t; m.className = 'note ' + (ok ? 'okm' : 'ng'); }
const idOk = (id: string) => /^[a-z0-9_-]{4,20}$/.test(id);
function pwProblem(pw: string, id: string) {
  if (pw.length < 8) return 'パスワードは8文字以上にしてください';
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'パスワードは英字と数字を両方まぜてください';
  if (id && pw.toLowerCase().includes(id)) return 'パスワードにログインIDを含めないでください';
  return '';
}

export function setupAccount(o: { inGame: () => boolean; start: () => void }) {
  inGame = o.inGame;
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
    const p = pwProblem(pw, id); if (p) { msg(p, false); sfx('ui_error'); return; }
    if (pw !== pw2) { msg('2つのパスワードが違います', false); sfx('ui_error'); return; }
    S.send({ t: 'acct', k: 'register', id, pw }); $<HTMLInputElement>('#regPw').value = ''; $<HTMLInputElement>('#regPw2').value = ''; msg('登録しています…', true);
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
  if (m.m) { msg(m.m, !!m.ok); sfx(m.ok ? 'ui_ok' : 'ui_error'); }
  if (m.ok && m.k === 'logoutThis') onLoggedOut();
  renderAccount();
}
export function renderAccount() {
  const g = inGame();
  $('#acctLogin').classList.toggle('hide', g);
  $('#acctReg').classList.toggle('hide', !g || !!acct?.loginId);
  $('#acctInfo').classList.toggle('hide', !g || !acct?.loginId);
  if (acct?.loginId) { $('#acctId').textContent = acct.loginId; $('#acctN').textContent = String(acct.sessions); }
}
