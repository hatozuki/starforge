/**
 * 週間ランキングの画面（今週の順位・先週の結果・報酬）
 */
import { RARITY, RARITY_COLOR, item, itemName } from '../shared/defs';
import { RATING_START, RARITY_JA_MAX, REWARD_XP, TIERS, ratingGain, rewardFor, scaleFor, tierOf } from '../shared/rank';
import type { RankRow } from '../shared/protocol';
import { icon } from './icons';
import { TIER_JA } from '../shared/progress';
import { COLOR_CSS as HEX, S, el } from './state';
import { sfx } from './audio';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let tab: 'now' | 'last' | 'reward' = 'now', timer = 0;
export const rankOpen = () => !$('#rank').classList.contains('hide');

export function setupRank() {
  $('#rankBtn').onclick = () => (rankOpen() ? closeRank() : openRank());
  $('#rankClose').onclick = closeRank;
}
export function openRank() {
  $('#rank').classList.remove('hide'); sfx('ui_open');
  S.send({ t: 'rank' }); renderRank();
  clearInterval(timer); timer = window.setInterval(() => { if (rankOpen()) S.send({ t: 'rank' }); }, 15_000);
}
export function closeRank() { $('#rank').classList.add('hide'); clearInterval(timer); sfx('ui_close'); }

const left = (t: number) => { const s = Math.max(0, t - Date.now()) / 1000, d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}日${h}時間` : h ? `${h}時間${m}分` : `${m}分`; };
const kd = (r: RankRow) => (r.deaths ? (r.kills / r.deaths).toFixed(2) : r.kills ? '∞' : '—');
function rowEl(r: RankRow, rank: number) {
  const mine = r.acc === S.myAcc;
  return el('div', { class: 'rrow' + (mine ? ' me' : '') + (rank <= 3 ? ` m${rank}` : '') },
    el('span', { class: 'rk' }, rank <= 3 ? ['', '🥇', '🥈', '🥉'][rank] : String(rank)),
    el('span', { class: 'rn' }, el('i', { style: `background:${HEX[r.color] ?? '#7fd4ff'}` }), el('b', { class: 'lvb' }, `Lv${r.lv ?? 1}`), r.name, rank === 1 ? el('em', {}, '位置公開中') : null),
    el('b', { class: 'rp' }, String(Math.round(r.rating))), el('span', {}, String(r.kills)), el('span', {}, String(r.deaths)), el('span', { class: 'rkd' }, kd(r)), el('span', { class: 'rd' }, String(Math.round(r.dmg))));
}
const head = () => el('div', { class: 'rrow rhd' }, el('span', { class: 'rk' }, '順位'), el('span', { class: 'rn' }, 'パイロット'), el('b', { class: 'rp' }, '強さ'), el('span', {}, 'キル'), el('span', {}, 'デス'), el('span', { class: 'rkd' }, 'K/D'), el('span', { class: 'rd' }, '与ダメージ'));
function itemsEl(items: Record<string, number>) {
  return el('div', { class: 'ritems' }, ...Object.entries(items).map(([d, n]) => {
    if (d === REWARD_XP) return el('span', { class: 'ritem', style: 'border-color:#7fd1ff' }, `経験値 +${n}`);
    const r = item(d)?.rarity;
    return el('span', { class: 'ritem', style: r !== undefined ? `border-color:${RARITY_COLOR[r]}` : undefined, title: itemName(d) },
      el('img', { src: icon(d, itemName(d)), alt: '' }), `${itemName(d)}${r !== undefined ? `［${RARITY[r]}］` : ''}${n > 1 ? ` ×${n}` : ''}`);
  }));
}

export function renderRank() {
  if (!rankOpen()) return;
  const R = S.rank, body = $('#rankBody'); body.textContent = '';
  $('#rankLeft').textContent = R ? `リセットまで ${left(R.endsAt)}` : '';
  const tabs = el('div', { class: 'stabs' }, ...([['now', '今週の順位'], ['last', '先週の結果'], ['reward', `報酬${R?.rewards.length ? `（${R.rewards.length}）` : ''}`]] as const)
    .map(([k, l]) => el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; renderRank(); } }, l)));
  body.append(tabs);
  if (!R) { body.append(el('p', { class: 'note' }, '読み込み中…')); return; }
  if (tab === 'now') {
    const m = R.me;
    body.append(el('div', { class: 'rme' },
      el('div', {}, el('small', {}, 'あなたの順位'), el('b', { class: 'big' }, m.rank ? `${m.rank}位` : '圏外')),
      el('div', {}, el('small', {}, '強さ'), el('b', {}, String(Math.round(m.rating)))),
      el('div', {}, el('small', {}, 'キル / デス'), el('b', {}, `${m.kills} / ${m.deaths}`)),
      el('div', {}, el('small', {}, '与ダメージ'), el('b', {}, String(Math.round(m.dmg))))),
      el('p', { class: 'note' }, `ハザードエリアとダンジョンでの対人戦で決まります（コロシアムは数えません）。はじめは${RATING_START}pt。同じ強さの相手を倒すと＋${ratingGain(1000, 1000)}pt、`
        + `格上を倒すほど多くもらえ（200pt上なら＋${ratingGain(1000, 1200)}pt）、格下に倒されると多く失います。1位の位置は常にマップに表示されます。`));
    const list = el('div', { class: 'rlist' }, head());
    R.list.forEach((r, i) => list.append(rowEl(r, i + 1)));
    if (!R.list.length) list.append(el('p', { class: 'note' }, 'まだ記録がありません。ハザードエリアで最初の撃墜を！'));
    if (m.rank > 50) list.append(el('div', { class: 'rgap' }, '…'), rowEl(m, m.rank));
    body.append(list);
  } else if (tab === 'last') {
    body.append(el('p', { class: 'note' }, `${R.last.week} の週（月曜0時〜）の最終順位です。`));
    const list = el('div', { class: 'rlist' }, head()); R.last.list.forEach((r, i) => list.append(rowEl(r, i + 1)));
    if (!R.last.list.length) list.append(el('p', { class: 'note' }, '先週の記録はありません。'));
    body.append(list);
  } else {
    if (R.rewards.length) for (const w of R.rewards) body.append(el('div', { class: 'rrew' },
      el('div', { class: 'rrh' }, el('b', {}, `${w.week} の週　${w.rank}位の報酬`), el('button', { class: 'pri', onclick: () => S.send({ t: 'claim', id: w.id }) }, '受け取る')),
      el('p', { class: 'note' }, `${w.credits} クレジット ＋ アイテム（物資保管倉庫へ）`), itemsEl(w.items)));
    else body.append(el('p', { class: 'note' }, '受け取っていない報酬はありません。'));
    const n = Math.max(1, R.players), sc = scaleFor(n);
    body.append(el('h3', { class: 'ssec' }, `今週の報酬（いまの参加者 ${R.players}人の場合。月曜0時の順位で配られます）`),
      el('p', { class: 'note' }, `報酬は参加者の人数で変わります。いまは量が ${Math.round(sc.mul * 100)}%、部品は最高で${RARITY_JA_MAX(sc.maxPart)}まで（参加者が20人以上で最大）。スキンは参加者6人以上の週に上位10%まで、1位の部品2つは20人以上の週にもらえます。`));
    const tb = el('div', { class: 'rtable' });
    const myTier = R.me.rank ? tierOf(R.me.rank, n) : -1;
    TIERS.forEach((t, i) => {
      // その段の最初の順位で計算して見せる
      const first = i === 0 ? 1 : Math.max(2, Math.ceil(n * (TIERS[i - 1].top || 0)) + 1), rw = rewardFor(first, n);
      if (i > 0 && (first > n || tierOf(first, n) !== i)) return;     // 人数が少なくてこの段がない
      const lastRank = i === 0 ? 1 : i === TIERS.length - 1 ? n : Math.ceil(n * t.top);
      tb.append(el('div', { class: 'rrew' + (i === myTier ? ' mine' : '') }, el('div', { class: 'rrh' }, el('b', {}, `${t.label}${first === lastRank ? `（${first}位）` : `（${first}〜${lastRank}位）`}`), el('span', { class: 'rp' }, `${rw.credits} cr`)),
        itemsEl(rw.items), rw.part !== undefined ? el('p', { class: 'note', style: `color:${RARITY_COLOR[rw.part]}` }, `＋ 部品${rw.parts ?? 1}つ（${RARITY[rw.part]}確定・新しい部品も出ます）`) : null,
        el('p', { class: 'note', style: 'color:#7fd1ff' }, `＋ 経験値 ${rw.xp}`),
        rw.skinTier !== undefined ? el('p', { class: 'note', style: 'color:#c77dff' }, `＋ スキン1つ（${TIER_JA[rw.skinTier]}以上の柄・持っていないもの優先）`) : null,
        i === myTier ? el('p', { class: 'note', style: 'color:#ffb547' }, 'いまのあなたの順位') : null));
    });
    const guide = el('div', { class: 'rguide' }, el('b', {}, '参加者の人数と報酬の大きさ'),
      ...([[1, '1〜2人'], [3, '3〜5人'], [6, '6〜9人'], [10, '10〜19人'], [20, '20人以上']] as const).map(([k, l]) => { const g = scaleFor(k); return el('span', { class: g.mul === sc.mul ? 'on' : '' }, `${l}：量${Math.round(g.mul * 100)}%・部品は最高${RARITY_JA_MAX(g.maxPart)}`); }));
    body.append(tb, guide, el('p', { class: 'note' }, 'その週にハザードかダンジョンで1回でも対人戦をした人がもらえます。順位の段は人数に対する割合で決まります（1位・上位10%・上位30%・上位60%・それ以外）。'));
  }
}
