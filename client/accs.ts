/**
 * ペットのアクセサリーの絵（96×96、真ん中が付ける位置）
 * ペットの絵（128）の上には、大きさ1で 48 くらいの大きさで重ねる（ACC_UNIT）
 */
import Phaser from 'phaser';
import { accDef, type AccDef } from '../shared/progress';

/** アクセサリーの絵 96px が、ペットの絵の中で何 px になるか（大きさ1の時） */
export const ACC_UNIT = 48 / 96;
type C = CanvasRenderingContext2D;
const css = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${Math.max(0, Math.min(100, s))}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const OUT = 'rgba(8,8,16,.9)';
function fillS(g: C, p: Path2D, h: number, s: number, l: number, lw = 2.4) {
  const q = g.createLinearGradient(20, 14, 76, 86); q.addColorStop(0, css(h, s, l + 22)); q.addColorStop(0.5, css(h, s, l)); q.addColorStop(1, css(h, s + 5, l - 22));
  g.fillStyle = q; g.fill(p);
  g.save(); g.clip(p); const gl = g.createRadialGradient(36, 30, 0, 36, 30, 34); gl.addColorStop(0, 'rgba(255,255,255,.5)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 96, 96); g.restore();
  if (lw) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(p); }
}
const P = () => new Path2D();
const ell = (x: number, y: number, rx: number, ry: number, r = 0) => { const p = P(); p.ellipse(x, y, rx, ry, r, 0, 7); return p; };
const poly = (pts: number[][]) => { const p = P(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const line = (g: C, pts: number[][], w: number, col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
function sparkle(g: C, x: number, y: number, r: number, col = 'rgba(255,255,255,.95)') { g.save(); g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore(); }
function star(x: number, y: number, r: number) { const p = P(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; i ? p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; }
function heart(x: number, y: number, r: number) { const p = P(); p.moveTo(x, y + r * 0.9); p.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.4); p.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); p.closePath(); return p; }

function drawAcc(g: C, a: AccDef) {
  const h = a.hue, s = a.s, L = a.l, gold = a.tier === 3;
  switch (a.base) {
    case 'ribbon': { for (const sg of [-1, 1]) fillS(g, poly([[48, 48], [48 + sg * 36, 26], [48 + sg * 40, 52], [48 + sg * 30, 70]]), h, s, L); for (const sg of [-1, 1]) fillS(g, poly([[44 + sg * 4, 52], [48 + sg * 14, 84], [48 + sg * 24, 80]]), h, s, L - 8); fillS(g, ell(48, 48, 10, 11), h, s, L + 6); break; }
    case 'crown': { const p = poly([[14, 70], [10, 30], [30, 48], [48, 20], [66, 48], [86, 30], [82, 70]]); fillS(g, p, h, s, L); fillS(g, poly([[14, 70], [82, 70], [82, 80], [14, 80]]), h, s, L - 10); for (const [x, y, c] of [[48, 74, 0], [28, 75, 200], [68, 75, 120]]) fillS(g, ell(x, y, 5, 4), c, 90, 55, 1.4); for (const [x, y] of [[10, 30], [48, 20], [86, 30]]) fillS(g, ell(x, y, 5, 5), 0, 0, 92, 1.4); break; }
    case 'tophat': { fillS(g, ell(48, 76, 42, 10), h, s * 0.6, L - 20); fillS(g, poly([[24, 76], [28, 18], [68, 18], [72, 76]]), h, s * 0.6, L - 18); fillS(g, poly([[26, 60], [70, 60], [71, 70], [25, 70]]), (h + 180) % 360, s, L + 5, 1.6); fillS(g, ell(48, 18, 20, 5), h, s * 0.6, L - 6, 1.6); break; }
    case 'wizard': { const p = P(); p.moveTo(14, 80); p.quadraticCurveTo(44, 60, 52, 10); p.quadraticCurveTo(66, 34, 70, 40); p.quadraticCurveTo(74, 60, 82, 80); p.closePath(); fillS(g, p, h, s, L - 6); fillS(g, ell(48, 80, 42, 9), h, s, L - 14); for (const [x, y, r] of [[40, 52, 6], [60, 64, 5], [52, 34, 4]]) fillS(g, star(x, y, r), 50, 95, 65, 1); break; }
    case 'cap': { fillS(g, ell(62, 70, 32, 9, 0.05), h, s, L - 12); const p = P(); p.moveTo(16, 70); p.quadraticCurveTo(18, 24, 50, 24); p.quadraticCurveTo(80, 26, 78, 68); p.closePath(); fillS(g, p, h, s, L); line(g, [[48, 26], [48, 66]], 1.6, 'rgba(0,0,0,.3)'); fillS(g, ell(48, 24, 5, 3), h, s, L - 10, 1.4); break; }
    case 'beanie': { const p = P(); p.moveTo(14, 74); p.quadraticCurveTo(12, 22, 48, 22); p.quadraticCurveTo(84, 22, 82, 74); p.closePath(); fillS(g, p, h, s, L); for (let i = 0; i < 6; i++) line(g, [[20 + i * 11, 34], [20 + i * 11, 70]], 1.2, 'rgba(0,0,0,.18)'); fillS(g, poly([[12, 66], [84, 66], [84, 80], [12, 80]]), h, s, L - 10); fillS(g, ell(48, 18, 11, 10), 0, 0, 94); break; }
    case 'catears': { line(g, [[12, 76], [30, 50], [66, 50], [84, 76]], 5, css(h, s * 0.5, 30)); for (const sg of [-1, 1]) { fillS(g, poly([[48 + sg * 10, 56], [48 + sg * 34, 14], [48 + sg * 40, 60]]), h, s, L); fillS(g, poly([[48 + sg * 18, 54], [48 + sg * 32, 26], [48 + sg * 34, 56]]), 340, 70, 78, 1); } break; }
    case 'flower': { for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + (i / 5) * Math.PI * 2; fillS(g, ell(48 + Math.cos(an) * 20, 48 + Math.sin(an) * 20, 15, 11, an), h, s, L + 6, 2); } fillS(g, ell(48, 48, 11, 11), 48, 95, 60); break; }
    case 'halo': { g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(48, 48, 10, 48, 48, 44); q.addColorStop(0, css(h, 100, 70, 0)); q.addColorStop(0.7, css(h, 100, 70, 0.35)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 96, 96); g.restore(); g.beginPath(); g.ellipse(48, 48, 36, 12, 0, 0, 7); g.lineWidth = 9; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 6; g.strokeStyle = css(h, s + 20, L + 15); g.stroke(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); break; }
    case 'horns': { for (const sg of [-1, 1]) { const p = P(); p.moveTo(48 + sg * 10, 76); p.quadraticCurveTo(48 + sg * 20, 30, 48 + sg * 38, 12); p.quadraticCurveTo(48 + sg * 30, 46, 48 + sg * 28, 78); p.closePath(); fillS(g, p, h, s, L - 6); } break; }
    case 'bowtie': { for (const sg of [-1, 1]) fillS(g, poly([[48, 48], [48 + sg * 38, 26], [48 + sg * 38, 70]]), h, s, L); fillS(g, ell(48, 48, 9, 11), h, s, L - 12); break; }
    case 'scarf': { const p = P(); p.moveTo(10, 36); p.quadraticCurveTo(48, 58, 86, 36); p.lineTo(86, 52); p.quadraticCurveTo(48, 74, 10, 52); p.closePath(); fillS(g, p, h, s, L); fillS(g, poly([[58, 56], [74, 56], [70, 92], [54, 90]]), h, s, L - 8); g.save(); g.clip(p); for (let i = 0; i < 5; i++) line(g, [[16 + i * 16, 30], [16 + i * 16, 74]], 5, css(h, s * 0.3, 92, 0.7)); g.restore(); for (let i = 0; i < 4; i++) line(g, [[56 + i * 5, 90], [56 + i * 5, 96]], 2, css(h, s, L - 10)); break; }
    case 'necklace': { for (let i = 0; i <= 10; i++) { const t = i / 10, x = 12 + t * 72, y = 30 + Math.sin(t * Math.PI) * 30; fillS(g, ell(x, y, 6, 6), h, s * 0.4, Math.min(90, L + 25), 1.4); } fillS(g, heart(48, 72, 10), h, s + 20, L, 1.8); break; }
    case 'bell': { const p = P(); p.moveTo(8, 32); p.quadraticCurveTo(48, 50, 88, 32); p.lineTo(88, 42); p.quadraticCurveTo(48, 60, 8, 42); p.closePath(); fillS(g, p, h + 180, s, L - 10); fillS(g, ell(48, 66, 15, 15), gold ? 44 : 48, 95, 58); line(g, [[36, 66], [60, 66]], 1.6, 'rgba(0,0,0,.45)'); fillS(g, ell(48, 74, 3, 3), 0, 0, 15, 0); break; }
    case 'roundglasses': { for (const x of [26, 70]) { g.beginPath(); g.arc(x, 48, 16, 0, 7); g.fillStyle = 'rgba(180,230,255,.25)'; g.fill(); g.lineWidth = 6; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 3.4; g.strokeStyle = css(h, s, L); g.stroke(); } line(g, [[42, 46], [54, 46]], 3.4, css(h, s, L)); line(g, [[10, 44], [2, 40]], 3, css(h, s, L)); line(g, [[86, 44], [94, 40]], 3, css(h, s, L)); break; }
    case 'sunglasses': { for (const sg of [-1, 1]) { const p = P(); p.moveTo(48 + sg * 6, 38); p.lineTo(48 + sg * 42, 36); p.quadraticCurveTo(48 + sg * 40, 66, 48 + sg * 22, 64); p.quadraticCurveTo(48 + sg * 6, 62, 48 + sg * 6, 38); p.closePath(); g.fillStyle = '#0a0d14'; g.fill(p); g.lineWidth = 3; g.strokeStyle = css(h, s, L); g.stroke(p); g.save(); g.clip(p); line(g, [[48 + sg * 14, 60], [48 + sg * 34, 40]], 4, 'rgba(255,255,255,.35)'); g.restore(); } line(g, [[42, 40], [54, 40]], 3, css(h, s, L)); break; }
    case 'monocle': { g.beginPath(); g.arc(48, 40, 20, 0, 7); g.fillStyle = 'rgba(180,230,255,.25)'; g.fill(); g.lineWidth = 7; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 4.4; g.strokeStyle = css(h, s, L); g.stroke(); line(g, [[62, 54], [70, 70], [62, 84], [70, 94]], 2, css(h, s, L)); line(g, [[38, 32], [46, 26]], 3, 'rgba(255,255,255,.7)'); break; }
    case 'goggles': { line(g, [[2, 48], [94, 48]], 9, OUT); line(g, [[2, 48], [94, 48]], 6, css(30, 40, 30)); for (const x of [28, 68]) { fillS(g, ell(x, 48, 19, 17), h, s * 0.4, 45); g.beginPath(); g.ellipse(x, 48, 13, 11, 0, 0, 7); const q = g.createLinearGradient(x - 10, 38, x + 10, 58); q.addColorStop(0, css(h, s + 20, L + 20)); q.addColorStop(1, css(h, s, L - 20)); g.fillStyle = q; g.fill(); line(g, [[x - 6, 42], [x - 1, 39]], 3, 'rgba(255,255,255,.8)'); } break; }
    case 'heartant': { line(g, [[12, 84], [30, 66], [66, 66], [84, 84]], 5, css(h, s * 0.4, 35)); for (const sg of [-1, 1]) { line(g, [[48 + sg * 14, 68], [48 + sg * 22, 30]], 2.4, css(h, s * 0.3, 40)); fillS(g, heart(48 + sg * 22, 24, 11), h, s + 10, L); } break; }
    case 'propcap': { fillS(g, poly([[36, 34], [60, 34], [56, 42], [40, 42]]), 0, 0, 40, 1.6); line(g, [[48, 36], [48, 24]], 3, '#30343c'); fillS(g, ell(26, 22, 22, 6, -0.1), h, s, L, 2); fillS(g, ell(70, 22, 22, 6, 0.1), (h + 120) % 360, s, L, 2); fillS(g, ell(48, 22, 4, 4), 0, 0, 30, 1); const p = P(); p.moveTo(14, 78); p.quadraticCurveTo(14, 40, 48, 40); p.quadraticCurveTo(82, 40, 82, 78); p.closePath(); fillS(g, p, h + 180, s, L); g.save(); g.clip(p); for (let i = 0; i < 4; i++) { g.fillStyle = css(i % 2 ? h : h + 180, s, L, 0.9); g.beginPath(); g.moveTo(48, 40); g.lineTo(14 + i * 23, 80); g.lineTo(14 + (i + 1) * 23, 80); g.closePath(); g.fill(); } g.restore(); g.lineWidth = 2.4; g.strokeStyle = OUT; g.stroke(p); break; }
    case 'angelwings': { for (const sg of [-1, 1]) { const p = P(); p.moveTo(48, 54); p.bezierCurveTo(48 + sg * 20, 20, 48 + sg * 44, 10, 48 + sg * 46, 30); for (let i = 0; i < 4; i++) p.quadraticCurveTo(48 + sg * (40 - i * 9), 44 + i * 8, 48 + sg * (36 - i * 9), 40 + (i + 1) * 9); p.closePath(); fillS(g, p, h, s * 0.35, Math.min(92, L + 30)); } break; }
    case 'batwings': { for (const sg of [-1, 1]) { const p = P(); p.moveTo(48, 50); p.quadraticCurveTo(48 + sg * 24, 18, 48 + sg * 46, 20); p.lineTo(48 + sg * 40, 40); p.lineTo(48 + sg * 32, 36); p.lineTo(48 + sg * 28, 54); p.lineTo(48 + sg * 18, 48); p.lineTo(48 + sg * 10, 62); p.closePath(); fillS(g, p, h, s, L - 14); } break; }
    case 'balloon': { line(g, [[48, 56], [44, 70], [52, 82], [46, 96]], 1.6, 'rgba(230,230,240,.8)'); fillS(g, heart(48, 30, 26), h, s + 15, L); line(g, [[36, 16], [30, 26]], 3.5, 'rgba(255,255,255,.7)'); fillS(g, poly([[44, 56], [52, 56], [48, 62]]), h, s, L - 10, 1.4); break; }
    case 'starpin': { fillS(g, star(48, 48, 32), h, s + 10, L + 6); sparkle(g, 40, 38, 7); break; }
    case 'headphones': { g.beginPath(); g.arc(48, 56, 38, Math.PI * 1.05, Math.PI * 1.95); g.lineWidth = 9; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 6; g.strokeStyle = css(h, s * 0.4, 40); g.stroke(); for (const x of [12, 84]) { fillS(g, ell(x, 62, 11, 17), h, s, L); fillS(g, ell(x, 62, 5, 9), h, s, L - 22, 1.4); } break; }
  }
  if (gold) { sparkle(g, 20, 18, 7); sparkle(g, 80, 76, 6); sparkle(g, 78, 14, 4); }   // レジェンダリーはきらきら
}
const cache = new Map<number, HTMLCanvasElement>();
/** アクセサリーの絵（96×96） */
export function accCanvas(id: number): HTMLCanvasElement {
  let c = cache.get(id); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 96;
  const a = accDef(id); if (a) drawAcc(c.getContext('2d')!, a);
  cache.set(id, c); return c;
}
const urls = new Map<number, string>();
export function accUrl(id: number) { let u = urls.get(id); if (!u) { u = accCanvas(id).toDataURL(); urls.set(id, u); } return u; }
export function accKey(scene: Phaser.Scene, id: number) { const k = `acc_${id}`; if (!scene.textures.exists(k)) scene.textures.addCanvas(k, accCanvas(id)); return k; }
