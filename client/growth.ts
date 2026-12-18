/**
 * 設定画面の「スキン」「レベル・実績」ページ。
 * スキンは柄ごとにまとめて並べ、持っている物は選べる。持っていない物は手に入れ方を出す。
 */
import { TRAIT_DESC, TRAIT_JA, ACC_CATS, type AccCat, PET_EMOTES, canEmote, ACCS, ACC_BASES, ACC_SPOT_POS, DECO_MAX, accDef, accHow, accPrice, cleanDeco, type Deco, dailyCos, PETS, PET_KINDS, PET_TIER_PERKS, petDef, petHow, petPrice, skinPrice, levelSkinsAt, levelPetsAt, EVOLVE_AT, SHINY_RATE, TIER_COLOR, TIER_JA, TIER_PERKS, FX_JA, seriesOf, ACHIEVEMENTS, COLORWAYS, RARITY_LV, SERIES, SKINS, SKIN_DROP, XP, lvCredits, lvFuel, lvHp, skinDef, skinHow, xpToNext } from '../shared/progress';
import { RARITY, RARITY_COLOR } from '../shared/defs';
import { S, el } from './state';
import { skinUrl, startPreview } from './skins';
import { decoAt, drawDecos, paintPet, petUrl, startPetPreview } from './pets';
import { accUrl } from './accs';
import { affBar } from './emotes';

const SRC = { level: 'レベル報酬', drop: 'ドロップ', ach: '実績', shop: 'ショップ' } as const;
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

let stopPv: (() => void) | null = null, pvStage = 1, shown: number | null = null, tierF = -1, listTop = 0;
/**
 * スキン画面: 左に一覧（レア度と持っている／まだで絞り込み）、右に選んだスキンの詳細（動く見本・特典・使うボタン）。
 * カードを押すと右に出る。使うのは右の「使う」ボタン
 */
export function skinsPage(body: HTMLElement, send: (id: number) => void) {
  const own = new Set(S.prof.skins ?? []), sel = S.prof.skin ?? -1;
  const info = new Map((S.prof.skinInfo ?? []).map(r => [r[0], r]));
  if (shown === null) shown = sel;
  stopPv?.(); stopPv = null; stopPet?.(); stopPet = null;
  body.textContent = ''; body.classList.add('skpage');
  const rerender = () => { listTop = list.scrollTop; skinsPage(body, send); };

  /* ---------- 左: 一覧 ---------- */
  const list = el('div', { class: 'sklist' });
  const nShiny = [...info.values()].filter(r => r[1]).length;
  list.append(el('div', { class: 'sktop' }, el('div', { class: 'skbar' },
    el('div', { class: 'skcount' }, el('b', {}, `${own.size}`), el('span', {}, ` / ${SKINS.length}`), nShiny ? el('em', {}, `✦ 輝く個体 ${nShiny}`) : null),
    el('div', { class: 'segs' }, ...(['all', 'own', 'lock'] as const).map(f => el('button', { class: filter === f ? 'on' : '', onclick: () => { filter = f; rerender(); } }, { all: 'すべて', own: '持っている', lock: 'まだ' }[f])))),
    el('div', { class: 'sktiers' }, ...[-1, 4, 3, 2, 1, 0].map(t => el('button', { class: 'tch' + (tierF === t ? ' on' : ''), style: t >= 0 ? `--tc:${TIER_COLOR[t]}` : '', onclick: () => { tierF = t; rerender(); } },
      t >= 0 ? el('i', {}) : null, t < 0 ? '全レア度' : TIER_JA[t])))));
  const card = (id: number, img: HTMLElement, name: string, sub: string, cls: string, tc: string) => {
    const b = el('button', { class: 'skcard ' + cls + (shown === id ? ' cur' : '') + (sel === id ? ' sel' : ''), style: `--tc:${tc}`, onclick: () => { shown = id; rerender(); } }, img, el('b', {}, name), el('small', {}, sub));
    if (sel === id) b.append(el('span', { class: 'eq' }, '使用中'));
    return b;
  };
  if (filter !== 'lock' && tierF < 0) list.append(el('h3', { class: 'skser' }, el('span', {}, '標準'), el('small', {}, '')),
    el('div', { class: 'skgrid' }, card(-1, el('img', { class: 'skthumb', alt: '', src: `assets/ships/frame_${S.color}_128.png` }), '機体カラー', 'いつでも使える', '', '#7fd4ff')));
  for (const tier of [4, 3, 2, 1, 0]) {
    if (tierF >= 0 && tierF !== tier) continue;
    for (const sr of SERIES.filter(x => x.tier === tier)) {
      const items = SKINS.filter(k => k.series === sr.id && (filter === 'all' || (filter === 'own') === own.has(k.id)));
      if (!items.length) continue;
      const got = SKINS.filter(k => k.series === sr.id && own.has(k.id)).length;
      list.append(el('h3', { class: 'skser', style: `--tc:${TIER_COLOR[tier]}` },
        el('span', {}, el('i', { class: 'tierdot' }), sr.name, el('small', { class: 'tn' }, TIER_JA[tier])),
        el('small', {}, `${SRC[sr.src]}${sr.fx !== 'none' ? `・${FX_JA[sr.fx]}` : ''}　${got}/10`)));
      list.append(el('div', { class: 'skgrid' }, ...items.map(k => {
        const has = own.has(k.id), mine = info.get(k.id), sh = !!mine?.[1];
        const c = card(k.id, thumb(k.id, 'skthumb', sh), COLORWAYS[k.color].name, has ? `No.${String(mine?.[2] ?? 0).padStart(4, '0')}` : '未入手', (has ? '' : 'lock') + (sh ? ' shiny' : ''), TIER_COLOR[tier]);
        if (sh) c.append(el('span', { class: 'shinytag' }, '✦'));
        if (!has) c.append(el('span', { class: 'locktag' }, '🔒'));
        return c;
      })));
    }
  }
  if (list.querySelectorAll('.skcard').length === 0) list.append(el('p', { class: 'note' }, '当てはまるスキンはありません'));

  /* ---------- 右: 詳細 ---------- */
  const side = el('div', { class: 'skside' }), id = shown;
  if (id < 0) {
    side.append(el('div', { class: 'skstage' }, el('img', { class: 'skbig', alt: '', src: `assets/ships/frame_${S.color}_256.png` })),
      el('h2', { class: 'skname' }, '機体カラー'), el('p', { class: 'skdesc' }, 'パイロット設定で選んだ色の標準機体'),
      sel === -1 ? el('div', { class: 'skuse on' }, '✓ 使用中') : el('button', { class: 'skuse', onclick: () => send(-1) }, 'これを使う'));
  } else {
    const k = skinDef(id)!, sr = seriesOf(id), mine = info.get(id), has = own.has(id), shiny = !!mine?.[1], tc = TIER_COLOR[sr.tier];
    const cv = el('canvas', { class: 'skcanvas', width: '440', height: '260' }) as HTMLCanvasElement;
    pvStage = 1; stopPv = startPreview(cv, id, shiny, () => pvStage);
    const evo = sr.tier >= 4 ? el('div', { class: 'evo' }, ...[1, 2, 3].map(n => el('button', { class: n === 1 ? 'on' : '', onclick: (e: MouseEvent) => {
      pvStage = n; (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i + 1 === n));
    } }, n === 1 ? '進化1' : `進化${n}（${EVOLVE_AT[n - 1]}撃墜）`))) : null;
    side.append(
      el('div', { class: 'skstage', style: `--tc:${tc}` }, cv, shiny ? el('span', { class: 'shinybadge' }, '✦ 輝く個体') : null),
      ...(evo ? [evo] : []),
      el('div', { class: 'skmeta' }, el('span', { class: 'tierbadge', style: `background:${tc}` }, TIER_JA[sr.tier]), el('small', {}, `${SRC[sr.src]}${mine ? `　No.${String(mine[2]).padStart(4, '0')}` : ''}`)),
      el('h2', { class: 'skname', style: `color:${tc}` }, sr.name, el('span', {}, `「${COLORWAYS[k.color].name}」`)),
      el('p', { class: 'skdesc' }, sr.desc),
      has ? (sel === id ? el('div', { class: 'skuse on' }, '✓ 使用中') : el('button', { class: 'skuse', onclick: () => send(id) }, 'このスキンを使う'))
        : el('div', { class: 'skhow' }, el('b', {}, '🔒 手に入れ方'), el('span', {}, skinHow(id)), skinPrice(id) ? buyBtn('skin', id, skinPrice(id)) : null),
      el('div', { class: 'skperk' }, el('b', {}, 'このスキンの特典'),
        el('ul', {}, ...TIER_PERKS[sr.tier].map(t => el('li', {}, t === '常に動くエフェクト' && sr.fx !== 'none' ? `エフェクト「${FX_JA[sr.fx]}」` : t)), shiny ? el('li', { class: 'sh' }, '輝く個体（虹色の膜ときらめき）') : null)),
      el('p', { class: 'skfoot' }, `レア度が高いほど特典が増えます。同じスキンでも ${Math.round(SHINY_RATE * 100)}% で「輝く個体」になり、手に入れた順の番号が付きます。`));
  }
  body.append(list, side);
  requestAnimationFrame(() => { list.scrollTop = listTop; });
  list.addEventListener('scroll', () => { listTop = list.scrollTop; }, { passive: true });
}

/** 買うボタン（トレーディングポストにいる時だけ押せる） */
function buyBtn(cos: 'skin' | 'pet' | 'acc', id: number, price: number) {
  const today = dailyCos(S.prof.shopDay || undefined); if (!(cos === 'pet' ? today.pets : cos === 'acc' ? today.accs : today.skins).includes(id)) return el('small', { class: 'note' }, '今日は売っていません（日替わり）');
  const here = facHere() === 'trade', short = (S.prof.credits ?? 0) < price;
  const b = el('button', { class: 'skuse buy', onclick: () => { if (!here) return; S.send({ t: 'st', k: 'buyCos', cos, id }); } }, here ? `${price.toLocaleString()} クレジットで買う` : `トレーディングポストで ${price.toLocaleString()} cr`) as HTMLButtonElement;
  b.disabled = !here || short; if (here && short) b.textContent = `クレジットが足りません（${price.toLocaleString()} cr）`;
  return b;
}
let facHere: () => string = () => '';
/** 今いる施設を教えてもらう（ui.ts から） */
export function setFacGetter(f: () => string) { facHere = f; }

let pShown: number | null = null, pFilter: 'all' | 'own' | 'lock' = 'all', pTier = -1, pTop = 0, stopPet: (() => void) | null = null;
/** ペット画面（アウトフィッター）: 左に一覧、右に動く見本・連れて歩くボタン・手に入れ方 */
let petSig = '';
const sigNow = () => JSON.stringify([S.prof.pets, S.prof.petNames, S.prof.pet, pShown, pFilter, pTier]);
/** 名前を入力中で、ペットの中身が変わっていない（描き直さなくてよい） */
export function petTyping(body: HTMLElement) { const a = document.activeElement; return !!a?.classList.contains('petnick') && body.contains(a) && sigNow() === petSig; }
export function petsPage(body: HTMLElement, send: (id: number) => void) {
  const own = new Set(S.prof.pets ?? []), sel = S.prof.pet ?? -1;
  // 名前を入力している間は、ペットの中身が変わっていなければ描き直さない（入力や日本語の変換が消えないように）
  if (pShown === null) pShown = sel >= 0 ? sel : 0;
  petSig = sigNow();
  stopPet?.(); stopPet = null; stopPv?.(); stopPv = null;
  body.textContent = ''; body.classList.add('skpage');
  const rerender = () => { pTop = list.scrollTop; petsPage(body, send); };
  const list = el('div', { class: 'sklist' });
  list.append(el('div', { class: 'sktop' }, el('div', { class: 'skbar' },
    el('div', { class: 'skcount' }, el('b', {}, `${own.size}`), el('span', {}, ` / ${PETS.length}`)),
    el('div', { class: 'segs' }, ...(['all', 'own', 'lock'] as const).map(f => el('button', { class: pFilter === f ? 'on' : '', onclick: () => { pFilter = f; rerender(); } }, { all: 'すべて', own: '持っている', lock: 'まだ' }[f])))),
    el('div', { class: 'sktiers' }, ...[-1, 4, 3, 2, 1, 0].map(t => el('button', { class: 'tch' + (pTier === t ? ' on' : ''), style: t >= 0 ? `--tc:${TIER_COLOR[t]}` : '', onclick: () => { pTier = t; rerender(); } },
      t >= 0 ? el('i', {}) : null, t < 0 ? '全レア度' : TIER_JA[t])))));
  list.append(el('p', { class: 'note' }, 'ペットは機体についてくる仲間です。見た目だけで、攻略や戦闘には何の効果もありません。止まっていると遊び、ほかの人のペットと会うと性格どおりに仲良くしたり、けんかしたりします。'));
  const none = el('button', { class: 'skcard' + (pShown === -1 ? ' cur' : '') + (sel === -1 ? ' sel' : ''), style: '--tc:#7fd4ff', onclick: () => { pShown = -1; rerender(); } }, el('div', { class: 'skthumb petnone' }, '—'), el('b', {}, '連れない'), el('small', {}, ''));
  if (sel === -1) none.append(el('span', { class: 'eq' }, '使用中'));
  if (pFilter !== 'lock' && pTier < 0) list.append(el('div', { class: 'skgrid' }, none));
  for (const k of PET_KINDS) {
    const items = PETS.filter(p => p.kind === k.id && (pTier < 0 || p.tier === pTier) && (pFilter === 'all' || (pFilter === 'own') === own.has(p.id)));
    if (!items.length) continue;
    list.append(el('h3', { class: 'skser' }, el('span', {}, k.name, el('small', { class: 'tn' }, k.cat)), el('small', {}, `${PETS.filter(p => p.kind === k.id && own.has(p.id)).length}/5`)));
    list.append(el('div', { class: 'skgrid' }, ...items.map(p => {
      const has = own.has(p.id), b = el('button', { class: 'skcard' + (has ? '' : ' lock') + (pShown === p.id ? ' cur' : '') + (sel === p.id ? ' sel' : ''), style: `--tc:${TIER_COLOR[p.tier]}`, onclick: () => { pShown = p.id; rerender(); } },
        lazyPet(p.id), el('b', {}, S.prof.petNames?.[p.id] ? `「${S.prof.petNames[p.id]}」` : p.name.replace(/^.*「|」$/g, '')), el('small', {}, has ? TIER_JA[p.tier] : '未入手'));
      if (sel === p.id) b.append(el('span', { class: 'eq' }, '使用中'));
      if (!has) b.append(el('span', { class: 'locktag' }, '🔒'));
      return b;
    })));
  }
  if (list.querySelectorAll('.skcard').length === 0) list.append(el('p', { class: 'note' }, '当てはまるペットはいません'));
  const side = el('div', { class: 'skside' }), id = pShown;
  if (id < 0) side.append(el('h2', { class: 'skname' }, 'ペットを連れない'), el('p', { class: 'skdesc' }, '機体だけで飛びます。'),
    sel === -1 ? el('div', { class: 'skuse on' }, '✓ 使用中') : el('button', { class: 'skuse', onclick: () => send(-1) }, 'ペットを連れない'));
  else {
    const p = petDef(id)!, k = PET_KINDS.find(x => x.id === p.kind)!, has = own.has(id), tc = TIER_COLOR[p.tier];
    const cv = el('canvas', { class: 'skcanvas', width: '440', height: '260' }) as HTMLCanvasElement;
    const shipImg = new Image(); shipImg.src = `assets/ships/frame_${S.color}_128.png`;
    const buddy = (id * 7 + 41) % PETS.length === id ? (id + 1) % PETS.length : (id * 7 + 41) % PETS.length;
    stopPet = startPetPreview(cv, id, shipImg, buddy, () => cleanDeco(S.prof.petDecos?.[id] ?? []));
    side.append(el('div', { class: 'skstage', style: `--tc:${tc}` }, cv),
      el('div', { class: 'skmeta' }, el('span', { class: 'tierbadge', style: `background:${tc}` }, TIER_JA[p.tier]), el('small', {}, `${SRC[p.src]}・${k.cat}`)),
      el('h2', { class: 'skname', style: `color:${tc}` }, S.prof.petNames?.[id] ? `${S.prof.petNames[id]}（${p.kindName}）` : p.kindName, el('span', {}, `「${p.name.replace(/^.*「|」$/g, '')}」`)),
      el('p', { class: 'skdesc' }, k.desc),
      el('p', { class: 'skdesc' }, el('b', {}, `性格: ${TRAIT_JA[k.trait]}`), `　${TRAIT_DESC[k.trait]}`),
      ...(has ? [affBar(id), el('small', { class: 'note' }, `このペットと使えるエモート: ${PET_EMOTES.filter(e => canEmote(e.id, S.prof.petAff?.[id] ?? 0, S.prof.emotes ?? [])).length} / ${PET_EMOTES.length}（連れて歩くと好感度が上がって増えます。T キー・エモートボタンで使えます）`), petNameBox(id), el('button', { class: 'skuse deco', onclick: () => openDecoEditor(id) }, `🎀 アクセサリーを付ける（${cleanDeco(S.prof.petDecos?.[id] ?? []).length}/${DECO_MAX}）`)] : []),
      has ? (sel === id ? el('div', { class: 'skuse on' }, '✓ 連れている') : el('button', { class: 'skuse', onclick: () => send(id) }, 'このペットを連れて歩く'))
        : el('div', { class: 'skhow' }, el('b', {}, '🔒 手に入れ方'), el('span', {}, petHow(id)), petPrice(id) ? buyBtn('pet', id, petPrice(id)) : null),
      el('div', { class: 'skperk' }, el('b', {}, 'このレア度の見た目'), el('ul', {}, ...PET_TIER_PERKS.slice(0, p.tier + 1).map(t => el('li', {}, t.replace(/^＋/, ''))))),
      el('p', { class: 'skfoot' }, 'ペットは見た目だけです。ほかのプレイヤーにも見えます。'));
  }
  body.append(list, side);
  requestAnimationFrame(() => { list.scrollTop = pTop; });
  list.addEventListener('scroll', () => { pTop = list.scrollTop; }, { passive: true });
}
/**
 * ペットの小さな絵。300匹をいちどに描くと重いので、画面に見えた物から少しずつ描く（描いた絵は覚えておく）
 */
const drawn = new Set<string>();
type LazyKind = 'pet' | 'acc';
const urlOf = (k: LazyKind, id: number) => (k === 'pet' ? petUrl(id) : accUrl(id));
let petQ: { k: LazyKind; id: number; img: HTMLImageElement }[] = [], petQOn = false;
const petObs = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { const img = e.target as HTMLImageElement; petObs!.unobserve(img); petQ.push({ k: img.dataset.lk as LazyKind, id: Number(img.dataset.lid), img }); }
  if (petQ.length && !petQOn) { petQOn = true; requestAnimationFrame(drainPets); }
}, { rootMargin: '200px' }) : null;
function drainPets() {
  const t0 = performance.now();
  while (petQ.length && performance.now() - t0 < 8) { const q = petQ.shift()!; if (q.img.isConnected) { q.img.src = urlOf(q.k, q.id); drawn.add(q.k + q.id); } }   // 1フレームに8ミリ秒まで
  if (petQ.length) requestAnimationFrame(drainPets); else petQOn = false;
}
/** 見えた時に描く小さな絵（ペット・アクセサリー） */
function lazyImg(k: LazyKind, id: number, cls = 'skthumb') {
  const img = el('img', { class: cls, alt: '' }) as HTMLImageElement;
  if (drawn.has(k + id) || !petObs) { img.src = urlOf(k, id); drawn.add(k + id); } else { img.dataset.lk = k; img.dataset.lid = String(id); petObs.observe(img); }
  return img;
}
const lazyPet = (id: number) => lazyImg('pet', id);
/** 入力中の名前（画面が描き直されても消えないように覚えておく） */
let nickDraft: { id: number; v: string; focus: boolean; at: number } | null = null;
/** ペットの名前をつける欄（10文字まで。空にすると名前なし。ほかの人にも見える） */
function petNameBox(id: number) {
  const cur = S.prof.petNames?.[id] ?? '';
  const d = nickDraft && nickDraft.id === id ? nickDraft : null;
  const inp = el('input', { class: 'petnick', maxlength: '10', placeholder: '名前（10文字まで）', value: d ? d.v : cur, 'aria-label': 'ペットの名前', enterkeyhint: 'done' }) as HTMLInputElement;
  const save = () => { const v = inp.value.trim(); nickDraft = null; if (v !== cur) S.send({ t: 'act', k: 'petName', id, name: v }); };
  inp.oninput = () => { nickDraft = { id, v: inp.value, focus: true, at: Date.now() }; };
  inp.onfocus = () => { nickDraft = { id, v: inp.value, focus: true, at: Date.now() }; };
  inp.onblur = () => { if (nickDraft?.id === id) nickDraft.focus = false; };
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) save(); };   // 日本語の変換を決める Enter では送らない
  inp.onkeyup = e => e.stopPropagation(); inp.onkeypress = e => e.stopPropagation();
  if (d?.focus) requestAnimationFrame(() => { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n); });   // 描き直されても入力を続けられる
  return el('div', { class: 'petnamebox' }, el('b', {}, '名前'), inp, el('button', { onclick: save }, cur ? '変える' : 'つける'));
}
/** トレーディングポストの「スキン・ペット」: ショップで買えるスキンとペットの一覧 */
export function cosShopPage(body: HTMLElement) {
  const ownS = new Set(S.prof.skins ?? []), ownP = new Set(S.prof.pets ?? []);
  body.textContent = '';
  const today = dailyCos(S.prof.shopDay || undefined);
  body.append(el('p', { class: 'note' }, '今日のスキン・ペット・アクセサリー（品ぞろえは毎日 日本時間の0時に入れ替わります）。買うとすぐ手に入り、アウトフィッターの「スキン」「ペット」で使えます（見た目だけ。強さは変わりません）。'));
  const card = (img: HTMLElement, name: string, sub: string, tier: number, price: number, own: boolean, buy: () => void) => el('div', { class: 'scard', style: `--rc:${TIER_COLOR[tier]}` },
    el('div', { class: 'shead' }, img, el('div', {}, el('b', {}, name), el('small', {}, `${TIER_JA[tier]}・${sub}　${price.toLocaleString()} cr`))),
    el('div', { class: 'sbtns' }, own ? el('span', { class: 'owned' }, '✓ 持っている') : (() => { const b = el('button', { class: 'pri', onclick: buy }, '買う') as HTMLButtonElement; b.disabled = (S.prof.credits ?? 0) < price; return b; })()));
  body.append(el('h3', {}, 'ペット'));
  const gp = el('div', { class: 'sellgrid' });
  for (const p of today.pets.map(id => petDef(id)!)) gp.append(card(el('img', { class: 'sicon', src: petUrl(p.id), alt: '' }), p.name, PET_KINDS.find(k => k.id === p.kind)!.cat, p.tier, petPrice(p.id), ownP.has(p.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'pet', id: p.id })));
  body.append(gp, el('h3', {}, 'スキン'));
  const gs = el('div', { class: 'sellgrid' });
  for (const k of today.skins.map(id => skinDef(id)!)) gs.append(card(thumb(k.id, 'sicon'), k.name, '機体の見た目', k.tier, skinPrice(k.id), ownS.has(k.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'skin', id: k.id })));
  body.append(gs, el('h3', {}, 'ペットのアクセサリー'));
  const ownA = new Set(S.prof.accs ?? []), ga = el('div', { class: 'sellgrid' });
  for (const a of today.accs.map(id => accDef(id)!)) ga.append(card(el('img', { class: 'sicon', src: accUrl(a.id), alt: '' }), a.name, `${a.spot}に付ける`, a.tier, accPrice(a.id), ownA.has(a.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'acc', id: a.id })));
  body.append(ga, el('h3', {}, 'ペットのエモート（いつでも買えます）'));
  const ownE = new Set(S.prof.emotes ?? []), ge = el('div', { class: 'sellgrid' });
  for (const e of PET_EMOTES.filter(x => x.src === 'shop')) ge.append(card(el('span', { class: 'sicon emoicon' }, e.icon), e.name, e.desc, e.need >= 6000 ? 2 : e.need >= 3000 ? 1 : 0, e.need, ownE.has(e.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'emote', id: e.id })));
  body.append(ge);
}

let edCat: AccCat = '帽子・頭';
let aShown = 0, aFilter: 'all' | 'own' | 'lock' = 'all', aTop = 0, aCat: AccCat = '帽子・頭';
/** アクセサリー画面（アウトフィッター）: 集めたアクセサリーの一覧と手に入れ方。付けるのはペット画面で */
export function accsPage(body: HTMLElement) {
  const own = new Set(S.prof.accs ?? []);
  stopPet?.(); stopPet = null; stopPv?.(); stopPv = null;
  body.textContent = ''; body.classList.add('skpage');
  const rerender = () => { aTop = list.scrollTop; accsPage(body); };
  const list = el('div', { class: 'sklist' });
  list.append(el('div', { class: 'sktop' }, el('div', { class: 'skbar' },
    el('div', { class: 'skcount' }, el('b', {}, `${own.size}`), el('span', {}, ` / ${ACCS.length}`)),
    el('div', { class: 'segs' }, ...(['all', 'own', 'lock'] as const).map(f => el('button', { class: aFilter === f ? 'on' : '', onclick: () => { aFilter = f; rerender(); } }, { all: 'すべて', own: '持っている', lock: 'まだ' }[f])))),
    el('div', { class: 'acccats' }, ...ACC_CATS.map(c => el('button', { class: aCat === c ? 'on' : '', onclick: () => { aCat = c; aTop = 0; rerender(); } }, c, el('small', {}, ` ${ACCS.filter(a => a.cat === c && own.has(a.id)).length}/${ACCS.filter(a => a.cat === c).length}`))))));
  list.append(el('p', { class: 'note' }, `ペットに付けるアクセサリーです（見た目だけ）。付ける・位置を動かすのは「ペット」の画面の「アクセサリーを付ける」から。1匹に${DECO_MAX}つまで付けられ、ペットごとに保存されます。`));
  for (const b of ACC_BASES) {
    if (ACCS[ACC_BASES.indexOf(b) * 4].cat !== aCat) continue;
    const items = ACCS.filter(a => a.base === b.id && (aFilter === 'all' || (aFilter === 'own') === own.has(a.id)));
    if (!items.length) continue;
    list.append(el('h3', { class: 'skser' }, el('span', {}, b.name, el('small', { class: 'tn' }, b.spot)), el('small', {}, `${ACCS.filter(a => a.base === b.id && own.has(a.id)).length}/4`)));
    list.append(el('div', { class: 'skgrid' }, ...items.map(a => {
      const has = own.has(a.id), c = el('button', { class: 'skcard' + (has ? '' : ' lock') + (aShown === a.id ? ' cur' : ''), style: `--tc:${TIER_COLOR[a.tier]}`, onclick: () => { aShown = a.id; rerender(); } },
        lazyImg('acc', a.id), el('b', {}, a.name.replace(/^.*「|」$/g, '')), el('small', {}, has ? TIER_JA[a.tier] : '未入手'));
      if (!has) c.append(el('span', { class: 'locktag' }, '🔒'));
      return c;
    })));
  }
  if (accDef(aShown)?.cat !== aCat) aShown = ACCS.find(x => x.cat === aCat)!.id;
  const a = accDef(aShown)!, has = own.has(a.id), tc = TIER_COLOR[a.tier];
  const side = el('div', { class: 'skside' },
    el('div', { class: 'skstage', style: `--tc:${tc}` }, el('img', { class: 'accbig', src: accUrl(a.id), alt: '' })),
    el('div', { class: 'skmeta' }, el('span', { class: 'tierbadge', style: `background:${tc}` }, TIER_JA[a.tier]), el('small', {}, `${{ level: 'レベル報酬', ach: '実績', shop: 'ショップ' }[a.src]}・${a.cat}・${a.spot === '持ち物' ? '持たせる' : a.spot + 'に付ける'}`)),
    el('h2', { class: 'skname', style: `color:${tc}` }, a.baseName, el('span', {}, `「${a.name.replace(/^.*「|」$/g, '')}」`)),
    el('p', { class: 'skdesc' }, a.desc),
    has ? el('div', { class: 'skuse on' }, '✓ 持っている（ペットの画面で付けられます）') : el('div', { class: 'skhow' }, el('b', {}, '🔒 手に入れ方'), el('span', {}, accHow(a.id)), accPrice(a.id) ? buyBtn('acc', a.id, accPrice(a.id)) : null),
    el('p', { class: 'skfoot' }, 'アクセサリーは見た目だけです。付けたペットは、ほかのプレイヤーにも見えます。'));
  body.append(list, side);
  requestAnimationFrame(() => { list.scrollTop = aTop; });
  list.addEventListener('scroll', () => { aTop = list.scrollTop; }, { passive: true });
}

// ---------------- アクセサリーを付ける画面 ----------------
/**
 * ペットにアクセサリーを付ける（リヴリーのように、場所・大きさ・向きを自分で決める）
 * 大きく描いたペットの上でアクセサリーを指・マウスで動かし、下のつまみで大きさと回転を変える。保存するとペットごとに残る
 */
export function openDecoEditor(petId: number) {
  document.getElementById('decoEd')?.remove();
  let deco: Deco[] = cleanDeco(S.prof.petDecos?.[petId] ?? []), cur = deco.length ? 0 : -1, dirty = false;
  const own = new Set(S.prof.accs ?? []);
  // ペットは1.55倍で描く（大きなアクセサリーを付けても、はみ出しにくいように余白を取る）。細かい画面でもくっきり見えるよう2倍の解像度で描く
  const W = 340, K = 1.55, CX = W / 2, CY = W / 2 + 6, DPR = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  const cv = el('canvas', { class: 'decocv', width: String(W * DPR), height: String(W * DPR) }) as HTMLCanvasElement, g = cv.getContext('2d')!;
  const draw = () => {
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, W);
    g.strokeStyle = 'rgba(127,212,255,.07)'; g.lineWidth = 1; for (let i = 20; i < W; i += 20) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, W); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
    g.strokeStyle = 'rgba(127,212,255,.16)'; g.beginPath(); g.moveTo(CX, 0); g.lineTo(CX, W); g.moveTo(0, CY); g.lineTo(W, CY); g.stroke();   // 真ん中の目安
    { const q = g.createRadialGradient(CX, CY + 60, 4, CX, CY + 60, 70); q.addColorStop(0, 'rgba(0,0,0,.35)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(CX, CY + 72, 70, 14, 0, 0, 7); g.fill(); }   // 足もとの影
    drawDecos(g, deco, CX, CY, K, K, 0, true);
    g.drawImage(paintPet(petId, 128), CX - 64 * K, CY - 64 * K, 128 * K, 128 * K);
    drawDecos(g, deco, CX, CY, K, K, 0, false);
    if (cur >= 0 && deco[cur]) { const d = deco[cur], t = decoAt(d, CX, CY, K, K, 0), r = 48 * Math.abs(t.sx); g.save(); g.translate(t.x, t.y); g.rotate(t.rot); g.setLineDash([5, 4]); g.strokeStyle = '#7fffb0'; g.lineWidth = 2; g.strokeRect(-r, -r, r * 2, r * 2); g.restore(); }
  };
  const ctl = el('div', { class: 'decoctl' });
  const save = () => { S.send({ t: 'act', k: 'petDeco', id: petId, deco }); dirty = false; close(true); };
  const close = (force = false) => { if (dirty && !force && !confirm('保存していない変更があります。閉じますか？')) return; wrap.remove(); removeEventListener('keydown', key, true); };
  const set = (i: number, k: number, v: number) => { if (!deco[i]) return; deco[i][k] = v; dirty = true; draw(); };
  const renderCtl = () => {
    ctl.textContent = '';
    ctl.append(el('div', { class: 'decochips' }, el('b', {}, `付けている物 ${deco.length}/${DECO_MAX}`), ...deco.map((d, i) => {
      const b = el('button', { class: 'decochip' + (i === cur ? ' on' : ''), style: `--tc:${TIER_COLOR[accDef(d[0])?.tier ?? 0]}`, onclick: () => { cur = i; renderCtl(); draw(); } }, el('img', { src: accUrl(d[0]), alt: '' }));
      b.title = accDef(d[0])?.name ?? ''; return b;
    })));
    const d = deco[cur];
    if (d) {
      // つまみ＋−ボタン（指でも細かく合わせられる）。右の数字を押すと元に戻す
      const slider = (label: string, k: number, min: number, max: number, step: number, def: number, fmt: (v: number) => string) => {
        const r = el('input', { type: 'range', min, max, step: 1, value: d[k] }) as HTMLInputElement, out = el('button', { class: 'decoval', title: '元に戻す' }, fmt(d[k]));
        const put = (v: number) => { v = Math.max(min, Math.min(max, Math.round(v))); r.value = String(v); out.textContent = fmt(v); r.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`); set(cur, k, v); };
        r.style.setProperty('--p', `${((d[k] - min) / (max - min)) * 100}%`);
        r.oninput = () => put(Number(r.value)); out.onclick = () => put(def);
        return el('div', { class: 'decorow' }, el('small', {}, label), el('button', { class: 'decostep', onclick: () => put(Number(r.value) - step), 'aria-label': `${label}を下げる` }, '−'), r, el('button', { class: 'decostep', onclick: () => put(Number(r.value) + step), 'aria-label': `${label}を上げる` }, '＋'), out);
      };
      const ad = accDef(d[0]);
      const rm = el('button', { class: 'decorm', onclick: () => { deco.splice(cur, 1); cur = Math.min(cur, deco.length - 1); dirty = true; renderCtl(); draw(); } }, '外す');
      ctl.append(el('div', { class: 'decosel' }, el('div', { class: 'decoselh' }, el('img', { src: accUrl(d[0]), alt: '' }), el('b', { style: `color:${TIER_COLOR[ad?.tier ?? 0]}` }, ad?.name ?? ''), el('small', {}, `${TIER_JA[ad?.tier ?? 0]}・${ad?.cat ?? ''}`), rm),
        slider('大きさ', 3, 30, 220, 5, 100, v => `${v}%`), slider('回転', 4, -180, 180, 5, 0, v => `${v}°`),
        el('div', { class: 'decobtns' },
          el('button', { class: d[5] & 1 ? 'on' : '', onclick: () => { set(cur, 5, d[5] ^ 1); renderCtl(); } }, '↔ 左右反転'),
          el('div', { class: 'decoseg' }, el('button', { class: d[5] & 2 ? '' : 'on', onclick: () => { if (d[5] & 2) { set(cur, 5, d[5] ^ 2); renderCtl(); } } }, 'ペットの前'), el('button', { class: d[5] & 2 ? 'on' : '', onclick: () => { if (!(d[5] & 2)) { set(cur, 5, d[5] ^ 2); renderCtl(); } } }, 'ペットの後ろ')),
          el('button', { title: '重なりの順番を手前に', onclick: () => { if (cur < deco.length - 1) { [deco[cur + 1], deco[cur]] = [deco[cur], deco[cur + 1]]; cur++; dirty = true; renderCtl(); draw(); } } }, '▲ 手前'),
          el('button', { title: '重なりの順番を奥に', onclick: () => { if (cur > 0) { [deco[cur - 1], deco[cur]] = [deco[cur], deco[cur - 1]]; cur--; dirty = true; renderCtl(); draw(); } } }, '▼ 奥'),
        ),
        el('small', { class: 'note' }, '絵の上で引っぱって動かせます（PCはホイールで大きさ、矢印キーで少しずつ移動）')));
    } else ctl.append(el('p', { class: 'note' }, '下の一覧からアクセサリーを選んで付けてください。'));
    const ownAll = ACCS.filter(a => own.has(a.id)), cats = ACC_CATS.filter(c => ownAll.some(a => a.cat === c));
    if (!cats.includes(edCat) && cats.length) edCat = cats[0];
    const ownList = ownAll.filter(a => a.cat === edCat);
    ctl.append(el('h4', {}, `持っているアクセサリー（${ownAll.length}/${ACCS.length}）`));
    if (!ownAll.length) ctl.append(el('p', { class: 'note' }, 'まだ持っていません。レベルアップ・実績の報酬や、トレーディングポストの日替わりで手に入ります。'));
    else ctl.append(el('div', { class: 'acccats small' }, ...cats.map(c => el('button', { class: edCat === c ? 'on' : '', onclick: () => { edCat = c; renderCtl(); } }, c))));
    ctl.append(el('div', { class: 'decolist' }, ...ownList.map(a => {
      const b = el('button', { class: 'decoadd', style: `--tc:${TIER_COLOR[a.tier]}`, onclick: () => {
        if (deco.length >= DECO_MAX) { (b as HTMLButtonElement).blur(); alert(`1匹に付けられるのは${DECO_MAX}つまでです`); return; }
        const [x, y] = ACC_SPOT_POS[a.spot]; deco.push([a.id, x, y, 100, 0, a.spot === '背中' ? 2 : 0]); cur = deco.length - 1; dirty = true; renderCtl(); draw();
      } }, lazyImg('acc', a.id, ''));
      b.title = `${a.name}（${a.cat}）`; return b;
    })));
  };
  // ペットの上で引っぱって動かす（押した所にあるアクセサリーを選ぶ）
  let dragI = -1, ox = 0, oy = 0;
  // offsetX/Y は要素の中の位置（スマホを縦に持って画面ごと回している時も正しい）
  // offsetX/Y は画面上の大きさでの位置（PC版の見た目で縮めている時も）。キャンバスは正方形なので、画面上の幅で割れば回していても同じ
  const local = (e: PointerEvent) => { const sz = cv.getBoundingClientRect().width || W; return { x: (e.offsetX * (W / sz) - CX) / K, y: (e.offsetY * (W / sz) - CY) / K }; };
  cv.onpointerdown = e => {
    const p = local(e); let hit = -1;
    for (let i = deco.length - 1; i >= 0; i--) { const d = deco[i], rr = 24 * d[3] / 100; if (Math.abs(p.x - d[1]) < rr && Math.abs(p.y - d[2]) < rr && !(d[5] & 2 && hit >= 0)) { hit = i; if (!(d[5] & 2)) break; } }
    if (hit < 0 && cur >= 0) hit = cur;   // 何もない所: 選んでいる物をそこへ動かす
    if (hit < 0) return;
    if (hit !== cur) { cur = hit; renderCtl(); }
    dragI = hit; ox = deco[hit][1] - p.x; oy = deco[hit][2] - p.y;
    if (ox * ox + oy * oy > 30 * 30) { ox = 0; oy = 0; }
    cv.setPointerCapture(e.pointerId); e.preventDefault(); onmove(e);
  };
  const onmove = (e: PointerEvent) => { if (dragI < 0) return; const p = local(e); set(dragI, 1, Math.max(-90, Math.min(90, Math.round(p.x + ox)))); set(dragI, 2, Math.max(-90, Math.min(90, Math.round(p.y + oy)))); };
  cv.onpointermove = onmove;
  cv.onpointerup = () => { dragI = -1; };
  cv.onwheel = e => { if (cur < 0) return; e.preventDefault(); set(cur, 3, Math.max(30, Math.min(220, deco[cur][3] - Math.sign(e.deltaY) * 6))); renderCtl(); };
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const mv: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (mv[e.key] && cur >= 0) { e.preventDefault(); e.stopPropagation(); const st = e.shiftKey ? 5 : 1; set(cur, 1, Math.max(-90, Math.min(90, deco[cur][1] + mv[e.key][0] * st))); set(cur, 2, Math.max(-90, Math.min(90, deco[cur][2] + mv[e.key][1] * st))); }
  };
  addEventListener('keydown', key, true);
  const p = petDef(petId)!;
  const wrap = el('div', { id: 'decoEd', role: 'dialog', 'aria-label': 'アクセサリーを付ける' },
    el('div', { class: 'decobox' },
      el('div', { class: 'decohead' }, el('b', {}, `${S.prof.petNames?.[petId] || p.kindName} のアクセサリー`), el('button', { onclick: () => close(), 'aria-label': '閉じる' }, '✕')),
      el('div', { class: 'decomain' }, el('div', { class: 'decostage' }, cv), ctl),
      el('div', { class: 'decofoot' },
        el('button', { class: 'ghost', onclick: () => { deco = []; cur = -1; dirty = true; renderCtl(); draw(); } }, '全部外す'),
        el('button', { class: 'ghost', onclick: () => close() }, 'やめる'),
        el('button', { class: 'pri', onclick: save }, '保存する'))));
  document.body.append(wrap); renderCtl(); draw();
}

export function growthPage(body: HTMLElement) {
  const P = S.prof, lv = P.lv ?? 1, st = P.stats ?? {}, done = new Set(P.ach ?? []);
  let nextLv = lv + 1; while (nextLv < lv + 300 && !levelSkinsAt(nextLv).length && !levelPetsAt(nextLv).length) nextLv++;
  const nextGot = [...levelSkinsAt(nextLv).map(k => `スキン「${skinDef(k)!.name}」`), ...levelPetsAt(nextLv).map(k => `ペット「${petDef(k)!.name}」`)];
  body.textContent = '';
  body.append(el('div', { class: 'lvcard' },
    el('div', { class: 'lvbig' }, el('small', {}, 'LEVEL'), el('b', {}, String(lv))),
    el('div', { class: 'lvinfo' },
      el('div', { class: 'xpbar' }, el('i', { style: `width:${(100 * (P.xp ?? 0)) / Math.max(1, P.next ?? 1)}%` })),
      el('small', {}, `次のレベルまで ${(P.next ?? 0) - (P.xp ?? 0)} XP（${P.xp ?? 0} / ${P.next ?? 0}）`),
      el('p', {}, `レベルのおまけ: 基礎体力 +${lvHp(lv)}・燃料のもち +${Math.round((lvFuel(lv) - 1) * 1000) / 10}%`),
      nextGot.length ? el('p', { class: 'note' }, `レベル${nextLv}で ${nextGot.join('・')} がもらえます`) : null)));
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
  for (let l = lv + 13; l <= lv + 40 && rows.length < 40; l++) if (!rows.includes(l) && (levelSkinsAt(l).length || levelPetsAt(l).length)) rows.push(l);
  rows.sort((a, b) => a - b);
  const total = (l: number) => { let t = 0; for (let i = 1; i < l; i++) t += xpToNext(i); return t; };
  const myTotal = total(lv) + (P.xp ?? 0);
  body.append(el('div', { class: 'road' }, ...rows.map(l => {
    const got: HTMLElement[] = [];
    got.push(el('span', { class: 'rw cr' }, `${lvCredits(l).toLocaleString()} cr`));
    for (const sk of levelSkinsAt(l)) got.push(el('span', { class: 'rw sk' }, `スキン「${skinDef(sk)!.name}」`));
    for (const pt of levelPetsAt(l)) got.push(el('span', { class: 'rw sk' }, `ペット「${petDef(pt)!.name}」`));
    const ri = RARITY_LV.indexOf(l as never); if (ri > 0) got.push(el('span', { class: 'rw safe', style: `border-color:${RARITY_COLOR[ri]};color:${RARITY_COLOR[ri]}` }, `${RARITY[ri]}が安全に`));
    if (lvHp(l) > lvHp(l - 1)) got.push(el('span', { class: 'rw hp' }, `基礎体力 +1（計+${lvHp(l)}）`));
    const ach = ACHIEVEMENTS.find(a => a.stat === 'lv' && a.need === l); if (ach) got.push(el('span', { class: 'rw sk' }, `実績「${ach.name}」→スキン${ach.pet !== undefined ? '・ペット' : ''}`));
    const big = ri > 0 || !!ach || l % 25 === 0, done = l <= lv, now = l === lv + 1;
    const need = total(l) - myTotal;
    return el('div', { class: 'rd' + (done ? ' done' : '') + (now ? ' now' : '') + (big ? ' big' : '') },
      el('div', { class: 'rdl' }, el('b', {}, `${big ? '★' : ''}Lv${l}`), el('small', {}, done ? '達成' : `あと ${need.toLocaleString()} XP`)),
      el('div', { class: 'rdr' }, ...got, el('span', { class: 'rw fu' }, `燃料のもち +${Math.round((lvFuel(l) - 1) * 1000) / 10}%`)));
  })));
  body.append(el('p', { class: 'note' }, `毎レベル: クレジット（20＋レベル×10）・燃料のもち +0.3%。約3レベルごとに基礎体力 +1。5レベルごとにスキン、ほかにも Lv3〜96 でスキン30種・Lv2〜99 でペット30匹（届いたレベルの分は後からでも自動でもらえます）。スキンは敵（${SKIN_DROP.enemy * 100}%）・ボス（${SKIN_DROP.boss * 100}%）・宝箱（${SKIN_DROP.chest * 100}%）からも出ます。`));
  body.append(el('h3', { class: 'skser' }, el('span', {}, 'レア度の安全レベル')));
  body.append(el('div', { class: 'safetbl' }, ...RARITY.map((r, i) => el('div', { class: lv >= RARITY_LV[i] ? 'ok' : 'ng' },
    el('b', { style: `color:${RARITY_COLOR[i]}` }, r), el('span', {}, `Lv${RARITY_LV[i]}〜`), el('small', {}, lv >= RARITY_LV[i] ? '安全' : '撃墜で30%落とす')))));
  body.append(el('p', { class: 'note' }, '安全レベルに届いていないレア度の部品は、撃墜されると、装備中でもメモリーバンクの中でも、1つずつ30%の確率でその場に落としてしまいます。'));
  body.append(el('h3', { class: 'skser' }, el('span', {}, '実績'), el('small', {}, `${done.size} / ${ACHIEVEMENTS.length}`)));
  const ratio = (a: typeof ACHIEVEMENTS[number]) => Math.min(1, (st[a.stat] ?? 0) / a.need);
  const list = [...ACHIEVEMENTS].sort((a, b) => Number(done.has(a.id)) - Number(done.has(b.id)) || ratio(b) - ratio(a));
  body.append(el('div', { class: 'achlist' }, ...list.map(a => {
    const v = Math.min(a.need, st[a.stat] ?? 0), ok = done.has(a.id);
    return el('div', { class: 'ach' + (ok ? ' done' : '') }, thumb(a.skin, 'achthumb'),
      el('div', {}, el('b', {}, (ok ? '✓ ' : '') + a.name), el('small', {}, a.desc),
        el('div', { class: 'achbar' }, el('i', { style: `width:${(100 * v) / a.need}%` })), el('small', { class: 'achn' }, `${v.toLocaleString()} / ${a.need.toLocaleString()}　報酬: スキン「${skinDef(a.skin)!.name}」${a.pet !== undefined ? `・ペット「${petDef(a.pet)!.name}」` : ''}`)));
  })));
}
