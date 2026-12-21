/** 設定の中身（端末に保存）。変えたら onSettings に登録した処理が呼ばれる */
export type Action = 'up' | 'down' | 'left' | 'right' | 'weapon2' | 'weapon3' | 'boost' | 'interact' | 'facility' | 'inventory' | 'map' | 'chat' | 'emote' | 'rank' | 'autoFire' | 'lootAll' | 'useHeal' | 'useFuel' | 'useShield' | 'useEnergy' | 'codex' | 'combo1' | 'combo2';
export type Ctl = 'stick' | 'atk0' | 'atk1' | 'atk2' | 'cmb0' | 'cmb1' | 'boost' | 'act' | 'use';
export interface Place { x: number; y: number; s: number }
export interface Settings {
  gfx: { preset: 'high' | 'mid' | 'low' | 'custom'; particles: number; bg: 'full' | 'simple'; shake: boolean; fps: 30 | 60; vignette: boolean; names: boolean; /** 重い時に自動で画質を下げる */ autoRes: boolean };
  snd: { master: number; bgm: number; sfx: number; ui: number; mute: boolean; bgPause: boolean; music: boolean; vibrate: boolean };
  keys: Record<Action, string>;
  touch: { layout: Record<Ctl, Place>; opacity: number; autoAim: boolean; stickFloat: boolean; /** 統合ボタン（武器の組み合わせ。bit0=武器1…、0=使わない） */ combos: number[]; /** 統合した武器の元のボタンを隠す */ hideMerged: boolean };
  /** trim: 画面の端の補正（px）。iPhone のホーム画面アプリで端が見切れる時に、縦持ちの下端＝横画面の右端を内側へ寄せる */
  hud: { scale: number; radar: number; ping: boolean; coords: boolean; feed: boolean; trim: number; /** スマホでも PC版の見た目（文字の大きさ・画面の並び）で表示する（操作はタッチのまま） */ pcui: boolean };
  /**
   * 操作のしかた（似たゲーム10本を参考に、好きな物を選べる）
   * PC  move: tank 戦車式（Nova Drift・Cosmoteer）/ dir 方向式 / steer マウス操作（Starsector・Starblast）
   * スマホ touchMove: smart おまかせ（Brawl Stars）/ tank 戦車式（Starblast）/ twin ツインスティック（ZombsRoyale・Diep.io）/ tap タップ移動（Brawl Stars・Galaxy Attack）
   * autoFire: off / sight 正面に敵が入ったら撃つ（Bullet Echo）/ stop 止まると近くの敵を撃つ（Archero）。autoLast は切り替えキーで戻す先
   */
  ctl: { move: MoveMode; touchMove: TouchMode; autoFire: AutoFire; autoLast: Exclude<AutoFire, 'off'>;
    /** PC: クリック・キーごとに撃つ武器（bit0=武器1 bit1=武器2 bit2=武器3。2つ以上でまとめて撃つ。0=何もしない） */ fire: PcFire };
}
export interface PcFire { l: number; r: number; k2: number; k3: number; c1: number; c2: number }
/** 初期: 左クリック=武器1、右クリックと武器2キー=武器2、武器3キー=武器3、統合キーは未設定 */
export const DEFAULT_FIRE: PcFire = { l: 1, r: 2, k2: 2, k3: 4, c1: 0, c2: 0 };
export const FIRE_JA: Record<keyof PcFire, string> = { l: '左クリック', r: '右クリック', k2: '武器2キー', k3: '武器3キー', c1: '統合キー1', c2: '統合キー2' };
export type MoveMode = 'tank' | 'dir' | 'steer';
export type TouchMode = 'smart' | 'tank' | 'twin' | 'tap';
export type AutoFire = 'off' | 'sight' | 'stop';
export const ACTION_JA: Record<Action, string> = {
  up: '前進（方向式では上へ）', down: '後退（方向式では下へ）', left: '左に旋回（方向式では左へ）', right: '右に旋回（方向式では右へ）', weapon2: '武器2（右クリックでも）', weapon3: '武器3', boost: 'ブースト',
  useHeal: '修理キットを使う', useFuel: '燃料缶を使う', useShield: 'シールドセルを使う', useEnergy: 'エネルギーセルを使う', autoFire: '自動射撃の入／切', lootAll: '近くのドロップ品・宝箱をまとめて回収', interact: '入る・開ける・調べる', facility: '拠点の施設を開く', inventory: '持ち物', map: '星図（マップ）', chat: 'チャット', emote: 'ペットのエモート', rank: '週間ランキング', codex: '図鑑', combo1: '統合キー1', combo2: '統合キー2',
};
export const CTL_JA: Record<Ctl, string> = { stick: '移動スティック', atk0: '武器1', atk1: '武器2', atk2: '武器3', cmb0: '統合ボタン1', cmb1: '統合ボタン2', boost: 'ブースト', act: '調べる・まとめて回収', use: '使うアイテム（修理・燃料など）' };
export const DEFAULT_KEYS: Record<Action, string> = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', weapon2: 'KeyQ', weapon3: 'Space', boost: 'ShiftLeft',
  useHeal: 'Digit1', useFuel: 'Digit2', useShield: 'Digit3', useEnergy: 'Digit4', autoFire: 'KeyX', lootAll: 'KeyG', interact: 'KeyF', facility: 'KeyC', inventory: 'KeyE', map: 'KeyM', chat: 'Enter', emote: 'KeyT', rank: 'KeyR', codex: 'KeyB', combo1: 'KeyZ', combo2: 'KeyV',
};
/** 画面の横・縦に対する位置（0〜1）と大きさ（1 = 標準） */
export const DEFAULT_LAYOUT: Record<Ctl, Place> = {
  stick: { x: 0.13, y: 0.72, s: 1 }, atk0: { x: 0.925, y: 0.83, s: 1 }, atk1: { x: 0.81, y: 0.88, s: 1 },
  atk2: { x: 0.835, y: 0.68, s: 1 }, cmb0: { x: 0.7, y: 0.85, s: 1 }, cmb1: { x: 0.72, y: 0.62, s: 1 }, boost: { x: 0.94, y: 0.6, s: 1 }, act: { x: 0.86, y: 0.4, s: 1 }, use: { x: 0.5, y: 0.9, s: 1 },
};
export const PRESETS = {
  high: { particles: 3, bg: 'full', shake: true, fps: 60 },
  mid: { particles: 2, bg: 'full', shake: true, fps: 60 },
  low: { particles: 1, bg: 'simple', shake: false, fps: 30 },
} as const;
const touchDev = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
function defaults(): Settings {
  return {
    gfx: { preset: touchDev ? 'mid' : 'high', ...PRESETS[touchDev ? 'mid' : 'high'], vignette: true, names: true, autoRes: true } as Settings['gfx'],
    snd: { master: 80, bgm: 60, sfx: 80, ui: 60, mute: false, bgPause: true, music: true, vibrate: true },
    keys: { ...DEFAULT_KEYS },
    touch: { layout: JSON.parse(JSON.stringify(DEFAULT_LAYOUT)), opacity: 0.9, autoAim: true, stickFloat: true, combos: [0, 0], hideMerged: true },
    hud: { scale: 100, radar: 100, ping: true, coords: true, feed: true, trim: 0, pcui: false },
    ctl: { move: 'tank', touchMove: 'smart', autoFire: 'off', autoLast: 'sight', fire: { ...DEFAULT_FIRE } },
  };
}
function load(): Settings {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem('sf_settings') || '{}');
    for (const k of Object.keys(d) as (keyof Settings)[]) if (s[k] && typeof s[k] === 'object') Object.assign(d[k], s[k]);
    d.keys = { ...DEFAULT_KEYS, ...d.keys }; d.touch.layout = { ...JSON.parse(JSON.stringify(DEFAULT_LAYOUT)), ...d.touch.layout }; d.touch.combos = Array.isArray(d.touch.combos) ? [0, 1].map(i => (Number(d.touch.combos[i]) | 0) & 7) : [0, 0]; d.touch.hideMerged = (s.touch?.hm2 ? !!d.touch.hideMerged : true); (d.touch as any).hm2 = 1;   // 統合した武器の元のボタンは、初めは隠す（統合ボタンと重なって見えないように）
    if (!['tank', 'dir', 'steer'].includes(d.ctl.move)) d.ctl.move = 'steer';   // なくした「マウス照準」を選んでいた人は、似ている「マウス操作」へ
    const F = (d.ctl.fire ?? {}) as Partial<PcFire>; d.ctl.fire = { ...DEFAULT_FIRE }; for (const k of Object.keys(DEFAULT_FIRE) as (keyof PcFire)[]) if (Number.isInteger(F[k])) d.ctl.fire[k] = (F[k]! | 0) & 7;
  } catch { /* 壊れていたら初期値 */ }
  return d;
}
export const settings: Settings = load();
const subs: (() => void)[] = [];
export const onSettings = (f: () => void) => { subs.push(f); };
export function saveSettings() {
  try { localStorage.setItem('sf_settings', JSON.stringify(settings)); } catch { /* 保存できなくても動く */ }
  for (const f of subs) f();
}
export function resetSettings(part?: keyof Settings) {
  const d = defaults();
  if (part) (settings as any)[part] = d[part]; else Object.assign(settings, d);
  saveSettings();
}
/** キーの表示名 */
/** マウスのボタンもキーとして割り当てられる（Mouse0 = 左クリック …） */
export const MOUSE_JA = ['左クリック', 'ホイール押し', '右クリック', 'マウス戻る', 'マウス進む'];
export function keyName(code: string) {
  const m: Record<string, string> = { Space: 'Space', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', AltLeft: '左Alt', AltRight: '右Alt',
    Enter: 'Enter', Tab: 'Tab', Backspace: 'BS', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Escape: 'Esc' };
  if (m[code]) return m[code];
  if (code.startsWith('Mouse')) return MOUSE_JA[Number(code.slice(5))] ?? 'マウス' + code.slice(5);
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'テンキー' + code.slice(6);
  return code;
}
/** 統合ボタン i が使われているか（武器2つ以上を選んでいる） */
export const comboOn = (m: number) => [1, 2, 4].filter(b => m & b).length >= 2;
