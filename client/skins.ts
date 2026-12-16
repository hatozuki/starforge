/**
 * 戦闘機のスキン（200種類）を、機体の画像から描いて作る。
 * 機体の明るさ（陰影）はそのまま残し、色を塗り替えてから柄を重ねる。画像ファイルは増やさない。
 */
import { COLORWAYS, skinDef, type Pattern } from '../shared/progress';

const BASE_URL = 'assets/ships/frame_blue_128.png';
let baseImg: HTMLImageElement | null = null;
const waiters: (() => void)[] = [];
/** 元の機体画像（1回だけ読み込む） */
export function loadSkinBase(): Promise<HTMLImageElement> {
  if (baseImg?.complete && baseImg.naturalWidth) return Promise.resolve(baseImg);
  return new Promise(res => {
    waiters.push(() => res(baseImg!));
    if (baseImg) return;
    baseImg = new Image(); baseImg.src = BASE_URL;
    baseImg.onload = () => { for (const w of waiters.splice(0)) w(); };
  });
}

const rng = (seed: number) => { let h = seed * 2654435761 >>> 0; return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; };
function hsl(h: number, s: number, l: number): [number, number, number] {
  s /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** スキンを描いたキャンバス（size×size）。機首は右向き */
export function paintSkin(src: CanvasImageSource, id: number, size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, size, size);
  const s = skinDef(id); if (!s) return c;
  const cw = COLORWAYS[s.color], pat = s.series;
  // 1) 色の塗り替え: 元の明るさ（陰影）を保ったまま、選んだ色にする
  const im = g.getImageData(0, 0, size, size), d = im.data;
  const dark = pat === 'stealth', chrome = pat === 'chrome';
  const ch = hsl(cw.h, cw.s, 62), [tr, tg, tb] = dark ? hsl(cw.h, 35, 17) : chrome ? [205 * 0.62 + ch[0] * 0.38, 212 * 0.62 + ch[1] * 0.38, 222 * 0.62 + ch[2] * 0.38] : hsl(cw.h, cw.s, cw.l);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], gg = d[i + 1], b = d[i + 2], lum = (0.3 * r + 0.59 * gg + 0.11 * b) / 255;
    const glow = b > 200 && r < 140 && gg > 150;                               // 操縦席・エンジンの光る所は少し残す
    let k = Math.min(1.7, lum * (chrome ? 2.1 : 1.75));
    if (chrome) k = 0.35 + 1.3 * Math.pow(lum, 0.8) * (0.8 + 0.4 * Math.sin(i / 4 / size * 0.35));
    let nr = tr * k, ng = tg * k, nb = tb * k;
    if (lum > 0.72) { const w = (lum - 0.72) / 0.28 * 0.6; nr += (255 - nr) * w; ng += (255 - ng) * w; nb += (255 - nb) * w; }
    if (glow) { nr = (nr + r) / 2; ng = (ng + gg) / 2; nb = (nb + b) / 2; }
    d[i] = Math.min(255, nr); d[i + 1] = Math.min(255, ng); d[i + 2] = Math.min(255, nb);
  }
  g.putImageData(im, 0, 0);
  // 2) 柄を機体の形の中だけに重ねる
  g.save(); g.globalCompositeOperation = 'source-atop';
  drawPattern(g, pat, size, cw.a, cw.h, rng(id + 7));
  g.restore();
  return c;
}

function drawPattern(g: CanvasRenderingContext2D, pat: Pattern, S: number, acc: string, hue: number, R: () => number) {
  const u = S / 128;
  const line = (pts: [number, number][], w: number, col: string, a = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * u; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u))); g.stroke(); g.globalAlpha = 1; };
  const dot = (x: number, y: number, r: number, col: string, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.fill(); g.globalAlpha = 1; };
  switch (pat) {
    case 'plain': line([[78, 64], [112, 64]], 2, acc, 0.55); break;
    case 'stripe': for (const y of [57, 71]) line([[8, y], [120, y]], 4, acc, 0.85); line([[8, 64], [120, 64]], 1.5, '#fff', 0.5); break;
    case 'camo': for (let i = 0; i < 26; i++) { const x = R() * 128, y = R() * 128, r = 6 + R() * 12; g.globalAlpha = 0.45; g.fillStyle = i % 2 ? '#1a1f14' : acc; g.beginPath(); g.ellipse(x * u, y * u, r * u, r * 0.6 * u, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; break;
    case 'digi': for (let x = 0; x < 128; x += 6) for (let y = 0; y < 128; y += 6) { const v = R(); if (v < 0.28) { g.globalAlpha = 0.5; g.fillStyle = v < 0.12 ? '#10141a' : acc; g.fillRect(x * u, y * u, 6 * u, 6 * u); } } g.globalAlpha = 1; break;
    case 'carbon': g.globalAlpha = 0.35; g.strokeStyle = '#05070a'; g.lineWidth = 1.2 * u; for (let k = -128; k < 256; k += 4) { g.beginPath(); g.moveTo(k * u, 0); g.lineTo((k + 128) * u, 128 * u); g.stroke(); } g.globalAlpha = 0.18; for (let k = -128; k < 256; k += 4) { g.beginPath(); g.moveTo((k + 128) * u, 0); g.lineTo(k * u, 128 * u); g.stroke(); } g.globalAlpha = 1; line([[20, 64], [118, 64]], 1.5, acc, 0.8); break;
    case 'hex': { g.globalAlpha = 0.45; g.strokeStyle = acc; g.lineWidth = 1 * u; const r = 7; for (let y = 0, row = 0; y < 140; y += r * 1.5, row++) for (let x = (row % 2) * r * 0.87; x < 140; x += r * 1.73) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo((x + Math.cos(a) * r) * u, (y + Math.sin(a) * r) * u); } g.closePath(); g.stroke(); } g.globalAlpha = 1; break; }
    case 'checker': g.globalAlpha = 0.38; g.fillStyle = acc; for (let x = 0; x < 128; x += 8) for (let y = 0; y < 128; y += 8) if (((x + y) / 8) % 2 === 0) g.fillRect(x * u, y * u, 8 * u, 8 * u); g.globalAlpha = 1; break;
    case 'chevron': for (let x = 20; x < 120; x += 16) line([[x, 36], [x + 12, 64], [x, 92]], 4, acc, 0.75); break;
    case 'tiger': for (let k = 0; k < 14; k++) { const x = 10 + k * 8 + R() * 4; const pts: [number, number][] = []; for (let y = 0; y <= 128; y += 8) pts.push([x + Math.sin(y / 14 + k) * 4, y]); line(pts, 2.5 + R() * 2.5, '#120a04', 0.6); } break;
    case 'splat': for (let i = 0; i < 18; i++) { const x = R() * 128, y = R() * 128; dot(x, y, 2 + R() * 6, i % 3 ? acc : '#fff', 0.7); for (let j = 0; j < 4; j++) dot(x + (R() - 0.5) * 18, y + (R() - 0.5) * 18, 0.8 + R() * 1.6, acc, 0.7); } break;
    case 'fade': { const gr = g.createLinearGradient(0, 0, 128 * u, 0); gr.addColorStop(0, acc); gr.addColorStop(0.65, 'rgba(0,0,0,0)'); g.globalAlpha = 0.75; g.fillStyle = gr; g.fillRect(0, 0, 128 * u, 128 * u); g.globalAlpha = 1; break; }
    case 'circuit': for (let i = 0; i < 12; i++) { let x = 10 + R() * 100, y = 20 + R() * 88; const pts: [number, number][] = [[x, y]]; for (let k = 0; k < 3; k++) { if (k % 2) y += (R() - 0.5) * 30; else x += 8 + R() * 18; pts.push([x, y]); } line(pts, 1.2, acc, 0.9); dot(x, y, 1.8, acc); } break;
    case 'flame': for (let i = 0; i < 7; i++) { const y = 40 + i * 8, len = 40 + R() * 40; g.globalAlpha = 0.75; g.fillStyle = i % 2 ? '#ffb02e' : '#ff4d1f'; g.beginPath(); g.moveTo(0, (y - 5) * u); g.quadraticCurveTo(len * 0.6 * u, (y - 7) * u, len * u, y * u); g.quadraticCurveTo(len * 0.6 * u, (y + 7) * u, 0, (y + 5) * u); g.fill(); } g.globalAlpha = 1; break;
    case 'bolt': for (let i = 0; i < 3; i++) { let x = 8, y = 30 + i * 34; const pts: [number, number][] = [[x, y]]; while (x < 120) { x += 8 + R() * 10; y += (R() - 0.5) * 22; pts.push([x, y]); } line(pts, 3, acc, 0.5); line(pts, 1.2, '#ffffff', 0.95); } break;
    case 'nebula': { for (let i = 0; i < 6; i++) { const x = R() * 128, y = R() * 128, r = 20 + R() * 30, gr = g.createRadialGradient(x * u, y * u, 0, x * u, y * u, r * u); gr.addColorStop(0, `hsla(${(hue + i * 50) % 360},90%,65%,0.75)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128 * u, 128 * u); } for (let i = 0; i < 40; i++) dot(R() * 128, R() * 128, 0.5 + R() * 0.8, '#fff', 0.9); break; }
    case 'stars': g.globalAlpha = 0.55; g.fillStyle = '#060a18'; g.fillRect(0, 0, 128 * u, 128 * u); g.globalAlpha = 1; for (let i = 0; i < 70; i++) dot(R() * 128, R() * 128, 0.4 + R() * 1.1, i % 7 ? '#fff' : acc, 0.95); break;
    case 'chrome': { const gr = g.createLinearGradient(0, 30 * u, 0, 98 * u); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0.3)'); g.fillStyle = gr; g.fillRect(0, 0, 128 * u, 128 * u); line([[16, 64], [118, 64]], 1.5, acc, 0.9); break; }
    case 'stealth': for (let y = 20; y < 110; y += 22) line([[10, y], [64, y + 6], [118, 64]], 1.6, acc, 0.8); break;
    case 'gold': for (const [a, b] of [[48, 80], [56, 72]] as [number, number][]) { line([[6, a], [70, a], [118, 64]], 2.2, '#ffd36a', 0.95); line([[6, b], [70, b], [118, 64]], 2.2, '#ffd36a', 0.95); } line([[20, 64], [100, 64]], 1, acc, 0.8); break;
    case 'holo': { const gr = g.createLinearGradient(0, 0, 128 * u, 128 * u); for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, `hsla(${(hue + k * 60) % 360},100%,65%,0.65)`); g.globalAlpha = 0.55; g.fillStyle = gr; g.fillRect(0, 0, 128 * u, 128 * u); g.globalAlpha = 1; for (let y = 10; y < 128; y += 6) line([[0, y], [128, y - 20]], 0.8, '#ffffff', 0.25); break; }
  }
}

/** Phaser 用のテクスチャ名。なければ作る（-1 は機体カラーの標準の絵） */
export function skinKey(scene: Phaser.Scene, skin: number | undefined, color: string): string {
  if (skin === undefined || skin < 0 || !skinDef(skin)) return `frame_${color}`;
  const key = `skin_${skin}`;
  if (!scene.textures.exists(key)) {
    const src = scene.textures.exists('frame_blue') ? scene.textures.get('frame_blue').getSourceImage() as HTMLImageElement : null;
    if (!src) return `frame_${color}`;
    scene.textures.addCanvas(key, paintSkin(src, skin, 128));
  }
  return key;
}

/** 画面（一覧・プレビュー）用の画像 */
const urlCache = new Map<string, string>();
export async function skinUrl(id: number, size = 96): Promise<string> {
  const k = `${id}:${size}`; const hit = urlCache.get(k); if (hit) return hit;
  const img = await loadSkinBase();
  const u = paintSkin(img, id, size).toDataURL(); urlCache.set(k, u); return u;
}
