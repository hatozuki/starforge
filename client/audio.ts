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

// ---- レールガン（その場で作る音）: ため「きゅいーーん」と、撃つ「じゅどーーん」 ----
let noiseBuf: AudioBuffer | null = null, railLive = 0;
function noise() {
  if (noiseBuf || !ctx) return noiseBuf!;
  const n = Math.round(ctx.sampleRate * 1.6); noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
/** 距離による音量と左右（届かないときは null） */
function place(x?: number, y?: number): { g: number; out: AudioNode } | null {
  if (!ctx || ctx.state !== 'running') return null;
  let g = 1, p = 0;
  if (x !== undefined && y !== undefined) {
    const dx = x - listener.x, dy = y - listener.y, d = Math.hypot(dx, dy);
    if (d > 2200) return null; g = Math.pow(1 - d / 2200, 1.5); p = Math.max(-0.8, Math.min(0.8, dx / 900)); if (g < 0.03) return null;
  }
  let out: AudioNode = sfxG;
  if (p && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = p; pn.connect(sfxG); out = pn; setTimeout(() => pn.disconnect(), 3000); }
  return { g, out };
}
/** ため始めの音。dur 秒かけて高く・大きくなる。返す関数で途中でやめられる */
export function railCharge(dur: number, x?: number, y?: number): () => void {
  const P = place(x, y); if (!P || !ctx) return () => {};
  const c = ctx, t = c.currentTime, end = t + dur;
  const m = c.createGain(); m.gain.setValueAtTime(0.0001, t); m.gain.exponentialRampToValueAtTime(0.26 * P.g, end); m.connect(P.out);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(5200, end); bp.connect(m);
  const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
  o1.type = 'sawtooth'; o1.frequency.setValueAtTime(160, t); o1.frequency.exponentialRampToValueAtTime(2400, end);
  o2.type = 'square'; o2.frequency.setValueAtTime(323, t); o2.frequency.exponentialRampToValueAtTime(4850, end);
  o3.type = 'sine'; o3.frequency.setValueAtTime(640, t); o3.frequency.exponentialRampToValueAtTime(7400, end);
  const g2 = c.createGain(); g2.gain.value = 0.35; o2.connect(g2).connect(bp); o1.connect(bp); const g3 = c.createGain(); g3.gain.value = 0.5; o3.connect(g3).connect(m);
  // 揺れ（だんだん速くなる「きゅいぃぃ」）
  const lfo = c.createOscillator(), ld = c.createGain(); lfo.frequency.setValueAtTime(7, t); lfo.frequency.exponentialRampToValueAtTime(46, end); ld.gain.setValueAtTime(20, t); ld.gain.linearRampToValueAtTime(140, end);
  lfo.connect(ld); ld.connect(o1.frequency); ld.connect(o3.frequency);
  const all = [o1, o2, o3, lfo]; all.forEach(o => o.start(t));
  let done = false;
  const stop = (fade = 0.05) => {
    if (done) return; done = true; const n = c.currentTime;
    m.gain.cancelScheduledValues(n); m.gain.setValueAtTime(Math.max(0.0001, m.gain.value), n); m.gain.exponentialRampToValueAtTime(0.0001, n + fade);
    all.forEach(o => o.stop(n + fade + 0.02)); setTimeout(() => m.disconnect(), (fade + 0.2) * 1000);
  };
  setTimeout(() => stop(0.03), dur * 1000 + 40);
  return () => stop(0.06);
}
/** 撃った音。高い「バシッ」＋電気の「じゅ」＋重い「どーーん」＋長い残響 */
export function railFire(x?: number, y?: number, big = 1) {
  if (railLive >= 4) return;
  const P = place(x, y); if (!P || !ctx) return;
  const c = ctx, t = c.currentTime, G = P.g * big; railLive++; setTimeout(() => railLive--, 1600);
  const nz = () => { const s = c.createBufferSource(); s.buffer = noise(); return s; };
  const env = (peak: number, a: number, d: number) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(P.out); return g; };
  // バシッ（はじける音）
  { const s = nz(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; s.connect(hp).connect(env(0.9 * G, 0.002, 0.09)); s.start(t, 0, 0.12); }
  // じゅ（電気が走る）
  { const o = c.createOscillator(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(3400, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.28); lp.type = 'lowpass'; lp.frequency.value = 7000; o.connect(lp).connect(env(0.32 * G, 0.004, 0.3)); o.start(t); o.stop(t + 0.36); }
  // どーーん（低い音を少しひずませて重く）
  { const o = c.createOscillator(), ws = c.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 128 - 1; cv[i] = Math.tanh(v * 3); } ws.curve = cv;
    o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.0); o.connect(ws).connect(env(0.95 * G, 0.006, 1.25)); o.start(t); o.stop(t + 1.35); }
  // ごごご（ゆれる残響）
  { const s = nz(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.4); s.connect(lp).connect(env(0.7 * G, 0.01, 1.45)); s.start(t, 0.2, 1.5); }
  // ーーーん（電気の余韻）
  { const o = c.createOscillator(), v = c.createOscillator(), vd = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(1250, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.9);
    v.frequency.value = 23; vd.gain.value = 40; v.connect(vd).connect(o.frequency); o.connect(env(0.09 * G, 0.03, 0.85)); o.start(t); v.start(t); o.stop(t + 0.95); v.stop(t + 0.95); }
}

// ---- 武器ごとの音（その場で作る）----
export type WpnSnd = 'flame' | 'plasma' | 'plasmaHit' | 'zap' | 'pulse' | 'flak' | 'flakBurst' | 'shotgun' | 'cannon'
  // 2026-12-19 追加の装備
  | 'beam' | 'vulcan' | 'gauss' | 'cluster' | 'napalm' | 'fireZone' | 'grav' | 'gravEnd' | 'homing' | 'disc' | 'nova' | 'dash' | 'rocket' | 'phase' | 'osh' | 'oshBreak' | 'deflect' | 'crit' | 'ram' | 'react' | 'adren' | 'drone';
let wpnLive = 0;
/** 武器の音。x,y があれば距離で小さくする（自分の音は x,y なし） */
export function wpnSound(k: WpnSnd, x?: number, y?: number) {
  if (wpnLive >= 14) return;
  const P = place(x, y); if (!P || !ctx) return;
  const c = ctx, t = c.currentTime, G = P.g; wpnLive++; setTimeout(() => wpnLive--, 900);
  const env = (peak: number, a: number, d: number, at = t) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + d); g.connect(P.out); return g; };
  const nz = (f: BiquadFilterType, fr: number, q = 1) => { const s = c.createBufferSource(); s.buffer = noise(); const b = c.createBiquadFilter(); b.type = f; b.frequency.value = fr; b.Q.value = q; s.connect(b); return { s, b }; };
  const osc = (type: OscillatorType, f0: number, f1: number, dur: number) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); return o; };
  switch (k) {
    case 'flame': { const n = nz('bandpass', 700, 0.7); n.b.frequency.exponentialRampToValueAtTime(300, t + 0.2); n.b.connect(env(0.32 * G, 0.02, 0.2)); n.s.start(t, Math.random(), 0.3); break; }   // ゴォッ
    case 'plasma': {   // ボシュン（低いうねり＋泡立つ音）
      const o = osc('sine', 420, 70, 0.32), o2 = osc('square', 210, 60, 0.3), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      o.connect(env(0.5 * G, 0.005, 0.35)); o2.connect(lp).connect(env(0.16 * G, 0.005, 0.28)); o.start(t); o2.start(t); o.stop(t + 0.4); o2.stop(t + 0.4);
      const n = nz('bandpass', 1800, 2); n.b.connect(env(0.2 * G, 0.003, 0.12)); n.s.start(t, Math.random(), 0.15); break;
    }
    case 'plasmaHit': {   // ボワン（広がる低音と高いきらめき）
      const o = osc('sine', 160, 40, 0.6); o.connect(env(0.55 * G, 0.01, 0.6)); o.start(t); o.stop(t + 0.7);
      const o2 = osc('triangle', 1400, 500, 0.4); o2.connect(env(0.08 * G, 0.01, 0.4)); o2.start(t); o2.stop(t + 0.45);
      const n = nz('lowpass', 1200); n.b.connect(env(0.35 * G, 0.005, 0.4)); n.s.start(t, Math.random(), 0.45); break;
    }
    case 'zap': {   // バチッ（はじける高いノイズ＋短いのこぎり波）
      const n = nz('highpass', 2500); n.b.connect(env(0.45 * G, 0.001, 0.07)); n.s.start(t, Math.random(), 0.09);
      const o = osc('sawtooth', 1800 + Math.random() * 900, 300, 0.08); o.connect(env(0.12 * G, 0.001, 0.08)); o.start(t); o.stop(t + 0.1); break;
    }
    case 'pulse': { const o = osc('square', 1200, 700, 0.06), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; o.connect(lp).connect(env(0.1 * G, 0.002, 0.06)); o.start(t); o.stop(t + 0.08); break; }   // ピュン
    case 'flak': {   // ドゥン（太い砲声）
      const o = osc('sine', 150, 45, 0.25); o.connect(env(0.6 * G, 0.003, 0.28)); o.start(t); o.stop(t + 0.32);
      const n = nz('lowpass', 1600); n.b.connect(env(0.45 * G, 0.002, 0.18)); n.s.start(t, Math.random(), 0.22); break;
    }
    case 'flakBurst': {   // バーン（はじける破裂音）
      const n = nz('bandpass', 1400, 0.6); n.b.connect(env(0.6 * G, 0.002, 0.3)); n.s.start(t, Math.random(), 0.35);
      const o = osc('sine', 110, 35, 0.45); o.connect(env(0.5 * G, 0.004, 0.45)); o.start(t); o.stop(t + 0.5); break;
    }
    case 'shotgun': {   // ドンッ（重い一発と、カシャッという装填）
      const n = nz('lowpass', 2600); n.b.connect(env(0.75 * G, 0.002, 0.22)); n.s.start(t, Math.random(), 0.26);
      const o = osc('sine', 120, 38, 0.3); o.connect(env(0.7 * G, 0.003, 0.32)); o.start(t); o.stop(t + 0.36);
      const t2 = t + 0.32, k1 = nz('highpass', 3000, 2); k1.b.connect(env(0.12 * G, 0.002, 0.04, t2)); k1.s.start(t2, Math.random(), 0.05);
      const t3 = t + 0.42, k2 = nz('highpass', 2200, 2); k2.b.connect(env(0.12 * G, 0.002, 0.05, t3)); k2.s.start(t3, Math.random(), 0.06); break;
    }
    case 'cannon': {   // ズドン（重い弾）
      const o = osc('sine', 200, 50, 0.22); o.connect(env(0.45 * G, 0.003, 0.24)); o.start(t); o.stop(t + 0.28);
      const n = nz('bandpass', 1000, 0.8); n.b.connect(env(0.3 * G, 0.002, 0.12)); n.s.start(t, Math.random(), 0.15); break;
    }
    // ---- 2026-12-19 追加 ----
    case 'beam': {   // ビィィィ（照射中の唸り。短い音を重ねて途切れずに聞こえる）
      const o = osc('sawtooth', 190 + Math.random() * 8, 185, 0.16), o2 = osc('sine', 760, 740, 0.16), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
      o.connect(lp).connect(env(0.09 * G, 0.02, 0.14)); o2.connect(env(0.05 * G, 0.02, 0.14)); o.start(t); o2.start(t); o.stop(t + 0.18); o2.stop(t + 0.18); break;
    }
    case 'vulcan': {   // ダッ（重めの連射音）
      const n = nz('bandpass', 1300 + Math.random() * 400, 1.2); n.b.connect(env(0.32 * G, 0.001, 0.05)); n.s.start(t, Math.random(), 0.07);
      const o = osc('square', 140, 60, 0.05); o.connect(env(0.12 * G, 0.001, 0.05)); o.start(t); o.stop(t + 0.07); break;
    }
    case 'gauss': {   // キィン…ドゥン（上がっていく電磁音と破裂）
      const o = osc('sawtooth', 300, 2400, 0.12), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400; o.connect(hp).connect(env(0.12 * G, 0.005, 0.14)); o.start(t); o.stop(t + 0.16);
      const o2 = osc('sine', 140, 40, 0.35); o2.connect(env(0.55 * G, 0.003, 0.35)); o2.start(t + 0.02); o2.stop(t + 0.4);
      const n = nz('highpass', 3500, 1); n.b.connect(env(0.3 * G, 0.001, 0.08)); n.s.start(t, Math.random(), 0.1); break;
    }
    case 'cluster': {   // ポン（迫撃砲）
      const o = osc('sine', 260, 90, 0.18); o.connect(env(0.5 * G, 0.003, 0.2)); o.start(t); o.stop(t + 0.24);
      const n = nz('lowpass', 900); n.b.connect(env(0.25 * G, 0.003, 0.15)); n.s.start(t, Math.random(), 0.18); break;
    }
    case 'napalm': {   // ボフッ（火の玉）
      const n = nz('lowpass', 1100, 0.8); n.b.frequency.exponentialRampToValueAtTime(400, t + 0.35); n.b.connect(env(0.5 * G, 0.01, 0.35)); n.s.start(t, Math.random(), 0.4);
      const o = osc('sine', 120, 50, 0.3); o.connect(env(0.35 * G, 0.005, 0.3)); o.start(t); o.stop(t + 0.35); break;
    }
    case 'fireZone': {   // ゴォォ…パチパチ（燃え広がる）
      const n = nz('bandpass', 500, 0.5); n.b.connect(env(0.45 * G, 0.04, 0.9)); n.s.start(t, Math.random(), 1);
      for (let i = 0; i < 6; i++) { const ti = t + 0.1 + Math.random() * 0.8, k = nz('highpass', 3000, 2); k.b.connect(env(0.12 * G, 0.001, 0.03, ti)); k.s.start(ti, Math.random(), 0.04); }
      break;
    }
    case 'grav': {   // ウォォン（重く沈む低音）
      const o = osc('sine', 90, 30, 1.2), o2 = osc('triangle', 480, 120, 1.0); o.connect(env(0.6 * G, 0.05, 1.2)); o2.connect(env(0.08 * G, 0.05, 1)); o.start(t); o2.start(t); o.stop(t + 1.3); o2.stop(t + 1.1); break;
    }
    case 'gravEnd': {   // ドッ…パァン（つぶれて弾ける）
      const o = osc('sine', 60, 200, 0.12); o.connect(env(0.5 * G, 0.005, 0.12)); o.start(t); o.stop(t + 0.15);
      const n = nz('lowpass', 2400); n.b.connect(env(0.7 * G, 0.003, 0.5, t + 0.1)); n.s.start(t + 0.1, Math.random(), 0.55);
      const o2 = osc('sine', 110, 30, 0.6); o2.connect(env(0.6 * G, 0.003, 0.6, t + 0.1)); o2.start(t + 0.1); o2.stop(t + 0.75); break;
    }
    case 'homing': {   // ピュルルッ（上がる電子音を数本）
      for (let i = 0; i < 3; i++) { const ti = t + i * 0.035, o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(900 + i * 200, ti); o.frequency.exponentialRampToValueAtTime(2600 + i * 300, ti + 0.12); o.connect(env(0.08 * G, 0.003, 0.12, ti)); o.start(ti); o.stop(ti + 0.15); }
      break;
    }
    case 'disc': {   // シュィィン（回る刃）
      const o = osc('sawtooth', 600, 1200, 0.3), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 4; o.connect(bp).connect(env(0.16 * G, 0.01, 0.3)); o.start(t); o.stop(t + 0.35);
      const n = nz('highpass', 4000, 1); n.b.connect(env(0.12 * G, 0.005, 0.2)); n.s.start(t, Math.random(), 0.25); break;
    }
    case 'nova': {   // ドォン…ゴォッ（全方位の衝撃波）
      const o = osc('sine', 120, 28, 0.8); o.connect(env(0.8 * G, 0.003, 0.8)); o.start(t); o.stop(t + 0.9);
      const n = nz('lowpass', 3000); n.b.frequency.exponentialRampToValueAtTime(300, t + 0.6); n.b.connect(env(0.6 * G, 0.003, 0.6)); n.s.start(t, Math.random(), 0.7);
      const o2 = osc('triangle', 1800, 300, 0.3); o2.connect(env(0.08 * G, 0.003, 0.3)); o2.start(t); o2.stop(t + 0.35); break;
    }
    case 'dash': case 'rocket': {   // シュッ / ドシュウッ
      const big = k === 'rocket', n = nz('bandpass', big ? 900 : 2200, 0.8); n.b.frequency.exponentialRampToValueAtTime(big ? 300 : 700, t + (big ? 0.45 : 0.18)); n.b.connect(env((big ? 0.55 : 0.3) * G, 0.005, big ? 0.45 : 0.18)); n.s.start(t, Math.random(), big ? 0.5 : 0.22);
      if (big) { const o = osc('sine', 110, 40, 0.4); o.connect(env(0.45 * G, 0.003, 0.4)); o.start(t); o.stop(t + 0.45); }
      break;
    }
    case 'phase': {   // フィィン（ずれる音）
      const o = osc('sine', 1600, 400, 0.25), o2 = osc('sine', 1650, 420, 0.25); o.connect(env(0.12 * G, 0.003, 0.25)); o2.connect(env(0.12 * G, 0.003, 0.25)); o.start(t); o2.start(t); o.stop(t + 0.3); o2.stop(t + 0.3); break;
    }
    case 'osh': case 'oshBreak': {   // ボン（泡が受け止める）/ パリーン（割れる）
      const br = k === 'oshBreak', o = osc('sine', br ? 900 : 520, br ? 120 : 300, br ? 0.4 : 0.12); o.connect(env((br ? 0.3 : 0.2) * G, 0.002, br ? 0.4 : 0.12)); o.start(t); o.stop(t + 0.45);
      if (br) for (let i = 0; i < 5; i++) { const ti = t + i * 0.03, n = nz('highpass', 4000 + i * 600, 3); n.b.connect(env(0.12 * G, 0.001, 0.08, ti)); n.s.start(ti, Math.random(), 0.1); }
      break;
    }
    case 'deflect': { const o = osc('triangle', 2400, 3200, 0.1); o.connect(env(0.18 * G, 0.001, 0.15)); o.start(t); o.stop(t + 0.18); break; }   // キンッ
    case 'crit': { const o = osc('square', 1800, 1800, 0.06), o2 = osc('sine', 2700, 2700, 0.12); o.connect(env(0.06 * G, 0.001, 0.06)); o2.connect(env(0.12 * G, 0.001, 0.14)); o.start(t); o2.start(t); o.stop(t + 0.08); o2.stop(t + 0.16); break; }   // チャキーン
    case 'ram': { const n = nz('lowpass', 1800); n.b.connect(env(0.6 * G, 0.002, 0.18)); n.s.start(t, Math.random(), 0.2); const o = osc('sine', 90, 40, 0.2); o.connect(env(0.5 * G, 0.002, 0.2)); o.start(t); o.stop(t + 0.25); break; }   // ガシャン
    case 'react': { const n = nz('bandpass', 1500, 0.7); n.b.connect(env(0.65 * G, 0.002, 0.25)); n.s.start(t, Math.random(), 0.3); const o = osc('sine', 150, 45, 0.3); o.connect(env(0.5 * G, 0.002, 0.3)); o.start(t); o.stop(t + 0.35); break; }   // バシュッ
    case 'adren': { for (let i = 0; i < 2; i++) { const ti = t + i * 0.11, o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, ti); o.connect(env(0.5 * G, 0.003, 0.1, ti)); o.start(ti); o.stop(ti + 0.12); } break; }   // ドクン・ドクン
    case 'drone': { const o = osc('square', 3000, 1500, 0.05); o.connect(env(0.06 * G, 0.001, 0.05)); o.start(t); o.stop(t + 0.07); break; }   // ピッ

  }
}
