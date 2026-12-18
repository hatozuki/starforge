/**
 * 製作でできた物を見せる演出。レアリティが高いほど光が強く、派手になる
 * 1つずつカードで見せ、個体値は数字が上がっていくように出す
 */
import { RARITY, RARITY_COLOR, item, itemName } from '../shared/defs';
import { icon } from './icons';
import { el } from './state';
import { itemInfo } from './ui';
import { sfx } from './audio';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let queue: [string, number][] = [], idx = 0, dest = '', why = '';

export function showMade(items: [string, number][], to: string, kind = '') {
  // レアリティの高い順に並べ、最後に一番いい物が出るようにする（ガチャのように）
  queue = [...items].sort((a, b) => (item(a[0])?.rarity ?? -1) - (item(b[0])?.rarity ?? -1)); idx = 0; dest = to; why = kind;
  let ov = document.getElementById('reveal');
  if (!ov) { ov = el('div', { id: 'reveal', role: 'dialog', 'aria-label': '手に入れた物' }); document.body.append(ov); }
  // 前に出したカードが一瞬また出て、もう一度ポンと出直す（ちらつく）のを防ぐ: 中身を空にしてから出す
  ov.textContent = ''; ov.onclick = null; ov.className = 'tier0';
  openedAt = performance.now();
  sfx('craft');
  clearTimeout(timer); timer = window.setTimeout(() => card(), 350);
}
let timer = 0, openedAt = 0;
function close() { clearTimeout(timer); const ov = $('#reveal'); if (ov) { ov.classList.add('hide'); ov.textContent = ''; ov.onclick = null; } sfx('ui_close'); }
function card() {
  const ov = $('#reveal'); if (!ov) return;
  const [key, n] = queue[idx], it = item(key), r = it?.rarity, col = r !== undefined ? RARITY_COLOR[r] : '#8fb4d8', tier = r ?? -1;
  ov.textContent = '';
  ov.style.setProperty('--rc', col);
  ov.className = `tier${Math.max(0, tier)}`;   // hide も外れる
  const rays = el('div', { class: 'rays' }), burst = el('div', { class: 'burst' });
  for (let i = 0; i < (tier >= 3 ? 28 : tier >= 2 ? 16 : 8); i++) {
    const a = Math.random() * 360, d = 120 + Math.random() * 220;
    burst.append(el('i', { style: `--a:${a}deg;--d:${d}px;--t:${0.6 + Math.random() * 0.8}s;--delay:${Math.random() * 0.25}s` }));
  }
  const ivs = Object.values(it?.iv ?? {}) as number[];
  const avg = ivs.length ? Math.round(ivs.reduce((a, b) => a + b, 0) / ivs.length) : null;
  const info = itemInfo(key);
  const c = el('div', { class: 'rcard' },
    el('div', { class: 'rtop' }, el('span', { class: 'rlbl' }, why === 'buy' ? 'PURCHASED' : why === 'reward' ? 'REWARD' : 'CRAFTED'), el('span', { class: 'rcount' }, queue.length > 1 ? `${idx + 1} / ${queue.length}` : '')),
    el('div', { class: 'rl' },
      el('div', { class: 'rico' }, el('img', { src: icon(key, itemName(key)), alt: '' })),
      el('h2', {}, itemName(key) + (n > 1 ? ` ×${n}` : '')),
      r !== undefined ? el('div', { class: 'rbadge' }, RARITY[r]) : el('div', { class: 'rbadge mat' }, it?.part ? '標準品' : '素材'),
      avg !== null ? el('div', { class: 'rscore' }, el('span', {}, '個体値'), el('b', { 'data-to': String(avg) }, '0'), el('small', {}, '/100')) : null),
    el('div', { class: 'rinfo' }, info),
    el('div', { class: 'racts' },
      idx < queue.length - 1 ? el('button', { class: 'pri', onclick: () => { idx++; card(); } }, `次へ（あと${queue.length - idx - 1}）`) : null,
      idx < queue.length - 1 ? el('button', { onclick: close }, 'まとめて閉じる') : el('button', { class: 'pri', onclick: close }, 'OK'),
    ),
    el('p', { class: 'rdest' }, why ? (dest === 'cargo' ? '倉庫がいっぱいなので、戦利品・物資保管庫に入れました' : '物資保管倉庫に入れました')
      : dest === 'cargo' ? '手元（戦利品・物資保管庫）に入れました' : '手元がいっぱいなので、物資保管倉庫に入れました'));
  ov.append(rays, burst, c);
  ov.onclick = e => { if (e.target === ov && performance.now() - openedAt > 700) { if (idx < queue.length - 1) { idx++; card(); } else close(); } };
  // 個体値の数字を0から数え上げる
  const sc = c.querySelector<HTMLElement>('.rscore b');
  if (sc) { const to = Number(sc.dataset.to), t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 900); sc.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); }; setTimeout(() => requestAnimationFrame(step), 450); }
  setTimeout(() => sfx(tier >= 3 ? 'discover' : tier === 2 ? 'pickup' : 'ui_ok'), 300);
  if (tier >= 4) setTimeout(() => sfx('kill'), 450);
}
