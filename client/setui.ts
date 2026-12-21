/**
 * 設定画面。最初はカテゴリの一覧 → 選ぶとその画面へ移る（戻るボタン・Escで一覧へ）
 * PCとスマホで同じ画面・同じ項目
 */
import { comboOn } from './settings';
import { growthPage, skinsPage } from './growth';
import { $, el } from './state';
import { diagText, RENDER } from './viewport';
import { ACTION_JA, DEFAULT_FIRE, FIRE_JA, DEFAULT_KEYS, PRESETS, keyName, resetSettings, saveSettings, settings, type Action } from './settings';
import { sfx, unlockAudio } from './audio';
import { openLayoutEditor } from './layout';

type Page = 'root' | 'gfx' | 'snd' | 'ctl' | 'hud' | 'acc' | 'help' | 'other' | 'login' | 'reg' | 'skins' | 'grow';
const CATS: { p: Exclude<Page, 'root'>; icon: string; t: string; d: string }[] = [
  { p: 'gfx', icon: 'M3 5h18v12H3zM8 21h8M12 17v4', t: 'グラフィック', d: '画質・エフェクト・フレームレート' },
  { p: 'snd', icon: 'M4 9v6h4l5 4V5L8 9zM16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13', t: 'サウンド', d: 'BGM・効果音・音量・振動' },
  { p: 'ctl', icon: 'M6 11h4M8 9v4M15 12h.01M18 10h.01M7 6h10a5 5 0 0 1 5 5v2a5 5 0 0 1-9 3h-2a5 5 0 0 1-9-3v-2a5 5 0 0 1 5-5z', t: '操作', d: 'キー配置・ボタン配置の編集' },
  { p: 'hud', icon: 'M3 3h7v7H3zM14 3h7v4h-7zM14 10h7v11h-7zM3 13h7v8H3z', t: '画面表示', d: 'HUDの大きさ・レーダー・表示する情報' },
  { p: 'acc', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', t: 'パイロット', d: '名前・機体カラー・口座の引き継ぎ' },
  { p: 'help', icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01', t: '遊び方', d: 'ルールと操作の説明' },
  { p: 'other', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 15H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9 3.6V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z', t: 'その他', d: '設定の初期化・お知らせ・バージョン' },
];
const TITLE: Record<Page, string> = { root: '設定', gfx: 'グラフィック', snd: 'サウンド', ctl: '操作', hud: '画面表示', acc: 'パイロット', help: '遊び方', other: 'その他', login: 'ログイン', reg: '新規登録', skins: 'スキン', grow: 'レベル・実績' };
const svg = (d: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };

let page: Page = 'root', ctlTab: 'kb' | 'touch' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb', listening: Action | null = null;
const hooks = { inGame: () => false, news: () => {}, skin: (_id: number) => {} };
export function setupSettings(h: { inGame: () => boolean; news: () => void; skin: (id: number) => void }) {
  Object.assign(hooks, h);
  $('#setBack').onclick = back; $('#setClose').onclick = closeSettings;
  // キー配置の待ち受け（ゲームの操作より先に受け取る）
  addEventListener('keydown', e => {
    if ($('#settings').classList.contains('hide')) return;
    if (listening) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') {
        const other = (Object.keys(settings.keys) as Action[]).find(a => a !== listening && settings.keys[a] === e.code);
        if (other) settings.keys[other] = settings.keys[listening];   // ほかの操作と重なったら入れ替える
        settings.keys[listening] = e.code; saveSettings(); sfx('ui_ok');
      }
      listening = null; render(); return;
    }
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); back(); }
  }, true);
  // マウスのボタンも割り当てられる（左・右・ホイール押し・戻る・進む）
  const assign = (code: string) => {
    const L = listening!, other = (Object.keys(settings.keys) as Action[]).find(a => a !== L && settings.keys[a] === code);
    if (other) settings.keys[other] = settings.keys[L];
    settings.keys[L] = code; saveSettings(); sfx('ui_ok'); listening = null; render();
  };
  addEventListener('mousedown', e => {
    if (!listening || $('#settings').classList.contains('hide')) return;
    e.preventDefault(); e.stopImmediatePropagation(); assign('Mouse' + e.button);
  }, true);
  for (const ev of ['mouseup', 'auxclick', 'contextmenu'] as const) addEventListener(ev, e => { if (!$('#settings').classList.contains('hide') && (listening || (e as MouseEvent).button >= 3)) e.preventDefault(); }, true);
}
export function openSettings(p: Page = 'root') {
  unlockAudio(); direct = p === 'login' || p === 'reg' || p === 'grow' || p === 'skins';   // レベル（左上のLv）・スキン（アウトフィッター）は、戻ると閉じる
  $('#settings').classList.remove('hide'); page = p; render(0); sfx('ui_open');
}
export function closeSettings() { listening = null; $('#settings').classList.add('hide'); sfx('ui_close'); }
export const settingsOpen = () => !$('#settings').classList.contains('hide');
let direct = false;   // ログイン・新規登録の画面をタイトルから直接開いたか（戻ると閉じる）
export function go(p: Page) { page = p; listening = null; render(1); sfx('ui_click'); }
function back() { if (listening) { listening = null; render(); return; } if (page === 'root' || ((page === 'login' || page === 'reg' || page === 'grow' || page === 'skins') && direct)) closeSettings(); else { page = page === 'login' || page === 'reg' ? 'acc' : 'root'; render(-1); sfx('ui_click'); } }

/* ---------- 部品 ---------- */
const mouseLab = (m: number) => [0, 1, 2].filter(i => m & (1 << i)).map(i => `武${i + 1}`).join('+') || 'なし';
/** クリックに割り当てた物（ほかの操作に割り当てていればその名前、なければ撃つ武器） */
const clickLab = (b: number, m: number) => { const a = (Object.keys(settings.keys) as Action[]).find(k => settings.keys[k] === 'Mouse' + b); return a ? ACTION_JA[a].slice(0, 6) : mouseLab(m); };
/** キーボードの図: 割り当てたキーに、何をするキーかを小さく書く */
function kbMap(move: string) {
  const R = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'], used = new Map<string, string>();
  const SHORT: Partial<Record<Action, string>> = move === 'tank' ? { up: '前', down: '後', left: '左旋', right: '右旋' } : { up: '上', down: '下', left: '左', right: '右' };
  const S2: Partial<Record<Action, string>> = { weapon2: '武2', weapon3: '武3', combo1: '統合1', combo2: '統合2', boost: 'ブ', autoFire: '自動', useHeal: '修理', useFuel: '燃料', useShield: '盾', useEnergy: 'EN', lootAll: '回収', interact: '入る', facility: '施設', inventory: '持物', map: '地図', chat: '話す', rank: '順位', codex: '図鑑' };
  for (const a of Object.keys(DEFAULT_KEYS) as Action[]) used.set(settings.keys[a], SHORT[a] ?? S2[a] ?? '');
  const cap = (code: string, label: string, cls = '') => { const u = used.get(code); return el('span', { class: 'kk' + (u ? ' on' : '') + cls }, el('b', {}, label), u ? el('small', {}, u) : null); };
  return el('div', { class: 'kbmap', 'aria-hidden': 'true' },
    ...R.map((r, i) => el('div', { class: 'kr', style: `padding-left:${i * 14}px` }, ...(i === 3 ? [cap('ShiftLeft', 'Shift', ' wide')] : []), ...[...r].map(c => cap(/[0-9]/.test(c) ? 'Digit' + c : 'Key' + c, c)), ...(i === 2 ? [cap('Enter', 'Enter', ' wide')] : []))),
    el('div', { class: 'kr', style: 'padding-left:70px' }, cap('ControlLeft', 'Ctrl', ' wide'), cap('Space', 'Space', ' space'), el('span', { class: 'kk mouse on' }, el('b', {}, '🖱'), el('small', {}, `左:${clickLab(0, settings.ctl.fire.l)} 右:${clickLab(2, settings.ctl.fire.r)}`))));
}
function row(label: string, note: string | null, ctl: Node) {
  return el('div', { class: 'srow' }, el('div', { class: 'sl' }, el('b', {}, label), note ? el('small', {}, note) : null), el('div', { class: 'sc' }, ctl));
}
function toggle(get: () => boolean, set: (v: boolean) => void) {
  const b = el('button', { class: 'tg' + (get() ? ' on' : ''), role: 'switch', 'aria-checked': String(get()), onclick: () => { set(!get()); saveSettings(); sfx('ui_click'); render(); } }, el('i'));
  return b;
}
function seg<T extends string | number>(opts: [T, string][], get: () => T, set: (v: T) => void) {
  return el('div', { class: 'seg', role: 'radiogroup' }, ...opts.map(([v, l]) => el('button', { class: get() === v ? 'on' : '', role: 'radio', 'aria-checked': String(get() === v), onclick: () => { set(v); saveSettings(); sfx('ui_click'); render(); } }, l)));
}
function slider(min: number, max: number, step: number, get: () => number, set: (v: number) => void, unit = '', preview?: () => void) {
  const out = el('span', { class: 'rv' }, `${get()}${unit}`);
  const r = el('input', { type: 'range', min, max, step, value: get(), 'aria-label': '値' }) as HTMLInputElement;
  const paint = () => r.style.setProperty('--p', `${((Number(r.value) - min) / (max - min)) * 100}%`);
  r.oninput = () => { set(Number(r.value)); out.textContent = `${r.value}${unit}`; paint(); saveSettings(); };
  r.onchange = () => preview?.();
  paint();
  return el('div', { class: 'rng' }, r, out);
}
function section(t: string) { return el('h3', { class: 'ssec' }, t); }

/* ---------- 画面 ---------- */
function render(dir = 0) {
  $('#setTitle').textContent = TITLE[page];
  $('#setBack').classList.toggle('root', page === 'root');
  const ab = document.getElementById('accBox'); if (ab) $('#accSrc').append(ab);   // 名前・色・引き継ぎの部品は消さずに戻しておく
  const host = $('#setPages'), body = el('div', { class: 'spage' + (dir > 0 ? ' fwd' : dir < 0 ? ' bwd' : '') });
  host.textContent = ''; host.append(body);
  const P: Record<Page, () => void> = {
    root: () => {
      const g = el('div', { class: 'scat' });
      for (const c of CATS) g.append(el('button', { class: 'ccard', onclick: () => go(c.p) }, svg(c.icon), el('b', {}, c.t), el('small', {}, c.d), el('i', { class: 'arr' }, '›')));
      body.append(g);
    },
    gfx: () => {
      const G = settings.gfx, custom = () => { G.preset = 'custom'; };
      body.append(
        row('画質プリセット', 'まとめて切り替え。動きが重いときは「低」に', seg([['high', '高'], ['mid', '中'], ['low', '低'], ['custom', 'カスタム']] as const, () => G.preset, v => { G.preset = v; if (v !== 'custom') Object.assign(G, PRESETS[v]); })),
        section('詳細'),
        row('エフェクトの量', '爆発の火花・噴射の光の粒', seg([[0, 'オフ'], [1, '少'], [2, '中'], [3, '多']], () => G.particles, v => { G.particles = v; custom(); })),
        row('背景', '「シンプル」は星雲と遠くの惑星を省いて軽くする', seg([['full', 'きれい'], ['simple', 'シンプル']] as const, () => G.bg, v => { G.bg = v; custom(); })),
        row('フレームレート', '30にすると電池の減りが少ない', seg([[60, '60fps'], [30, '30fps']] as const, () => G.fps, v => { G.fps = v; custom(); })),
        row('画面の揺れ', '近くの爆発で画面が揺れる', toggle(() => G.shake, v => { G.shake = v; custom(); })),
        row('画面の縁を暗くする', '映画のような周辺の陰り', toggle(() => G.vignette, v => { G.vignette = v; })),
        row('プレイヤー名の表示', '他の機体の上に名前を出す', toggle(() => G.names, v => { G.names = v; })),
        row('重い時に自動で画質を下げる', 'オンだと、動きが重い時だけ描く細かさを少し下げてカクつきを防ぐ（軽くなれば戻す）。オフだと、いつも選んだ画質のまま', toggle(() => G.autoRes, v => { G.autoRes = v; })),
        el('p', { class: 'note' }, `いまの描く細かさ: ${RENDER.res}倍（端末の細かさ ${Math.round(RENDER.dpr * 100) / 100}倍・画質「高」は最大2倍、「中」は1.5倍${RENDER.drop && G.autoRes ? `・重いので ${RENDER.drop * 0.25} 下げ中` : ''}）`),
      );
    },
    snd: () => {
      const A = settings.snd, t = () => sfx('ui_ok');
      body.append(
        row('全体の音量', null, slider(0, 100, 5, () => A.master, v => { A.master = v; }, '', t)),
        row('BGM', null, slider(0, 100, 5, () => A.bgm, v => { A.bgm = v; })),
        row('効果音', '射撃・爆発・エンジンなど', slider(0, 100, 5, () => A.sfx, v => { A.sfx = v; }, '', () => sfx('shot_laser'))),
        row('画面の操作音', 'ボタン・メニューの音', slider(0, 100, 5, () => A.ui, v => { A.ui = v; }, '', () => sfx('ui_click'))),
        section('その他'),
        row('消音', 'すべての音を止める', toggle(() => A.mute, v => { A.mute = v; })),
        row('BGMを流す', 'オフにするとBGMを読み込まない（通信量の節約）', toggle(() => A.music, v => { A.music = v; })),
        row('裏にいるときは音を止める', 'ほかのアプリに切り替えたとき', toggle(() => A.bgPause, v => { A.bgPause = v; })),
        row('振動', '被弾したときに振動（対応する端末のみ）', toggle(() => A.vibrate, v => { A.vibrate = v; })),
        row('試しに鳴らす', null, el('div', { class: 'btns' }, ...([['射撃', 'shot_laser'], ['爆発', 'boom_l'], ['発見', 'discover']] as const).map(([l, s]) => el('button', { onclick: () => sfx(s) }, l)))),
      );
    },
    ctl: () => {
      body.append(el('div', { class: 'stabs' },
        el('button', { class: ctlTab === 'kb' ? 'on' : '', onclick: () => { ctlTab = 'kb'; render(); } }, 'キーボード・マウス'),
        el('button', { class: ctlTab === 'touch' ? 'on' : '', onclick: () => { ctlTab = 'touch'; render(); } }, 'タッチ（スマホ・タブレット）')));
      const C = settings.ctl;
      const AF_NOTE = { off: '自分で撃つ', sight: '機首の正面に敵が入ると武器1を自動で撃つ（Bullet Echo）', stop: '止まっている間、いちばん近い敵へ向いて武器1を撃つ（Archero）' } as const;
      body.append(row('自動射撃', `${AF_NOTE[C.autoFire]}。PC は ${keyName(settings.keys.autoFire)} キーで入／切`,
        seg([['off', '切'], ['sight', '正面の敵'], ['stop', '止まると撃つ']] as const, () => C.autoFire, v => { C.autoFire = v; if (v !== 'off') C.autoLast = v; saveSettings(); render(); })));
      if (ctlTab === 'kb') {
        const PC_NOTE = {
          tank: 'A・D で機首を回し、W・S で前進・後退（Nova Drift・Cosmoteer）',
          dir: '押した方向へ進み、機首も進む向きを向く',
          steer: '機首はマウスの方。W でその向きへ前進、S で後退、A・D で横へ平行移動（Starsector・Starblast.io）',
        } as const;
        body.append(row('PCの移動のしかた', PC_NOTE[C.move],
          seg([['tank', '戦車式'], ['dir', '方向式'], ['steer', 'マウス操作']] as const, () => C.move, v => { C.move = v; saveSettings(); render(); })));
        // キー配置: 何をするキーかを種類ごとにまとめ、キーボードの図でどこに何があるかも見せる
        body.append(el('div', { class: 'kbhelp' }, el('b', {}, 'キーの変え方'), el('span', {}, '① 変えたい操作の右のキーを押す → ② 黄色く光ったら、使いたいキーを押す（Escでやめる）。ほかの操作と同じキーを選ぶと、2つのキーが入れ替わります。マウスのボタン（左・右クリック、ホイール押し、戻る・進むボタン）も割り当てられます。左・右クリックをほかの操作に割り当てると、そのクリックでは武器を撃たなくなります。')));
        body.append(kbMap(C.move));
        const MOVE: Record<string, Partial<Record<Action, string>>> = {
          tank: { up: '前進', down: '後退', left: '左に旋回', right: '右に旋回' }, dir: { up: '上へ', down: '下へ', left: '左へ', right: '右へ' },
          steer: { up: 'マウスの方へ前進', down: '後退', left: '左へ平行移動', right: '右へ平行移動' },
        };
        const NOTE: Partial<Record<Action, string>> = {
          weapon2: '撃つ武器は下の「武器の割り当て」で選ぶ', weapon3: '撃つ武器は下の「武器の割り当て」で選ぶ', combo1: '好きな武器をまとめて撃つキー（下で選ぶ）', combo2: '好きな武器をまとめて撃つキー（下で選ぶ）', boost: '押している間ブースト（ワープ・ブリンクは押した瞬間）', autoFire: '機首の正面の敵などを自動で撃つ', lootAll: '開かずに全部取る', interact: 'ダンジョンに入る・宝箱を開ける',
          useHeal: '戦闘中は使えない', useFuel: '戦闘中は使えない', useShield: '戦闘中は使えない', useEnergy: 'ブーストのエネルギーを満タンに',
        };
        const GROUPS: [string, (Action | string)[]][] = [
          ['移動', ['up', 'down', 'left', 'right', 'boost']],
          ['戦闘', ['#照準:マウス', 'weapon2', 'weapon3', 'combo1', 'combo2', 'autoFire']],
          ['アイテム', ['useHeal', 'useFuel', 'useShield', 'useEnergy', 'lootAll', 'interact']],
          ['画面', ['inventory', 'facility', 'map', 'chat', 'rank', 'codex']],
        ];
        for (const [title, acts] of GROUPS) {
          const grid = el('div', { class: 'kbgrid' });
          for (const x of acts) {
            if (x.startsWith('#')) { const [n, k] = x.slice(1).split(':'); grid.append(el('div', { class: 'kbrow fixed' }, el('div', {}, el('b', {}, n), el('small', {}, '変えられません')), el('span', { class: 'kcap fix' }, k))); continue; }
            const a = x as Action, on = listening === a, sub = MOVE[C.move]?.[a] ?? NOTE[a];
            const name = a === 'up' || a === 'down' || a === 'left' || a === 'right' ? ({ up: '上', down: '下', left: '左', right: '右' } as const)[a] + 'キー' : ACTION_JA[a];
            grid.append(el('div', { class: 'kbrow' + (on ? ' wait' : '') }, el('div', {}, el('b', {}, name), sub ? el('small', {}, sub) : null),
              el('button', { class: 'kcap' + (on ? ' wait' : ''), 'aria-label': `${name}のキーを変える`, onclick: () => { listening = on ? null : a; render(); } }, on ? 'キーを押して…' : keyName(settings.keys[a]))));
          }
          body.append(el('h3', { class: 'ssec' }, title), grid);
        }
        // 武器の割り当て: クリックやキーごとに、撃つ武器を選ぶ（2つ以上選ぶと、まとめて撃つ）
        const FR = C.fire, mk = (k: keyof typeof FR) => el('div', { class: 'seg' }, ...[0, 1, 2].map(i => el('button', { class: FR[k] & (1 << i) ? 'on' : '', 'aria-pressed': String(!!(FR[k] & (1 << i))), onclick: () => { FR[k] ^= 1 << i; saveSettings(); sfx('ui_click'); render(); } }, `武器${i + 1}`)));
        const lab = (k: keyof typeof FR) => k === 'l' || k === 'r' ? FIRE_JA[k] : `${FIRE_JA[k]}（${keyName(settings.keys[k === 'k2' ? 'weapon2' : k === 'k3' ? 'weapon3' : k === 'c1' ? 'combo1' : 'combo2'])}）`;
        const what = (m: number) => { const ws = [0, 1, 2].filter(i => m & (1 << i)).map(i => `武器${i + 1}`); return ws.length ? (ws.length > 1 ? `${ws.join('＋')} をまとめて撃つ` : `${ws[0]} を撃つ`) : '何もしない'; };
        body.append(el('h3', { class: 'ssec' }, '武器の割り当て'), el('p', { class: 'note' }, 'スマホの統合ボタンと同じように、クリックやキーごとに撃つ武器を選べます。2つ以上選ぶと、1つのクリック・キーでまとめて撃ちます。武器1〜3は、付けている武器の種類の順（画面左上の武器の表示）です。'),
          ...(Object.keys(FR) as (keyof typeof FR)[]).map(k => row(lab(k), what(FR[k]), mk(k))),
          el('div', { class: 'btns' }, el('button', { onclick: () => { C.fire = { ...DEFAULT_FIRE }; saveSettings(); sfx('ui_ok'); render(); } }, '武器の割り当てを初期設定に戻す')));
        body.append(el('p', { class: 'note' }, '移動は矢印キーでもできます。'),
          el('div', { class: 'btns' }, el('button', { onclick: () => { settings.keys = { ...DEFAULT_KEYS }; saveSettings(); sfx('ui_ok'); render(); } }, 'キー配置を初期設定に戻す')));
      } else {
        const T = settings.touch;
        body.append(
          el('button', { class: 'pri big', onclick: () => { closeSettings(); openLayoutEditor(() => openSettings('ctl')); } }, 'ボタン配置を編集する（位置・大きさ）'),
          row('スマホの移動のしかた', ({
            smart: 'スティックを倒した方向へ進む。攻撃ボタンを押すと近くの敵へ自動で向いて撃ち、引っぱるとその方向へ撃つ（Brawl Stars）',
            tank: '左右に倒すと旋回、上で前進・下で後退（Starblast.io）',
            twin: '左のスティックで移動、画面の右半分を触って引くと、その向きへ撃つ（ZombsRoyale.io・Diep.io）',
            tap: '画面を触った場所へ飛んでいく。指を置いたまま動かすと追いかける。攻撃はボタン（Brawl Stars のタップ移動・Galaxy Attack）',
          } as const)[C.touchMove],
            seg([['smart', 'おまかせ'], ['tank', '戦車式'], ['twin', 'ツインスティック'], ['tap', 'タップ移動']] as const, () => C.touchMove, v => { C.touchMove = v; saveSettings(); render(); })),
          row('ボタンの不透明度', '低くすると後ろが見やすい', slider(30, 100, 5, () => Math.round(T.opacity * 100), v => { T.opacity = v / 100; }, '%')),
          row('移動スティック', '「触った所」は左半分のどこを触っても出る', seg([['float', '触った所に出る'], ['fixed', '決まった位置']] as const, () => (T.stickFloat ? 'float' : 'fixed'), v => { T.stickFloat = v === 'float'; })),
          el('h3', { class: 'ssec' }, '武器ボタンの統合'),
          el('p', { class: 'note' }, '好きな武器を1つのボタンにまとめられます（2つ以上選ぶとボタンが出ます）。押すと選んだ武器をまとめて撃ちます。出したボタンは「ボタン配置を編集する」で好きな場所・大きさにできます。'),
          ...[0, 1].map(ci => row(`統合ボタン${ci + 1}`, comboOn(T.combos[ci]) ? `武器${[0, 1, 2].filter(i => T.combos[ci] & (1 << i)).map(i => i + 1).join('+')} をまとめて撃つ` : '使わない（武器を2つ以上選ぶ）',
            el('div', { class: 'seg' }, ...[0, 1, 2].map(i => el('button', { class: T.combos[ci] & (1 << i) ? 'on' : '', 'aria-pressed': String(!!(T.combos[ci] & (1 << i))), onclick: () => { T.combos[ci] ^= 1 << i; saveSettings(); sfx('ui_click'); render(); } }, `武器${i + 1}`))))),
          row('まとめた武器の元のボタン', '統合ボタンに入れた武器の、ひとつずつのボタンを隠して画面を広くする', toggle(() => T.hideMerged, v => { T.hideMerged = v; })),
          row('手動照準砲の自動照準', '手動照準砲のボタンを押すだけで近くの敵を狙う（引っぱると手動）', toggle(() => T.autoAim, v => { T.autoAim = v; })),
          el('div', { class: 'btns' }, el('button', { onclick: () => { resetSettings('touch'); sfx('ui_ok'); render(); } }, 'タッチ操作を初期設定に戻す')),
        );
      }
    },
    hud: () => {
      const H = settings.hud;
      body.append(
        row('HUDの大きさ', '左上の機体情報・右上のボタン', slider(70, 130, 5, () => H.scale, v => { H.scale = v; }, '%')),
        row('レーダーの大きさ', null, slider(70, 150, 5, () => H.radar, v => { H.radar = v; }, '%')),
        row('通信の遅れ（ms）を表示', null, toggle(() => H.ping, v => { H.ping = v; })),
        row('座標を表示', null, toggle(() => H.coords, v => { H.coords = v; })),
        row('撃墜・お知らせの流れる表示', '右上に流れる文字', toggle(() => H.feed, v => { H.feed = v; })),
        ...(matchMedia('(pointer: coarse)').matches ? [
          row('PC版の画面で表示', 'メニューや情報の画面を、PC版と同じ並び・同じ大きさのバランスのまま縮めて表示します（文字が読めてボタンが押せる大きさまで）。操作（スティック・攻撃ボタン）はスマホのまま', toggle(() => H.pcui, v => { H.pcui = v; })),
          row('画面の端の補正', 'iPhone のホーム画面アプリで右端（縦持ちの下端）が切れる時は、切れなくなるまで増やす', slider(0, 100, 1, () => H.trim, v => { H.trim = v; }, 'px')),
          el('p', { class: 'note diag' }, '画面の診断: ', diagText()),
        ] : []),
        el('div', { class: 'btns' }, el('button', { onclick: () => { resetSettings('hud'); sfx('ui_ok'); render(); } }, '画面表示を初期設定に戻す')),
      );
    },
    acc: () => {
      body.append($('#accBox'));   // 名前・色・引き継ぎ（main.ts が使う部品をそのまま使う）
      $('#accBox').dataset.mode = '';
      $('#setGoWrap').classList.toggle('hide', hooks.inGame());
      $('#renameBtn').classList.toggle('hide', !hooks.inGame());
    },
    // ログインと新規登録はそれぞれ専用の画面（必要な入力欄だけを出す）
    skins: () => skinsPage(body, id => hooks.skin(id)),
    grow: () => growthPage(body),
    login: () => { body.append($('#accBox')); $('#accBox').dataset.mode = 'login'; $('#acctMsg').textContent = ''; },
    reg: () => { body.append($('#accBox')); $('#accBox').dataset.mode = 'reg'; $('#acctMsg').textContent = ''; },
    help: () => {
      const k = (a: Action) => el('kbd', {}, keyName(settings.keys[a]));
      body.append(
        section('遊び方'),
        el('p', {}, '「持ち物」で装備・弾薬・燃料を整えて出撃。ダンジョンで素材や部品を集めて拠点まで持ち帰り、物資保管倉庫にしまいます。ハザード（赤い場所）では他のプレイヤーに襲われ、撃墜されると戦利品・物資保管庫の中身を全部落とします（メモリーバンクの中身は守られます）。'),
        el('p', {}, '拠点には施設が分かれて並んでいます。円の中に入ると、その施設を使えます：物資保管倉庫・アウトフィッター（機体の組み合わせ・燃料）・ファブリケーター（製作）・トレーディングポスト（売買）・コロシアム（対戦）。'),
        section('キーボード・マウス'),
        el('p', { class: 'keys' }, k('up'), k('left'), k('down'), k('right'), ' 移動（設定 → 操作 で 戦車式・方向式・マウス操作 から選べる）　マウス 照準　左クリック 武器1　右クリック/', k('weapon2'), ' 武器2　', k('weapon3'), ' 武器3　', k('combo1'), k('combo2'), ' 統合キー（好きな武器をまとめて撃つ）　', k('boost'), ' ブースト（ワープドライブを付けていればワープ）　',
          k('useHeal'), ' 修理キット　', k('useFuel'), ' 燃料缶　', k('useShield'), ' シールドセル　', k('useEnergy'), ' エネルギーセル　', k('interact'), ' 入る・開ける　', k('lootAll'), ' まとめて回収　', k('inventory'), ' 持ち物　', k('facility'), ' 施設　', k('map'), ' 星図　', k('codex'), ' 図鑑　', k('rank'), ' ランキング　', k('chat'), ' チャット　', k('autoFire'), ' 自動射撃の入／切　（キーとマウスのボタンは「操作」で変えられます）'),
        section('セーフティ（緑の円）'),
        el('p', {}, '撃たれず、施設を使えます。1分いると透明化し、セーフティを出るまでほかの人から見えなくなります（ただし拠点の中心付近＝施設の輪のあたりまでは姿が見え、その外側に向かってだんだん見えなくなります）。星図にはセーフティにいることだけが出ます。'),
        section('戦闘中・使うアイテム'),
        el('p', {}, '攻撃したり攻撃を受けたりしてから8秒間は「戦闘中」で、修理キット・燃料缶は使えず、入港や施設も使えません。修理キットと燃料缶は拠点の外ではそれぞれ3回まで使えて、セーフティに戻ると回数が戻ります。'),
        section('撃墜・ロストボックス・保管箱'),
        el('p', {}, '撃墜されると、戦利品・物資保管庫の中身がロストボックスとしてその場に落ちます（時間がたつと消えます）。位置は星図とミニマップに赤い箱で出て、ミニマップの外なら端の矢印で方向が分かります。ハザードには自分だけの保管箱を置けて、中身は製作の材料にも使えます。'),
        section('ダンジョン・図鑑・マップ'),
        el('p', {}, 'ダンジョンは種類ごとに落とす素材や出やすい部品が違います。図鑑（', k('codex'), '）で敵とダンジョンの落とし物を確認でき、星図でダンジョンを押しても出る物が分かります。ミニマップを押すと星図が開きます。星図ではピンやスタンプを置けて、目的地にした場所へは点線と矢印で案内されます。'),
        section('狙い方'),
        el('p', {}, '機体は進む方向を向き、ほとんどの武器は機首の向きに撃ちます。向いている方向（左右20°ほど）に敵がいると、少しだけ自動でそちらへ向きます。手動照準砲だけは機首と関係なく、マウス・右スティックで狙った方向へ撃てます。'),
        section('レベル・スキン'),
        el('p', {}, '敵やプレイヤーを倒す・ダンジョン攻略・製作で経験値が入り、レベルが上がります（上限なし。上がるほど次までが長い）。レベルごとに少しのクレジットと、ほんの少しだけ基礎体力・燃料のもちが上がり、5レベルごとにスキンがもらえます。スキンは全200種類で、ドロップや実績でも手に入ります（拠点のアウトフィッター →「スキン」で着せ替え）。レベルと実績は、画面左上の体力などの表示を押すと見られます。レジェンダリー以上のスキンは、どの武器を撃っても弾がスキンの色になります。'),
        el('p', {}, 'レア度には安全レベルがあります（アンコモン5・レア15・エピック30・レジェンダリー50）。届いていない部品は、撃墜されると装備中でもメモリーバンクの中でも、1つずつ30%の確率で落としてしまいます。'),
        section('シールド'),
        el('p', {}, 'バリアを付けると、その方向からのダメージが減ります。ダメージを受けすぎるとシールドが割れ、30秒攻撃を受けなければ回復します（画面左上のシールドの表示）。'),
        section('タッチ'),
        el('p', {}, '左側のスティックを倒した方向へ進みます（倒した量で速さが変わり、指が外へ出てもスティックがついてきます）。攻撃ボタンを押している間は、近くの敵へ自動で機首を向けて撃つので、スティックで動き回りながら戦えます（狙っている敵に赤い照準）。ボタンを押したまま引っぱると、その方向を狙えます。「操作」で戦車式にも変えられます。武器は機首の向きに撃ち、正面に敵がいると少しだけ自動で狙います。手動照準砲だけは、武器ボタンを押したまま引っぱった方向（押すだけなら近くの敵）を狙えます。ボタンの位置と大きさは「操作」→「ボタン配置を編集する」で変えられます。'),
      );
    },
    other: () => {
      body.append(
        row('お知らせ', null, el('button', { onclick: () => { closeSettings(); hooks.news(); } }, '開く')),
        row('すべての設定を初期設定に戻す', 'グラフィック・サウンド・操作・画面表示（口座は消えません）', el('button', { class: 'danger', onclick: (e: MouseEvent) => {
          const b = e.currentTarget as HTMLButtonElement;
          if (b.dataset.sure) { resetSettings(); sfx('ui_ok'); render(); } else { b.dataset.sure = '1'; b.textContent = 'もう一度押すと戻します'; sfx('ui_error'); }
        } }, '初期設定に戻す')),
        row('バージョン', null, el('span', { class: 'fixk' }, 'STARFORGE v1.11')),
      );
    },
  };
  P[page]();
}

/** プロフィールが届いた時: スキン・実績の画面を開いていれば描き直す */
export function refreshGrowth() { if (!$('#settings').classList.contains('hide') && (page === 'skins' || page === 'grow')) render(0); }
