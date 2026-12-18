// 敵の見た目。shared/enemies.ts の look（形・色）から、キャンバスで陰影つきの絵を描いて Phaser のテクスチャにする。機首は右(+x)向き
// 立体感: 体は上から光が当たるグラデーション＋縁の照り返し、差し色の部分は発光、パネルの線・リベットで細かさを出す
import Phaser from 'phaser';
import { ENEMY_TYPES, type EnemyType } from '../shared/enemies';

type G = CanvasRenderingContext2D;
const rgb = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const shade = (c: number, f: number) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = f < 0 ? 0 : 255, k = Math.abs(f); return (Math.round(r + (m - r) * k) << 16) | (Math.round(g + (m - g) * k) << 8) | Math.round(b + (m - b) * k); };

/** 形の輪郭（中心 0,0、半径 R、機首は右） */
function outline(t: EnemyType, R: number): Path2D {
  const L = t.look, p = new Path2D();
  const poly = (pts: number[][]) => { pts.forEach(([x, y], i) => (i ? p.lineTo(x * R, y * R) : p.moveTo(x * R, y * R))); p.closePath(); };
  const star = (n: number, r0: number, r1: number, rot = 0) => { for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r1 : r0; i ? p.lineTo(Math.cos(a) * r * R, Math.sin(a) * r * R) : p.moveTo(Math.cos(a) * r * R, Math.sin(a) * r * R); } p.closePath(); };
  switch (L.shape) {
    case 'orb': p.arc(0, 0, R, 0, Math.PI * 2); break;
    case 'dart': poly([[1.25, 0], [-0.2, -0.32], [-0.9, -0.85], [-0.55, -0.1], [-0.55, 0.1], [-0.9, 0.85], [-0.2, 0.32]]); break;
    case 'hex': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; i ? p.lineTo(Math.cos(a) * R, Math.sin(a) * R) : p.moveTo(Math.cos(a) * R, Math.sin(a) * R); } p.closePath(); break;
    case 'diamond': poly([[1.25, 0], [0.1, -0.85], [-1.0, 0], [0.1, 0.85]]); break;
    case 'star': star(L.spikes ?? 6, 1.15, 0.55); break;
    case 'blob': for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, r = R * (0.88 + 0.12 * Math.sin(a * 5) + 0.06 * Math.cos(a * 3)); i ? p.lineTo(Math.cos(a) * r, Math.sin(a) * r) : p.moveTo(Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); break;
    case 'cross': poly([[1.1, -0.28], [1.1, 0.28], [0.28, 0.28], [0.28, 1.05], [-0.28, 1.05], [-0.28, 0.28], [-1.05, 0.28], [-1.05, -0.28], [-0.28, -0.28], [-0.28, -1.05], [0.28, -1.05], [0.28, -0.28]]); break;
    case 'ring': p.arc(0, 0, R, 0, Math.PI * 2); p.moveTo(R * 0.55, 0); p.arc(0, 0, R * 0.55, 0, Math.PI * 2, true); break;
    case 'claw': p.ellipse(0, 0, R * 0.8, R * 0.58, 0, 0, Math.PI * 2); break;
    case 'saucer': p.ellipse(0, 0, R * 1.12, R * 0.66, 0, 0, Math.PI * 2); break;
    case 'worm': for (let i = 0; i < 5; i++) { const x = R * (0.45 - 0.5 * i), rr = R * (0.62 - i * 0.07); p.moveTo(x + rr, Math.sin(i * 1.2) * R * 0.15); p.arc(x, Math.sin(i * 1.2) * R * 0.15, rr, 0, Math.PI * 2); } break;
    case 'shard': poly([[1.3, 0], [0.55, -0.35], [0.4, -1.0], [-0.15, -0.55], [-0.85, -0.85], [-0.6, -0.1], [-1.05, 0.2], [-0.45, 0.6], [-0.3, 1.05], [0.35, 0.5], [0.7, 0.75]]); break;
    case 'manta': p.moveTo(R * 1.1, 0); p.bezierCurveTo(R * 0.6, -R * 0.3, R * 0.1, -R * 1.2, -R * 0.5, -R * 1.05); p.bezierCurveTo(-R * 0.3, -R * 0.5, -R * 0.6, -R * 0.2, -R * 1.3, 0); p.bezierCurveTo(-R * 0.6, R * 0.2, -R * 0.3, R * 0.5, -R * 0.5, R * 1.05); p.bezierCurveTo(R * 0.1, R * 1.2, R * 0.6, R * 0.3, R * 1.1, 0); p.closePath(); break;
    case 'pod': p.ellipse(-R * 0.1, 0, R * 1.0, R * 0.78, 0, 0, Math.PI * 2); break;
    case 'tri': poly([[1.2, 0], [-0.7, -0.95], [-0.45, 0], [-0.7, 0.95]]); break;
    case 'gear': star(L.spikes ?? 10, 1.08, 0.86, Math.PI / (L.spikes ?? 10)); break;
    case 'jet': poly([[1.3, 0], [0.5, -0.18], [0.05, -0.95], [-0.35, -0.95], [-0.25, -0.25], [-0.95, -0.4], [-0.8, 0], [-0.95, 0.4], [-0.25, 0.25], [-0.35, 0.95], [0.05, 0.95], [0.5, 0.18]]); break;
    case 'carrier': poly([[1.25, -0.2], [1.25, 0.2], [0.8, 0.55], [-0.9, 0.62], [-1.1, 0.3], [-1.1, -0.3], [-0.9, -0.62], [0.8, -0.55]]); break;
    case 'crate': poly([[0.95, -0.7], [0.95, 0.7], [0.7, 0.95], [-0.7, 0.95], [-0.95, 0.7], [-0.95, -0.7], [-0.7, -0.95], [0.7, -0.95]]); break;
    case 'crystal': poly([[1.3, 0], [0.4, -0.55], [0, -1.15], [-0.45, -0.5], [-1.05, 0], [-0.45, 0.5], [0, 1.15], [0.4, 0.55]]); break;
    case 'skull': p.moveTo(R * 1.0, 0); p.bezierCurveTo(R * 1.0, -R * 0.9, -R * 0.4, -R * 1.1, -R * 0.95, -R * 0.45); p.lineTo(-R * 1.1, 0); p.lineTo(-R * 0.95, R * 0.45); p.bezierCurveTo(-R * 0.4, R * 1.1, R * 1.0, R * 0.9, R * 1.0, 0); p.closePath(); break;
    case 'squid': p.moveTo(R * 1.25, 0); p.bezierCurveTo(R * 0.9, -R * 0.75, R * 0.0, -R * 0.75, -R * 0.35, -R * 0.4); p.lineTo(-R * 0.35, R * 0.4); p.bezierCurveTo(0, R * 0.75, R * 0.9, R * 0.75, R * 1.25, 0); p.closePath(); break;
    case 'beetle': p.ellipse(-R * 0.1, 0, R * 1.0, R * 0.85, 0, 0, Math.PI * 2); p.moveTo(R * 1.2, 0); p.ellipse(R * 0.85, 0, R * 0.35, R * 0.4, 0, 0, Math.PI * 2); break;
    case 'spider': p.ellipse(-R * 0.15, 0, R * 0.75, R * 0.6, 0, 0, Math.PI * 2); p.moveTo(R * 0.95, 0); p.ellipse(R * 0.6, 0, R * 0.38, R * 0.36, 0, 0, Math.PI * 2); break;
  }
  return p;
}

/** 形ごとの付け足し（脚・とげ・ひれ・砲身など、体の下に描くもの） */
function under(g: G, t: EnemyType, R: number, dark: number, acc: number) {
  const L = t.look; g.lineCap = 'round'; g.lineJoin = 'round';
  const stroke = (pts: number[][], w: number, col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R))); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  if (L.spikes && !['star', 'claw', 'gear', 'spider'].includes(L.shape)) for (let i = 0; i < L.spikes; i++) {
    const a = (i / L.spikes) * Math.PI * 2 + 0.3; g.beginPath(); g.moveTo(Math.cos(a) * R * 1.36, Math.sin(a) * R * 1.36); g.lineTo(Math.cos(a + 0.2) * R * 0.86, Math.sin(a + 0.2) * R * 0.86); g.lineTo(Math.cos(a - 0.2) * R * 0.86, Math.sin(a - 0.2) * R * 0.86); g.closePath();
    const q = g.createLinearGradient(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, Math.cos(a) * R * 1.36, Math.sin(a) * R * 1.36); q.addColorStop(0, rgb(dark)); q.addColorStop(1, rgb(shade(acc, -0.2))); g.fillStyle = q; g.fill();
  }
  switch (L.shape) {
    case 'claw': { const n = L.spikes ?? 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4, b = a + 0.55; stroke([[Math.cos(a) * 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 1.1, Math.sin(a) * 1.1], [Math.cos(b) * 1.32, Math.sin(b) * 1.32]], Math.max(2, R * 0.16), rgb(dark)); stroke([[Math.cos(a) * 1.1, Math.sin(a) * 1.1], [Math.cos(b) * 1.32, Math.sin(b) * 1.32]], Math.max(1, R * 0.06), rgb(acc, 0.8)); } break; }
    case 'spider': for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = 0.35 - i * 0.32; stroke([[x, s * 0.4], [x + 0.1, s * 1.0], [x - 0.25, s * 1.35]], Math.max(2, R * 0.12), rgb(dark)); } break;
    case 'beetle': for (let i = 0; i < 3; i++) for (const s of [-1, 1]) stroke([[0.3 - i * 0.4, s * 0.6], [0.4 - i * 0.4, s * 1.05], [0.15 - i * 0.4, s * 1.25]], Math.max(2, R * 0.1), rgb(dark)); stroke([[1.1, -0.15], [1.45, -0.45]], R * 0.1, rgb(dark)); stroke([[1.1, 0.15], [1.45, 0.45]], R * 0.1, rgb(dark)); break;
    case 'squid': for (let i = 0; i < 6; i++) { const y = -0.35 + i * 0.14; stroke([[-0.3, y], [-0.8, y * 1.6 + Math.sin(i) * 0.1], [-1.3, y * 2.2]], Math.max(2, R * 0.1), rgb(dark)); } break;
    case 'jet': stroke([[0.9, -0.08], [1.45, -0.08]], R * 0.07, rgb(0x9aa6b8)); stroke([[0.9, 0.08], [1.45, 0.08]], R * 0.07, rgb(0x9aa6b8)); break;
    case 'carrier': g.fillStyle = rgb(dark); g.fillRect(-R * 0.7, -R * 0.82, R * 1.1, R * 0.22); g.fillRect(-R * 0.7, R * 0.6, R * 1.1, R * 0.22); break;
    case 'pod': for (let i = 0; i < 5; i++) { const a = Math.PI * 0.7 + i * 0.15; stroke([[Math.cos(a) * 0.8, Math.sin(a) * 0.65], [Math.cos(a) * 1.3, Math.sin(a) * 1.1]], R * 0.09, rgb(dark)); stroke([[Math.cos(-a) * 0.8, Math.sin(-a) * 0.65], [Math.cos(-a) * 1.3, Math.sin(-a) * 1.1]], R * 0.09, rgb(dark)); } break;
  }
}

/** 体の上の細かい所（パネルの線・発光部・目） */
function details(g: G, t: EnemyType, R: number, acc: number, dark: number) {
  const L = t.look;
  const glow = (x: number, y: number, r: number, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgb(0xffffff, a)); q.addColorStop(0.3, rgb(acc, a)); q.addColorStop(1, rgb(acc, 0)); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const line = (pts: number[][], w = 1.2, col = 'rgba(0,0,0,.45)') => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R))); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const rivet = (x: number, y: number) => { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x * R, y * R, Math.max(0.9, R * 0.035), 0, Math.PI * 2); g.fill(); };
  switch (L.shape) {
    case 'orb': line([[-0.9, 0], [0.9, 0]]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; rivet(Math.cos(a) * 0.82, Math.sin(a) * 0.82); } glow(R * 1.0, 0, R * 0.35); break;
    case 'hex': { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55); } g.closePath(); g.fillStyle = rgb(dark, 0.8); g.fill(); g.lineWidth = 1.5; g.strokeStyle = rgb(acc, 0.6); g.stroke(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; line([[Math.cos(a) * 0.55, Math.sin(a) * 0.55], [Math.cos(a), Math.sin(a)]]); } glow(R * 0.75, 0, R * 0.3); break; }
    case 'dart': case 'jet': case 'tri': line([[-0.5, 0], [1.0, 0]], 1.2, 'rgba(0,0,0,.4)'); line([[-0.3, -0.3], [0.5, -0.1]]); line([[-0.3, 0.3], [0.5, 0.1]]); glow(-R * 0.7, 0, R * 0.35); glow(R * 0.6, 0, R * 0.18, 0.8); break;
    case 'diamond': case 'crystal': line([[-1, 0], [1.2, 0]], 1, 'rgba(255,255,255,.35)'); line([[0, -0.9], [0, 0.9]], 1, 'rgba(255,255,255,.2)'); line([[0.4, -0.55], [-0.45, 0.5]], 1, 'rgba(255,255,255,.18)'); glow(0, 0, R * 0.42); break;
    case 'cross': case 'gear': g.fillStyle = rgb(dark); g.beginPath(); g.arc(0, 0, R * 0.55, 0, Math.PI * 2); g.fill(); g.lineWidth = 2; g.strokeStyle = rgb(acc, 0.7); g.stroke(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; rivet(Math.cos(a) * 0.72, Math.sin(a) * 0.72); } glow(0, 0, R * 0.3); g.fillStyle = rgb(0x1a1f28); g.fillRect(R * 0.2, -R * 0.12, R * 1.0, R * 0.24); glow(R * 1.15, 0, R * 0.2, 0.8); break;
    case 'ring': g.lineWidth = 1.5; g.strokeStyle = rgb(acc, 0.5); g.beginPath(); g.arc(0, 0, R * 0.78, 0, Math.PI * 2); g.stroke(); { const n = L.spikes ?? 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; glow(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.16, 0.9); } } g.fillStyle = rgb(dark); g.beginPath(); g.arc(0, 0, R * 0.42, 0, Math.PI * 2); g.fill(); glow(0, 0, R * 0.32); break;
    case 'saucer': g.fillStyle = 'rgba(180,230,255,.3)'; g.beginPath(); g.ellipse(0, -R * 0.05, R * 0.45, R * 0.38, 0, 0, Math.PI * 2); g.fill(); line([[-1.05, 0.1], [1.05, 0.1]], 1.2, rgb(dark, 0.8)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; glow(Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.48, R * 0.12, 0.9); } break;
    case 'worm': for (let i = 0; i < 5; i++) { const x = 0.45 - 0.5 * i; line([[x - 0.2, -0.45 + i * 0.05], [x - 0.2, 0.45 - i * 0.05]], 1.5, 'rgba(0,0,0,.4)'); } g.fillStyle = rgb(acc); g.beginPath(); g.moveTo(R * 1.35, -R * 0.35); g.lineTo(R * 0.9, -R * 0.05); g.lineTo(R * 0.95, -R * 0.45); g.fill(); g.beginPath(); g.moveTo(R * 1.35, R * 0.35); g.lineTo(R * 0.9, R * 0.05); g.lineTo(R * 0.95, R * 0.45); g.fill(); break;
    case 'shard': line([[1.3, 0], [-0.6, -0.1]], 1, 'rgba(255,255,255,.3)'); line([[0.4, -1.0], [0, 0]], 1, 'rgba(255,255,255,.25)'); line([[-0.3, 1.05], [0, 0]], 1, 'rgba(255,255,255,.2)'); glow(R * 0.2, 0, R * 0.35); break;
    case 'manta': line([[-1.1, 0], [1.0, 0]], 1, 'rgba(255,255,255,.25)'); for (let i = 0; i < 4; i++) { glow(-R * 0.2 - i * R * 0.12, -R * (0.4 + i * 0.12), R * 0.08, 0.8); glow(-R * 0.2 - i * R * 0.12, R * (0.4 + i * 0.12), R * 0.08, 0.8); } break;
    case 'pod': case 'blob': for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.35 + (i % 3) * 0.17; glow(Math.cos(a) * R * r, Math.sin(a) * R * r, R * 0.12, 0.6); } break;
    case 'carrier': g.fillStyle = rgb(dark, 0.9); g.fillRect(-R * 0.8, -R * 0.12, R * 1.7, R * 0.24); for (let i = 0; i < 6; i++) glow(-R * 0.7 + i * R * 0.3, 0, R * 0.07, 0.9); g.fillStyle = rgb(0x8a96a8); g.fillRect(R * 0.2, -R * 0.42, R * 0.35, R * 0.2); line([[-0.9, -0.4], [0.7, -0.4]]); line([[-0.9, 0.4], [0.7, 0.4]]); break;
    case 'crate': g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeRect(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4); line([[-0.7, -0.7], [0.7, 0.7]]); line([[-0.7, 0.7], [0.7, -0.7]]); for (const [x, y] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) rivet(x, y); glow(R * 0.85, 0, R * 0.22); break;
    case 'skull': g.fillStyle = rgb(0x05060a, 0.85); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(R * 0.35, s * R * 0.32, R * 0.22, R * 0.17, 0, 0, Math.PI * 2); g.fill(); } glow(R * 0.38, -R * 0.32, R * 0.18); glow(R * 0.38, R * 0.32, R * 0.18); line([[-0.4, -0.2], [-0.9, -0.1]]); line([[-0.4, 0.2], [-0.9, 0.1]]); break;
    case 'squid': case 'beetle': case 'spider': line([[-0.6, 0], [0.9, 0]], 1.2, 'rgba(0,0,0,.4)'); glow(R * 0.75, -R * 0.12, R * 0.14); glow(R * 0.75, R * 0.12, R * 0.14); break;
    case 'star': glow(0, 0, R * 0.5); break;
    case 'claw': glow(R * 0.6, 0, R * 0.22); break;
  }
  if (L.eye) {   // 大きな目: 発光する虹彩
    const ex = R * 0.18, er = R * 0.3; g.fillStyle = rgb(0x05060a, 0.85); g.beginPath(); g.arc(ex, 0, er * 1.15, 0, Math.PI * 2); g.fill();
    const q = g.createRadialGradient(ex, 0, 0, ex, 0, er); q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, rgb(acc)); q.addColorStop(1, rgb(shade(acc, -0.5))); g.fillStyle = q; g.beginPath(); g.arc(ex, 0, er, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#05060a'; g.beginPath(); g.ellipse(ex + er * 0.15, 0, er * 0.2, er * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(ex + er * 0.35, -er * 0.35, er * 0.18, 0, Math.PI * 2); g.fill();
  }
}

function drawEnemy(g: G, t: EnemyType, S: number) {
  const L = t.look, R = t.r, body = L.c, acc = L.a, dark = shade(body, -0.5), light = shade(body, 0.45);
  g.save(); g.translate(S / 2, S / 2);
  // 影と下に付く物
  g.save(); g.translate(0, R * 0.08); g.globalAlpha = 0.45; g.fillStyle = '#000'; g.fill(outline(t, R)); g.restore();
  under(g, t, R, dark, acc);
  // 体: 上（左上）から光が当たるグラデーション
  const P = outline(t, R), q = g.createLinearGradient(-R * 0.6, -R * 1.1, R * 0.5, R * 1.1);
  q.addColorStop(0, rgb(light)); q.addColorStop(0.45, rgb(body)); q.addColorStop(1, rgb(dark));
  const rule: CanvasFillRule = t.look.shape === 'ring' ? 'evenodd' : 'nonzero';
  g.fillStyle = q; g.fill(P, rule);
  // 縁の照り返し（差し色）と輪郭
  g.save(); g.clip(P, rule);
  const rim = g.createRadialGradient(R * 0.35, R * 0.35, R * 0.4, R * 0.35, R * 0.35, R * 1.5); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, rgb(acc, 0.35)); g.fillStyle = rim; g.fillRect(-R * 2, -R * 2, R * 4, R * 4);
  const hl = g.createRadialGradient(-R * 0.35, -R * 0.45, 0, -R * 0.35, -R * 0.45, R * 0.9); hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(-R * 2, -R * 2, R * 4, R * 4);
  details(g, t, R, acc, dark);
  g.restore();
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, R * 0.08); g.strokeStyle = 'rgba(4,6,12,.9)'; g.stroke(P);
  g.lineWidth = Math.max(1, R * 0.035); g.strokeStyle = rgb(acc, 0.75); g.stroke(P);
  if (L.eye || ['orb', 'ring', 'cross', 'gear', 'crystal', 'diamond'].includes(L.shape)) { /* 中心の発光は details で描いた */ }
  else if (!['blob', 'pod', 'worm', 'claw'].includes(L.shape)) { // 機首の小さな発光（どこを向いているか分かるように）
    const q2 = g.createRadialGradient(R * 0.95, 0, 0, R * 0.95, 0, R * 0.25); q2.addColorStop(0, '#fff'); q2.addColorStop(0.4, rgb(acc)); q2.addColorStop(1, rgb(acc, 0)); g.fillStyle = q2; g.beginPath(); g.arc(R * 0.95, 0, R * 0.25, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** すべての敵の絵を作る（テクスチャ名 en_<id>）。2倍の解像度で描いて半分の大きさで使う */
export function makeEnemyTextures(scene: Phaser.Scene) {
  for (const t of ENEMY_TYPES) {
    const S = Math.ceil(t.r * 3.4), c = document.createElement('canvas'); c.width = c.height = S * 2;
    const g = c.getContext('2d')!; g.scale(2, 2); drawEnemy(g, t, S);
    if (scene.textures.exists(`en_${t.id}`)) scene.textures.remove(`en_${t.id}`);
    scene.textures.addCanvas(`en_${t.id}`, c);
  }
}
/** 敵の絵の大きさ（テクスチャは2倍で作っているので、表示は 0.5 倍） */
export const ENEMY_TEX_SCALE = 0.5;
