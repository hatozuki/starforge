/**
 * ペットのエモート（連れているペットと一緒にする動き）
 *  - ボタン（スマホ）か T キー（PC）で一覧を開き、押すとペットがその動きをする。周りの人にも見える
 *  - 好感度のエモートは、連れているペットの好感度（♥レベル）で使えるようになる
 *  - レベル報酬・ショップのエモートは、覚えればどのペットとでも使える
 */
import { PET_EMOTES, AFF_LV, affLevel, affNext, canEmote, petDef, type PetEmote } from '../shared/progress';
import { S, el } from './state';
import { sfx } from './audio';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
export const emoteOpen = () => !!document.getElementById('emoPanel');
export function closeEmotes() { document.getElementById('emoPanel')?.remove(); }
/** 一覧を開く（開いていれば閉じる） */
export function openEmotes() {
  if (emoteOpen()) { closeEmotes(); return; }
  const box = el('div', { id: 'emoPanel', role: 'dialog', 'aria-label': 'ペットのエモート' });
  document.body.append(box); renderEmotes(); sfx('ui_open');
}
/** どうすれば使えるようになるか */
export function emoteHow(e: PetEmote) {
  if (e.src === 'aff') return `連れているペットの好感度 ♥Lv${e.need}`;
  if (e.src === 'level') return `レベル${e.need}の報酬`;
  return `トレーディングポストの「スキン・ペット」で ${e.need.toLocaleString()} クレジット`;
}
/** 好感度の表示（♥レベルと次までのバー） */
export function affBar(pet: number) {
  const pts = S.prof.petAff?.[pet] ?? 0, lv = affLevel(pts), nx = affNext(pts), lo = AFF_LV[lv - 1];
  return el('div', { class: 'affbar' }, el('b', {}, `♥ Lv${lv}`),
    el('div', { class: 'affg' }, el('i', { style: `width:${nx === null ? 100 : Math.round(((pts - lo) / (nx - lo)) * 100)}%` })),
    el('small', {}, nx === null ? '最大（だいすき！）' : `次まで ${Math.ceil(nx - pts)}`));
}
export function renderEmotes() {
  const box = document.getElementById('emoPanel'); if (!box) return;
  box.textContent = '';
  const pet = S.prof.pet ?? -1, d = petDef(pet), pts = S.prof.petAff?.[pet] ?? 0, owned = new Set(S.prof.emotes ?? []);
  box.append(el('div', { class: 'emohead' },
    el('b', {}, d ? `${S.prof.petNames?.[pet] || d.kindName} とエモート` : 'ペットのエモート'),
    el('button', { onclick: closeEmotes, 'aria-label': '閉じる' }, '✕')));
  if (!d) { box.append(el('p', { class: 'note' }, 'ペットを連れていません。アウトフィッターの「ペット」で連れて歩くと、一緒にエモートができます。')); return; }
  box.append(affBar(pet), el('p', { class: 'note' }, '連れて歩くほど好感度が上がり、使えるエモートが増えます（ペットごと・同じ形でも色がちがえば別々）。'));
  const grid = el('div', { class: 'emogrid' });
  for (const e of PET_EMOTES) {
    const ok = canEmote(e.id, pts, owned);
    const b = el('button', { class: 'emo' + (ok ? '' : ' lock') + ` src-${e.src}`, onclick: () => {
      if (!ok) { sfx('ui_error'); const h = box.querySelector('.emohint'); if (h) h.textContent = `「${e.name}」: ${emoteHow(e)}で使えるようになります`; return; }
      S.send({ t: 'act', k: 'pemote', id: e.id }); closeEmotes();
    } }, el('span', { class: 'ei' }, e.icon), el('small', {}, e.name), ok ? null : el('i', { class: 'elk' }, e.src === 'aff' ? `♥${e.need}` : e.src === 'level' ? `Lv${e.need}` : '🛒'));
    b.title = `${e.name}: ${e.desc}${ok ? '' : `（${emoteHow(e)}）`}`;
    grid.append(b);
  }
  box.append(grid, el('p', { class: 'emohint note' }, '♥ = 好感度で解放　Lv = プレイヤーレベルの報酬　🛒 = ショップで買える'));
}
/** エモートを見せる（ペットの動きは pets.ts、ここは機体の上に名前を出す） */
export function emoteLabel(scene: Phaser.Scene, x: number, y: number, id: number) {
  const e = PET_EMOTES[id]; if (!e) return;
  const t = scene.add.text(x, y - 46, `${e.icon} ${e.name}`, { fontSize: '15px', color: '#ffe7f2', fontFamily: 'sans-serif', stroke: '#2a0a1a', strokeThickness: 4, resolution: Math.min(3, devicePixelRatio || 1) }).setOrigin(0.5).setDepth(8);
  scene.tweens.add({ targets: t, y: y - 76, alpha: { from: 1, to: 0 }, duration: 1800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}
void $;
