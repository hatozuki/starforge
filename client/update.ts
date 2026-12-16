/**
 * 新しい版が公開されたら、読み込み直すように知らせる
 * 1分ごと・画面に戻ったとき・つなぎ直したときに version.json を確かめる（キャッシュは使わない）
 */
declare const __BUILD__: string;
import { el } from './state';
import { sfx } from './audio';

let shown = false;
export async function checkUpdate() {
  if (shown || typeof __BUILD__ === 'undefined') return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return;
    const { v } = await r.json();
    if (v && v !== __BUILD__) show();
  } catch { /* 通信できない時は次の機会に */ }
}
/** サーバーからの「古い版です」でも出す */
export function show(text = '新しいバージョンが公開されました。読み込み直すと最新になります（持ち物や装備はそのまま残ります）。') {
  if (shown) return; shown = true;
  const b = el('div', { id: 'updBar', role: 'alert' },
    el('b', {}, 'アップデート'), el('span', {}, text),
    el('button', { class: 'pri', onclick: () => location.reload() }, '今すぐ読み込み直す'),
    el('button', { onclick: () => { b.remove(); shown = false; setTimeout(checkUpdate, 5 * 60_000); } }, 'あとで'));
  document.body.append(b); sfx('warn');
}
export function setupUpdate() {
  setInterval(checkUpdate, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  setTimeout(checkUpdate, 5000);
}
