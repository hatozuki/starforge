/**
 * 設定画面の「スキン」「レベル・実績」ページ。
 * スキンは柄ごとにまとめて並べ、持っている物は選べる。持っていない物は手に入れ方を出す。
 */
import { ACHIEVEMENTS, COLORWAYS, LEVEL_SKINS, LV_SKIN_EVERY, RARITY_LV, SERIES, SKINS, levelSkinAt, lvFuel, lvHp, skinDef, skinHow } from '../shared/progress';
import { RARITY, RARITY_COLOR } from '../shared/defs';
import { S, el } from './state';
import { skinUrl } from './skins';

const TIER = ['よく出る', 'ふつう', '少ない', 'まれ', 'とてもまれ'];
const SRC = { level: 'レベル報酬', drop: 'ドロップ', ach: '実績' } as const;
let filter: 'all' | 'own' | 'lock' = 'all';

/** 画像は見えてから描く（200枚を一度に作らない） */
const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { const im = e.target as HTMLImageElement; io!.unobserve(im); void skinUrl(Number(im.dataset.skin), 96).then(u => { im.src = u; }); }
}, { rootMargin: '200px' }) : null;
function thumb(id: number, cls = 'skthumb') {
  const im = el('img', { class: cls, alt: '', 'data-skin': String(id) }) as HTMLImageElement;
  if (io) io.observe(im); else void skinUrl(id, 96).then(u => { im.src = u; });
  return im;
}

export function skinsPage(body: HTMLElement, send: (id: number) => void) {
  const own = new Set(S.prof.skins ?? []), sel = S.prof.skin ?? -1;
  const head = el('div', { class: 'skhead' },
    el('div', {}, el('b', {}, `${own.size}`), el('span', {}, ` / ${SKINS.length} 種類`)),
    el('div', { class: 'segs' }, ...(['all', 'own', 'lock'] as const).map(f => el('button', { class: filter === f ? 'on' : '', onclick: () => { filter = f; skinsPage(body, send); } }, { all: 'すべて', own: '持っている', lock: 'まだ' }[f]))));
  body.textContent = '';
  body.append(head, el('p', { class: 'note' }, 'スキンはレベル報酬（5レベルごと）・敵や宝箱からのドロップ（スキンデータ）・実績で手に入ります。持っているスキンを押すと、その見た目で出撃します。'));
  // 標準（機体カラー）
  const std = el('button', { class: 'skcard' + (sel === -1 ? ' sel' : ''), onclick: () => send(-1) },
    el('img', { class: 'skthumb', alt: '', src: `assets/ships/frame_${S.color}_128.png` }), el('b', {}, '標準塗装（機体カラー）'), el('small', {}, 'パイロットの機体カラー'));
  if (filter !== 'lock') body.append(el('div', { class: 'skgrid' }, std));
  for (const sr of SERIES) {
    const list = SKINS.filter(k => k.series === sr.id && (filter === 'all' || (filter === 'own') === own.has(k.id)));
    if (!list.length) continue;
    const got = SKINS.filter(k => k.series === sr.id && own.has(k.id)).length;
    body.append(el('h3', { class: 'skser' }, el('span', {}, sr.name), el('small', {}, `${SRC[sr.src]}・${TIER[sr.tier]}　${got}/10`)));
    body.append(el('div', { class: 'skgrid' }, ...list.map(k => {
      const has = own.has(k.id);
      return el('button', { class: 'skcard' + (has ? '' : ' lock') + (sel === k.id ? ' sel' : ''), title: has ? k.name : skinHow(k.id), onclick: () => { if (has) send(k.id); } },
        thumb(k.id), el('b', {}, COLORWAYS[k.color].name), el('small', {}, has ? (sel === k.id ? '使用中' : '押して使う') : skinHow(k.id)));
    })));
  }
}

export function growthPage(body: HTMLElement) {
  const P = S.prof, lv = P.lv ?? 1, st = P.stats ?? {}, done = new Set(P.ach ?? []);
  const nextSkinLv = Math.ceil((lv + 1) / LV_SKIN_EVERY) * LV_SKIN_EVERY, ns = levelSkinAt(nextSkinLv);
  body.textContent = '';
  body.append(el('div', { class: 'lvcard' },
    el('div', { class: 'lvbig' }, el('small', {}, 'LEVEL'), el('b', {}, String(lv))),
    el('div', { class: 'lvinfo' },
      el('div', { class: 'xpbar' }, el('i', { style: `width:${(100 * (P.xp ?? 0)) / Math.max(1, P.next ?? 1)}%` })),
      el('small', {}, `次のレベルまで ${(P.next ?? 0) - (P.xp ?? 0)} XP（${P.xp ?? 0} / ${P.next ?? 0}）`),
      el('p', {}, `レベルのおまけ: 基礎体力 +${lvHp(lv)}・燃料のもち +${Math.round((lvFuel(lv) - 1) * 1000) / 10}%`),
      ns !== undefined && LEVEL_SKINS.includes(ns) ? el('p', { class: 'note' }, `レベル${nextSkinLv}でスキン「${skinDef(ns)!.name}」がもらえます`) : null)));
  body.append(el('h3', { class: 'skser' }, el('span', {}, 'レア度の安全レベル')));
  body.append(el('div', { class: 'safetbl' }, ...RARITY.map((r, i) => el('div', { class: lv >= RARITY_LV[i] ? 'ok' : 'ng' },
    el('b', { style: `color:${RARITY_COLOR[i]}` }, r), el('span', {}, `Lv${RARITY_LV[i]}〜`), el('small', {}, lv >= RARITY_LV[i] ? '安全' : '撃墜で落とす')))));
  body.append(el('p', { class: 'note' }, '安全レベルに届いていないレア度の部品は、撃墜されると装備中でもメモリーバンクの中でもその場に落としてしまいます。'));
  body.append(el('h3', { class: 'skser' }, el('span', {}, '実績'), el('small', {}, `${done.size} / ${ACHIEVEMENTS.length}`)));
  const ratio = (a: typeof ACHIEVEMENTS[number]) => Math.min(1, (st[a.stat] ?? 0) / a.need);
  const list = [...ACHIEVEMENTS].sort((a, b) => Number(done.has(a.id)) - Number(done.has(b.id)) || ratio(b) - ratio(a));
  body.append(el('div', { class: 'achlist' }, ...list.map(a => {
    const v = Math.min(a.need, st[a.stat] ?? 0), ok = done.has(a.id);
    return el('div', { class: 'ach' + (ok ? ' done' : '') }, thumb(a.skin, 'achthumb'),
      el('div', {}, el('b', {}, (ok ? '✓ ' : '') + a.name), el('small', {}, a.desc),
        el('div', { class: 'achbar' }, el('i', { style: `width:${(100 * v) / a.need}%` })), el('small', { class: 'achn' }, `${v.toLocaleString()} / ${a.need.toLocaleString()}　報酬: スキン「${skinDef(a.skin)!.name}」`)));
  })));
}
