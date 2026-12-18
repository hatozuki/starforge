/**
 * 図鑑: ダンジョンの種類ごとに出る物、敵ごとの落とし物
 * 表は shared/loot.ts（サーバーの抽選と同じもの）
 */
import { ITEMS, itemName } from '../shared/defs';
import { ATTACK_JA, ENEMY_TYPES, MOVE_JA, ROSTER, SPACE_ROSTER, rosterAll } from '../shared/enemies';
import { DUNGEON_LOOT, DUNGEON_PART_BIAS, ENEMY_DROP_CHANCE, ENEMY_LOOT, LOOT_KIND_JA, dropText, type Drop } from '../shared/loot';
import { DUNGEON_KINDS, DUNGEON_LABEL, type DungeonKind } from '../shared/world';
import { icon } from './icons';
import { el } from './state';
import { sfx } from './audio';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const KIND_COLOR: Record<string, string> = { planet: '#5f9fff', station: '#b8c4d4', military: '#ff6b5b', mining: '#e0b060', research: '#b38cff', derelict: '#8a909a' };
let tab: 'dungeon' | 'enemy' = 'dungeon', dk: DungeonKind = 'planet', lv = 1;
let enemyArt: (id: string) => string = () => '';
export const setEnemyArt = (f: (id: string) => string) => { enemyArt = f; };

export const codexOpen = () => !$('#codex').classList.contains('hide');
export function openCodex(kind?: DungeonKind) { if (kind) { tab = 'dungeon'; dk = kind; } $('#codex').classList.remove('hide'); sfx('ui_open'); render(); }
export function closeCodex() { $('#codex').classList.add('hide'); sfx('ui_close'); }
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

function render() {
  const body = $('#codexBody'); body.textContent = '';
  const tabs = el('div', { class: 'stabs' }, ...([['dungeon', 'ダンジョン'], ['enemy', '敵']] as const).map(([k, t]) => el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; render(); } }, t)));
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
