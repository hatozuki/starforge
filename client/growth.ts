/**
 * 設定画面の「スキン」「レベル・実績」ページ。
 * スキンは柄ごとにまとめて並べ、持っている物は選べる。持っていない物は手に入れ方を出す。
 */
import { EVOLVE_AT, SHINY_RATE, TIER_COLOR, TIER_JA, TIER_PERKS, FX_JA, seriesOf, ACHIEVEMENTS, COLORWAYS, LEVEL_SKINS, LV_SKIN_EVERY, RARITY_LV, SERIES, SKINS, SKIN_DROP, XP, levelSkinAt, lvCredits, lvFuel, lvHp, skinDef, skinHow, xpToNext } from '../shared/progress';
import { RARITY, RARITY_COLOR } from '../shared/defs';
import { S, el } from './state';
import { skinUrl, startPreview } from './skins';

const SRC = { level: 'レベル報酬', drop: 'ドロップ', ach: '実績' } as const;
let filter: 'all' | 'own' | 'lock' = 'all';

/** 画像は見えてから描く（200枚を一度に作らない） */
const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { const im = e.target as HTMLImageElement; io!.unobserve(im); void skinUrl(Number(im.dataset.skin), 96, im.dataset.shiny === '1').then(u => { im.src = u; }); }
}, { rootMargin: '200px' }) : null;
function thumb(id: number, cls = 'skthumb', shiny = false) {
  const im = el('img', { class: cls, alt: '', 'data-skin': String(id), 'data-shiny': shiny ? '1' : '' }) as HTMLImageElement;
  if (io) io.observe(im); else void skinUrl(id, 96, shiny).then(u => { im.src = u; });
  return im;
}

let stopPv: (() => void) | null = null, pvStage = 1;
export function skinsPage(body: HTMLElement, send: (id: number) => void) {
  const own = new Set(S.prof.skins ?? []), sel = S.prof.skin ?? -1;
  const info = new Map((S.prof.skinInfo ?? []).map(r => [r[0], r]));
  const head = el('div', { class: 'skhead' },
    el('div', {}, el('b', {}, `${own.size}`), el('span', {}, ` / ${SKINS.length} 種類`), el('small', { class: 'note' }, `　輝く個体 ${[...info.values()].filter(r => r[1]).length}`)),
    el('div', { class: 'segs' }, ...(['all', 'own', 'lock'] as const).map(f => el('button', { class: filter === f ? 'on' : '', onclick: () => { filter = f; skinsPage(body, send); } }, { all: 'すべて', own: '持っている', lock: 'まだ' }[f]))));
  body.textContent = '';
  // ショーケース: 機体が動き、ゲームと同じエフェクトが見られる
  const pv = el('div', { class: 'skshow' });
  const show = (id: number) => {
    stopPv?.(); stopPv = null; pv.textContent = ''; pvStage = 1;
    if (id < 0) {
      pv.append(el('div', { class: 'skstage' }, el('img', { class: 'skbig', alt: '', src: `assets/ships/frame_${S.color}_256.png` })),
        el('div', { class: 'skinfo' }, el('b', {}, '標準塗装（機体カラー）'), el('small', {}, 'パイロットの機体カラー'), el('p', { class: 'note' }, sel === -1 ? '使用中' : 'もう一度押すと使う')));
      return;
    }
    const k = skinDef(id)!, sr = seriesOf(id), mine = info.get(id), shiny = !!mine?.[1];
    const cv = el('canvas', { class: 'skcanvas', width: '440', height: '260' }) as HTMLCanvasElement;
    stopPv = startPreview(cv, id, shiny, () => pvStage);
    const stageBtns = sr.tier >= 4 ? el('div', { class: 'segs evo' }, el('small', {}, '進化:'), ...[1, 2, 3].map(n => el('button', { class: n === 1 ? 'on' : '', onclick: (e: MouseEvent) => {
      pvStage = n; (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i + 1 === n));
    } }, `${n}${n === 1 ? '' : `（${EVOLVE_AT[n - 1]}撃墜）`}`))) : null;
    pv.append(el('div', { class: 'skstage t' + sr.tier }, cv, el('span', { class: 'tierbadge', style: `background:${TIER_COLOR[sr.tier]}` }, TIER_JA[sr.tier]), shiny ? el('span', { class: 'shinybadge' }, '✦ 輝く個体') : null, stageBtns),
      el('div', { class: 'skinfo' },
        el('b', { style: `color:${TIER_COLOR[sr.tier]}` }, k.name), el('small', {}, `${SRC[sr.src]}　${mine ? `No.${String(mine[2]).padStart(4, '0')}` : ''}`),
        el('p', {}, sr.desc),
        el('ul', { class: 'perks' }, ...TIER_PERKS[sr.tier].map(t => el('li', {}, t === '常に動くエフェクト' && sr.fx !== 'none' ? `エフェクト「${FX_JA[sr.fx]}」` : t)), shiny ? el('li', { class: 'sh' }, '輝く個体（虹色の膜ときらめき）') : null),
        el('p', { class: 'note' }, own.has(id) ? (sel === id ? '✓ 使用中' : '持っています。もう一度押すと使います') : `手に入れ方: ${skinHow(id)}`)));
  };
  let shown = sel; show(sel);
  body.append(head, pv, el('p', { class: 'note' }, `レア度が高いほど中身が増えます（エピック: 常に動くエフェクト／レジェンダリー: 専用の曳光弾・撃墜エフェクト・出撃ワープ／ミシック: 戦闘中に進化・撃墜アナウンス）。同じスキンでも ${Math.round(SHINY_RATE * 100)}% の確率で「輝く個体」になり、手に入れた順の番号（No.）が付きます。`));
  // 標準（機体カラー）
  const std = el('button', { class: 'skcard' + (sel === -1 ? ' sel' : ''), onclick: () => { if (shown === -1) send(-1); else { shown = -1; show(-1); } } },
    el('img', { class: 'skthumb', alt: '', src: `assets/ships/frame_${S.color}_128.png` }), el('b', {}, '標準塗装（機体カラー）'), el('small', {}, 'パイロットの機体カラー'));
  if (filter !== 'lock') body.append(el('div', { class: 'skgrid' }, std));
  for (const tier of [4, 3, 2, 1, 0]) for (const sr of SERIES.filter(x => x.tier === tier)) {
    const list = SKINS.filter(k => k.series === sr.id && (filter === 'all' || (filter === 'own') === own.has(k.id)));
    if (!list.length) continue;
    const got = SKINS.filter(k => k.series === sr.id && own.has(k.id)).length;
    body.append(el('h3', { class: 'skser' }, el('span', {}, el('i', { class: 'tierdot', style: `background:${TIER_COLOR[sr.tier]}` }), el('span', { style: `color:${TIER_COLOR[sr.tier]}` }, `${TIER_JA[sr.tier]}　`), sr.name),
      el('small', {}, `${SRC[sr.src]}${sr.fx !== 'none' ? `・${FX_JA[sr.fx]}` : ''}　${got}/10`)));
    body.append(el('div', { class: 'skgrid' }, ...list.map(k => {
      const has = own.has(k.id), mine = info.get(k.id);
      const b = el('button', { class: 'skcard t' + sr.tier + (has ? '' : ' lock') + (sel === k.id ? ' sel' : '') + (mine?.[1] ? ' shiny' : ''), title: has ? k.name : skinHow(k.id), onclick: () => { if (has && shown === k.id) send(k.id); else { shown = k.id; show(k.id); pv.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } } },
        thumb(k.id, 'skthumb', !!mine?.[1]), el('b', {}, COLORWAYS[k.color].name), el('small', {}, has ? (sel === k.id ? '使用中' : `No.${String(mine?.[2] ?? 0).padStart(4, '0')}`) : 'まだ持っていない'));
      if (mine?.[1]) b.append(el('span', { class: 'shinytag' }, '✦'));
      return b;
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
  // ---- 経験値の手に入れ方 ----
  body.append(el('h3', { class: 'skser' }, el('span', {}, '経験値の手に入れ方'), el('small', {}, 'Lv の高い敵・ダンジョンほど多い')));
  const src: [string, string, string][] = [
    ['ふつうの敵を倒す', `${XP.enemy(14, 1, false)}〜${XP.enemy(200, 10, false)} XP`, 'とどめを刺した人に入る。ハザードの奥・高Lvのダンジョンほど多い'],
    ['ボスを倒す', `${XP.enemy(600, 1, true)}〜${XP.enemy(760, 10, true)} XP`, 'ダンジョンの部屋にいる全員に入る'],
    ['ダンジョンを攻略', `${XP.clear(1)}〜${XP.clear(10)} XP`, 'ボスを倒した時、部屋にいる全員に入る（Lv1〜10のダンジョン）'],
    ['プレイヤーを倒す', `${XP.player} XP`, 'ハザードエリアでの対人戦'],
    ['製作する', `1回 ${XP.craft} XP`, '中間素材の製作でも入る'],
  ];
  body.append(el('div', { class: 'xpsrc' }, ...src.map(([a, b, c]) => el('div', {}, el('b', {}, a), el('span', {}, b), el('small', {}, c)))));
  // ---- レベルのロードマップ ----
  body.append(el('h3', { class: 'skser' }, el('span', {}, 'レベルでもらえる物・強くなる所'), el('small', {}, '★ = 大きな節目')));
  const rows: number[] = [];
  for (let l = Math.max(2, lv - 2); l <= lv + 12; l++) rows.push(l);
  for (const m of [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 150, 200]) if (m > lv + 12) rows.push(m);
  const total = (l: number) => { let t = 0; for (let i = 1; i < l; i++) t += xpToNext(i); return t; };
  const myTotal = total(lv) + (P.xp ?? 0);
  body.append(el('div', { class: 'road' }, ...rows.map(l => {
    const got: HTMLElement[] = [];
    got.push(el('span', { class: 'rw cr' }, `${lvCredits(l).toLocaleString()} cr`));
    const sk = levelSkinAt(l); if (sk !== undefined) got.push(el('span', { class: 'rw sk' }, `スキン「${skinDef(sk)!.name}」`));
    else if (l % LV_SKIN_EVERY === 0) got.push(el('span', { class: 'rw' }, 'スキン（レベル報酬はすべて受け取り済みの範囲）'));
    const ri = RARITY_LV.indexOf(l as never); if (ri > 0) got.push(el('span', { class: 'rw safe', style: `border-color:${RARITY_COLOR[ri]};color:${RARITY_COLOR[ri]}` }, `${RARITY[ri]}が安全に`));
    if (lvHp(l) > lvHp(l - 1)) got.push(el('span', { class: 'rw hp' }, `基礎体力 +1（計+${lvHp(l)}）`));
    const ach = ACHIEVEMENTS.find(a => a.stat === 'lv' && a.need === l); if (ach) got.push(el('span', { class: 'rw sk' }, `実績「${ach.name}」→スキン`));
    const big = ri > 0 || !!ach || l % 25 === 0, done = l <= lv, now = l === lv + 1;
    const need = total(l) - myTotal;
    return el('div', { class: 'rd' + (done ? ' done' : '') + (now ? ' now' : '') + (big ? ' big' : '') },
      el('div', { class: 'rdl' }, el('b', {}, `${big ? '★' : ''}Lv${l}`), el('small', {}, done ? '達成' : `あと ${need.toLocaleString()} XP`)),
      el('div', { class: 'rdr' }, ...got, el('span', { class: 'rw fu' }, `燃料のもち +${Math.round((lvFuel(l) - 1) * 1000) / 10}%`)));
  })));
  body.append(el('p', { class: 'note' }, `毎レベル: クレジット（20＋レベル×10）・燃料のもち +0.3%。約3レベルごとに基礎体力 +1。5レベルごとにスキン。スキンは敵（${SKIN_DROP.enemy * 100}%）・ボス（${SKIN_DROP.boss * 100}%）・宝箱（${SKIN_DROP.chest * 100}%）からも出ます。`));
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
