/**
 * 図鑑: ダンジョンの種類ごとに出る物、敵ごとの落とし物、機体の部品（種類ごと・手に入れ方・作り方・動くプレビュー）
 * 表は shared/loot.ts（サーバーの抽選と同じもの）
 */
import { DEFAULT_EQUIP, ITEMS, KIND_JA, RECIPES, SHOP_ALWAYS, itemName, shopPrice, type PartKind } from '../shared/defs';
import { ATTACK_JA, ENEMY_TYPES, MOVE_JA, ROSTER, SPACE_ROSTER, rosterAll } from '../shared/enemies';
import { DUNGEON_LOOT, DUNGEON_PART_BIAS, ENEMY_DROP_CHANCE, ENEMY_LOOT, LOOT_KIND_JA, dropText, type Drop } from '../shared/loot';
import { DUNGEON_KINDS, DUNGEON_LABEL, type DungeonKind } from '../shared/world';
import { icon } from './icons';
import { el } from './state';
import { sfx } from './audio';
import { effectLines } from './iteminfo';
import { mountPreview, sleepPreview } from './partpreview';
import { S } from './state';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const KIND_COLOR: Record<string, string> = { planet: '#5f9fff', station: '#b8c4d4', military: '#ff6b5b', mining: '#e0b060', research: '#b38cff', derelict: '#8a909a' };
let tab: 'dungeon' | 'enemy' | 'part' = 'dungeon', dk: DungeonKind = 'planet', lv = 1;
let pk: PartKind = 'atk', pSel = '';
let enemyArt: (id: string) => string = () => '';
export const setEnemyArt = (f: (id: string) => string) => { enemyArt = f; };

export const codexOpen = () => !$('#codex').classList.contains('hide');
export function openCodex(kind?: DungeonKind) { if (kind) { tab = 'dungeon'; dk = kind; } $('#codex').classList.remove('hide'); sfx('ui_open'); render(); }
export function closeCodex() { $('#codex').classList.add('hide'); sfx('ui_close'); sleepPreview(); }
export function setupCodex() { $('#codexBtn').onclick = () => (codexOpen() ? closeCodex() : openCodex()); $('#codexClose').onclick = closeCodex; }

/** 物の小さな札（絵・名前・確率・個数） */
export function dropChip(x: Drop | string, L = 1) {
  const d = typeof x === 'string' ? x : x.d, t = typeof x === 'string' ? null : dropText(x, L);
  return el('span', { class: 'cxi', title: itemName(d) }, el('img', { src: icon(d, itemName(d)), alt: '' }), el('span', {}, itemName(d)),
    t ? el('small', {}, `${t.num}・${t.pct}`) : null);
}
const sec = (title: string, note: string | null, ...kids: (Node | null)[]) => el('div', { class: 'cxs' }, el('b', {}, title), note ? el('p', { class: 'note' }, note) : null, el('div', { class: 'cxl' }, ...kids));
/** 地図のダンジョンの札に出す、出る物のまとめ */
export function dungeonDropsEl(kind: DungeonKind, L: number, before = () => {}) {
  const T = DUNGEON_LOOT[kind];
  return el('div', { class: 'cxmini' }, el('p', { class: 'note' }, T.note),
    el('div', { class: 'cxl' }, ...[...T.special, ...T.chest.filter(c => !T.special.some(s => s.d === c.d))].slice(0, 8).map(x => dropChip(x.d))),
    el('button', { class: 'cxmore', onclick: () => { before(); openCodex(kind); } }, '図鑑でくわしく見る'));
}

function enemyCard(id: string, L: number, inDungeon?: DungeonKind) {
  const T = ENEMY_TYPES.find(t => t.id === id)!; if (!T) return null;
  const where = T.boss ? DUNGEON_KINDS.filter(k => ROSTER[k].boss === id) : DUNGEON_KINDS.filter(k => rosterAll(k).includes(id));
  const lvNote = T.boss ? '' : DUNGEON_KINDS.some(k => ROSTER[k].squads.some(s => s.includes(id))) ? '' : DUNGEON_KINDS.some(k => ROSTER[k].hi.some(s => s.includes(id))) ? '（Lv4以上のダンジョン）' : '（Lv7以上のダンジョン）';
  const sp = SPACE_ROSTER.includes(id);
  const drops = T.boss ? where.flatMap(k => DUNGEON_LOOT[k].boss) : ENEMY_LOOT[T.loot];
  const src = enemyArt(id);
  return el('div', { class: 'cxe' + (T.boss ? ' boss' : '') },
    el('div', { class: 'cxeh' }, src ? el('img', { src, alt: '' }) : null,
      el('div', {}, el('b', {}, `${T.boss ? '👑 ' : ''}${T.name}`), el('p', { class: 'note' }, `HP ${T.hp}（Lv1）・${T.boss ? 'ボス' : LOOT_KIND_JA[T.loot]}`),
        el('p', { class: 'note' }, `出る場所: ${[...where.map(k => DUNGEON_LABEL[k]), ...(sp ? ['宇宙（ハザード）'] : [])].join('・') || '—'}${lvNote}`))),
    T.note ? el('p', { class: 'cxnote' }, T.note) : null,
    el('p', { class: 'note' }, `動き: ${MOVE_JA[T.move]}　攻撃: ${[...new Set(T.attacks.map(a => ATTACK_JA[a.kind]))].join('・')}${T.phase2 ? `　本気（体力半分から）: ${[...new Set(T.phase2.map(a => ATTACK_JA[a.kind]))].join('・')}` : ''}`),
    el('p', { class: 'note' }, T.boss ? 'ボスは必ず下の物と部品1つを落とします' : `倒すと ${Math.round((T.hp >= 120 ? ENEMY_DROP_CHANCE.big : ENEMY_DROP_CHANCE.small) * 100)}% の確率で下の物を落とします${inDungeon ? '' : '（ダンジョンの中では特産素材も追加）'}`),
    el('div', { class: 'cxl' }, ...drops.map(x => dropChip(x, L))));
}

// ---------------- 部品 ----------------
const PART_KINDS: PartKind[] = ['atk', 'def', 'cus', 'engine', 'booster', 'chip'];
const partsOf = (k: PartKind) => Object.keys(ITEMS).filter(d => ITEMS[d].part === k).sort((a, b) => (ITEMS[a].price || 0) - (ITEMS[b].price || 0));
/** 部品の手に入れ方（初期装備・ショップ・ダンジョン・敵・ランキング・製作） */
function howToGet(id: string) {
  const it = ITEMS[id], rows: (HTMLElement | null)[] = [], row = (ic: string, title: string, ...kids: (Node | string | null)[]) => el('div', { class: 'cxhow' }, el('span', { class: 'cxhi' }, ic), el('div', {}, el('b', {}, title), ...kids));
  if (Object.values(DEFAULT_EQUIP).includes(id)) rows.push(row('🎁', '初期装備', el('p', { class: 'note' }, 'はじめから付いている')));
  if (SHOP_ALWAYS.includes(id)) rows.push(row('🛒', `ショップでいつでも買える（${shopPrice(id).toLocaleString()} cr）`, el('p', { class: 'note' }, 'トレーディングポストで。店の部品はコモン')));
  else if (it.price > 0) rows.push(row('🛒', 'ショップの日替わりに並ぶことがある', el('p', { class: 'note' }, `並んだ日は約${shopPrice(id).toLocaleString()} cr（トレーディングポスト）`)));
  const dks = DUNGEON_KINDS.filter(k => DUNGEON_LOOT[k].parts.includes(id));
  if (dks.length) rows.push(row('🗺', 'よく落ちるダンジョン', el('div', { class: 'cxl' }, ...dks.map(k => el('button', { class: 'cxdk', onclick: () => { tab = 'dungeon'; dk = k; render(); $('#codexBody').scrollTop = 0; } }, el('i', { class: 'dotk', style: `background:${KIND_COLOR[k]}` }), DUNGEON_LABEL[k]))),
    el('p', { class: 'note' }, `中の敵が落とす部品の${Math.round(DUNGEON_PART_BIAS * 100)}%はそのダンジョンの得意な部品から選ばれる。レベルが高いほど宝箱にも入りやすい`)));
  if (it.price > 0) {
    rows.push(row('💥', '敵がまれに落とす', el('p', { class: 'note' }, 'どこの敵も、まれに部品を落とす（装備の良い敵・強い敵ほど出やすく、レアリティも高い）')));
    rows.push(row('🏆', '週間ランキングの報酬', el('p', { class: 'note' }, '上位の報酬で、どれかの部品がもらえることがある')));
  }
  const r = RECIPES.find(x => x.out === id);
  if (r) rows.push(row('🛠', '製作できる（ファブリケーター）', el('div', { class: 'cxl' }, ...Object.entries(r.need).map(([d, n]) => el('span', { class: 'cxi', title: itemName(d) }, el('img', { src: icon(d, itemName(d)), alt: '' }), el('span', {}, itemName(d)), el('small', {}, `×${n}`)))),
    el('p', { class: 'note' }, `材料をそろえて拠点のファブリケーターで作る${r.n > 1 ? `（${r.n}個できる）` : ''}。作った部品はレアリティが少し高くなりやすい`)));
  if (!rows.length) rows.push(row('❔', '—', el('p', { class: 'note' }, '今は手に入れる方法がない')));
  return el('div', { class: 'cxhows' }, ...rows);
}
function partDetail(id: string) {
  const it = ITEMS[id], box = el('div', { class: 'cxpd' }), pv = el('div', { class: 'cxpvbox' });
  box.append(
    el('div', { class: 'cxpdh' }, el('img', { src: icon(id, it.name), alt: '' }), el('div', {}, el('b', {}, it.name), el('p', { class: 'note' }, `${KIND_JA[it.part!]}の部品・重さ ${it.weight}kg`))),
    el('div', { class: 'cxpdg' },
      el('div', {}, pv, el('p', { class: 'note cxpvn' }, 'プレビュー: 実際のゲームと同じ演出で、この部品を付けた機体の動きを見せています（数字はレアリティ「標準品」の性能）')),
      el('div', {}, it.desc ? el('p', { class: 'cxnote' }, it.desc) : null,
        el('b', { class: 'cxsub' }, '効果'), el('ul', { class: 'cxeff' }, ...effectLines(it).map(t => el('li', {}, t))),
        el('b', { class: 'cxsub' }, '手に入れ方・作り方'), howToGet(id),
        el('p', { class: 'note' }, '同じ部品でも、拾った時に決まるレアリティで性能が変わる（コモン〜ミシック）'))));
  requestAnimationFrame(() => mountPreview(pv, id, S.color || 'blue'));
  return box;
}
function partsTab(body: HTMLElement) {
  const kinds = el('div', { class: 'cxk' }, ...PART_KINDS.map(k => el('button', { class: pk === k ? 'on' : '', onclick: () => { pk = k; pSel = ''; render(); } }, `${KIND_JA[k]}（${partsOf(k).length}）`)));
  const list = partsOf(pk); if (!list.includes(pSel)) pSel = list[0] ?? '';
  const badges = (id: string) => [RECIPES.some(r => r.out === id) ? '🛠' : '', SHOP_ALWAYS.includes(id) ? '🛒' : '', DUNGEON_KINDS.some(k => DUNGEON_LOOT[k].parts.includes(id)) ? '🗺' : '', Object.values(DEFAULT_EQUIP).includes(id) ? '🎁' : ''].join('');
  const grid = el('div', { class: 'cxpg' }, ...list.map(id => el('button', { class: 'cxpc' + (id === pSel ? ' on' : ''), title: ITEMS[id].desc ?? '', onclick: () => { pSel = id; render(); $('#codexBody').scrollTop = 0; } },
    el('img', { src: icon(id, ITEMS[id].name), alt: '' }), el('span', {}, ITEMS[id].name), el('small', {}, badges(id)))));
  body.append(kinds, el('p', { class: 'note' }, '部品を選ぶと、動くプレビューと効果・手に入れ方が出ます。🛠製作できる　🛒ショップ　🗺よく落ちるダンジョン　🎁初期装備'),
    ...(pSel ? [partDetail(pSel)] : []), el('h3', { class: 'ssec' }, `${KIND_JA[pk]}の部品 ${list.length}種`), grid);
}

function render() {
  const body = $('#codexBody'); body.textContent = '';
  if (tab !== 'part') sleepPreview();
  const tabs = el('div', { class: 'stabs' }, ...([['dungeon', 'ダンジョン'], ['enemy', '敵'], ['part', '部品']] as const).map(([k, t]) => el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; render(); } }, t)));
  if (tab === 'part') { body.append(tabs); partsTab(body); return; }
  const lvSel = el('div', { class: 'cxlv' }, el('span', {}, 'レベル'), ...Array.from({ length: 10 }, (_, i) => el('button', { class: lv === i + 1 ? 'on' : '', onclick: () => { lv = i + 1; render(); } }, String(i + 1))));
  body.append(tabs, lvSel, el('p', { class: 'note' }, '個数・確率は選んだレベルのものです。拠点から遠いダンジョンほどレベルが高く、良い物が多く出ます。'));
  if (tab === 'dungeon') {
    const kinds = el('div', { class: 'cxk' }, ...DUNGEON_KINDS.map(k => el('button', { class: dk === k ? 'on' : '', onclick: () => { dk = k; render(); } }, el('i', { class: 'dotk', style: `background:${KIND_COLOR[k]}` }), DUNGEON_LABEL[k])));
    const T = DUNGEON_LOOT[dk], R = ROSTER[dk];
    const enemies = [...new Set(R.squads.flat())];
    body.append(kinds, el('h3', { class: 'ssec', style: `color:${KIND_COLOR[dk]}` }, `${DUNGEON_LABEL[dk]}　${T.note}`),
      sec('宝箱', '奥の宝箱から出る物', ...T.chest.map(x => dropChip(x, lv))),
      sec('特産素材', '中の敵を倒すと、ふつうの落とし物に加えて出ることがある', ...T.special.map(x => dropChip(x, lv))),
      sec(`ボス：${ENEMY_TYPES.find(t => t.id === R.boss)?.name ?? ''}`, '倒すと必ず落とす（部品1つも確定）', ...T.boss.map(x => dropChip(x, lv))),
      sec('出やすい部品', `中で落ちる部品の${Math.round(DUNGEON_PART_BIAS * 100)}%はこの中から（レアリティは拾った時に決まる）`, ...T.parts.filter(p => ITEMS[p]).map(p => dropChip(p))),
      el('h3', { class: 'ssec' }, '出てくる敵'), el('div', { class: 'cxes' }, ...enemies.map(id => enemyCard(id, lv, dk)), enemyCard(R.boss, lv, dk)));
  } else {
    const norm = ENEMY_TYPES.filter(t => !t.boss), boss = ENEMY_TYPES.filter(t => t.boss);
    body.append(el('h3', { class: 'ssec' }, `敵 ${norm.length}種`), el('div', { class: 'cxes' }, ...norm.map(t => enemyCard(t.id, lv))),
      el('h3', { class: 'ssec' }, `ボス ${boss.length}種`), el('div', { class: 'cxes' }, ...boss.map(t => enemyCard(t.id, lv))),
      el('p', { class: 'note' }, 'どの敵も、まれに部品やスキンデータを落とします（装備の良い敵ほど出やすい）。'));
  }
}
