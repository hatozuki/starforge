/**
 * 設定画面の「スキン」「レベル・実績」ページ。
 * スキンは柄ごとにまとめて並べ、持っている物は選べる。持っていない物は手に入れ方を出す。
 */
import { TRAIT_DESC, TRAIT_JA, dailyCos, PETS, PET_KINDS, PET_TIER_PERKS, petDef, petHow, petPrice, skinPrice, levelSkinsAt, levelPetsAt, EVOLVE_AT, SHINY_RATE, TIER_COLOR, TIER_JA, TIER_PERKS, FX_JA, seriesOf, ACHIEVEMENTS, COLORWAYS, RARITY_LV, SERIES, SKINS, SKIN_DROP, XP, lvCredits, lvFuel, lvHp, skinDef, skinHow, xpToNext } from '../shared/progress';
import { RARITY, RARITY_COLOR } from '../shared/defs';
import { S, el } from './state';
import { skinUrl, startPreview } from './skins';
import { petUrl, startPetPreview } from './pets';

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
function buyBtn(cos: 'skin' | 'pet', id: number, price: number) {
  const today = dailyCos(S.prof.shopDay || undefined); if (!(cos === 'pet' ? today.pets : today.skins).includes(id)) return el('small', { class: 'note' }, '今日は売っていません（日替わり）');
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
    stopPet = startPetPreview(cv, id, shipImg, buddy);
    side.append(el('div', { class: 'skstage', style: `--tc:${tc}` }, cv),
      el('div', { class: 'skmeta' }, el('span', { class: 'tierbadge', style: `background:${tc}` }, TIER_JA[p.tier]), el('small', {}, `${SRC[p.src]}・${k.cat}`)),
      el('h2', { class: 'skname', style: `color:${tc}` }, S.prof.petNames?.[id] ? `${S.prof.petNames[id]}（${p.kindName}）` : p.kindName, el('span', {}, `「${p.name.replace(/^.*「|」$/g, '')}」`)),
      el('p', { class: 'skdesc' }, k.desc),
      el('p', { class: 'skdesc' }, el('b', {}, `性格: ${TRAIT_JA[k.trait]}`), `　${TRAIT_DESC[k.trait]}`),
      ...(has ? [petNameBox(id)] : []),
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
const drawn = new Set<number>();
let petQ: { id: number; img: HTMLImageElement }[] = [], petQOn = false;
const petObs = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { const img = e.target as HTMLImageElement; petObs!.unobserve(img); petQ.push({ id: Number(img.dataset.pet), img }); }
  if (petQ.length && !petQOn) { petQOn = true; requestAnimationFrame(drainPets); }
}, { rootMargin: '200px' }) : null;
function drainPets() {
  const t0 = performance.now();
  while (petQ.length && performance.now() - t0 < 8) { const q = petQ.shift()!; if (q.img.isConnected) { q.img.src = petUrl(q.id); drawn.add(q.id); } }   // 1フレームに8ミリ秒まで
  if (petQ.length) requestAnimationFrame(drainPets); else petQOn = false;
}
function lazyPet(id: number) {
  const img = el('img', { class: 'skthumb', alt: '' }) as HTMLImageElement;
  if (drawn.has(id) || !petObs) { img.src = petUrl(id); drawn.add(id); } else { img.dataset.pet = String(id); petObs.observe(img); }
  return img;
}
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
  body.append(el('p', { class: 'note' }, '今日のスキンとペット（品ぞろえは毎日 日本時間の0時に入れ替わります）。買うとすぐ手に入り、アウトフィッターの「スキン」「ペット」で使えます（見た目だけ。強さは変わりません）。'));
  const card = (img: HTMLElement, name: string, sub: string, tier: number, price: number, own: boolean, buy: () => void) => el('div', { class: 'scard', style: `--rc:${TIER_COLOR[tier]}` },
    el('div', { class: 'shead' }, img, el('div', {}, el('b', {}, name), el('small', {}, `${TIER_JA[tier]}・${sub}　${price.toLocaleString()} cr`))),
    el('div', { class: 'sbtns' }, own ? el('span', { class: 'owned' }, '✓ 持っている') : (() => { const b = el('button', { class: 'pri', onclick: buy }, '買う') as HTMLButtonElement; b.disabled = (S.prof.credits ?? 0) < price; return b; })()));
  body.append(el('h3', {}, 'ペット'));
  const gp = el('div', { class: 'sellgrid' });
  for (const p of today.pets.map(id => petDef(id)!)) gp.append(card(el('img', { class: 'sicon', src: petUrl(p.id), alt: '' }), p.name, PET_KINDS.find(k => k.id === p.kind)!.cat, p.tier, petPrice(p.id), ownP.has(p.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'pet', id: p.id })));
  body.append(gp, el('h3', {}, 'スキン'));
  const gs = el('div', { class: 'sellgrid' });
  for (const k of today.skins.map(id => skinDef(id)!)) gs.append(card(thumb(k.id, 'sicon'), k.name, '機体の見た目', k.tier, skinPrice(k.id), ownS.has(k.id), () => S.send({ t: 'st', k: 'buyCos', cos: 'skin', id: k.id })));
  body.append(gs);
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
