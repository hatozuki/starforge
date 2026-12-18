/**
 * 見た目の演出まとめ（宇宙の背景・天体・ステーション・爆発・噴射の光など）
 * 絵はすべてプログラムで描く（画像ファイルを増やさない）
 */
import Phaser from 'phaser';

export const FONT = '"Rajdhani","Noto Sans JP","Hiragino Sans","Yu Gothic UI",sans-serif';
export const FONT_HEAD = '"Orbitron","Rajdhani","Noto Sans JP","Hiragino Sans",sans-serif';

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const mix = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };

/** キャンバスで絵を描いてテクスチャにする（同じ名前があれば作り直す） */
export function cv(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h)!; draw(t.context); t.refresh();
}
/** つなぎ目なく並べられるように、端にかかる物は反対側にも描く */
const wrap = (W: number, H: number, x: number, y: number, r: number, f: (x: number, y: number) => void) => {
  for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) if (x + dx > -r && x + dx < W + r && y + dy > -r && y + dy < H + r) f(x + dx, y + dy);
};
const blob = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: number, a: number) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hex(col, a)); g.addColorStop(0.45, hex(col, a * 0.55)); g.addColorStop(1, hex(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
};

function starTile(c: CanvasRenderingContext2D, W: number, seed: number, n: number, size: [number, number], glow: boolean, flare = false) {
  const R = rng(seed), cols = [0xffffff, 0xcfe0ff, 0xa9c8ff, 0xfff1d6, 0xffd9a8, 0xbfefff];
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = R() * W, s = size[0] + Math.pow(R(), 3) * (size[1] - size[0]), col = cols[(R() * cols.length) | 0], a = 0.35 + R() * 0.65;
    wrap(W, W, x, y, s * 8, (px, py) => {
      if (glow) blob(c, px, py, s * 5, col, a * 0.35);
      c.fillStyle = hex(col, a); c.beginPath(); c.arc(px, py, s, 0, 7); c.fill();
      if (flare && s > size[1] * 0.55) {
        const L = s * 9; for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const g = c.createLinearGradient(px - dx * L, py - dy * L, px + dx * L, py + dy * L);
          g.addColorStop(0, hex(col, 0)); g.addColorStop(0.5, hex(col, a * 0.8)); g.addColorStop(1, hex(col, 0));
          c.fillStyle = g; c.fillRect(px - dx * L - dy * 0.6, py - dy * L - dx * 0.6, dx * L * 2 + dy * 1.2, dy * L * 2 + dx * 1.2);
        }
      }
    });
  }
}
function nebulaTile(c: CanvasRenderingContext2D, W: number, seed: number, pal: number[], dust: number) {
  const R = rng(seed);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 55; i++) {
    // 雲は筋状に並べる（それっぽい星雲の流れ）
    const cx = R() * W, cy = R() * W, col = pal[(R() * pal.length) | 0], r = 90 + R() * 300, a = 0.05 + R() * 0.11, ang = R() * 6.28, len = 1 + ((R() * 4) | 0);
    for (let k = 0; k < len; k++) wrap(W, W, cx + Math.cos(ang) * k * r * 0.6, cy + Math.sin(ang) * k * r * 0.6, r, (x, y) => blob(c, x, y, r * (1 - k * 0.15), col, a));
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < dust; i++) { const x = R() * W, y = R() * W, r = 60 + R() * 200; wrap(W, W, x, y, r, (px, py) => blob(c, px, py, r, 0x02030a, 0.35 + R() * 0.25)); }
}

/** 惑星（グラデーションの球、縞・クレーター・大気・輪） */
function planet(c: CanvasRenderingContext2D, S: number, o: { base: number; dark: number; light: number; atm: number; bands?: number; craters?: number; ring?: number; seed: number }) {
  const R = rng(o.seed), cx = S / 2, cy = S / 2, r = S * (o.ring ? 0.27 : 0.38);
  const ringBand = (front: boolean) => {
    if (!o.ring) return;
    c.save(); c.translate(cx, cy); c.rotate(-0.35); c.scale(1, 0.28);
    for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(0, 0, r * (1.35 + k * 0.1), front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.lineWidth = r * 0.07; c.strokeStyle = hex(mix(o.ring, 0x000000, k % 2 ? 0.45 : 0), 0.55 - k * 0.04); c.stroke(); }
    c.restore();
  };
  ringBand(false);
  blob(c, cx, cy, r * 1.28, o.atm, 0.55);                               // 大気の光
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
  let g = c.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r * 1.05);
  g.addColorStop(0, hex(o.light)); g.addColorStop(0.55, hex(o.base)); g.addColorStop(1, hex(o.dark)); c.fillStyle = g; c.fillRect(0, 0, S, S);
  for (let i = 0; i < (o.bands ?? 0); i++) { const y = cy - r + R() * r * 2, h = r * (0.04 + R() * 0.14); c.fillStyle = hex(R() > 0.5 ? o.light : o.dark, 0.18 + R() * 0.2); c.beginPath(); c.ellipse(cx, y, r * 1.2, h, 0.05, 0, 7); c.fill(); }
  for (let i = 0; i < (o.craters ?? 0); i++) { const x = cx + (R() - 0.5) * r * 1.6, y = cy + (R() - 0.5) * r * 1.6, cr = r * (0.04 + R() * 0.12); c.fillStyle = hex(o.dark, 0.45); c.beginPath(); c.arc(x, y, cr, 0, 7); c.fill(); c.strokeStyle = hex(o.light, 0.3); c.lineWidth = cr * 0.25; c.beginPath(); c.arc(x - cr * 0.15, y - cr * 0.15, cr, 3.4, 5.6); c.stroke(); }
  g = c.createLinearGradient(cx - r * 0.2, cy - r * 0.2, cx + r, cy + r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,6,.55)'); g.addColorStop(1, 'rgba(0,0,8,.92)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);                              // 夜側の影
  c.restore();
  c.strokeStyle = hex(o.atm, 0.7); c.lineWidth = r * 0.03; c.beginPath(); c.arc(cx, cy, r, 3.3, 5.2); c.stroke();
  ringBand(true);
}

/** 金属の構造物（ダンジョンの入口など）。sides 角形の船体に窓の光と色の灯 */
function structure(c: CanvasRenderingContext2D, S: number, col: number, sides: number, seed: number, broken = false) {
  const R = rng(seed), cx = S / 2, cy = S / 2, r = S * 0.34;
  blob(c, cx, cy, S * 0.5, col, 0.35);
  const poly = (rr: number, rot: number) => { c.beginPath(); for (let i = 0; i <= sides; i++) { const a = rot + (i / sides) * Math.PI * 2, j = broken ? 0.8 + R() * 0.3 : 1; c.lineTo(cx + Math.cos(a) * rr * j, cy + Math.sin(a) * rr * j); } c.closePath(); };
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; c.strokeStyle = '#4a5566'; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35); c.stroke();
    c.fillStyle = '#3a4352'; c.fillRect(cx + Math.cos(a) * r * 1.35 - S * 0.05, cy + Math.sin(a) * r * 1.35 - S * 0.05, S * 0.1, S * 0.1); blob(c, cx + Math.cos(a) * r * 1.38, cy + Math.sin(a) * r * 1.38, S * 0.05, col, 0.9); }
  poly(r, 0.3); let g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, '#8a96a8'); g.addColorStop(0.5, '#4a5466'); g.addColorStop(1, '#1e2430'); c.fillStyle = g; c.fill();
  c.strokeStyle = hex(col, 0.8); c.lineWidth = S * 0.012; c.stroke();
  poly(r * 0.62, 0.3 + Math.PI / sides); g = c.createRadialGradient(cx - r * 0.2, cy - r * 0.2, 0, cx, cy, r * 0.62); g.addColorStop(0, '#6a7688'); g.addColorStop(1, '#262c38'); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5; for (let i = 0; i < 10; i++) { const a = R() * 6.28, d = r * (0.3 + R() * 0.6); c.beginPath(); c.moveTo(cx + Math.cos(a) * d * 0.5, cy + Math.sin(a) * d * 0.5); c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); c.stroke(); }
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = r * (0.25 + R() * 0.65); c.fillStyle = R() > 0.3 ? 'rgba(255,230,170,.85)' : hex(col, 0.95); c.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.2, 2.2); }
  blob(c, cx, cy, r * 0.3, col, 0.95); c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, r * 0.06, 0, 7); c.fill();
  if (broken) { c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(cx + (R() - 0.5) * r * 1.6, cy + (R() - 0.5) * r * 1.6, r * (0.1 + R() * 0.2), 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over'; }
}

/** 拠点ステーションの中心（ハブ）と、ゆっくり回る居住リング */
function stationHub(c: CanvasRenderingContext2D, S: number) {
  const cx = S / 2, cy = S / 2, R = rng(7);
  for (let i = 0; i < 4; i++) {                                         // ドッキングアーム
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4; c.save(); c.translate(cx, cy); c.rotate(a);
    let g = c.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#9aa6b8'); g.addColorStop(0.5, '#56607a'); g.addColorStop(1, '#262c3a');
    c.fillStyle = g; c.fillRect(S * 0.1, -12, S * 0.3, 24); c.fillStyle = '#323a4c'; c.fillRect(S * 0.4, -26, 30, 52);
    c.strokeStyle = 'rgba(127,212,255,.7)'; c.lineWidth = 2; c.strokeRect(S * 0.4, -26, 30, 52);
    for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(255,225,160,.9)'; c.fillRect(S * 0.13 + k * 18, -3, 6, 6); }
    // 太陽電池パネル
    g = c.createLinearGradient(0, 0, 0, 60); g.addColorStop(0, '#1f3a7a'); g.addColorStop(1, '#0e1c40');
    c.fillStyle = g; c.fillRect(S * 0.2, 16, 60, 48); c.fillRect(S * 0.2, -64, 60, 48);
    c.strokeStyle = 'rgba(140,180,255,.45)'; c.lineWidth = 1; for (let k = 0; k <= 4; k++) { c.beginPath(); c.moveTo(S * 0.2 + k * 15, 16); c.lineTo(S * 0.2 + k * 15, 64); c.moveTo(S * 0.2 + k * 15, -64); c.lineTo(S * 0.2 + k * 15, -16); c.stroke(); }
    c.restore();
  }
  let g = c.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, S * 0.17); g.addColorStop(0, '#c4cedc'); g.addColorStop(0.5, '#6a768a'); g.addColorStop(1, '#232a38');
  c.fillStyle = g; c.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; c.lineTo(cx + Math.cos(a) * S * 0.17, cy + Math.sin(a) * S * 0.17); } c.fill();
  c.strokeStyle = 'rgba(91,227,125,.8)'; c.lineWidth = 3; c.stroke();
  g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.1); g.addColorStop(0, '#2a3446'); g.addColorStop(1, '#141a26'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 0.1, 0, 7); c.fill();
  for (let i = 0; i < 40; i++) { const a = R() * 6.28, d = S * (0.11 + R() * 0.05); c.fillStyle = 'rgba(255,230,170,.9)'; c.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.5, 2.5); }
  blob(c, cx, cy, S * 0.07, 0x5be37d, 1); c.fillStyle = '#eafff0'; c.beginPath(); c.arc(cx, cy, S * 0.018, 0, 7); c.fill();
}
function stationRing(c: CanvasRenderingContext2D, S: number) {
  const cx = S / 2, cy = S / 2, r = S * 0.43, w = S * 0.055;
  c.strokeStyle = '#4a5468'; c.lineWidth = 7; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * S * 0.18, cy + Math.sin(a) * S * 0.18); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke(); }
  c.lineWidth = w; c.strokeStyle = '#2a3142'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
  const N = 36; for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2 + 0.01, a1 = ((i + 1) / N) * Math.PI * 2 - 0.01;
    c.lineWidth = w * 0.8; c.strokeStyle = i % 2 ? '#7a879c' : '#5a6578'; c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke();
    c.lineWidth = w * 0.18; c.strokeStyle = i % 3 ? 'rgba(255,226,160,.85)' : 'rgba(127,212,255,.9)'; c.beginPath(); c.arc(cx, cy, r, a0 + 0.03, a1 - 0.03); c.stroke();
  }
  c.lineWidth = 2; c.strokeStyle = 'rgba(160,200,255,.5)'; c.beginPath(); c.arc(cx, cy, r + w / 2, 0, 7); c.stroke(); c.beginPath(); c.arc(cx, cy, r - w / 2, 0, 7); c.stroke();
}
/** 施設のパッド（六角形の発着台） */
function facPad(c: CanvasRenderingContext2D, S: number, col: number) {
  const cx = S / 2, cy = S / 2, r = S * 0.4;
  blob(c, cx, cy, S * 0.5, col, 0.25);
  const hexP = (rr: number) => { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); };
  hexP(r); let g = c.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#6c788c'); g.addColorStop(0.5, '#3a4356'); g.addColorStop(1, '#1a202c'); c.fillStyle = g; c.fill();
  c.lineWidth = 3; c.strokeStyle = hex(col, 0.9); c.stroke();
  hexP(r * 0.8); c.fillStyle = '#1c2230'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.12)'; c.stroke();
  c.save(); hexP(r * 0.8); c.clip(); c.strokeStyle = 'rgba(255,255,255,.05)'; for (let x = -S; x < S * 2; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + S, S); c.stroke(); } c.restore();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; blob(c, cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9, 9, col, 1); }
  g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 0.45); g.addColorStop(0, hex(mix(col, 0xffffff, 0.5))); g.addColorStop(0.4, hex(col, 0.9)); g.addColorStop(1, hex(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 0.45, 0, 7); c.fill();
  c.lineWidth = 3; c.strokeStyle = hex(col, 0.9); c.setLineDash([10, 8]); c.beginPath(); c.arc(cx, cy, r * 0.58, 0, 7); c.stroke(); c.setLineDash([]);
}
function portalTex(c: CanvasRenderingContext2D, S: number) {
  const cx = S / 2, cy = S / 2;
  blob(c, cx, cy, S * 0.5, 0x5be37d, 0.5);
  c.lineWidth = 6; for (let i = 0; i < 12; i++) { c.strokeStyle = i % 2 ? 'rgba(91,227,125,.95)' : 'rgba(180,255,210,.5)'; c.beginPath(); c.arc(cx, cy, S * 0.42, (i / 12) * Math.PI * 2 + 0.05, ((i + 1) / 12) * Math.PI * 2 - 0.05); c.stroke(); }
  c.lineWidth = 3; c.setLineDash([14, 10]); c.strokeStyle = 'rgba(180,255,210,.7)'; c.beginPath(); c.arc(cx, cy, S * 0.32, 0, 7); c.stroke(); c.setLineDash([]);
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.3); g.addColorStop(0, 'rgba(230,255,240,.9)'); g.addColorStop(0.3, 'rgba(91,227,125,.5)'); g.addColorStop(1, 'rgba(10,40,30,0)'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 0.3, 0, 7); c.fill();
}
/** ダンジョンの床（灰色で描いて、テーマの色を掛ける） */
function floorTile(c: CanvasRenderingContext2D, S: number) {
  const R = rng(11); c.fillStyle = '#c8ccd4'; c.fillRect(0, 0, S, S);
  const P = S / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = 190 + R() * 40 | 0; c.fillStyle = `rgb(${v},${v},${v + 6})`; c.fillRect(i * P + 2, j * P + 2, P - 4, P - 4);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(i * P + 2, j * P + 2, P - 4, 2); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(i * P + 2, j * P + P - 4, P - 4, 2);
    c.fillStyle = 'rgba(0,0,0,.35)'; for (const [dx, dy] of [[8, 8], [P - 12, 8], [8, P - 12], [P - 12, P - 12]]) c.fillRect(i * P + dx, j * P + dy, 3, 3);
    if (R() < 0.18) { c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2; for (let k = 6; k < P - 6; k += 7) { c.beginPath(); c.moveTo(i * P + 10, j * P + k); c.lineTo(i * P + P - 10, j * P + k); c.stroke(); } }
  }
  c.fillStyle = '#6a7080'; for (let i = 0; i <= 4; i++) { c.fillRect(i * P - 2, 0, 4, S); c.fillRect(0, i * P - 2, S, 4); }
}

export function makeFxTextures(scene: Phaser.Scene) {
  // 光の玉: ふちで急に0にならないよう、なめらかに消える（大きく拡大しても丸い線が見えない）
  cv(scene, 'glow', 64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 31); for (let k = 0; k <= 12; k++) { const t = k / 12; g.addColorStop(t, `rgba(255,255,255,${(Math.exp(-4.5 * t * t) - Math.exp(-4.5)) / (1 - Math.exp(-4.5))})`); } c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  // 衝撃波: 内側も外側もぼかした光の帯（くっきりした枠にしない）
  cv(scene, 'ring', 128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 62); for (let k = 0; k <= 24; k++) { const t = k / 24, d = (t - 0.76) / 0.16; g.addColorStop(t, `rgba(255,255,255,${(0.55 * Math.exp(-d * d) * Math.min(1, (1 - t) * 12)).toFixed(3)})`); } c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  // 煙: 絵の端で切れないよう、真ん中寄りに収める（はみ出すと四角いふちが見える）
  cv(scene, 'smoke', 64, 64, c => { const R = rng(3); for (let i = 0; i < 7; i++) blob(c, 32 + (R() - 0.5) * 16, 32 + (R() - 0.5) * 16, 13 + R() * 9, 0x6a6470, 0.5); });
  cv(scene, 'shard', 12, 6, c => { c.fillStyle = '#9aa4b4'; c.beginPath(); c.moveTo(0, 3); c.lineTo(7, 0); c.lineTo(12, 4); c.lineTo(4, 6); c.fill(); });
  cv(scene, 'stars0', 512, 512, c => starTile(c, 512, 1, 420, [0.35, 0.9], false));
  cv(scene, 'stars1', 512, 512, c => starTile(c, 512, 2, 70, [0.7, 1.7], true, true));
  cv(scene, 'dust', 512, 512, c => { const R = rng(9); for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(170,190,220,${0.15 + R() * 0.25})`; c.fillRect(R() * 512, R() * 512, 1.6, 1.6); } });
  cv(scene, 'nebC', 1024, 1024, c => nebulaTile(c, 1024, 21, [0x1b3a8a, 0x3a1f7e, 0x0f6a7a, 0x23307a, 0x5a2a8a], 18));
  cv(scene, 'nebW', 1024, 1024, c => nebulaTile(c, 1024, 33, [0x8a1f2a, 0x6a1f5e, 0x8a3a1a, 0x4a1450, 0x7a2a3a], 18));
  cv(scene, 'gasGiant', 640, 640, c => planet(c, 640, { base: 0xb0703a, dark: 0x3a1a10, light: 0xf0c890, atm: 0xffb070, bands: 22, ring: 0xd8c0a0, seed: 5 }));
  cv(scene, 'moon', 256, 256, c => planet(c, 256, { base: 0x7a8290, dark: 0x1a1c22, light: 0xd0d6e0, atm: 0x9ab0d0, craters: 16, seed: 8 }));
  cv(scene, 'iceWorld', 384, 384, c => planet(c, 384, { base: 0x3a7ac0, dark: 0x0a1a3a, light: 0xc8f0ff, atm: 0x6ad0ff, bands: 8, seed: 12 }));
  cv(scene, 'sun', 512, 512, c => { blob(c, 256, 256, 256, 0xffc870, 0.9); blob(c, 256, 256, 120, 0xfff0c8, 1); blob(c, 256, 256, 50, 0xffffff, 1); });
  cv(scene, 'stHub', 512, 512, c => stationHub(c, 512));
  cv(scene, 'stRing', 640, 640, c => stationRing(c, 640));
  cv(scene, 'portal', 200, 200, c => portalTex(c, 200));
  cv(scene, 'floor', 256, 256, c => floorTile(c, 256));
  const FC: Record<string, number> = { dock: 0x5be37d, storage: 0xffb547, outfit: 0x7fd4ff, fab: 0xc77dff, trade: 0xffd36a, arena: 0xff6b6b };
  for (const [k, col] of Object.entries(FC)) cv(scene, `fac_${k}`, 220, 220, c => facPad(c, 220, col));
  cv(scene, 'dg_planet', 220, 220, c => planet(c, 220, { base: 0x3a8a5a, dark: 0x0a2418, light: 0xa0f0c0, atm: 0x6ad0ff, bands: 6, craters: 4, seed: 41 }));
  cv(scene, 'dg_station', 220, 220, c => structure(c, 220, 0x7fd4ff, 8, 42));
  cv(scene, 'dg_military', 220, 220, c => structure(c, 220, 0xff4a3a, 6, 43));
  cv(scene, 'dg_mining', 220, 220, c => planet(c, 220, { base: 0x7a5a3a, dark: 0x1a120a, light: 0xffc04a, atm: 0xff9a3c, craters: 14, seed: 44 }));
  cv(scene, 'dg_research', 220, 220, c => structure(c, 220, 0xc77dff, 5, 45));
  cv(scene, 'dg_derelict', 220, 220, c => structure(c, 220, 0x8a909a, 7, 46, true));
}

/** 何層にも重なった宇宙の背景（遠いほどゆっくり動く）と、遠くの天体 */
export class Backdrop {
  layers: { ts: Phaser.GameObjects.TileSprite; f: number }[] = [];
  nebC: Phaser.GameObjects.TileSprite; nebW: Phaser.GameObjects.TileSprite; haz = 0;
  bodies: { img: Phaser.GameObjects.Image; wx: number; wy: number; f: number; s: number }[] = [];
  lastW = 0; lastH = 0; lastZ = 0; simple = false; dust?: Phaser.GameObjects.TileSprite;
  /** 背景を軽くする（星雲・塵・遠くの天体を出さない） */
  setSimple(v: boolean) { this.simple = v; this.nebC.setVisible(!v); this.dust?.setVisible(!v); for (const b of this.bodies) b.img.setVisible(false); }
  /** lite: スマホでは手前の塵の層を省いて描画を軽くする */
  constructor(scene: Phaser.Scene, anchors: { x: number; y: number }[], lite = false) {
    const ts = (k: string, f: number, d: number) => { const t = scene.add.tileSprite(0, 0, 8, 8, k).setScrollFactor(0).setDepth(d); this.layers.push({ ts: t, f }); return t; };
    this.nebC = ts('nebC', 0.03, -30); this.nebW = ts('nebW', 0.03, -29).setAlpha(0);
    ts('stars0', 0.06, -28); ts('stars1', 0.14, -26); if (!lite) this.dust = ts('dust', 0.9, -20).setAlpha(0.8);
    // 拠点の近くには大きな天体を置く（遠景なのでほとんど動かない）
    const body = (k: string, wx: number, wy: number, f: number, s: number, d: number, add = false) => {
      const img = scene.add.image(0, 0, k).setScrollFactor(0).setDepth(d); if (add) img.setBlendMode(Phaser.BlendModes.ADD); this.bodies.push({ img, wx, wy, f, s }); };
    anchors.forEach((a, i) => {
      if (i === 0) { body('sun', a.x - 30000, a.y - 22000, 0.025, 1.6, -27, true); body('gasGiant', a.x + 9000, a.y - 6000, 0.05, 1.5, -25); body('moon', a.x + 15000, a.y + 2000, 0.07, 0.8, -24); }
      else body(i % 2 ? 'iceWorld' : 'gasGiant', a.x + (i % 2 ? -9000 : 9000), a.y + 5000, 0.05, i % 2 ? 1.2 : 1, -25);
    });
  }
  update(cam: Phaser.Cameras.Scene2D.Camera, cx: number, cy: number, hazard: boolean, inSpace: boolean, dt: number) {
    const z = cam.zoom, W = cam.width, H = cam.height;
    if (W !== this.lastW || H !== this.lastH || z !== this.lastZ) {
      this.lastW = W; this.lastH = H; this.lastZ = z;
      const M = (Math.max(W, H) * 2.2) / z;   // 画面より広く（拡大率の掛かり方に関係なく端が出ないように）
      for (const { ts } of this.layers) ts.setPosition(W / 2, H / 2).setSize(M, M).setTileScale(1 / z);
    }
    for (const { ts, f } of this.layers) ts.setTilePosition(cx * f * z, cy * f * z);
    this.haz += ((hazard ? 1 : 0) - this.haz) * Math.min(1, dt * 1.5);
    this.nebW.setAlpha(this.haz * 0.95).setVisible(this.haz > 0.01 && !this.simple); this.nebC.setAlpha(0.95 - this.haz * 0.6).setVisible(!this.simple && this.haz < 0.995);   // ハザードの星雲で隠れている時は下の層を描かない（軽くする）
    if (this.simple) return;
    for (const b of this.bodies) {
      const x = W / 2 + (b.wx - cx) * b.f, y = H / 2 + (b.wy - cy) * b.f, r = 400 * b.s;
      const vis = inSpace && Math.abs(x - W / 2) < W / z / 2 + r && Math.abs(y - H / 2) < H / z / 2 + r;
      b.img.setVisible(vis); if (vis) b.img.setPosition(x, y).setScale(b.s / z);
    }
  }
}

/** 撃った瞬間の銃口の光（使い回す小さな光の玉。作っては消すより軽い） */
export class Muzzle {
  private pool: Phaser.GameObjects.Image[] = []; private i = 0; private live: { img: Phaser.GameObjects.Image; t: number }[] = [];
  constructor(scene: Phaser.Scene, n = 12) { for (let k = 0; k < n; k++) this.pool.push(scene.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(6).setVisible(false)); }
  flash(x: number, y: number, tint: number, s = 0.35) {
    const img = this.pool[this.i++ % this.pool.length]; img.setPosition(x, y).setTint(tint).setScale(s).setAlpha(0.9).setVisible(true);
    this.live = this.live.filter(l => l.img !== img); this.live.push({ img, t: 0.07 });
  }
  update(dt: number) {
    for (let k = this.live.length - 1; k >= 0; k--) { const l = this.live[k]; l.t -= dt; if (l.t <= 0) { l.img.setVisible(false); this.live.splice(k, 1); } else l.img.setAlpha(l.t / 0.07 * 0.9); }
  }
}
/** 爆発・火花・噴射の光 */
export class Fx {
  sparks: Phaser.GameObjects.Particles.ParticleEmitter; smoke: Phaser.GameObjects.Particles.ParticleEmitter; shards: Phaser.GameObjects.Particles.ParticleEmitter;
  trails = new Map<number, Phaser.GameObjects.Particles.ParticleEmitter>();
  /** level: 0=オフ 1=少 2=中 3=多。shake: 画面を揺らすか */
  level = 3; shake = true; private tick = 0;
  constructor(public scene: Phaser.Scene) {
    this.smoke = scene.add.particles(0, 0, 'smoke', { lifespan: { min: 700, max: 1300 }, speed: { min: 10, max: 70 }, scale: { start: 0.5, end: 1.8 }, alpha: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 }, emitting: false }).setDepth(7);
    this.shards = scene.add.particles(0, 0, 'shard', { lifespan: { min: 500, max: 1100 }, speed: { min: 80, max: 340 }, scale: { start: 1.4, end: 0.4 }, alpha: { start: 1, end: 0 }, rotate: { start: 0, end: 720 }, emitting: false }).setDepth(8);
    this.sparks = scene.add.particles(0, 0, 'glow', { lifespan: { min: 200, max: 650 }, speed: { min: 140, max: 560 }, scale: { start: 0.22, end: 0 }, alpha: { start: 1, end: 0 },
      tint: [0xffffff, 0xffe8a0, 0xffb547, 0xff7a3c], blendMode: 'ADD', emitting: false }).setDepth(9);
  }
  /** 機体の噴射の軌跡（色ごとに1つの発生器を使い回す） */
  trail(x: number, y: number, col: number, n = 1, big = false) {
    if (this.level === 0 || (this.level === 1 && (this.tick++ & 1))) return;
    let e = this.trails.get(col);
    if (!e) { e = this.scene.add.particles(0, 0, 'glow', { lifespan: 420, speed: { min: 2, max: 18 }, scale: { start: 0.34, end: 0 }, alpha: { start: 0.75, end: 0 }, tint: col, blendMode: 'ADD', emitting: false }).setDepth(3); this.trails.set(col, e); }
    e.emitParticleAt(x, y, big ? n * 2 : n);
  }
  boom(x: number, y: number, size: number, near: boolean) {
    const s = this.scene, add = Phaser.BlendModes.ADD;
    const fl = s.add.image(x, y, 'glow').setBlendMode(add).setTint(0xffc890).setScale(size * 1.3).setAlpha(0.85).setDepth(9);
    s.tweens.add({ targets: fl, scale: size * 3, alpha: 0, duration: 240, ease: 'Quad.easeOut', onComplete: () => fl.destroy() });
    const L = [0, 0.4, 0.7, 1][this.level];
    if (size >= 0.6 && this.level > 0) {
      const rg = s.add.image(x, y, 'ring').setBlendMode(add).setTint(0xffc88a).setScale(0.2 * size).setDepth(9);
      s.tweens.add({ targets: rg, scale: 2.4 * size, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => rg.destroy() });
      if (this.level >= 2) { this.smoke.explode(Math.round(6 * size * L), x, y); this.shards.explode(Math.round(8 * size * L), x, y); }
    }
    if (L) this.sparks.explode(Math.round((size >= 0.6 ? 22 * size : 6) * L), x, y);
    if (near && size >= 0.6 && this.shake) s.cameras.main.shake(size > 1.2 ? 260 : 140, size > 1.2 ? 0.008 : 0.004);
  }
}
