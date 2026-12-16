/**
 * 音（BGM と効果音）。音のファイルは tools/audio で作ったもの
 * - 効果音は1つのファイル（sfx.mp3）にまとめてあり、位置を sfx.json に書いてある
 * - BGM は場面ごと。ハザードとダンジョンには「戦闘の層」を重ね、戦いになると音量を上げる
 * - スマホは画面を触るまで音を出せないので、最初に触ったときに準備する
 */
import { settings, onSettings } from './settings';

export type Sfx = 'shot_laser' | 'shot_heavy' | 'shot_enemy' | 'missile' | 'mine' | 'emp' | 'flare' | 'hit' | 'hit_me' | 'shield' | 'boom_s' | 'boom_l' |
  'boost' | 'engine' | 'ui_click' | 'ui_open' | 'ui_close' | 'ui_error' | 'ui_ok' | 'coin' | 'pickup' | 'equip' | 'craft' | 'warn' | 'discover' |
  'warp' | 'dock' | 'respawn' | 'kill' | 'death' | 'chat';
export type Scene = 'none' | 'safe' | 'hazard' | 'dungeon' | 'arena';
const UI_SFX = new Set<Sfx>(['ui_click', 'ui_open', 'ui_close', 'ui_error', 'ui_ok', 'coin', 'equip', 'craft', 'chat', 'warn']);
/** 同じ音が同時に鳴る数の上限（多すぎるとうるさく、重くなる） */
const MAX_SAME: Partial<Record<Sfx, number>> = { shot_laser: 6, shot_enemy: 6, shot_heavy: 4, hit: 5, boom_s: 5, boom_l: 3, missile: 4, shield: 3, ui_click: 2 };
const BASE = 'assets/audio/';

let ctx: AudioContext | null = null, master: GainNode, bgm: GainNode, sfxG: GainNode, uiG: GainNode;
let sprite: AudioBuffer | null = null, map: Record<string, [number, number]> = {}, rate = 44100, offset = 0;
let musicInfo: Record<string, { samples: number }> = {};
const playing = new Map<Sfx, number>();
let total = 0;
const listener = { x: 0, y: 0 };

function vol(v: number) { return Math.pow(Math.max(0, Math.min(100, v)) / 100, 1.6); }   // 耳に自然な音量カーブ
function applyVolumes() {
  if (!ctx) return;
  const s = settings.snd, t = ctx.currentTime;
  master.gain.setTargetAtTime(s.mute ? 0 : vol(s.master), t, 0.05);
  bgm.gain.setTargetAtTime(s.music ? vol(s.bgm) * 0.9 : 0, t, 0.1);
  sfxG.gain.setTargetAtTime(vol(s.sfx), t, 0.05);
  uiG.gain.setTargetAtTime(vol(s.ui), t, 0.05);
  if (s.music && want !== 'none' && !cur) setScene(want, true);
}
onSettings(applyVolumes);

/** 最初に画面を触ったとき（クリック・キー）に呼ぶ */
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended' && document.visibilityState === 'visible') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor();      // 全体の音が割れないように
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  master = ctx.createGain(); bgm = ctx.createGain(); sfxG = ctx.createGain(); uiG = ctx.createGain();
  bgm.connect(master); sfxG.connect(master); uiG.connect(master); master.connect(comp).connect(ctx.destination);
  // iOS は無音を1回鳴らすと音が出せるようになる
  const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
  ctx.resume().catch(() => {});
  applyVolumes();
  loadSprite();
  if (want !== 'none') setScene(want, true);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.visibilityState === 'hidden' && settings.snd.bgPause) ctx.suspend().catch(() => {});
  else if (document.visibilityState === 'visible') ctx.resume().catch(() => {});
});

async function fetchBuf(url: string) {
  const r = await fetch(url); if (!r.ok) throw new Error(url);
  const data = await r.arrayBuffer();
  return await new Promise<AudioBuffer>((ok, ng) => ctx!.decodeAudioData(data, ok, ng));
}
async function loadSprite() {
  try {
    const [m, mi] = await Promise.all([fetch(BASE + 'sfx.json').then(r => r.json()), fetch(BASE + 'music.json').then(r => r.json())]);
    musicInfo = mi; map = m.sounds; rate = m.sr;
    sprite = await fetchBuf(BASE + 'sfx.mp3');
    // 先頭の印（クリック）を探して、端末ごとの読み込みのずれ（無音の詰め物）を測る
    const d = sprite.getChannelData(0), mark = Math.round(m.mark * sprite.sampleRate / rate); let best = 0, bi = mark;
    for (let i = Math.max(0, mark - 3000); i < Math.min(d.length, mark + 6000); i++) { const a = Math.abs(d[i]); if (a > best) { best = a; bi = i; } }
    offset = (bi - mark) / sprite.sampleRate;
  } catch (e) { console.warn('効果音を読み込めませんでした', e); }
}

/** 効果音を鳴らす。x,y があれば自分からの距離で音量と左右を決める */
export function sfx(name: Sfx, o: { x?: number; y?: number; vol?: number; rate?: number; ui?: boolean } = {}) {
  if (!ctx || !sprite || ctx.state !== 'running') return;
  const seg = map[name]; if (!seg) return;
  let g = o.vol ?? 1, p = 0;
  if (o.x !== undefined && o.y !== undefined) {
    const dx = o.x - listener.x, dy = o.y - listener.y, d = Math.hypot(dx, dy);
    if (d > 1900) return;
    g *= Math.pow(1 - d / 1900, 1.6); p = Math.max(-0.8, Math.min(0.8, dx / 900));
    if (g < 0.02) return;
  }
  const n = playing.get(name) ?? 0;
  if (n >= (MAX_SAME[name] ?? 4) || total >= 28) return;
  const src = ctx.createBufferSource(); src.buffer = sprite;
  src.playbackRate.value = o.rate ?? 1;
  const gain = ctx.createGain(); gain.gain.value = g;
  let node: AudioNode = gain;
  if (p && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = p; gain.connect(pn); node = pn; }
  node.connect(o.ui || UI_SFX.has(name) ? uiG : sfxG);
  src.connect(gain);
  const st = seg[0] / rate + offset, du = seg[1] / rate;
  src.start(0, Math.max(0, st), du);
  playing.set(name, n + 1); total++;
  src.onended = () => { playing.set(name, (playing.get(name) ?? 1) - 1); total--; gain.disconnect(); node.disconnect(); };
}
export function setListener(x: number, y: number) { listener.x = x; listener.y = y; }
/** ボタンなどの「カチッ」（ブラウザの操作音） */
export const click = () => sfx('ui_click');

/* ---------- 自機のエンジン音（ずっと鳴らし、速さで音量と高さが変わる） ---------- */
let eng: { src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null;
export function engine(speed01: number, boosting: boolean, on: boolean) {
  if (!ctx || !sprite || !map.engine) return;
  if (!eng && on) {
    const src = ctx.createBufferSource(); src.buffer = sprite; src.loop = true;
    const [p, n] = map.engine; src.loopStart = p / rate + offset; src.loopEnd = (p + n) / rate + offset;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(sfxG); src.start(0, src.loopStart);
    eng = { src, g, f };
  }
  if (!eng) return;
  const t = ctx.currentTime, k = on ? Math.min(1, speed01) : 0;
  eng.g.gain.setTargetAtTime(on ? 0.12 + 0.3 * k + (boosting ? 0.15 : 0) : 0, t, 0.12);
  eng.src.playbackRate.setTargetAtTime(0.8 + 0.35 * k + (boosting ? 0.25 : 0), t, 0.15);
  eng.f.frequency.setTargetAtTime(500 + 1800 * k + (boosting ? 1500 : 0), t, 0.15);
}

/* ---------- BGM ---------- */
const bufs = new Map<string, Promise<AudioBuffer | null>>();
function music(name: string) {
  if (!bufs.has(name)) bufs.set(name, fetchBuf(BASE + name + '.mp3').catch(e => { console.warn('BGMを読み込めませんでした', name, e); return null; }));
  return bufs.get(name)!;
}
interface Playing { scene: Scene; out: GainNode; base: AudioBufferSourceNode; comb?: AudioBufferSourceNode; combG?: GainNode }
let cur: Playing | null = null, want: Scene = 'none', combat = 0, token = 0;
const LAYERS: Record<Exclude<Scene, 'none'>, [string, string | null]> = { safe: ['safe', null], hazard: ['hazard', 'combat'], dungeon: ['dungeon', 'combat'], arena: ['hazard', 'combat'] };
function loopSrc(buf: AudioBuffer, name: string) {
  const s = ctx!.createBufferSource(); s.buffer = buf; s.loop = true;
  const n = musicInfo[name]?.samples;
  if (n) { s.loopStart = Math.max(0, offset); s.loopEnd = Math.min(buf.duration, offset + n / 44100); }
  return s;
}
/** 場面を変える（同じなら何もしない）。2.5秒かけて入れ替える */
export async function setScene(scene: Scene, force = false) {
  if (scene === want && !force) return;
  want = scene;
  if (!ctx || !settings.snd.music) return;
  const my = ++token, t0 = ctx.currentTime;
  const old = cur;
  if (old && (scene === 'none' || old.scene !== scene)) {
    old.out.gain.setTargetAtTime(0, t0, 0.7); setTimeout(() => { try { old.base.stop(); old.comb?.stop(); } catch { /* 止まっている */ } }, 4000);
    cur = null;
  }
  if (scene === 'none' || (cur && cur.scene === scene)) return;
  const [bn, cn] = LAYERS[scene];
  const [b, c] = await Promise.all([music(bn), cn ? music(cn) : Promise.resolve(null)]);
  if (my !== token || !b || !ctx) return;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(bgm);
  const base = loopSrc(b, bn); base.connect(out);
  let comb: AudioBufferSourceNode | undefined, combG: GainNode | undefined;
  const when = ctx.currentTime + 0.05;
  if (c && cn) { comb = loopSrc(c, cn); combG = ctx.createGain(); combG.gain.value = scene === 'arena' ? 1 : combat; comb.connect(combG).connect(out); comb.start(when, comb.loopStart); }
  base.start(when, base.loopStart);   // 2つを同じ時刻に始めるので、拍がそろったまま重なる
  out.gain.setTargetAtTime(1, when, 0.8);
  cur = { scene, out, base, comb, combG };
}
/** 戦闘の激しさ 0〜1（上がるのは速く、下がるのはゆっくり） */
export function setCombat(v: number) {
  combat = v;
  if (!ctx || !cur?.combG) return;
  const target = cur.scene === 'arena' ? 1 : v;
  cur.combG.gain.setTargetAtTime(target, ctx.currentTime, target > cur.combG.gain.value ? 0.35 : 2.2);
}
export function vibrate(ms: number | number[]) { if (settings.snd.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* 振動できない端末 */ } }
