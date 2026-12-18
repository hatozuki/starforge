/**
 * ペット（機体についてくる見た目だけの仲間）。100種 = 形20 × 色違い5（shared/progress.ts の PETS）。
 *  - 絵はキャンバスで描く（画像ファイルは増やさない）。目のある子はまばたき用の絵も作る
 *  - 動き方は形ごと（ついてくる・周りを回る・はねる・飛び回る…）。レア度が高いほどエフェクトが増える
 *  - 攻略や戦闘には何の効果もない
 */
import Phaser from 'phaser';
import { petDef, type PetDef, type PetShape } from '../shared/progress';
import { settings } from './settings';

const css = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
function hslNum(h: number, s: number, l: number) {
  s /= 100; l /= 100; h = ((h % 360) + 360) % 360; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return (f(0) << 16) | (f(8) << 8) | f(4);
}
/** ペットの色: 主な色・暗い色・明るい色・差し色（反対の色）・光の色 */
export function petColors(p: PetDef) {
  return { main: css(p.hue, p.s, p.l), dark: css(p.hue, p.s, p.l - 22), light: css(p.hue, Math.max(20, p.s - 10), p.l + 22), acc: css(p.hue + 180, 90, 62), glow: hslNum(p.hue, 95, 65), glow2: hslNum(p.hue + 180, 95, 65) };
}

// ---------------------------------------------------------------------
// 絵（64×64、右向き。顔のある子は少し正面を向く）
// ---------------------------------------------------------------------
type C = CanvasRenderingContext2D;
const ell = (g: C, x: number, y: number, rx: number, ry: number, fill: string, stroke = 'rgba(6,8,16,.85)', lw = 1.6, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } };
const polyF = (g: C, pts: number[][], fill: string, stroke = 'rgba(6,8,16,.85)', lw = 1.6) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } };
const ln = (g: C, pts: number[][], w: number, col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke(); };
/** 目（blink で閉じる） */
function eye(g: C, x: number, y: number, r: number, blink: boolean, iris = '#101820', look = 0.3) {
  if (blink) { ln(g, [[x - r, y], [x + r, y]], Math.max(1.4, r * 0.35), '#101820'); return; }
  ell(g, x, y, r, r * 1.1, '#ffffff', 'rgba(6,8,16,.8)', 1.1);
  ell(g, x + r * look, y + r * 0.1, r * 0.55, r * 0.62, iris, '');
  ell(g, x + r * look + r * 0.18, y - r * 0.2, r * 0.2, r * 0.2, '#ffffff', '');
}
/** 体の光沢 */
const shine = (g: C, x: number, y: number, rx: number, ry: number) => { g.save(); g.globalAlpha = 0.45; ell(g, x, y, rx, ry, '#ffffff', ''); g.restore(); };

function drawPet(g: C, p: PetDef, blink: boolean) {
  const c = petColors(p), cx = 32, cy = 32, k: PetShape = p.kind;
  g.lineJoin = 'round';
  switch (k) {
    case 'quad': {   // 4つのプロペラのドローン
      for (const [x, y] of [[16, 18], [48, 18], [16, 46], [48, 46]]) { ln(g, [[cx, cy], [x, y]], 3.5, c.dark); ell(g, x, y, 10, 3.2, 'rgba(220,240,255,.35)', 'rgba(220,240,255,.6)', 1); ell(g, x, y, 2.4, 2.4, c.dark, ''); }
      ell(g, cx, cy, 11, 9, c.main); shine(g, cx - 3, cy - 4, 5, 2.5); ell(g, cx + 5, cy + 1, 3.4, 3.4, blink ? '#203040' : c.acc, 'rgba(6,8,16,.8)', 1); break;
    }
    case 'eye': {    // 大きな目玉の監視ドローン
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; polyF(g, [[cx + Math.cos(a) * 17, cy + Math.sin(a) * 17], [cx + Math.cos(a + 0.2) * 25, cy + Math.sin(a + 0.2) * 25], [cx + Math.cos(a - 0.2) * 25, cy + Math.sin(a - 0.2) * 25]], c.dark); }
      ell(g, cx, cy, 19, 19, c.main); ell(g, cx, cy, 13, 13, blink ? c.dark : '#ffffff', 'rgba(6,8,16,.8)', 1.2);
      if (!blink) { ell(g, cx + 4, cy, 7, 7, c.acc, ''); ell(g, cx + 5, cy, 3.5, 3.5, '#081018', ''); ell(g, cx + 7, cy - 3, 1.8, 1.8, '#fff', ''); } else ln(g, [[cx - 12, cy], [cx + 12, cy]], 2, '#101820');
      break;
    }
    case 'ufo': {    // 円盤とドーム、中に小さな宇宙人
      ell(g, cx, cy - 4, 11, 10, 'rgba(180,240,255,.45)', 'rgba(220,250,255,.8)', 1.2);
      ell(g, cx, cy - 2, 5.5, 6, c.acc, ''); if (!blink) { ell(g, cx - 2, cy - 3, 1.5, 2, '#101820', ''); ell(g, cx + 2, cy - 3, 1.5, 2, '#101820', ''); }
      ell(g, cx, cy + 5, 25, 8, c.main); ell(g, cx, cy + 3, 21, 4, c.light, ''); for (let i = 0; i < 5; i++) ell(g, cx - 16 + i * 8, cy + 7, 1.8, 1.8, blink ? '#304050' : i % 2 ? '#ffee77' : c.acc, ''); break;
    }
    case 'probe': {  // 太陽電池の翼の探査機
      for (const s of [-1, 1]) { polyF(g, [[cx + s * 8, cy - 3], [cx + s * 29, cy - 9], [cx + s * 29, cy + 9], [cx + s * 8, cy + 3]], '#1a3a6a'); for (let i = 1; i < 4; i++) ln(g, [[cx + s * (8 + i * 5.3), cy - 5], [cx + s * (8 + i * 5.3), cy + 5]], 0.8, 'rgba(160,210,255,.7)'); }
      ell(g, cx, cy, 9, 9, c.main); ln(g, [[cx, cy - 9], [cx, cy - 20]], 1.6, c.dark); ell(g, cx, cy - 21, 3, 3, blink ? '#303030' : c.acc, '', 1); shine(g, cx - 3, cy - 3, 3, 2); break;
    }
    case 'wing': {   // 小さな随伴機
      polyF(g, [[58, 32], [34, 24], [12, 14], [22, 32], [12, 50], [34, 40]], c.main); polyF(g, [[48, 32], [30, 28], [24, 32], [30, 36]], c.dark, '');
      ell(g, 42, 32, 5, 3, blink ? '#203040' : c.acc, 'rgba(6,8,16,.8)', 1); ell(g, 13, 32, 3, 3, '#ffd36a', ''); break;
    }
    case 'slime': {  // ぷるぷるのスライム
      g.beginPath(); g.moveTo(10, 46); g.bezierCurveTo(8, 20, 20, 10, 32, 10); g.bezierCurveTo(44, 10, 56, 20, 54, 46); g.bezierCurveTo(48, 52, 16, 52, 10, 46); g.closePath();
      g.fillStyle = c.main; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(6,8,16,.85)'; g.stroke(); shine(g, 22, 20, 6, 3.5);
      eye(g, 25, 32, 4.5, blink); eye(g, 40, 32, 4.5, blink); if (!blink) ln(g, [[29, 41], [32, 43], [35, 41]], 1.6, '#101820'); break;
    }
    case 'grey': {   // 大きな頭の宇宙人と宇宙服
      ell(g, cx, 47, 11, 9, '#e8eef8'); ell(g, cx, 46, 6, 4, c.acc, '');
      g.beginPath(); g.moveTo(cx, 44); g.bezierCurveTo(10, 40, 10, 10, cx, 8); g.bezierCurveTo(54, 10, 54, 40, cx, 44); g.fillStyle = c.main; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(6,8,16,.85)'; g.stroke();
      if (blink) { ln(g, [[19, 28], [28, 30]], 2, '#101820'); ln(g, [[36, 30], [45, 28]], 2, '#101820'); }
      else { ell(g, 23, 28, 6, 4, '#0a0c14', '', 1, 0.5); ell(g, 41, 28, 6, 4, '#0a0c14', '', 1, -0.5); ell(g, 21, 26, 1.6, 1.2, '#fff', ''); ell(g, 39, 26, 1.6, 1.2, '#fff', ''); }
      ell(g, cx, 26, 26, 23, 'rgba(200,240,255,.12)', 'rgba(220,250,255,.55)', 1.2); break;
    }
    case 'squid': {  // 足をなびかせるイカ
      for (let i = 0; i < 6; i++) ln(g, [[24, 26 + i * 2.6], [12, 22 + i * 4], [4, 18 + i * 5.5]], 2.6, c.dark);
      polyF(g, [[62, 32], [50, 18], [24, 20], [20, 32], [24, 44], [50, 46]], c.main); polyF(g, [[62, 32], [54, 16], [48, 26]], c.light); polyF(g, [[62, 32], [54, 48], [48, 38]], c.light);
      eye(g, 34, 28, 4, blink); eye(g, 34, 37, 4, blink); break;
    }
    case 'cyclops': {   // ひとつ目の毛玉
      for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; polyF(g, [[cx + Math.cos(a) * 16, cy + Math.sin(a) * 16], [cx + Math.cos(a + 0.12) * 23, cy + Math.sin(a + 0.12) * 23], [cx + Math.cos(a + 0.3) * 16, cy + Math.sin(a + 0.3) * 16]], c.dark, ''); }
      ell(g, cx, cy, 18, 18, c.main); eye(g, cx + 2, cy - 2, 8.5, blink, '#101820', 0.25);
      ln(g, [[cx - 4, cy + 11], [cx + 4, cy + 11]], 1.6, '#101820'); ln(g, [[cx - 10, cy - 16], [cx - 14, cy - 26]], 1.6, c.dark); ell(g, cx - 14, cy - 27, 2.4, 2.4, c.acc, ''); break;
    }
    case 'jelly': {  // ほのかに光るクラゲ
      for (let i = 0; i < 5; i++) { const x = 18 + i * 7; ln(g, [[x, 34], [x + Math.sin(i) * 3, 44], [x - Math.sin(i) * 3, 54], [x, 62]], 1.6, css(p.hue, p.s, p.l + 15, 0.8)); }
      g.beginPath(); g.moveTo(10, 34); g.bezierCurveTo(10, 10, 54, 10, 54, 34); g.bezierCurveTo(46, 38, 18, 38, 10, 34); g.closePath();
      g.fillStyle = css(p.hue, p.s, p.l, 0.75); g.fill(); g.lineWidth = 1.4; g.strokeStyle = css(p.hue, p.s, p.l + 25); g.stroke(); shine(g, 24, 20, 7, 3);
      if (!blink) { ell(g, 26, 26, 1.6, 2, '#101820', ''); ell(g, 38, 26, 1.6, 2, '#101820', ''); } break;
    }
    case 'cube': {   // 箱型ロボットと顔の画面
      polyF(g, [[14, 18], [44, 18], [52, 12], [22, 12]], c.light); polyF(g, [[44, 18], [52, 12], [52, 44], [44, 50]], c.dark); polyF(g, [[14, 18], [44, 18], [44, 50], [14, 50]], c.main);
      g.fillStyle = '#0a1420'; g.fillRect(18, 23, 22, 18); g.fillStyle = c.acc;
      if (blink) { g.fillRect(21, 31, 6, 2); g.fillRect(31, 31, 6, 2); } else { g.fillRect(22, 27, 4, 6); g.fillRect(32, 27, 4, 6); g.fillRect(25, 36, 8, 2); }
      ln(g, [[33, 12], [36, 4]], 1.4, c.dark); ell(g, 36, 4, 2, 2, c.acc, ''); break;
    }
    case 'tv': {     // 古いテレビの顔
      ln(g, [[26, 12], [20, 3]], 1.6, '#333'); ln(g, [[38, 12], [44, 3]], 1.6, '#333');
      polyF(g, [[8, 12], [56, 12], [56, 48], [8, 48]], c.main); g.fillStyle = blink ? '#1a2a2a' : css(p.hue + 180, 60, 30); g.fillRect(12, 16, 32, 28);
      if (!blink) { g.fillStyle = '#d8fff0'; g.fillRect(17, 23, 5, 5); g.fillRect(32, 23, 5, 5); g.fillRect(20, 35, 14, 2.4); }
      for (let i = 0; i < 3; i++) ell(g, 50, 20 + i * 8, 2.4, 2.4, i ? c.dark : c.acc, '', 1);
      polyF(g, [[20, 48], [44, 48], [40, 56], [24, 56]], c.dark); break;
    }
    case 'heli': {   // 頭のプロペラ
      ell(g, cx, 8, 22, 2.8, 'rgba(220,240,255,.45)', 'rgba(220,240,255,.7)', 1); ln(g, [[cx, 8], [cx, 15]], 2.2, '#333');
      ell(g, cx, 34, 17, 18, c.main); shine(g, cx - 6, 25, 5, 3); g.fillStyle = '#0a1420'; g.beginPath(); g.ellipse(cx + 2, 32, 11, 7, 0, 0, 7); g.fill();
      if (blink) { ln(g, [[cx - 5, 32], [cx - 1, 32]], 1.6, c.acc); ln(g, [[cx + 5, 32], [cx + 9, 32]], 1.6, c.acc); } else { ell(g, cx - 3, 32, 2.4, 2.4, c.acc, ''); ell(g, cx + 7, 32, 2.4, 2.4, c.acc, ''); }
      for (const s of [-1, 1]) ln(g, [[cx + s * 16, 38], [cx + s * 22, 44]], 2.4, c.dark); break;
    }
    case 'mech': {   // 人型のミニメカ
      polyF(g, [[22, 8], [42, 8], [44, 22], [20, 22]], c.main); g.fillStyle = blink ? '#203040' : c.acc; g.fillRect(25, 13, 14, 4);
      polyF(g, [[16, 24], [48, 24], [44, 42], [20, 42]], c.main); polyF(g, [[26, 28], [38, 28], [36, 36], [28, 36]], c.light, '');
      for (const s of [-1, 1]) { polyF(g, [[32 + s * 17, 24], [32 + s * 23, 26], [32 + s * 22, 38], [32 + s * 17, 36]], c.dark); polyF(g, [[32 + s * 4, 42], [32 + s * 11, 42], [32 + s * 12, 56], [32 + s * 5, 56]], c.dark); }
      ell(g, 14, 32, 3, 6, '#ffd36a', ''); break;
    }
    case 'orbbot': { // まんまるボット
      ln(g, [[cx, 14], [cx + 4, 4]], 1.6, c.dark); ell(g, cx + 4, 4, 3, 3, c.acc, 'rgba(6,8,16,.8)', 1);
      ell(g, cx, 34, 19, 19, c.main); shine(g, cx - 7, 25, 6, 3.5); ell(g, cx, 34, 12, 9, '#e8f4ff', 'rgba(6,8,16,.6)', 1);
      if (blink) { ln(g, [[cx - 7, 34], [cx - 2, 34]], 1.8, '#101820'); ln(g, [[cx + 2, 34], [cx + 7, 34]], 1.8, '#101820'); } else { ell(g, cx - 4.5, 33, 2.6, 3.2, '#101820', ''); ell(g, cx + 4.5, 33, 2.6, 3.2, '#101820', ''); }
      ell(g, cx - 10, 40, 2.6, 1.6, 'rgba(255,120,150,.6)', ''); ell(g, cx + 10, 40, 2.6, 1.6, 'rgba(255,120,150,.6)', ''); break;
    }
    case 'star': {   // 星の子
      const pts: number[][] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 11 : 25; pts.push([cx + Math.cos(a) * r, cy + 2 + Math.sin(a) * r]); }
      polyF(g, pts, c.main); shine(g, cx - 4, cy - 4, 4, 2.4); eye(g, cx - 5, cy + 3, 3, blink); eye(g, cx + 5, cy + 3, 3, blink); if (!blink) ln(g, [[cx - 2, cy + 9], [cx, cy + 10.5], [cx + 2, cy + 9]], 1.3, '#101820'); break;
    }
    case 'comet': {  // 尾を引く彗星
      const q = g.createLinearGradient(4, 0, 46, 0); q.addColorStop(0, css(p.hue, p.s, p.l, 0)); q.addColorStop(1, css(p.hue, p.s, p.l + 10, 0.85));
      g.fillStyle = q; g.beginPath(); g.moveTo(46, 22); g.lineTo(2, 30); g.lineTo(6, 34); g.lineTo(2, 40); g.lineTo(46, 42); g.closePath(); g.fill();
      ell(g, 46, 32, 11, 11, c.light); shine(g, 43, 28, 4, 2.4); eye(g, 44, 31, 2.6, blink); eye(g, 51, 31, 2.6, blink); break;
    }
    case 'koi': {    // 宇宙鯉
      polyF(g, [[14, 32], [2, 20], [6, 32], [2, 44]], c.light); polyF(g, [[34, 20], [28, 8], [22, 22]], c.light); polyF(g, [[34, 44], [28, 56], [22, 42]], c.light);
      g.beginPath(); g.moveTo(58, 32); g.bezierCurveTo(54, 18, 30, 16, 14, 32); g.bezierCurveTo(30, 48, 54, 46, 58, 32); g.fillStyle = '#f4f6fa'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(6,8,16,.85)'; g.stroke();
      ell(g, 36, 28, 7, 5, c.main, ''); ell(g, 24, 34, 5, 4, c.main, ''); ell(g, 46, 36, 4, 3, c.dark, ''); eye(g, 50, 29, 2.4, blink, '#101820', 0.4); break;
    }
    case 'owl': {    // 星のフクロウ
      for (const s of [-1, 1]) polyF(g, [[cx + s * 10, 26], [cx + s * 28, 30], [cx + s * 24, 44], [cx + s * 12, 44]], c.dark);
      ell(g, cx, 34, 15, 17, c.main); ell(g, cx, 40, 9, 9, c.light, ''); polyF(g, [[cx - 12, 20], [cx - 14, 10], [cx - 6, 18]], c.main); polyF(g, [[cx + 12, 20], [cx + 14, 10], [cx + 6, 18]], c.main);
      ell(g, cx - 6, 28, 6, 6, '#ffe7a0', 'rgba(6,8,16,.7)', 1); ell(g, cx + 6, 28, 6, 6, '#ffe7a0', 'rgba(6,8,16,.7)', 1);
      if (blink) { ln(g, [[cx - 10, 28], [cx - 2, 28]], 1.8, '#101820'); ln(g, [[cx + 2, 28], [cx + 10, 28]], 1.8, '#101820'); } else { ell(g, cx - 5, 28, 3, 3, '#101820', ''); ell(g, cx + 7, 28, 3, 3, '#101820', ''); }
      polyF(g, [[cx - 2, 33], [cx + 2, 33], [cx, 37]], '#ffb547', '', 1); break;
    }
    case 'dragon': { // ちびドラゴン
      polyF(g, [[30, 24], [22, 4], [14, 12], [8, 8], [10, 22], [20, 28]], c.dark); ln(g, [[18, 38], [8, 42], [2, 38]], 4, c.main);
      ell(g, 26, 36, 12, 10, c.main); ell(g, 44, 26, 11, 9, c.main); polyF(g, [[50, 30], [60, 30], [58, 36], [48, 36]], c.main);
      polyF(g, [[40, 18], [36, 8], [44, 16]], c.light); polyF(g, [[48, 18], [48, 8], [52, 17]], c.light); ell(g, 26, 40, 7, 5, c.light, '');
      eye(g, 46, 24, 3.2, blink); for (const x of [20, 30]) ln(g, [[x, 45], [x, 50]], 3, c.dark); break;
    }
  }
}

const cache = new Map<string, HTMLCanvasElement>();
/** ペットの絵（size×size）。blink=まばたき中・ランプ消灯 */
export function paintPet(id: number, size = 64, blink = false): HTMLCanvasElement {
  const key = `${id}|${size}|${blink ? 1 : 0}`; const hit = cache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, p = petDef(id); if (!p) return c;
  g.save(); g.scale(size / 64, size / 64); drawPet(g, p, blink);
  if (p.tier >= 4) {   // ミシック: 星屑のきらめきを体にちりばめる
    g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(0, 0, 64, 64);
    for (let k = 0; k <= 6; k++) q.addColorStop(k / 6, `hsla(${p.hue + k * 50},100%,70%,0.25)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  }
  g.restore(); cache.set(key, c); return c;
}
const urls = new Map<number, string>();
export function petUrl(id: number): string { let u = urls.get(id); if (!u) { u = paintPet(id, 96).toDataURL(); urls.set(id, u); } return u; }
export function petKey(scene: Phaser.Scene, id: number, blink = false) {
  const key = `pet_${id}${blink ? '_b' : ''}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paintPet(id, 64, blink));
  return key;
}

// ---------------------------------------------------------------------
// 動き（ゲーム画面とプレビューで同じ計算）
// ---------------------------------------------------------------------
interface PPt { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number }
/** 1匹ぶんの動き。owner の位置から、形ごとの動き方で目標の位置へなめらかに寄る */
export class PetSim {
  x = 0; y = 0; vx = 0; vy = 0; t = Math.random() * 10; face = 1; tilt = 0; sx = 1; sy = 1; blink = false;
  pts: PPt[] = []; private nextBlink = 2 + Math.random() * 3; private zipT = 0; private zx = 0; private zy = 0; private emit = 0; private hist: number[][] = [];
  readonly def: PetDef; readonly glow: number; readonly glow2: number; private started = false;
  constructor(id: number, public quality = 1) { this.def = petDef(id)!; const c = petColors(this.def); this.glow = c.glow; this.glow2 = c.glow2; }
  update(dt: number, ox: number, oy: number, rot: number, moving: boolean) {
    const d = this.def; this.t += dt; const t = this.t;
    // 初めて・ワープなどで持ち主が遠くへ飛んだ時は、すぐそばへ
    if (!this.started || Math.hypot(ox - this.x, oy - this.y) > 700) { this.started = true; this.x = ox - Math.cos(rot) * 50; this.y = oy - Math.sin(rot) * 50; this.hist.length = 0; }
    // 持ち主の通った跡（時刻つき。フレームの速さに関係なく、少し前の位置をたどる）
    this.hist.unshift([t, ox, oy]); while (this.hist.length > 2 && this.hist[this.hist.length - 1][0] < t - 2) this.hist.pop();
    const ago = (sec: number) => { for (const h of this.hist) if (h[0] <= t - sec) return [h[1], h[2]]; const l = this.hist[this.hist.length - 1]; return [l[1], l[2]]; };
    const bx = -Math.cos(rot), by = -Math.sin(rot), sxv = -by, syv = bx;   // 後ろ向きと横向き
    let tx = ox + bx * 46 + sxv * 26, ty = oy + by * 46 + syv * 26, stiff = 5;
    switch (d.motion) {
      case 'follow': { const h = ago(0.25); tx = h[0] + bx * 52; ty = h[1] + by * 52; stiff = 6; break; }
      case 'orbit': { const a = t * 1.6; tx = ox + Math.cos(a) * 50; ty = oy + Math.sin(a) * 50; stiff = 9; break; }
      case 'hover': tx += Math.sin(t * 1.3) * 6; ty += Math.cos(t * 1.7) * 6 - 6; break;
      case 'bob': tx = ox + bx * 40 - sxv * 30; ty = oy + by * 40 - syv * 30 - Math.abs(Math.sin(t * 4)) * 14; stiff = 7; break;
      case 'zip': this.zipT -= dt; if (this.zipT <= 0) { this.zipT = 0.5 + Math.random() * 0.7; const a = Math.random() * Math.PI * 2, r = 36 + Math.random() * 30; this.zx = Math.cos(a) * r; this.zy = Math.sin(a) * r; } tx = ox + this.zx; ty = oy + this.zy; stiff = 10; break;
      case 'drift': { const h = ago(0.6); tx = h[0] + bx * 40 + Math.sin(t * 0.8) * 16; ty = h[1] + by * 40 + Math.cos(t * 0.6) * 12; stiff = 2.5; break; }
    }
    { const dx = tx - ox, dy = ty - oy, dd = Math.hypot(dx, dy) || 1; if (dd < 50) { tx = ox + (dx / dd) * 50; ty = oy + (dy / dd) * 50; } }   // 機体に重ならない
    const k = Math.min(1, stiff * dt), nx = this.x + (tx - this.x) * k, ny = this.y + (ty - this.y) * k;
    this.vx = (nx - this.x) / Math.max(dt, 1e-3); this.vy = (ny - this.y) / Math.max(dt, 1e-3); this.x = nx; this.y = ny;
    if (Math.abs(this.vx) > 12) this.face = this.vx < 0 ? -1 : 1;
    this.tilt = Math.max(-0.35, Math.min(0.35, this.vy / 900)) * this.face;
    this.sx = 1; this.sy = 1;
    if (d.kind === 'slime' || d.motion === 'bob') { const q = Math.sin(t * 8) * 0.08; this.sx = 1 + q; this.sy = 1 - q; }
    if (d.kind === 'jelly') { const q = Math.sin(t * 3) * 0.1; this.sx = 1 - q; this.sy = 1 + q; }
    if (d.kind === 'cube' || d.kind === 'star') this.tilt = Math.sin(t * 2) * 0.3;
    this.nextBlink -= dt; this.blink = this.nextBlink < 0.12; if (this.nextBlink < 0) this.nextBlink = 2 + Math.random() * 3.5;
    // 粒: エピック以上は光の粒、レジェンダリーは航跡、ミシックは七色の星
    for (let i = this.pts.length - 1; i >= 0; i--) { const q = this.pts[i]; q.life -= dt; if (q.life <= 0) { this.pts.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; }
    this.emit += dt; const sp = Math.hypot(this.vx, this.vy), every = d.tier >= 4 ? 0.04 : d.tier >= 3 ? 0.05 : 0.18;
    if (d.tier >= 2 && this.emit > every / Math.max(0.3, this.quality) && this.pts.length < 60) {
      this.emit = 0; const R = Math.random;
      const c = d.tier >= 4 ? hslNum(d.hue + R() * 360, 100, 70) : R() < 0.5 ? this.glow : this.glow2;
      if (d.tier >= 3 && sp > 20) this.pts.push({ x: this.x + (R() - 0.5) * 8, y: this.y + (R() - 0.5) * 8, vx: -this.vx * 0.15, vy: -this.vy * 0.15, life: 0.7, max: 0.7, r: d.tier >= 4 ? 2.6 : 2.2, c });
      else this.pts.push({ x: this.x + (R() - 0.5) * 28, y: this.y + (R() - 0.5) * 28, vx: 0, vy: -10, life: 0.8, max: 0.8, r: 1.8, c });
    }
    if (d.kind === 'dragon' && d.tier >= 1 && Math.random() < dt * 0.25) for (let i = 0; i < 6; i++) this.pts.push({ x: this.x + this.face * 16, y: this.y - 4, vx: this.face * (60 + Math.random() * 40), vy: (Math.random() - 0.5) * 30, life: 0.35, max: 0.35, r: 2.4, c: Math.random() < 0.5 ? 0xff7a1f : 0xffd36a });
    void moving;
  }
}

/** Phaser 用: ペット1匹（絵・光・粒）。owner が消えたら destroy */
export interface PetInst { id: number; update(dt: number, x: number, y: number, rot: number, moving: boolean, alpha: number): void; destroy(): void }
export function makePet(scene: Phaser.Scene, id: number): PetInst | null {
  const d = petDef(id); if (!d) return null;
  const sim = new PetSim(id, [0.3, 0.55, 0.8, 1][settings.gfx.particles] ?? 0.8);
  const kOpen = petKey(scene, id), kBlink = petKey(scene, id, true);
  const glow = d.tier >= 3 ? scene.add.image(0, 0, 'glow').setDepth(3.85).setBlendMode(Phaser.BlendModes.ADD).setTint(sim.glow) : null;
  const img = scene.add.image(0, 0, kOpen).setDepth(3.9).setScale(0.62);
  const lamp = d.tier >= 1 ? scene.add.image(0, 0, 'glow').setDepth(3.95).setBlendMode(Phaser.BlendModes.ADD).setTint(sim.glow2).setScale(0.18) : null;
  const g = scene.add.graphics().setDepth(3.8).setBlendMode(Phaser.BlendModes.ADD);
  return {
    id,
    update(dt, x, y, rot, moving, alpha) {
      sim.update(dt, x, y, rot, moving);
      const v = scene.cameras.main.worldView, on = sim.x > v.x - 200 && sim.x < v.right + 200 && sim.y > v.y - 200 && sim.y < v.bottom + 200 && alpha > 0.02;
      img.setVisible(on); g.clear(); glow?.setVisible(on); lamp?.setVisible(on);
      if (!on) return;
      img.setTexture(sim.blink ? kBlink : kOpen).setPosition(sim.x, sim.y).setFlipX(sim.face < 0).setRotation(sim.tilt).setScale(0.62 * sim.sx, 0.62 * sim.sy).setAlpha(alpha);
      glow?.setPosition(sim.x, sim.y).setScale(1.25 + 0.12 * Math.sin(sim.t * 3)).setAlpha(0.35 * alpha);
      lamp?.setPosition(sim.x + sim.face * 6, sim.y - 10).setAlpha((sim.blink ? 0 : 0.5 + 0.5 * Math.sin(sim.t * 6)) * alpha);
      for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle(q.c, k * alpha); g.fillCircle(q.x, q.y, q.r * (0.4 + 0.6 * k)); }
    },
    destroy() { img.destroy(); g.destroy(); glow?.destroy(); lamp?.destroy(); },
  };
}

/** キャンバスのプレビュー（ペット画面）。機体の周りでペットが動く。止める関数を返す */
export function startPetPreview(cv: HTMLCanvasElement, id: number, ship: HTMLCanvasElement | HTMLImageElement | null): () => void {
  const g = cv.getContext('2d')!, sim = new PetSim(id, 1), W = cv.width, H = cv.height;
  let last = performance.now(), raf = 0, alive = true;
  const frame = (now: number) => {
    if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, x = W / 2 + Math.cos(t * 0.6) * W * 0.18, y = H / 2 + Math.sin(t * 1.2) * H * 0.12, rot = Math.atan2(Math.cos(t * 1.2) * H * 0.12 * 1.2, -Math.sin(t * 0.6) * W * 0.18 * 0.6);
    sim.update(dt, x, y, rot, true);
    g.clearRect(0, 0, W, H);
    if (ship) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(ship, -40, -40, 80, 80); g.restore(); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle = `rgba(${(q.c >> 16) & 255},${(q.c >> 8) & 255},${q.c & 255},${k})`; g.beginPath(); g.arc(q.x, q.y, q.r * (0.4 + 0.6 * k), 0, 7); g.fill(); }
    if (sim.def.tier >= 3) { const r = 30, q = g.createRadialGradient(sim.x, sim.y, 0, sim.x, sim.y, r); const c = sim.glow; q.addColorStop(0, `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},.35)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(sim.x, sim.y, r, 0, 7); g.fill(); }
    g.restore();
    const im = paintPet(id, 64, sim.blink);
    g.save(); g.translate(sim.x, sim.y); g.rotate(sim.tilt); g.scale(sim.face * sim.sx * 0.95, sim.sy * 0.95); g.drawImage(im, -32, -32); g.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); };
}
