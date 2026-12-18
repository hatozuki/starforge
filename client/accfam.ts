/**
 * 追加のアクセサリー175デザインの絵（形の仲間ごとに描く）
 * 96×96。持たせる物は左下が持ち手、右上に向けて斜めに描く（held）
 */
import type { AccDef } from '../shared/progress';

type C = CanvasRenderingContext2D;
const css = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${Math.max(0, Math.min(100, s))}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const OUT = 'rgba(8,8,16,.9)';
const P = () => new Path2D();
const ell = (x: number, y: number, rx: number, ry: number, r = 0) => { const p = P(); p.ellipse(x, y, rx, ry, r, 0, 7); return p; };
const poly = (pts: number[][]) => { const p = P(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const rect = (x: number, y: number, w: number, h: number, r = 3) => { const p = P(); p.roundRect(x, y, w, h, r); return p; };
function fs(g: C, p: Path2D, h: number, s: number, l: number, lw = 2.2) {
  const q = g.createLinearGradient(-30, -60, 40, 40); q.addColorStop(0, css(h, s, l + 20)); q.addColorStop(0.5, css(h, s, l)); q.addColorStop(1, css(h, s + 5, l - 20));
  g.fillStyle = q; g.fill(p);
  if (lw) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(p); }
}
/** 平らな塗り（つやなし） */
function ff(g: C, p: Path2D, col: string, lw = 2) { g.fillStyle = col; g.fill(p); if (lw) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(p); } }
const ln = (g: C, pts: number[][], w: number, col: string, out = true) => {
  const go = (ww: number, c: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = ww; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
  if (out) go(w + 3, OUT); go(w, col);
};
function star(x: number, y: number, r: number, n = 5) { const p = P(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; i ? p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; }
function heart(x: number, y: number, r: number) { const p = P(); p.moveTo(x, y + r * 0.9); p.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.4); p.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); p.closePath(); return p; }
function glow(g: C, x: number, y: number, r: number, col: string) { g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(0.3, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); }
function spark(g: C, x: number, y: number, r: number) { g.save(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore(); }
/** 持たせる物: 持ち手が原点、先が上（-y）。斜め45度に置く */
function held(g: C, f: () => void, x = 28, y = 74, rot = 0.78) { g.save(); g.translate(x, y); g.rotate(rot); f(); g.restore(); }
const grip = (g: C, len = 22, col = '#6a4a30') => { ln(g, [[0, 0], [0, len]], 6, col); };

export function drawFam(g: C, a: AccDef) {
  const h = a.hue, s = a.s, L = a.l, c = css(h, s, L), c2 = css(h + 180, s, L + 8), gold = css(44, 90, 58), metal = css(h, 12, 78);
  switch (a.fam) {
    case 'wand': held(g, () => {
      ln(g, [[0, 18], [0, -46]], 4, css(h, s * 0.4, 86)); for (let i = 0; i < 4; i++) ln(g, [[-2, 10 - i * 12], [2, 6 - i * 12]], 2.4, c, false);
      const y = -60;
      switch (a.p) {
        case 'heart': fs(g, heart(0, y, 16), h, s + 10, L + 6); break;
        case 'moon': { const p = P(); p.arc(0, y, 16, 0.6, Math.PI * 2 - 0.6 + 0.6 * 0); p.arc(7, y - 4, 13, Math.PI * 2 - 0.9, 0.9, true); p.closePath(); fs(g, p, h, s, L + 10); break; }
        case 'crystal': fs(g, poly([[0, y - 22], [11, y - 4], [0, y + 14], [-11, y - 4]]), h, s, L + 12); ln(g, [[0, y - 22], [0, y + 14]], 1.2, 'rgba(255,255,255,.6)', false); break;
        case 'orb': fs(g, ell(0, y, 14, 14), h, s + 10, L); glow(g, -4, y - 4, 10, css(h, 100, 75)); break;
        case 'flower': for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; fs(g, ell(Math.cos(t) * 10, y + Math.sin(t) * 10, 8, 6, t), h, s, L + 10, 1.6); } fs(g, ell(0, y, 6, 6), 48, 95, 60, 1.4); break;
        case 'snow': for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2, x2 = Math.cos(t) * 16, y2 = y + Math.sin(t) * 16; ln(g, [[0, y], [x2, y2]], 2.6, css(h, s, L + 25)); ln(g, [[x2 * 0.6 - Math.sin(t) * 5, y + (y2 - y) * 0.6 + Math.cos(t) * 5], [x2 * 0.6, y + (y2 - y) * 0.6], [x2 * 0.6 + Math.sin(t) * 5, y + (y2 - y) * 0.6 - Math.cos(t) * 5]], 1.8, css(h, s, L + 25), false); } break;
        case 'bell': { const p = P(); p.moveTo(-14, y + 10); p.quadraticCurveTo(-12, y - 16, 0, y - 16); p.quadraticCurveTo(12, y - 16, 14, y + 10); p.closePath(); fs(g, p, h, s, L + 6); fs(g, ell(0, y + 12, 4, 4), 44, 90, 55, 1.4); break; }
        case 'sun': for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; fs(g, poly([[Math.cos(t - 0.2) * 11, y + Math.sin(t - 0.2) * 11], [Math.cos(t) * 21, y + Math.sin(t) * 21], [Math.cos(t + 0.2) * 11, y + Math.sin(t + 0.2) * 11]]), h, 95, L + 5, 1.4); } fs(g, ell(0, y, 12, 12), h + 10, 95, L + 12); break;
        case 'ribbon': for (const sg of [-1, 1]) fs(g, poly([[0, y], [sg * 20, y - 12], [sg * 20, y + 10]]), h, s, L); fs(g, ell(0, y, 5, 6), h, s, L - 10, 1.4); break;
        case 'clover': for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2 + Math.PI / 4; fs(g, heart(Math.cos(t) * 8, y + Math.sin(t) * 8, 8), h, s, L, 1.4); } break;
        case 'diamond': fs(g, poly([[-14, y - 6], [-7, y - 14], [7, y - 14], [14, y - 6], [0, y + 14]]), h, s, L + 14); ln(g, [[-14, y - 6], [14, y - 6]], 1.2, 'rgba(255,255,255,.6)', false); break;
        case 'rainbow': for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(0, y + 8, 20 - i * 3.5, Math.PI, 0); g.lineWidth = 3.4; g.strokeStyle = css(h + i * 60, 90, 60); g.stroke(); } break;
      }
      spark(g, 14, y - 16, 5);
    }); break;
    case 'sword': held(g, () => {
      const long = a.p === 'broad' ? 70 : a.p === 'dagger' ? 36 : a.p === 'rapier' ? 72 : 60, w = a.p === 'broad' ? 9 : a.p === 'rapier' ? 2.6 : 5.5;
      if (a.p === 'twin') { for (const dx of [-9, 9]) { ff(g, poly([[dx - 4, -6], [dx, -52], [dx + 4, -6]]), metal); ln(g, [[dx - 7, -6], [dx + 7, -6]], 3, gold); ln(g, [[dx, -4], [dx, 14]], 4, c); } return; }
      let blade: Path2D;
      if (a.p === 'curved') { blade = P(); blade.moveTo(-w, -6); blade.quadraticCurveTo(-w - 4, -40, 10, -long); blade.quadraticCurveTo(w, -36, w, -6); blade.closePath(); }
      else if (a.p === 'katana') { blade = P(); blade.moveTo(-3, -6); blade.quadraticCurveTo(-6, -40, 4, -long - 4); blade.quadraticCurveTo(2, -40, 4, -6); blade.closePath(); }
      else if (a.p === 'jagged') { const pts: number[][] = [[-w, -6]]; for (let i = 1; i < 6; i++) pts.push([i % 2 ? -w - 4 : -w, -6 - i * 10]); pts.push([0, -long]); for (let i = 5; i > 0; i--) pts.push([i % 2 ? w + 4 : w, -6 - i * 10]); pts.push([w, -6]); blade = poly(pts); }
      else if (a.p === 'flame') { blade = P(); blade.moveTo(-w, -6); blade.bezierCurveTo(-w - 8, -30, w + 6, -36, -2, -long); blade.bezierCurveTo(w + 10, -40, w - 4, -24, w, -6); blade.closePath(); }
      else if (a.p === 'star') blade = poly([[-w, -6], [-w, -long + 14], [0, -long], [w, -long + 14], [w, -6]]);
      else blade = poly([[-w, -6], [-w, -long + 10], [0, -long], [w, -long + 10], [w, -6]]);
      const bc = a.p === 'wood' ? css(30, 45, 50) : a.p === 'ice' || a.p === 'crystal' ? css(h, s, L + 20, 0.85) : a.p === 'flame' ? css(h, 100, 55) : metal;
      ff(g, blade, bc); if (a.p !== 'wood') ln(g, [[0, -8], [0, -long + 8]], 1.2, 'rgba(255,255,255,.7)', false);
      if (a.p === 'flame') glow(g, 0, -long * 0.6, 18, css(h, 100, 60));
      if (a.p === 'star') ff(g, star(0, -long - 2, 9), gold, 1.4);
      if (a.p === 'ice' || a.p === 'crystal') glow(g, 0, -long * 0.5, 14, css(h, 100, 75));
      if (a.p === 'rapier') { g.beginPath(); g.arc(0, -2, 10, Math.PI, 0); g.lineWidth = 3; g.strokeStyle = gold; g.stroke(); }
      else if (a.p === 'katana') ff(g, ell(0, -5, 8, 3), '#2a2a30', 1.6);
      else if (a.p !== 'wood') ff(g, rect(-14, -8, 28, 6, 3), a.v ? c : gold, 1.8);
      grip(g, 18, a.p === 'katana' ? '#2a2a40' : css(h, s * 0.6, 35)); ff(g, ell(0, 20, 4, 4), gold, 1.2);
    }); break;
    case 'pole': held(g, () => {
      ln(g, [[0, 22], [0, -56]], 4.2, a.p === 'fork' ? metal : '#7a5a38');
      const y = -58;
      if (a.p === 'spear') ff(g, poly([[-6, y + 4], [0, y - 22], [6, y + 4]]), metal);
      if (a.p === 'naginata') { const p = P(); p.moveTo(-4, y + 4); p.quadraticCurveTo(-8, y - 14, 8, y - 30); p.quadraticCurveTo(4, y - 12, 4, y + 4); p.closePath(); ff(g, p, metal); }
      if (a.p === 'halberd') { ff(g, poly([[-4, y + 6], [0, y - 20], [4, y + 6]]), metal); const ax = P(); ax.moveTo(2, y); ax.quadraticCurveTo(22, y - 6, 20, y + 14); ax.lineTo(2, y + 10); ax.closePath(); ff(g, ax, metal); }
      if (a.p === 'starspear') { ff(g, star(0, y - 8, 14), gold); glow(g, 0, y - 8, 14, css(h, 100, 70)); }
      if (a.p === 'bolt') ff(g, poly([[-2, y + 6], [6, y - 6], [0, y - 6], [8, y - 24], [-6, y - 4], [0, y - 4], [-8, y + 6]]), css(h, 100, 60));
      if (a.p === 'fork') for (const dx of [-8, 0, 8]) ln(g, [[dx, y + 6], [dx, y - 16]], 2.6, metal);
      if (a.p === 'fork') ln(g, [[-8, y + 6], [8, y + 6]], 3, metal);
      ff(g, rect(-5, y + 4, 10, 5, 2), c, 1.4);
    }); break;
    case 'axe': held(g, () => {
      ln(g, [[0, 22], [0, -48]], 5, '#7a5a38'); const y = -44;
      if (a.p === 'hand') { const p = P(); p.moveTo(0, y - 4); p.quadraticCurveTo(24, y - 12, 22, y + 14); p.quadraticCurveTo(10, y + 8, 0, y + 10); p.closePath(); ff(g, p, metal); ff(g, rect(-3, y - 6, 6, 18), c, 1.4); }
      if (a.p === 'battle') for (const sg of [-1, 1]) { const p = P(); p.moveTo(0, y - 6); p.quadraticCurveTo(sg * 26, y - 18, sg * 24, y + 14); p.quadraticCurveTo(sg * 12, y + 6, 0, y + 10); p.closePath(); ff(g, p, metal); }
      if (a.p === 'war') { fs(g, rect(-20, y - 10, 40, 22, 4), h, s * 0.3, 60); ff(g, rect(-20, y - 10, 6, 22, 2), c, 1.6); ff(g, rect(14, y - 10, 6, 22, 2), c, 1.6); }
      if (a.p === 'pick') { const p = P(); p.moveTo(-28, y + 8); p.quadraticCurveTo(0, y - 16, 28, y + 8); p.quadraticCurveTo(0, y - 6, -28, y + 8); p.closePath(); ff(g, p, metal); ff(g, rect(-4, y - 8, 8, 12), c, 1.4); }
      if (a.p === 'shovel') { ln(g, [[-7, y - 2], [7, y - 2]], 3, metal); const p = P(); p.moveTo(-12, y - 2); p.lineTo(12, y - 2); p.lineTo(12, y - 22); p.quadraticCurveTo(0, y - 36, -12, y - 22); p.closePath(); fs(g, p, h, s, L); }
    }); break;
    case 'gun': held(g, () => {
      g.rotate(-0.78 - 0.12);
      const body = c;
      if (a.p === 'blaster') { ff(g, rect(-8, -18, 46, 14, 5), body); ff(g, rect(38, -15, 12, 8, 2), metal); ff(g, poly([[-4, -6], [8, -6], [4, 14], [-8, 14]]), css(h, s * 0.3, 30)); glow(g, 52, -11, 6, css(h, 100, 70)); }
      if (a.p === 'rifle') { ff(g, rect(-20, -16, 64, 10, 3), body); ff(g, rect(44, -14, 14, 6, 2), metal); ff(g, rect(8, -24, 22, 7, 2), css(h, s * 0.3, 25)); ff(g, poly([[-20, -12], [-30, -6], [-30, 4], [-14, -6]]), body); ff(g, poly([[2, -6], [12, -6], [8, 10], [-2, 10]]), css(h, s * 0.3, 30)); glow(g, 58, -11, 5, css(h, 100, 70)); }
      if (a.p === 'water') { fs(g, rect(-10, -20, 40, 16, 8), h, s, L + 5); ff(g, rect(30, -15, 12, 6, 2), css(h + 180, s, L)); fs(g, ell(6, -26, 10, 8), h + 180, s, L + 10, 1.8); ff(g, poly([[-6, -6], [8, -6], [4, 14], [-8, 14]]), c); g.fillStyle = 'rgba(160,220,255,.8)'; g.beginPath(); g.arc(48, -12, 3, 0, 7); g.arc(55, -8, 2, 0, 7); g.fill(); }
      if (a.p === 'bubble') { fs(g, rect(-8, -18, 34, 14, 7), h, s, L + 5); ff(g, ell(32, -11, 6, 9), css(h, s, L - 10)); ff(g, poly([[-4, -6], [8, -6], [4, 14], [-8, 14]]), c); for (const [x, y, r] of [[48, -22, 7], [60, -8, 5], [50, 2, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(200,230,255,.2)'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = css(h + 60, 90, 80); g.stroke(); } }
      if (a.p === 'cannon') { fs(g, rect(-8, -22, 44, 20, 6), h, s * 0.5, L - 10); ff(g, ell(38, -12, 5, 11), '#1a1a20'); ff(g, rect(0, -26, 22, 4, 2), gold, 1.4); ff(g, poly([[-4, -2], [10, -2], [6, 14], [-8, 14]]), '#6a4a30'); }
    }, 16, 60); break;
    case 'staff': held(g, () => {
      ln(g, [[0, 22], [0, -40]], 5, a.p === 'branch' ? '#6a4a2a' : css(h, s * 0.3, 40)); const y = -54;
      if (a.p === 'branch') { ln(g, [[0, -20], [10, -34]], 3, '#6a4a2a'); for (const [x, yy] of [[10, -38], [-4, -46], [6, -50], [-8, -34]]) ff(g, ell(x, yy, 6, 4, 0.6), css(110, 60, 45), 1.4); return; }
      if (a.p === 'moon') { const p = P(); p.arc(0, y, 16, 0.5, Math.PI * 2 - 0.5); p.arc(8, y - 3, 12, Math.PI * 2 - 0.8, 0.8, true); p.closePath(); fs(g, p, h, s, L + 12); glow(g, 0, y, 18, css(h, 100, 70)); }
      if (a.p === 'sun') { for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; ff(g, poly([[Math.cos(t - 0.25) * 10, y + Math.sin(t - 0.25) * 10], [Math.cos(t) * 20, y + Math.sin(t) * 20], [Math.cos(t + 0.25) * 10, y + Math.sin(t + 0.25) * 10]]), gold, 1.2); } fs(g, ell(0, y, 11, 11), h, 95, L + 10); }
      if (a.p === 'thunder') { ln(g, [[-10, y + 10], [-10, y - 10]], 3, metal); ln(g, [[10, y + 10], [10, y - 10]], 3, metal); ff(g, poly([[2, y - 18], [-6, y], [0, y], [-4, y + 14], [8, y - 4], [2, y - 4], [6, y - 18]]), css(h, 100, 62), 1.6); glow(g, 0, y, 16, css(h, 100, 70)); }
      if (a.p === 'snow') { for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; ln(g, [[0, y], [Math.cos(t) * 16, y + Math.sin(t) * 16]], 2.4, css(h, s, L + 25)); } glow(g, 0, y, 12, css(h, 100, 80)); }
      if (a.p === 'crystal') { for (const [dx, hh] of [[-7, 16], [0, 24], [7, 14]]) fs(g, poly([[dx - 5, y + 8], [dx, y + 8 - hh], [dx + 5, y + 8]]), h, s, L + 12, 1.6); glow(g, 0, y - 2, 16, css(h, 100, 70)); }
    }); break;
    case 'shield': {
      let p: Path2D;
      if (a.p === 'round') p = ell(48, 48, 36, 36);
      else if (a.p === 'kite') { p = P(); p.moveTo(48, 8); p.quadraticCurveTo(84, 14, 82, 34); p.quadraticCurveTo(76, 70, 48, 90); p.quadraticCurveTo(20, 70, 14, 34); p.quadraticCurveTo(12, 14, 48, 8); p.closePath(); }
      else if (a.p === 'heart') p = heart(48, 46, 38);
      else { p = P(); for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2 + Math.PI / 6; i ? p.lineTo(48 + Math.cos(t) * 38, 48 + Math.sin(t) * 38) : p.moveTo(48 + Math.cos(t) * 38, 48 + Math.sin(t) * 38); } p.closePath(); }
      g.save(); g.translate(0, 0); fs(g, p, h, s, L - 5, 2.6); g.restore();
      if (a.p === 'round') { g.beginPath(); g.arc(48, 48, 28, 0, 7); g.lineWidth = 3; g.strokeStyle = gold; g.stroke(); fs(g, ell(48, 48, 9, 9), 44, 85, 55, 1.6); }
      if (a.p === 'kite') { ln(g, [[48, 16], [48, 82]], 4, gold, false); ln(g, [[20, 36], [76, 36]], 4, gold, false); }
      if (a.p === 'turtle') for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2 + Math.PI / 6; ln(g, [[48, 48], [48 + Math.cos(t) * 38, 48 + Math.sin(t) * 38]], 1.6, 'rgba(0,0,0,.35)', false); }
      if (a.p === 'turtle') fs(g, poly(Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * Math.PI * 2 + Math.PI / 6; return [48 + Math.cos(t) * 14, 48 + Math.sin(t) * 14]; })), h, s, L + 8, 1.6);
      break;
    }
    case 'food': drawFood(g, a.p!, h, s, L); break;
    case 'drink': {
      if (a.p === 'tapioca') { const p = poly([[28, 24], [68, 24], [62, 90], [34, 90]]); ff(g, p, 'rgba(220,235,255,.35)'); g.save(); g.clip(p); g.fillStyle = css(h, s * 0.6, 70); g.fillRect(20, 38, 60, 60); g.fillStyle = '#2a1a14'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(38 + (i % 4) * 7, 84 - Math.floor(i / 4) * 6, 3.2, 0, 7); g.fill(); } g.restore(); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke(p); ln(g, [[52, 30], [60, 4]], 5, css(h + 180, s, L), true); ff(g, ell(48, 24, 21, 4), 'rgba(230,240,255,.6)', 1.6); break; }
      if (a.p === 'ramune') { const p = P(); p.moveTo(40, 8); p.lineTo(56, 8); p.lineTo(56, 26); p.quadraticCurveTo(66, 32, 66, 46); p.lineTo(66, 88); p.lineTo(30, 88); p.lineTo(30, 46); p.quadraticCurveTo(30, 32, 40, 26); p.closePath(); ff(g, p, css(h, s, L + 15, 0.55)); ff(g, ell(48, 30, 6, 6), 'rgba(220,240,255,.9)', 1.2); ln(g, [[36, 50], [36, 80]], 3, 'rgba(255,255,255,.5)', false); break; }
      const cup = a.p === 'coffee' ? P() : null;
      if (cup) { cup.moveTo(24, 34); cup.lineTo(66, 34); cup.lineTo(62, 82); cup.lineTo(28, 82); cup.closePath(); fs(g, cup, h, s * 0.3, 85); ff(g, rect(22, 28, 48, 8, 3), css(h, s, L), 1.6); g.beginPath(); g.arc(68, 56, 8, -Math.PI / 2, Math.PI / 2); g.lineWidth = 4; g.strokeStyle = OUT; g.stroke(); for (let i = 0; i < 3; i++) ln(g, [[36 + i * 9, 22], [33 + i * 9, 14], [38 + i * 9, 6]], 2.2, 'rgba(230,235,245,.6)', false); break; }
      const gl = poly([[28, 20], [68, 20], [62, 88], [34, 88]]); ff(g, gl, 'rgba(220,235,255,.3)');
      g.save(); g.clip(gl); g.fillStyle = a.p === 'milk' ? css(h, s * 0.25, 94) : css(h, s + 10, L + 5); g.fillRect(20, 34, 60, 60); g.restore(); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke(gl);
      ln(g, [[54, 30], [62, 6], [70, 6]], 3.5, css(h + 180, s, L + 10), true); if (a.p === 'juice') ff(g, ell(34, 22, 8, 8), css(40, 95, 60), 1.4);
      break;
    }
    case 'instr': drawInstr(g, a.p!, h, s, L, gold, metal); break;
    case 'toy': drawToy(g, a.p!, h, s, L, c2); break;
    case 'tool': drawTool(g, a.p!, h, s, L, metal); break;
    case 'flower': held(g, () => {
      ln(g, [[0, 22], [0, -34]], 3.4, css(120, 55, 38)); ff(g, ell(6, -8, 8, 4, -0.5), css(120, 60, 45), 1.4); const y = -46;
      if (a.p === 'rose') { fs(g, ell(0, y, 14, 13), h, s, L); g.beginPath(); for (let t = 0; t < 10; t += 0.2) { const r = t * 1.2; g.lineTo(Math.cos(t) * r, y + Math.sin(t) * r); } g.lineWidth = 1.6; g.strokeStyle = css(h, s, L - 20); g.stroke(); }
      if (a.p === 'sunflower') { for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; fs(g, ell(Math.cos(t) * 14, y + Math.sin(t) * 14, 7, 3.5, t), h, 95, L + 5, 1.2); } ff(g, ell(0, y, 10, 10), '#5a3a1a', 1.6); }
      if (a.p === 'tulip') { const p = P(); p.moveTo(-12, y - 10); p.lineTo(-6, y - 2); p.lineTo(0, y - 14); p.lineTo(6, y - 2); p.lineTo(12, y - 10); p.quadraticCurveTo(14, y + 12, 0, y + 12); p.quadraticCurveTo(-14, y + 12, -12, y - 10); p.closePath(); fs(g, p, h, s, L); }
      if (a.p === 'sakura') { ln(g, [[0, -20], [12, -40]], 2.6, '#5a3a2a'); for (const [x, yy] of [[0, y], [14, y + 4], [8, y - 12]]) for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; fs(g, ell(x + Math.cos(t) * 5, yy + Math.sin(t) * 5, 4.5, 3.5, t), h, s * 0.6, Math.min(90, L + 20), 1); } }
      if (a.p === 'fourleaf') for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2 + Math.PI / 4; fs(g, heart(Math.cos(t) * 9, y + Math.sin(t) * 9, 10), h, s, L, 1.6); }
      if (a.p === 'lotus') { for (let i = -2; i <= 2; i++) fs(g, ell(i * 7, y - Math.abs(i) * -2, 6, 15, i * 0.35), h, s * 0.6, Math.min(88, L + 18), 1.4); ff(g, ell(0, y + 10, 16, 5), css(120, 50, 40), 1.4); }
    }); break;
    case 'misc': drawMisc(g, a.p!, h, s, L, gold, metal); break;
    case 'gem': {
      ln(g, [[10, 10], [48, 44], [86, 10]], 2.4, a.p === 'brooch' || a.p === 'badge' ? 'rgba(0,0,0,0)' : gold, a.p !== 'brooch' && a.p !== 'badge');
      if (a.p === 'brooch') { fs(g, heart(48, 46, 26), h, s, L); ff(g, heart(48, 46, 18), css(44, 90, 60), 0); fs(g, heart(48, 46, 14), h, s, L + 10, 0); }
      else if (a.p === 'badge') { fs(g, star(48, 48, 32), 44, 90, 58); fs(g, ell(48, 50, 12, 12), h, s, L); }
      else if (a.p === 'moonpend') { const p = P(); p.arc(48, 62, 18, 0.5, Math.PI * 2 - 0.5); p.arc(56, 58, 14, Math.PI * 2 - 0.8, 0.8, true); p.closePath(); fs(g, p, h, s, L + 15); }
      else if (a.p === 'locket') { fs(g, heart(48, 62, 18), 44, 85, 58); ln(g, [[48, 52], [48, 74]], 1.4, 'rgba(0,0,0,.4)', false); }
      else { const col = a.p === 'ruby' ? 350 : a.p === 'emerald' ? 140 : 220, hh = a.v ? h : col; fs(g, poly([[34, 56], [40, 48], [56, 48], [62, 56], [48, 78]]), hh, 90, 50); ln(g, [[34, 56], [62, 56]], 1.2, 'rgba(255,255,255,.6)', false); glow(g, 44, 54, 8, css(hh, 100, 75)); }
      break;
    }
    case 'hat': drawHat(g, a.p!, h, s, L, gold); break;
    case 'face': drawFace(g, a.p!, h, s, L); break;
    case 'neck': {
      if (a.p === 'tie') { ff(g, poly([[40, 20], [56, 20], [52, 30], [44, 30]]), c); fs(g, poly([[44, 30], [52, 30], [60, 74], [48, 88], [36, 74]]), h, s, L); for (let i = 0; i < 3; i++) ln(g, [[42, 44 + i * 12], [56, 36 + i * 12]], 2, css(h + 180, s, L + 10, 0.8), false); break; }
      if (a.p === 'bandana') { fs(g, poly([[10, 28], [86, 28], [48, 76]]), h, s, L); for (const [x, y] of [[32, 38], [56, 40], [46, 56], [66, 34]]) ff(g, ell(x, y, 3, 3), 'rgba(255,255,255,.8)', 0); break; }
      if (a.p === 'spike') { ff(g, rect(8, 36, 80, 14, 6), css(h, s * 0.4, 25)); for (let i = 0; i < 6; i++) ff(g, poly([[16 + i * 13, 36], [20 + i * 13, 22], [24 + i * 13, 36]]), metal, 1.4); ff(g, rect(42, 40, 12, 7, 2), gold, 1.2); break; }
      if (a.p === 'shell') { for (let i = 0; i <= 8; i++) { const t = i / 8, x = 12 + t * 72, y = 30 + Math.sin(t * Math.PI) * 26; fs(g, ell(x, y, 4, 4), h + i * 20, 50, 80, 1.2); } const p = P(); p.moveTo(48, 58); p.lineTo(34, 84); p.quadraticCurveTo(48, 92, 62, 84); p.closePath(); fs(g, p, h, s * 0.6, 82); for (let i = -2; i <= 2; i++) ln(g, [[48, 60], [48 + i * 6, 86]], 1.2, 'rgba(0,0,0,.3)', false); break; }
      if (a.p === 'lei') { for (let i = 0; i <= 12; i++) { const t = i / 12, x = 10 + t * 76, y = 26 + Math.sin(t * Math.PI) * 36; for (let k = 0; k < 5; k++) { const q = (k / 5) * Math.PI * 2; fs(g, ell(x + Math.cos(q) * 4, y + Math.sin(q) * 4, 4, 3, q), h + (i % 3) * 30, s, L + 10, 0.8); } } break; }
      if (a.p === 'bib') { const p = P(); p.moveTo(22, 26); p.quadraticCurveTo(48, 40, 74, 26); p.quadraticCurveTo(80, 76, 48, 84); p.quadraticCurveTo(16, 76, 22, 26); p.closePath(); fs(g, p, h, s * 0.6, Math.min(88, L + 20)); g.beginPath(); g.setLineDash([3, 3]); g.lineWidth = 1.6; g.strokeStyle = css(h, s, L - 10); g.stroke(p); g.setLineDash([]); ff(g, heart(48, 60, 9), css(h + 180, s, L), 1.2); break; }
      if (a.p === 'fluffy') { for (let i = 0; i < 9; i++) fs(g, ell(14 + i * 8.5, 38 + Math.sin((i / 8) * Math.PI) * 10, 9, 9), h, s * 0.3, 92, 1.4); break; }
      break;
    }
    case 'back': drawBack(g, a.p!, h, s, L, metal); break;
    case 'side': drawSide(g, a.p!, h, s, L); break;
  }
}

function drawFood(g: C, p: string, h: number, s: number, L: number) {
  switch (p) {
    case 'donut': { fs(g, ell(48, 50, 34, 28), 30, 60, 55); const ic = P(); ic.ellipse(48, 46, 30, 24, 0, 0, 7); ff(g, ic, css(h, s, L + 15), 2); ff(g, ell(48, 48, 10, 8), '#0a1020', 2); for (let i = 0; i < 12; i++) { const t = i * 2.4; g.save(); g.translate(48 + Math.cos(t) * 20, 46 + Math.sin(t) * 15); g.rotate(t); g.fillStyle = css(i * 60, 90, 60); g.fillRect(-3, -1, 6, 2.4); g.restore(); } break; }
    case 'cookie': { fs(g, ell(48, 48, 34, 32), 32, 60, 58); for (const [x, y] of [[36, 36], [58, 40], [44, 58], [62, 60], [30, 54]]) ff(g, ell(x, y, 4, 3.5), css(h, s * 0.6, 25), 0); break; }
    case 'onigiri': { const t = P(); t.moveTo(48, 12); t.quadraticCurveTo(84, 66, 80, 76); t.quadraticCurveTo(48, 92, 16, 76); t.quadraticCurveTo(12, 66, 48, 12); t.closePath(); ff(g, t, '#f8f8f2'); ff(g, rect(32, 58, 32, 30, 3), css(h ? h : 140, 30, 18)); break; }
    case 'apple': { fs(g, ell(48, 56, 32, 30), h, s + 10, L); ln(g, [[48, 28], [52, 12]], 3.5, '#5a3a1a'); ff(g, ell(62, 18, 10, 5, -0.5), css(110, 60, 45), 1.6); ln(g, [[34, 44], [38, 38]], 4, 'rgba(255,255,255,.6)', false); break; }
    case 'strawberry': { const b = P(); b.moveTo(48, 90); b.quadraticCurveTo(14, 54, 22, 34); b.quadraticCurveTo(48, 22, 74, 34); b.quadraticCurveTo(82, 54, 48, 90); b.closePath(); fs(g, b, h, s + 10, L); for (let i = 0; i < 12; i++) ff(g, ell(30 + (i % 4) * 12, 44 + Math.floor(i / 4) * 12 + (i % 2) * 3, 1.6, 2.4), '#ffe8a0', 0); for (let i = 0; i < 5; i++) { const t = Math.PI + (i / 4) * Math.PI; ff(g, ell(48 + Math.cos(t) * 12, 30 + Math.sin(t) * 6, 8, 3.5, t), css(120, 60, 40), 1.2); } break; }
    case 'banana': { const b = P(); b.moveTo(20, 30); b.quadraticCurveTo(26, 80, 82, 74); b.quadraticCurveTo(84, 66, 78, 64); b.quadraticCurveTo(40, 64, 30, 26); b.closePath(); fs(g, b, h, 90, L + 8); ff(g, rect(16, 22, 10, 10, 3), '#5a4020', 1.4); break; }
    case 'cake': { const p2 = poly([[14, 50], [82, 34], [82, 80], [14, 88]]); fs(g, p2, 40, 60, 85); ff(g, poly([[14, 66], [82, 56], [82, 62], [14, 72]]), css(h, s, L), 0); ff(g, poly([[14, 50], [82, 34], [82, 42], [14, 58]]), '#fffaf0', 1.6); fs(g, ell(56, 30, 10, 10), h, s + 10, L, 1.6); break; }
    case 'pudding': { fs(g, poly([[26, 36], [70, 36], [80, 82], [16, 82]]), 44, 85, 70); ff(g, ell(48, 36, 22, 7), css(h, s * 0.7, 30), 1.6); ff(g, ell(48, 84, 40, 6), '#e8eef8', 1.8); ff(g, ell(48, 22, 7, 7), '#e03040', 1.4); break; }
    case 'taiyaki': { const b = P(); b.moveTo(84, 48); b.quadraticCurveTo(70, 20, 34, 30); b.lineTo(10, 18); b.lineTo(16, 48); b.lineTo(10, 78); b.lineTo(34, 66); b.quadraticCurveTo(70, 76, 84, 48); b.closePath(); fs(g, b, h, 70, 55); ff(g, ell(70, 42, 4, 4), '#2a1a10', 0); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(46 + i * 6, 48, 6, -1, 1); g.lineWidth = 1.4; g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke(); } break; }
    case 'dango': held(g, () => { ln(g, [[0, 22], [0, -62]], 2.8, '#c8a070'); for (let i = 0; i < 3; i++) fs(g, ell(0, -14 - i * 16, 10, 9), i === 0 ? h + 120 : i === 1 ? 0 : h, i === 1 ? 0 : 60, i === 1 ? 95 : 75, 1.8); }); break;
    case 'burger': { const t = P(); t.moveTo(14, 46); t.quadraticCurveTo(14, 16, 48, 16); t.quadraticCurveTo(82, 16, 82, 46); t.closePath(); fs(g, t, 34, 70, 55); ff(g, poly([[10, 50], [86, 50], [80, 56], [16, 56]]), css(100, 60, 45), 1.4); ff(g, rect(14, 56, 68, 10, 4), '#5a2a14', 1.6); ff(g, poly([[12, 66], [84, 66], [78, 74], [70, 68], [60, 74], [48, 68], [36, 74], [24, 68]]), css(h, 90, 55), 1.2); fs(g, rect(16, 72, 64, 12, 6), 34, 70, 55, 1.8); for (const x of [32, 48, 64]) ff(g, ell(x, 28, 2, 1.2), '#fff8e0', 0); break; }
    case 'pizza': { const p2 = poly([[48, 88], [12, 20], [84, 20]]); fs(g, p2, 44, 90, 62); ff(g, rect(10, 14, 76, 10, 5), css(30, 70, 50), 1.8); for (const [x, y] of [[40, 36], [56, 40], [48, 56]]) ff(g, ell(x, y, 6, 6), css(h, s, L - 10), 1.2); break; }
    case 'carrot': held(g, () => { ff(g, poly([[-10, 0], [10, 0], [0, -56]]), css(h, 90, 55)); for (let i = 0; i < 3; i++) ln(g, [[-6 + i * 2, -12 - i * 12], [0, -14 - i * 12]], 1.4, 'rgba(0,0,0,.3)', false); for (const dx of [-6, 0, 6]) ff(g, ell(dx, 8, 3, 9, dx * 0.05), css(120, 60, 42), 1.2); }, 40, 30, Math.PI - 0.6); break;
    case 'meat': { ln(g, [[20, 76], [36, 60]], 8, '#f4ece0'); fs(g, ell(14, 82, 7, 7), 0, 0, 94, 1.6); fs(g, ell(22, 86, 6, 6), 0, 0, 94, 1.6); fs(g, ell(56, 40, 30, 24, -0.6), h, s * 0.7, 40); ln(g, [[42, 36], [56, 26]], 3, 'rgba(255,255,255,.4)', false); break; }
    case 'bread': { fs(g, ell(48, 52, 38, 24), 32, 70, 55); for (let i = 0; i < 3; i++) ln(g, [[30 + i * 14, 40], [38 + i * 14, 62]], 3, css(32, 70, 70), false); break; }
    case 'popcorn': { const b = poly([[26, 40], [70, 40], [64, 90], [32, 90]]); ff(g, b, '#f8f8f8'); g.save(); g.clip(b); for (let i = 0; i < 4; i++) { g.fillStyle = css(h, 80, 55); g.fillRect(28 + i * 12, 40, 6, 60); } g.restore(); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke(b); for (let i = 0; i < 10; i++) fs(g, ell(30 + (i % 5) * 9, 34 - Math.floor(i / 5) * 9 + (i % 2) * 3, 7, 6), 48, 80, 88, 1.2); break; }
    case 'icepop': held(g, () => { ln(g, [[0, 22], [0, 4]], 6, '#d8b888'); fs(g, rect(-12, -50, 24, 56, 10), h, s, L + 10); ln(g, [[-6, -40], [-6, -10]], 3, 'rgba(255,255,255,.5)', false); }); break;
  }
}
function drawInstr(g: C, p: string, h: number, s: number, L: number, gold: string, metal: string) {
  switch (p) {
    case 'tambourine': { g.beginPath(); g.arc(48, 48, 32, 0, 7); g.lineWidth = 12; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 9; g.strokeStyle = css(h, s, L); g.stroke(); ff(g, ell(48, 48, 27, 27), '#f4ecd8', 0); for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; ff(g, ell(48 + Math.cos(t) * 32, 48 + Math.sin(t) * 32, 5, 3, t + Math.PI / 2), gold, 1.2); } break; }
    case 'trumpet': { held(g, () => { ln(g, [[0, 20], [0, -40]], 5, gold); const b = P(); b.moveTo(-4, -40); b.lineTo(-16, -64); b.lineTo(16, -64); b.lineTo(4, -40); b.closePath(); ff(g, b, gold); for (let i = 0; i < 3; i++) ff(g, rect(4, -10 - i * 8, 8, 4, 2), css(h, s, L), 1.2); }); break; }
    case 'violin': held(g, () => { const b = P(); b.ellipse(0, -10, 14, 12, 0, 0, 7); b.ellipse(0, -30, 11, 10, 0, 0, 7); fs(g, b, h, s * 0.8, L - 10); ln(g, [[0, -40], [0, -70]], 4, '#2a1a10'); for (const dx of [-3, 3]) ln(g, [[dx, -18], [dx * 1.2, -24]], 1.4, '#1a0a00', false); ln(g, [[-1, 0], [-1, -66]], 0.8, '#eee', false); }, 40, 78, 0.6); break;
    case 'drum': { fs(g, poly([[16, 34], [80, 34], [76, 80], [20, 80]]), h, s, L); ff(g, ell(48, 34, 32, 10), '#f4ecd8', 2); for (let i = 0; i < 5; i++) ln(g, [[20 + i * 14, 36], [28 + i * 10, 78]], 1.6, gold, false); ln(g, [[66, 22], [86, 4]], 3.5, '#d8b888'); ln(g, [[30, 22], [10, 4]], 3.5, '#d8b888'); break; }
    case 'harp': { const f = P(); f.moveTo(22, 88); f.lineTo(22, 20); f.quadraticCurveTo(50, 4, 76, 30); f.lineTo(70, 88); f.closePath(); g.lineWidth = 7; g.strokeStyle = OUT; g.stroke(f); g.lineWidth = 4.5; g.strokeStyle = gold; g.stroke(f); for (let i = 0; i < 6; i++) ln(g, [[28 + i * 7, 18 + i * 2], [28 + i * 7, 86]], 0.9, 'rgba(255,255,255,.8)', false); break; }
    case 'handbell': held(g, () => { grip(g, 20, css(h, s, L - 10)); const b = P(); b.moveTo(-18, -34); b.quadraticCurveTo(-14, -60, 0, -60); b.quadraticCurveTo(14, -60, 18, -34); b.closePath(); ff(g, b, gold); ff(g, ell(0, -32, 18, 4), gold, 1.6); ff(g, ell(0, -28, 4, 4), '#3a3a40', 1); }, 36, 74, 0.4); break;
    case 'maracas': for (const [x, r] of [[34, -0.4], [62, 0.4]] as const) held(g, () => { ln(g, [[0, 20], [0, -16]], 4, '#d8b888'); fs(g, ell(0, -30, 13, 17), h + (r > 0 ? 40 : 0), s, L); for (let i = 0; i < 3; i++) ln(g, [[-10, -36 + i * 6], [10, -36 + i * 6]], 1.6, css(h + 180, s, L + 10, 0.9), false); }, x, 80, r); break;
    case 'flute': held(g, () => { ff(g, rect(-4, -68, 8, 90, 4), css(h, s * 0.4, 72)); for (let i = 0; i < 6; i++) ff(g, ell(0, -54 + i * 10, 2, 2), '#1a1a20', 0); }); break;
  }
  void metal;
}
function drawToy(g: C, p: string, h: number, s: number, L: number, c2: string) {
  switch (p) {
    case 'teddy': { for (const x of [28, 68]) fs(g, ell(x, 24, 10, 10), h, s * 0.7, L); fs(g, ell(48, 66, 26, 24), h, s * 0.7, L); fs(g, ell(48, 38, 22, 20), h, s * 0.7, L + 4); fs(g, ell(48, 46, 9, 7), h, s * 0.5, L + 22, 1.4); ff(g, ell(48, 43, 3, 2.4), '#1a1010', 0); for (const x of [40, 56]) ff(g, ell(x, 34, 3, 3.5), '#1a1010', 0); ff(g, poly([[40, 58], [56, 58], [48, 64]]), c2, 1.2); break; }
    case 'ball': { const b = ell(48, 48, 34, 34); fs(g, b, h, s, L); g.save(); g.clip(b); g.fillStyle = '#fff'; g.fillRect(14, 40, 70, 16); g.fillStyle = c2; g.fillRect(14, 56, 70, 40); g.restore(); g.lineWidth = 2.4; g.strokeStyle = OUT; g.stroke(b); break; }
    case 'yoyo': { ln(g, [[48, 4], [48, 30]], 1.4, '#eee', false); ff(g, ell(48, 4, 4, 4), '#eee', 1); fs(g, ell(48, 56, 28, 28), h, s, L); ff(g, ell(48, 56, 10, 10), c2, 1.6); break; }
    case 'pinwheel': held(g, () => { ln(g, [[0, 22], [0, -40]], 3.4, '#d8b888'); for (let i = 0; i < 4; i++) { g.save(); g.translate(0, -44); g.rotate((i / 4) * Math.PI * 2); ff(g, poly([[0, 0], [0, -24], [16, -8]]), css(h + i * 90, s, L), 1.6); g.restore(); } ff(g, ell(0, -44, 3.5, 3.5), '#eee', 1.2); }); break;
    case 'kendama': held(g, () => { ln(g, [[0, 20], [0, -26]], 6, css(30, 50, 55)); ff(g, rect(-14, -30, 28, 8, 3), css(30, 50, 55), 1.8); ln(g, [[0, -34], [0, -46]], 3, css(30, 50, 55)); fs(g, ell(0, -56, 12, 12), h, s, L); ln(g, [[14, -22], [22, -40], [10, -50]], 1, '#eee', false); }); break;
    case 'plane': { ff(g, poly([[10, 54], [88, 22], [40, 62]]), '#f4f6fa'); ff(g, poly([[40, 62], [88, 22], [50, 80]]), '#dde2ea'); ln(g, [[40, 62], [88, 22]], 1.4, css(h, s, L), false); ln(g, [[10, 54], [2, 62]], 1.4, 'rgba(255,255,255,.4)', false); break; }
    case 'cube': { const t = poly([[48, 12], [84, 30], [48, 48], [12, 30]]), l = poly([[12, 30], [48, 48], [48, 88], [12, 70]]), r = poly([[48, 48], [84, 30], [84, 70], [48, 88]]); ff(g, t, css(h, s, L + 10)); ff(g, l, css(h + 120, s, L)); ff(g, r, css(h + 240, s, L - 5)); g.lineWidth = 1.6; g.strokeStyle = OUT; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(12 + i * 12, 30 + i * 6); g.lineTo(12 + i * 12, 70 + i * 6); g.moveTo(48 + i * 12, 48 - i * 6); g.lineTo(48 + i * 12, 88 - i * 6); g.moveTo(12, 30 + i * 13.3); g.lineTo(48, 48 + i * 13.3); g.moveTo(48, 48 + i * 13.3); g.lineTo(84, 30 + i * 13.3); g.stroke(); } break; }
    case 'rocket': held(g, () => { for (const sg of [-1, 1]) ff(g, poly([[sg * 8, 0], [sg * 20, 14], [sg * 8, 12]]), c2, 1.6); const b = P(); b.moveTo(-10, 12); b.lineTo(-10, -30); b.quadraticCurveTo(0, -60, 10, -30); b.lineTo(10, 12); b.closePath(); fs(g, b, h, s, L + 10); ff(g, ell(0, -24, 5, 5), '#8fd8ff', 1.6); glow(g, 0, 20, 10, 'rgba(255,160,60,.9)'); }, 36, 70, 0.5); break;
  }
}
function drawTool(g: C, p: string, h: number, s: number, L: number, metal: string) {
  switch (p) {
    case 'rod': held(g, () => { ln(g, [[0, 22], [0, -66]], 2.6, css(30, 40, 40)); ff(g, ell(4, 6, 5, 5), metal, 1.4); ln(g, [[0, -66], [22, -40], [22, -8]], 0.9, '#eee', false); fs(g, ell(22, -4, 4, 6), h, s, L, 1.2); }); break;
    case 'broom': held(g, () => { ln(g, [[0, -60], [0, 6]], 4, '#8a6a40'); const b = poly([[-6, 4], [6, 4], [16, 26], [-16, 26]]); ff(g, b, css(45, 60, 60)); ln(g, [[-7, 10], [7, 10]], 3, css(h, s, L)); for (let i = -3; i <= 3; i++) ln(g, [[i * 2, 12], [i * 4.5, 26]], 0.8, 'rgba(0,0,0,.3)', false); }, 62, 28, Math.PI + 0.78); break;
    case 'can': { fs(g, rect(22, 34, 44, 44, 8), h, s, L); ln(g, [[66, 50], [88, 30]], 6, css(h, s, L)); ff(g, ell(88, 30, 6, 4, -0.7), css(h, s, L - 10), 1.6); g.beginPath(); g.arc(44, 34, 16, Math.PI, 0); g.lineWidth = 4; g.strokeStyle = OUT; g.stroke(); for (let i = 0; i < 3; i++) ff(g, ell(92 - i * 2, 40 + i * 8, 1.6, 2.6), '#8fd8ff', 0); break; }
    case 'net': held(g, () => { ln(g, [[0, 22], [0, -40]], 3.4, '#c8a070'); g.beginPath(); g.ellipse(0, -56, 16, 16, 0, 0, 7); g.lineWidth = 2.6; g.strokeStyle = metal; g.stroke(); g.save(); g.beginPath(); g.ellipse(0, -56, 15, 15, 0, 0, 7); g.clip(); g.strokeStyle = css(h, s, L, 0.8); g.lineWidth = 0.9; for (let i = -16; i <= 16; i += 5) { g.beginPath(); g.moveTo(i, -72); g.lineTo(i, -40); g.moveTo(-16, -56 + i); g.lineTo(16, -56 + i); g.stroke(); } g.restore(); }); break;
    case 'brush': held(g, () => { ln(g, [[0, 22], [0, -34]], 4, css(h, s * 0.4, 40)); ff(g, rect(-4, -42, 8, 10, 1), metal, 1.4); const t = P(); t.moveTo(-5, -42); t.quadraticCurveTo(-6, -58, 0, -66); t.quadraticCurveTo(6, -58, 5, -42); t.closePath(); ff(g, t, css(h, s, L)); }); break;
    case 'scissors': { for (const sg of [-1, 1]) { ln(g, [[48, 50], [48 + sg * 6, 10]], 5, metal); g.beginPath(); g.arc(48 - sg * 14, 70, 10, 0, 7); g.lineWidth = 6.5; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 4; g.strokeStyle = css(h, s, L); g.stroke(); ln(g, [[48, 50], [48 - sg * 10, 62]], 4, css(h, s, L), false); } ff(g, ell(48, 50, 3, 3), '#2a2a30', 1); break; }
    case 'key': held(g, () => { g.beginPath(); g.arc(0, -52, 12, 0, 7); g.lineWidth = 7; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 4.5; g.strokeStyle = css(h, s, L + 5); g.stroke(); ln(g, [[0, -40], [0, 16]], 4.5, css(h, s, L + 5)); ln(g, [[0, 6], [8, 6]], 4, css(h, s, L + 5)); ln(g, [[0, 14], [6, 14]], 4, css(h, s, L + 5)); }, 60, 30, Math.PI + 0.78); break;
    case 'pan': held(g, () => { ln(g, [[0, 22], [0, -14]], 6, '#3a2a20'); fs(g, ell(0, -40, 24, 24), h, s * 0.2, 28); ff(g, ell(0, -40, 18, 18), css(h, s * 0.2, 18), 0); ff(g, ell(-2, -42, 8, 7), '#fff8f0', 1); ff(g, ell(-1, -41, 3.5, 3.5), '#ffc030', 0); }); break;
  }
}
function drawMisc(g: C, p: string, h: number, s: number, L: number, gold: string, metal: string) {
  switch (p) {
    case 'letter': { fs(g, rect(14, 26, 68, 46, 4), h, s * 0.2, 94); ln(g, [[14, 28], [48, 54], [82, 28]], 2, 'rgba(0,0,0,.35)', false); ff(g, heart(48, 52, 9), css(h, s, L), 1.2); break; }
    case 'map': { const m = poly([[12, 22], [34, 16], [60, 24], [84, 18], [84, 76], [60, 82], [34, 74], [12, 80]]); fs(g, m, 40, 50, 80); ln(g, [[34, 16], [34, 74]], 1.2, 'rgba(0,0,0,.25)', false); ln(g, [[60, 24], [60, 82]], 1.2, 'rgba(0,0,0,.25)', false); g.setLineDash([3, 3]); ln(g, [[22, 66], [36, 50], [52, 56], [66, 38]], 1.8, css(h, s, L - 10), false); g.setLineDash([]); ln(g, [[64, 34], [72, 42]], 2.6, '#d02020', false); ln(g, [[72, 34], [64, 42]], 2.6, '#d02020', false); break; }
    case 'telescope': held(g, () => { ff(g, rect(-6, -10, 12, 26, 2), css(h, s, L - 10)); ff(g, rect(-8, -40, 16, 32, 3), css(h, s, L)); ff(g, rect(-10, -66, 20, 28, 3), gold); ff(g, ell(0, -66, 10, 3), '#8fd8ff', 1.4); }); break;
    case 'camera': { fs(g, rect(14, 32, 68, 46, 8), h, s, L); ff(g, rect(28, 24, 20, 10, 3), css(h, s, L - 15), 1.6); fs(g, ell(48, 56, 16, 16), 0, 0, 20); ff(g, ell(48, 56, 10, 10), css(210, 70, 40), 1.4); ln(g, [[44, 52], [47, 49]], 2.4, 'rgba(255,255,255,.8)', false); ff(g, ell(72, 40, 4, 3), '#ffe0a0', 1); break; }
    case 'globe': { ln(g, [[48, 80], [48, 90]], 4, metal); ff(g, rect(30, 88, 36, 5, 2), metal, 1.4); fs(g, ell(48, 46, 30, 30), 205, 70, 55); for (const [x, y, rx, ry] of [[38, 36, 10, 7], [56, 56, 12, 8], [60, 30, 6, 5]]) ff(g, ell(x, y, rx, ry), css(h, s, 45), 0); g.beginPath(); g.arc(48, 46, 36, -2.2, 0.9); g.lineWidth = 3; g.strokeStyle = gold; g.stroke(); break; }
    case 'hourglass': { ff(g, rect(22, 10, 52, 8, 3), css(h, s, L - 10)); ff(g, rect(22, 78, 52, 8, 3), css(h, s, L - 10)); const gl = P(); gl.moveTo(28, 18); gl.lineTo(68, 18); gl.quadraticCurveTo(68, 40, 50, 48); gl.quadraticCurveTo(68, 56, 68, 78); gl.lineTo(28, 78); gl.quadraticCurveTo(28, 56, 46, 48); gl.quadraticCurveTo(28, 40, 28, 18); gl.closePath(); ff(g, gl, 'rgba(210,235,255,.3)'); ff(g, poly([[36, 30], [60, 30], [48, 46]]), '#f0d090', 0); ff(g, poly([[32, 76], [64, 76], [48, 64]]), '#f0d090', 0); break; }
    case 'trophy': { const cup = P(); cup.moveTo(26, 16); cup.lineTo(70, 16); cup.quadraticCurveTo(70, 56, 48, 60); cup.quadraticCurveTo(26, 56, 26, 16); cup.closePath(); for (const sg of [-1, 1]) { g.beginPath(); g.arc(48 + sg * 24, 30, 10, sg > 0 ? -Math.PI / 2 : Math.PI / 2, sg > 0 ? Math.PI / 2 : Math.PI * 1.5); g.lineWidth = 6; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = gold; g.stroke(); } ff(g, cup, gold); ff(g, rect(42, 58, 12, 14, 1), gold, 1.6); fs(g, rect(30, 72, 36, 14, 3), h, s, L - 10); ff(g, star(48, 34, 8), '#fff8c0', 1); break; }
    case 'medal': { ln(g, [[32, 6], [44, 46]], 9, css(h, s, L)); ln(g, [[64, 6], [52, 46]], 9, css(h + 180, s, L)); fs(g, ell(48, 62, 22, 22), 44, 90, 55); ff(g, star(48, 62, 12), '#fff3b0', 1.2); break; }
    case 'chest': { fs(g, rect(14, 44, 68, 40, 4), 28, 60, 38); const lid = P(); lid.moveTo(14, 46); lid.quadraticCurveTo(14, 18, 48, 18); lid.quadraticCurveTo(82, 18, 82, 46); lid.closePath(); fs(g, lid, 28, 60, 42); for (const x of [26, 70]) ln(g, [[x, 20], [x, 84]], 4, gold, false); ff(g, rect(42, 40, 12, 14, 2), gold, 1.4); glow(g, 48, 44, 14, css(h, 100, 70)); break; }
    case 'candle': { fs(g, rect(36, 40, 24, 46, 4), h, s * 0.5, Math.min(88, L + 20)); ln(g, [[48, 40], [48, 32]], 1.6, '#2a2a2a', false); glow(g, 48, 24, 14, 'rgba(255,190,80,.95)'); const f = P(); f.moveTo(48, 10); f.quadraticCurveTo(56, 24, 48, 32); f.quadraticCurveTo(40, 24, 48, 10); f.closePath(); ff(g, f, '#ffd060', 0); ff(g, ell(36, 44, 4, 6), css(h, s * 0.5, Math.min(92, L + 25)), 0); break; }
    case 'crystalball': { ff(g, poly([[28, 84], [68, 84], [62, 70], [34, 70]]), css(30, 50, 35)); fs(g, ell(48, 46, 28, 28), h, s, L + 10); glow(g, 48, 46, 22, css(h, 100, 70)); ln(g, [[34, 32], [40, 26]], 3.5, 'rgba(255,255,255,.8)', false); break; }
    case 'fan': { for (let i = 0; i < 9; i++) { const t = Math.PI + 0.3 + (i / 8) * (Math.PI - 0.6); ln(g, [[48, 80], [48 + Math.cos(t) * 40, 80 + Math.sin(t) * 40]], 1.4, '#6a4a30', false); } const f = P(); f.moveTo(48, 80); f.arc(48, 80, 42, Math.PI + 0.3, Math.PI * 2 - 0.3); f.closePath(); fs(g, f, h, s, L + 10); g.beginPath(); g.arc(48, 80, 20, Math.PI + 0.3, Math.PI * 2 - 0.3); g.lineWidth = 2; g.strokeStyle = css(h + 180, s, L, 0.8); g.stroke(); ff(g, ell(48, 80, 4, 4), gold, 1.2); break; }
    case 'kite': { const k = poly([[48, 8], [76, 40], [48, 78], [20, 40]]); fs(g, k, h, s, L); ln(g, [[48, 8], [48, 78]], 1.6, 'rgba(0,0,0,.35)', false); ln(g, [[20, 40], [76, 40]], 1.6, 'rgba(0,0,0,.35)', false); ln(g, [[48, 78], [42, 86], [52, 92], [44, 96]], 1.4, css(h + 180, s, L), false); break; }
  }
}
function drawHat(g: C, p: string, h: number, s: number, L: number, gold: string) {
  const c = css(h, s, L);
  switch (p) {
    case 'beret': { fs(g, ell(48, 54, 40, 18, -0.08), h, s, L); ln(g, [[50, 36], [52, 28]], 3.5, c); ff(g, rect(18, 64, 60, 7, 3), css(h, s, L - 15), 1.6); break; }
    case 'straw': { fs(g, ell(48, 66, 44, 13), 45, 70, 68); const t = P(); t.moveTo(22, 66); t.quadraticCurveTo(22, 28, 48, 28); t.quadraticCurveTo(74, 28, 74, 66); t.closePath(); fs(g, t, 45, 70, 70); ff(g, rect(22, 54, 52, 9, 2), c, 1.6); break; }
    case 'cowboy': { const b = P(); b.moveTo(4, 58); b.quadraticCurveTo(10, 72, 48, 72); b.quadraticCurveTo(86, 72, 92, 58); b.quadraticCurveTo(70, 64, 48, 64); b.quadraticCurveTo(26, 64, 4, 58); b.closePath(); fs(g, b, h, s * 0.6, L - 15); const t = P(); t.moveTo(24, 64); t.quadraticCurveTo(20, 26, 36, 26); t.quadraticCurveTo(48, 34, 60, 26); t.quadraticCurveTo(76, 26, 72, 64); t.closePath(); fs(g, t, h, s * 0.6, L - 10); ff(g, rect(24, 54, 48, 6, 2), '#2a1a10', 1.2); break; }
    case 'tiara': { const t = poly([[14, 70], [22, 46], [34, 58], [48, 26], [62, 58], [74, 46], [82, 70]]); fs(g, t, 0, 0, 86); g.save(); g.clip(t); ff(g, rect(10, 60, 80, 12, 0), gold, 0); g.restore(); for (const [x, y, r] of [[48, 42, 6], [26, 56, 3.5], [70, 56, 3.5]]) { fs(g, ell(x, y, r, r * 1.2), h, s + 10, L, 1.2); } break; }
    case 'santa': { const t = P(); t.moveTo(18, 64); t.quadraticCurveTo(30, 18, 66, 22); t.quadraticCurveTo(86, 30, 84, 52); t.quadraticCurveTo(72, 40, 74, 64); t.closePath(); fs(g, t, h, s + 15, L); ff(g, rect(14, 60, 66, 14, 7), '#f8f8f8'); fs(g, ell(84, 56, 8, 8), 0, 0, 96, 1.6); break; }
    case 'party': { const t = poly([[24, 76], [48, 8], [72, 76]]); fs(g, t, h, s, L); g.save(); g.clip(t); for (let i = 0; i < 4; i++) ln(g, [[10, 60 - i * 16], [86, 40 - i * 16]], 5, css(h + 180, s, L + 10), false); g.restore(); fs(g, ell(48, 8, 7, 7), h + 60, s, L + 10, 1.6); break; }
    case 'school': { fs(g, ell(48, 70, 30, 8), 0, 0, 12); const t = P(); t.moveTo(20, 68); t.quadraticCurveTo(18, 30, 48, 30); t.quadraticCurveTo(78, 30, 76, 68); t.closePath(); fs(g, t, h, s * 0.3, 22); ff(g, rect(20, 58, 56, 8, 2), css(h, s * 0.4, 30), 1.2); fs(g, ell(48, 44, 6, 6), 44, 85, 58, 1.2); break; }
    case 'dome': { const d = ell(48, 48, 38, 36); g.fillStyle = css(h, 80, 80, 0.18); g.fill(d); g.lineWidth = 3.5; g.strokeStyle = OUT; g.stroke(d); g.lineWidth = 2.2; g.strokeStyle = css(h, 60, 85); g.stroke(d); ff(g, rect(12, 78, 72, 10, 4), css(h, s * 0.3, 70), 2); ln(g, [[24, 32], [34, 22]], 5, 'rgba(255,255,255,.7)', false); break; }
    case 'headlamp': { ff(g, rect(6, 50, 84, 12, 5), css(h, s * 0.4, 28)); fs(g, rect(34, 38, 28, 26, 6), h, s, L); ff(g, ell(48, 51, 8, 8), '#fff8d0', 1.6); glow(g, 48, 51, 18, 'rgba(255,240,180,.8)'); break; }
    case 'bandana': { const t = P(); t.moveTo(12, 64); t.quadraticCurveTo(14, 28, 48, 26); t.quadraticCurveTo(82, 28, 84, 64); t.quadraticCurveTo(48, 54, 12, 64); t.closePath(); fs(g, t, h, s, L); ff(g, poly([[80, 56], [94, 64], [88, 74], [80, 64]]), c, 1.6); for (const [x, y] of [[32, 42], [52, 36], [64, 48], [42, 52]]) ff(g, ell(x, y, 2.6, 2.6), 'rgba(255,255,255,.85)', 0); break; }
    case 'bunny': case 'dog': case 'bear': {
      ln(g, [[10, 80], [30, 60], [66, 60], [86, 80]], 4, css(h, s * 0.4, 30));
      for (const sg of [-1, 1]) {
        if (p === 'bunny') { fs(g, ell(48 + sg * 14, 30, 9, 26, sg * 0.15), h, s * 0.4, Math.min(92, L + 30)); ff(g, ell(48 + sg * 14, 32, 4, 18, sg * 0.15), css(340, 70, 80), 0); }
        if (p === 'dog') fs(g, ell(48 + sg * 22, 52, 10, 20, sg * -0.5), h, s * 0.7, L - 5);
        if (p === 'bear') { fs(g, ell(48 + sg * 22, 50, 13, 13), h, s * 0.7, L - 5); ff(g, ell(48 + sg * 22, 50, 6, 6), css(h, s * 0.5, L + 15), 0); }
      }
      break;
    }
    case 'leaf': { ln(g, [[48, 80], [48, 56]], 3, css(110, 50, 35)); const l = P(); l.moveTo(48, 58); l.quadraticCurveTo(16, 44, 34, 14); l.quadraticCurveTo(70, 24, 48, 58); l.closePath(); fs(g, l, h, s, L); ln(g, [[48, 56], [36, 22]], 1.4, 'rgba(0,0,0,.3)', false); break; }
    case 'flowercrown': { for (let i = 0; i < 7; i++) { const t = Math.PI + 0.25 + (i / 6) * (Math.PI - 0.5), x = 48 + Math.cos(t) * 38, y = 76 + Math.sin(t) * 28; for (let k = 0; k < 5; k++) { const q = (k / 5) * Math.PI * 2; fs(g, ell(x + Math.cos(q) * 5, y + Math.sin(q) * 5, 5, 3.6, q), h + (i % 3) * 25, s, L + 12, 0.8); } ff(g, ell(x, y, 2.6, 2.6), '#ffd040', 0); } break; }
    case 'kabuto': { const b = P(); b.moveTo(12, 72); b.quadraticCurveTo(14, 30, 48, 30); b.quadraticCurveTo(82, 30, 84, 72); b.closePath(); fs(g, b, h, s * 0.6, L - 15); for (const sg of [-1, 1]) { const k = P(); k.moveTo(48 + sg * 6, 36); k.quadraticCurveTo(48 + sg * 30, 30, 48 + sg * 36, 4); k.quadraticCurveTo(48 + sg * 22, 24, 48 + sg * 2, 30); k.closePath(); ff(g, k, gold); } ff(g, rect(8, 66, 80, 10, 3), css(h, s * 0.6, L - 25)); ff(g, ell(48, 42, 6, 6), '#d02020', 1.4); break; }
    case 'chef': { for (const [x, y, r] of [[30, 32, 16], [48, 22, 18], [66, 32, 16]]) fs(g, ell(x, y, r, r), 0, 0, 97, 2); fs(g, rect(24, 34, 48, 40, 4), 0, 0, 95, 2); ln(g, [[24, 62], [72, 62]], 1.4, css(h, s, L), false); break; }
    case 'grad': { ff(g, poly([[6, 38], [48, 22], [90, 38], [48, 54]]), css(h, s * 0.3, 16)); fs(g, rect(26, 44, 44, 24, 4), h, s * 0.3, 20); ln(g, [[48, 38], [76, 46], [76, 70]], 2.2, gold, false); fs(g, ell(76, 72, 4, 6), 44, 85, 55, 1); break; }
    case 'sprout': { ln(g, [[48, 86], [48, 50]], 4, css(110, 50, 40)); for (const sg of [-1, 1]) { const l = P(); l.moveTo(48, 52); l.quadraticCurveTo(48 + sg * 36, 46, 48 + sg * 34, 24); l.quadraticCurveTo(48 + sg * 8, 26, 48, 52); l.closePath(); fs(g, l, h, s, L); } break; }
    case 'cone': { const t = poly([[26, 80], [48, 10], [70, 80]]); fs(g, t, h, 95, L); g.save(); g.clip(t); for (const y of [36, 58]) { g.fillStyle = '#f8f8f8'; g.fillRect(10, y, 80, 9); } g.restore(); ff(g, rect(16, 78, 64, 10, 3), css(h, 95, L - 15), 2); break; }
  }
}
function drawFace(g: C, p: string, h: number, s: number, L: number) {
  const c = css(h, s, L), frame = (x: number) => { g.lineWidth = 6; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 3.4; g.strokeStyle = c; g.stroke(); void x; };
  switch (p) {
    case 'heartglass': case 'starglass': for (const x of [26, 70]) { const q = p === 'heartglass' ? heart(x, 48, 16) : star(x, 48, 18); g.fillStyle = css(h, 80, 60, 0.45); g.fill(q); g.lineWidth = 5.5; g.strokeStyle = OUT; g.stroke(q); g.lineWidth = 3; g.strokeStyle = c; g.stroke(q); } ln(g, [[40, 44], [56, 44]], 2.6, c); break;
    case '3d': { ff(g, rect(6, 34, 84, 26, 6), '#f4f4f4'); ff(g, rect(14, 38, 30, 18, 3), 'rgba(255,40,60,.8)', 1.4); ff(g, rect(52, 38, 30, 18, 3), 'rgba(40,180,255,.8)', 1.4); break; }
    case 'nose': { for (const x of [28, 68]) { g.beginPath(); g.arc(x, 38, 14, 0, 7); g.fillStyle = 'rgba(200,230,255,.3)'; g.fill(); frame(x); } ln(g, [[42, 36], [54, 36]], 2.6, c); ln(g, [[16, 28], [40, 26]], 5, '#2a2a2a'); ln(g, [[56, 26], [80, 28]], 5, '#2a2a2a'); fs(g, ell(48, 56, 9, 12), 20, 60, 75, 2); ff(g, P(), '#000', 0); { const m = P(); m.moveTo(28, 68); m.quadraticCurveTo(38, 62, 48, 68); m.quadraticCurveTo(58, 62, 68, 68); m.quadraticCurveTo(58, 76, 48, 70); m.quadraticCurveTo(38, 76, 28, 68); ff(g, m, '#2a1a10', 1.4); } break; }
    case 'patch': { ln(g, [[4, 30], [92, 62]], 3, '#1a1a1a'); fs(g, ell(32, 44, 16, 14), h, s * 0.3, 16); ff(g, P(), '#000', 0); if (s > 50) ff(g, star(32, 44, 6), css(h, s, L), 0); break; }
    case 'mask': { const m = P(); m.moveTo(20, 34); m.quadraticCurveTo(48, 28, 76, 34); m.quadraticCurveTo(78, 64, 48, 70); m.quadraticCurveTo(18, 64, 20, 34); m.closePath(); fs(g, m, h, s * 0.3, 94); for (let i = 0; i < 3; i++) ln(g, [[26, 42 + i * 8], [70, 42 + i * 8]], 1.2, 'rgba(0,0,0,.2)', false); ln(g, [[20, 38], [6, 30]], 1.6, '#eee', false); ln(g, [[76, 38], [90, 30]], 1.6, '#eee', false); break; }
    case 'mustache': { const m = P(); m.moveTo(48, 44); m.bezierCurveTo(36, 36, 18, 44, 10, 56); m.bezierCurveTo(24, 50, 36, 56, 48, 52); m.bezierCurveTo(60, 56, 72, 50, 86, 56); m.bezierCurveTo(78, 44, 60, 36, 48, 44); m.closePath(); fs(g, m, h, s * 0.5, Math.min(30, L - 25)); break; }
    case 'vr': { fs(g, rect(10, 32, 76, 32, 10), h, s * 0.3, 22); ff(g, rect(16, 38, 64, 20, 6), css(h, 90, 55, 0.9), 1.4); glow(g, 48, 48, 18, css(h, 100, 70)); ln(g, [[10, 42], [2, 42]], 4, '#2a2a2a'); ln(g, [[86, 42], [94, 42]], 4, '#2a2a2a'); break; }
    case 'sticker': for (const x of [20, 76]) { ff(g, heart(x, 54, 10), c, 1.6); ff(g, ell(x - 3, 50, 2.4, 2), 'rgba(255,255,255,.8)', 0); } ff(g, star(48, 30, 8), css(50, 95, 62), 1.2); break;
  }
}
function drawBack(g: C, p: string, h: number, s: number, L: number, metal: string) {
  switch (p) {
    case 'jetpack': { for (const x of [30, 66]) { fs(g, rect(x - 13, 16, 26, 52, 10), h, s * 0.5, L - 5); ff(g, rect(x - 9, 66, 18, 10, 2), metal, 1.6); glow(g, x, 84, 12, 'rgba(255,160,60,.95)'); } ff(g, rect(40, 30, 16, 26, 3), css(h, s, L), 1.6); break; }
    case 'cape': { const c = P(); c.moveTo(30, 10); c.quadraticCurveTo(48, 16, 66, 10); c.quadraticCurveTo(84, 50, 88, 88); c.quadraticCurveTo(68, 80, 48, 90); c.quadraticCurveTo(28, 80, 8, 88); c.quadraticCurveTo(12, 50, 30, 10); c.closePath(); fs(g, c, h, s, L - 10); ff(g, ell(48, 12, 6, 5), css(44, 90, 58), 1.4); break; }
    case 'butterfly': case 'fairy': for (const sg of [-1, 1]) { const w1 = P(); w1.moveTo(48, 48); w1.bezierCurveTo(48 + sg * 10, 6, 48 + sg * 48, 6, 48 + sg * 42, 38); w1.quadraticCurveTo(48 + sg * 30, 50, 48, 48); w1.closePath(); const w2 = P(); w2.moveTo(48, 50); w2.bezierCurveTo(48 + sg * 40, 56, 48 + sg * 40, 88, 48 + sg * 18, 86); w2.quadraticCurveTo(48 + sg * 6, 70, 48, 50); w2.closePath();
      if (p === 'fairy') { for (const w of [w1, w2]) { g.fillStyle = css(h, 80, 80, 0.4); g.fill(w); g.lineWidth = 2; g.strokeStyle = css(h, 90, 85, 0.9); g.stroke(w); } glow(g, 48 + sg * 30, 30, 6, css(h, 100, 80)); }
      else { fs(g, w1, h, s, L); fs(g, w2, h + 30, s, L - 5); ff(g, ell(48 + sg * 28, 28, 6, 6), css(h + 180, s, L + 10), 1.2); } } break;
    case 'dragon': for (const sg of [-1, 1]) { const w = P(); w.moveTo(48, 50); w.lineTo(48 + sg * 20, 14); w.lineTo(48 + sg * 44, 10); w.quadraticCurveTo(48 + sg * 40, 30, 48 + sg * 44, 50); w.quadraticCurveTo(48 + sg * 34, 46, 48 + sg * 32, 62); w.quadraticCurveTo(48 + sg * 22, 54, 48 + sg * 18, 68); w.closePath(); fs(g, w, h, s, L - 10); ln(g, [[48 + sg * 20, 14], [48 + sg * 30, 52]], 1.4, 'rgba(0,0,0,.35)', false); ln(g, [[48 + sg * 20, 14], [48 + sg * 40, 46]], 1.4, 'rgba(0,0,0,.35)', false); } break;
    case 'mech': for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) { const p2 = poly([[48 + sg * 8, 40 + i * 6], [48 + sg * (44 - i * 6), 14 + i * 16], [48 + sg * (40 - i * 6), 22 + i * 16], [48 + sg * 8, 48 + i * 6]]); fs(g, p2, h, s * 0.3, 70 - i * 8, 1.8); glow(g, 48 + sg * (40 - i * 6), 18 + i * 16, 4, css(h, 100, 65)); } break;
    case 'randoseru': { fs(g, rect(18, 20, 60, 64, 12), h, s, L - 8); const f = P(); f.moveTo(18, 30); f.quadraticCurveTo(18, 20, 30, 20); f.lineTo(66, 20); f.quadraticCurveTo(78, 20, 78, 30); f.lineTo(78, 60); f.lineTo(18, 60); f.closePath(); fs(g, f, h, s, L); ff(g, rect(42, 52, 12, 14, 2), css(44, 85, 58), 1.4); break; }
    case 'shell': { fs(g, ell(48, 50, 32, 36), h, s * 0.5, L + 10); g.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = 2 + t * 2.3; g.lineTo(48 + Math.cos(t) * r, 50 + Math.sin(t) * r); } g.lineWidth = 2.6; g.strokeStyle = css(h, s, L - 15); g.stroke(); break; }
  }
}
function drawSide(g: C, p: string, h: number, s: number, L: number) {
  switch (p) {
    case 'planet': { fs(g, ell(48, 48, 22, 22), h, s, L); g.save(); g.beginPath(); g.ellipse(48, 48, 40, 10, -0.3, 0.1, Math.PI - 0.1); g.lineWidth = 5; g.strokeStyle = css(h + 40, s, L + 15); g.stroke(); g.restore(); ln(g, [[38, 38], [44, 34]], 3.5, 'rgba(255,255,255,.6)', false); break; }
    case 'drone': { for (const x of [20, 76]) { ln(g, [[x, 40], [48, 50]], 3, '#5a6270'); g.fillStyle = 'rgba(220,240,255,.35)'; g.beginPath(); g.ellipse(x, 36, 16, 4, 0, 0, 7); g.fill(); } fs(g, ell(48, 52, 16, 12), h, s * 0.5, L); ff(g, ell(48, 54, 6, 5), css(h, 100, 60), 1.4); glow(g, 48, 54, 8, css(h, 100, 70)); break; }
    case 'notes': for (const [x, y, k] of [[28, 50, 1], [62, 34, 0]]) { ff(g, ell(x, y + 20, 9, 7, -0.4), css(h, s, L)); ln(g, [[x + 8, y + 18], [x + 8, y - 10]], 3, css(h, s, L)); if (k) ln(g, [[x + 8, y - 10], [x + 30, y - 16]], 4, css(h, s, L)); else ln(g, [[x + 8, y - 10], [x + 18, y]], 3, css(h, s, L)); } break;
    case 'cloud': { const c = P(); for (const [x, y, r] of [[30, 54, 16], [48, 42, 20], [68, 52, 16], [56, 60, 14], [38, 62, 14]]) c.ellipse(x, y, r, r, 0, 0, 7); g.lineWidth = 6; g.strokeStyle = OUT; g.stroke(c); g.fillStyle = css(h, s * 0.3, 94); g.fill(c); break; }
    case 'rainbow': { for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(48, 74, 40 - i * 5, Math.PI, 0); g.lineWidth = 5; g.strokeStyle = css(h + i * 50, 90, 62); g.stroke(); } for (const x of [12, 84]) { const c = P(); c.ellipse(x, 74, 12, 8, 0, 0, 7); g.fillStyle = '#fff'; g.fill(c); } break; }
    case 'snowman': { fs(g, ell(48, 66, 22, 20), 210, 20, 94); fs(g, ell(48, 34, 15, 14), 210, 20, 96); for (const x of [43, 53]) ff(g, ell(x, 31, 2, 2), '#1a1a1a', 0); ff(g, poly([[48, 36], [60, 38], [48, 40]]), '#ff8030', 0.8); ff(g, rect(30, 44, 36, 7, 3), css(h, s, L), 1.4); break; }
    case 'ghost': { const b = P(); b.moveTo(24, 80); b.lineTo(24, 40); b.quadraticCurveTo(24, 14, 48, 14); b.quadraticCurveTo(72, 14, 72, 40); b.lineTo(72, 80); for (let i = 0; i < 4; i++) b.quadraticCurveTo(66 - i * 12, 72, 60 - i * 12, 80); b.closePath(); g.save(); g.globalAlpha = 0.9; fs(g, b, h, s * 0.4, 92); g.restore(); for (const x of [40, 56]) ff(g, ell(x, 40, 3.5, 5), '#1a1a2a', 0); ff(g, ell(48, 54, 4, 3), '#1a1a2a', 0); break; }
    case 'stardust': for (const [x, y, r] of [[30, 30, 12], [62, 46, 9], [40, 66, 7], [72, 22, 6], [22, 56, 5]]) { ff(g, star(x, y, r), css(h, s, L + 10), 1.2); glow(g, x, y, r, css(h, 100, 75)); } break;
    case 'moon': { const m = P(); m.arc(48, 48, 30, 0.5, Math.PI * 2 - 0.5); m.arc(62, 40, 24, Math.PI * 2 - 0.85, 0.85, true); m.closePath(); fs(g, m, h, s, L + 15); glow(g, 36, 52, 20, css(h, 100, 75)); for (const [x, y] of [[30, 50], [40, 66]]) ff(g, ell(x, y, 3, 3), 'rgba(0,0,0,.15)', 0); break; }
  }
}
