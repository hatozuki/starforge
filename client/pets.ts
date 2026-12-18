/**
 * ペット（機体についてくる見た目だけの仲間）。100種 = 形20 × 色違い5（shared/progress.ts の PETS）。
 *  - 150種 = 形30 × 色違い5。絵はキャンバスで 128px で描く（金属の陰影・発光部・パネル線・つやで、宇宙SFの世界に合う質感に）
 *  - 動き: 機体を基準にした位置をなめらかに追う（速く飛んでもガクガクしない）。止まると周りで遊び、
 *    ときどきレアな動き（宙返り・昼寝・ダンス・スキャン・火を吹く…）。近くにほかのペットがいると一緒に遊ぶ
 *  - 攻略や戦闘には何の効果もない
 */
import Phaser from 'phaser';
import { petDef, type PetDef, type PetShape } from '../shared/progress';
import { settings } from './settings';
import { ACC_UNIT, accCanvas, accKey } from './accs';
import type { Deco } from '../shared/progress';

const css = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${Math.max(0, Math.min(100, s))}%,${Math.max(0, Math.min(100, l))}%,${a})`;
function hslNum(h: number, s: number, l: number) {
  s /= 100; l /= 100; h = ((h % 360) + 360) % 360; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return (f(0) << 16) | (f(8) << 8) | f(4);
}
/** ペットの色。機械の子は金属に色をのせ、生き物の子はつやのある肌。差し色＝発光の色 */
export function petColors(p: PetDef) {
  const h = p.hue, s = Math.min(95, p.s + 15), glowH = p.tier >= 4 ? h + 40 : h + (p.tier >= 2 ? 0 : 180);
  return { h, s, glowH, glow: hslNum(glowH, 100, 62), glow2: hslNum(h + 180, 100, 66) };
}

// =====================================================================
// 絵（128×128。顔のある子は正面寄り、機械は右向き）
// =====================================================================
type C = CanvasRenderingContext2D;
const P = () => new Path2D();
const OUT = 'rgba(4,6,14,.95)';
/** 金属・肌の塗り: 左上から光が当たるグラデーション＋縁の照り返し＋つや */
function solid(g: C, path: Path2D, h: number, s: number, l: number, opt: { metal?: boolean; rim?: string; gloss?: boolean; lw?: number } = {}) {
  const q = g.createLinearGradient(20, 10, 100, 120);
  if (opt.metal) { q.addColorStop(0, css(h, s * 0.35, l + 32)); q.addColorStop(0.35, css(h, s * 0.5, l + 6)); q.addColorStop(0.55, css(h, s * 0.55, l - 10)); q.addColorStop(0.7, css(h, s * 0.45, l + 4)); q.addColorStop(1, css(h, s * 0.6, l - 26)); }
  else { q.addColorStop(0, css(h, s, l + 22)); q.addColorStop(0.5, css(h, s, l)); q.addColorStop(1, css(h, s + 5, l - 24)); }
  g.fillStyle = q; g.fill(path);
  g.save(); g.clip(path);
  const rim = g.createRadialGradient(80, 90, 20, 80, 90, 90); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(0.75, 'rgba(0,0,0,0)'); rim.addColorStop(1, opt.rim ?? css(h + 180, 90, 70, 0.55)); g.fillStyle = rim; g.fillRect(0, 0, 128, 128);
  if (opt.gloss !== false) { const gl = g.createRadialGradient(44, 34, 0, 44, 34, 40); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 128, 128); }
  g.restore();
  if ((opt.lw ?? 3.2) > 0) { g.lineJoin = 'round'; g.lineWidth = opt.lw ?? 3.2; g.strokeStyle = OUT; g.stroke(path); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.28)'; g.stroke(path); }
}
/** 発光（白い芯＋色の光） */
function glowAt(g: C, x: number, y: number, r: number, col: string, a = 1) {
  const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.28, col); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
}
const line = (g: C, pts: number[][], w: number, col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
const ellP = (x: number, y: number, rx: number, ry: number, rot = 0) => { const p = P(); p.ellipse(x, y, rx, ry, rot, 0, 7); return p; };
const polyP = (pts: number[][]) => { const p = P(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const rivets = (g: C, pts: number[][]) => { for (const [x, y] of pts) { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x + 0.6, y + 0.6, 1.8, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); } };
/** 光るバイザー・画面（blink で暗くなる） */
function visor(g: C, path: Path2D, col: string, blink: boolean) {
  const q = g.createLinearGradient(0, 40, 0, 90); q.addColorStop(0, blink ? '#0a0f18' : '#0c1a2a'); q.addColorStop(1, '#03060c');
  g.fillStyle = q; g.fill(path); g.lineWidth = 2.4; g.strokeStyle = OUT; g.stroke(path);
  if (!blink) { g.save(); g.clip(path); g.globalCompositeOperation = 'lighter'; const q2 = g.createLinearGradient(0, 30, 0, 100); q2.addColorStop(0, col); q2.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.35; g.fillStyle = q2; g.fillRect(0, 0, 128, 128); g.restore(); }
}
/** 生き物の目 */
function eye(g: C, x: number, y: number, r: number, blink: boolean, iris: string) {
  if (blink) { line(g, [[x - r, y + 1], [x, y + r * 0.35], [x + r, y + 1]], Math.max(2.2, r * 0.3), '#0a0c14'); return; }
  g.fillStyle = '#05070c'; g.beginPath(); g.ellipse(x, y, r * 1.08, r * 1.2, 0, 0, 7); g.fill();
  const q = g.createRadialGradient(x, y + r * 0.2, 0, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, iris); q.addColorStop(1, '#0a1020'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * 0.86, r * 0.98, 0, 0, 7); g.fill();
  g.fillStyle = '#04060a'; g.beginPath(); g.ellipse(x + r * 0.1, y + r * 0.08, r * 0.36, r * 0.48, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * 0.3, y - r * 0.35, r * 0.24, 0, 7); g.fill(); g.beginPath(); g.arc(x - r * 0.3, y + r * 0.35, r * 0.1, 0, 7); g.fill();
}

function drawPet(g: C, p: PetDef, blink: boolean) {
  const { h, s, glowH } = petColors(p), L = p.l, gc = css(glowH, 100, 62), gc2 = css(h + 180, 100, 66), k: PetShape = p.kind;
  switch (k) {
    case 'quad': {   // 4ローターのドローン: 腕・ローターの残像・センサー
      for (const [x, y] of [[24, 30], [104, 30], [24, 96], [104, 96]]) solid(g, polyP([[64, 63], [x + (x < 64 ? 4 : -4), y - 3], [x + (x < 64 ? 4 : -4), y + 3]]), h, s, L - 15, { metal: true, gloss: false, lw: 2 });
      for (const [x, y] of [[24, 30], [104, 30], [24, 96], [104, 96]]) { g.fillStyle = 'rgba(200,230,255,.22)'; g.beginPath(); g.ellipse(x, y, 21, 7, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(220,240,255,.55)'; g.lineWidth = 1.5; g.stroke(); solid(g, ellP(x, y, 6, 6), h, s, L - 20, { metal: true, lw: 2 }); glowAt(g, x, y, 5, gc, 0.6); }
      solid(g, ellP(64, 63, 25, 20), h, s, L, { metal: true }); line(g, [[42, 63], [86, 63]], 1.5, 'rgba(0,0,0,.4)');
      visor(g, ellP(76, 66, 11, 8), gc, blink); if (!blink) glowAt(g, 78, 66, 9, gc); rivets(g, [[48, 54], [48, 72], [62, 48], [62, 78]]); break;
    }
    case 'eye': {    // 監視アイ: 装甲の殻から大きな光学センサー
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; solid(g, polyP([[64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34], [64 + Math.cos(a + 0.22) * 50, 64 + Math.sin(a + 0.22) * 50], [64 + Math.cos(a - 0.22) * 50, 64 + Math.sin(a - 0.22) * 50]]), h, s, L - 12, { metal: true, gloss: false, lw: 2 }); }
      solid(g, ellP(64, 64, 38, 38), h, s, L, { metal: true }); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(64, 64, 30, 0, 7); g.stroke();
      visor(g, ellP(66, 64, 24, 24), gc, blink);
      if (!blink) { const q = g.createRadialGradient(70, 64, 0, 70, 64, 18); q.addColorStop(0, '#fff'); q.addColorStop(0.3, gc); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(70, 64, 18, 0, 7); g.fill(); g.fillStyle = '#02040a'; g.beginPath(); g.arc(72, 64, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(76, 58, 3.5, 0, 7); g.fill(); }
      else line(g, [[44, 64], [88, 64]], 3, gc);
      rivets(g, [[64, 30], [98, 64], [64, 98], [30, 64]]); break;
    }
    case 'ufo': {    // ミニUFO: ドームの中の宇宙人、円盤の灯り、下のトラクタービーム
      g.save(); g.globalCompositeOperation = 'lighter'; const tb = g.createLinearGradient(0, 74, 0, 120); tb.addColorStop(0, css(glowH, 100, 60, 0.35)); tb.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = tb; g.beginPath(); g.moveTo(52, 78); g.lineTo(76, 78); g.lineTo(90, 120); g.lineTo(38, 120); g.fill(); g.restore();
      solid(g, ellP(64, 58, 20, 10), 120, 50, 55, { gloss: false, lw: 2 }); solid(g, ellP(64, 52, 9, 11), 120, 55, 58, { lw: 2 });
      if (!blink) { g.fillStyle = '#05070c'; g.beginPath(); g.ellipse(60, 50, 3, 4, 0.3, 0, 7); g.ellipse(68, 50, 3, 4, -0.3, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(170,230,255,.32)'; g.beginPath(); g.ellipse(64, 50, 22, 20, 0, Math.PI, 0); g.fill(); g.strokeStyle = 'rgba(220,250,255,.85)'; g.lineWidth = 2; g.stroke(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(56, 40, 6, 3, -0.6, 0, 7); g.fill();
      solid(g, ellP(64, 66, 50, 14), h, s, L, { metal: true }); line(g, [[18, 66], [110, 66]], 2, 'rgba(0,0,0,.45)');
      for (let i = 0; i < 7; i++) glowAt(g, 26 + i * 12.6, 70, 5.5, blink ? 'rgba(80,90,100,.6)' : i % 2 ? gc : gc2, blink ? 0.3 : 1);
      break;
    }
    case 'probe': {  // 探査プローブ: 太陽電池の翼・アンテナ・観測レンズ
      for (const sg of [-1, 1]) { const x0 = 64 + sg * 20, x1 = 64 + sg * 58; solid(g, polyP([[x0, 52], [x1, 44], [x1, 84], [x0, 76]]), 220, 70, 30, { gloss: false, lw: 2.4, rim: 'rgba(120,200,255,.5)' }); for (let i = 1; i < 4; i++) { const x = x0 + (x1 - x0) * i / 4; line(g, [[x, 50 - i], [x, 78 + i]], 1, 'rgba(150,210,255,.6)'); } line(g, [[x0, 64], [x1, 64]], 1, 'rgba(150,210,255,.6)'); }
      line(g, [[64, 46], [64, 14]], 2.5, '#3a4250'); line(g, [[56, 22], [72, 22]], 2, '#3a4250'); glowAt(g, 64, 12, 7, blink ? 'rgba(90,90,90,.5)' : gc);
      solid(g, ellP(64, 64, 20, 20), h, s, L, { metal: true }); solid(g, polyP([[64, 44], [80, 52], [80, 76], [64, 84], [48, 76], [48, 52]]), h, s, L + 6, { metal: true, lw: 2 });
      visor(g, ellP(64, 64, 8, 8), gc, blink); if (!blink) glowAt(g, 64, 64, 8, gc); break;
    }
    case 'wing': {   // ウィングビット: 小さな随伴戦闘機（光るエンジン）
      glowAt(g, 18, 64, 16, gc, 0.9);
      solid(g, polyP([[64, 64], [44, 22], [32, 20], [40, 60]]), h, s, L - 10, { metal: true, lw: 2.4 }); solid(g, polyP([[64, 64], [44, 106], [32, 108], [40, 68]]), h, s, L - 10, { metal: true, lw: 2.4 });
      solid(g, polyP([[118, 64], [92, 54], [40, 54], [24, 60], [24, 68], [40, 74], [92, 74]]), h, s, L, { metal: true });
      visor(g, ellP(90, 64, 12, 6), gc, blink); line(g, [[44, 64], [80, 64]], 1.5, 'rgba(0,0,0,.4)'); glowAt(g, 38, 21, 4, '#ff5d5d'); glowAt(g, 38, 107, 4, '#5be37d'); break;
    }
    case 'slime': {  // 宇宙スライム: ぷるぷるの体、中に光る核と泡
      const body = P(); body.moveTo(18, 96); body.bezierCurveTo(14, 46, 38, 22, 64, 22); body.bezierCurveTo(90, 22, 114, 46, 110, 96); body.bezierCurveTo(98, 106, 30, 106, 18, 96); body.closePath();
      solid(g, body, h, s, L + 4, { rim: css(h + 40, 100, 75, 0.7) });
      glowAt(g, 64, 74, 16, gc, 0.7); for (const [x, y, r] of [[40, 82, 4], [86, 78, 3], [76, 92, 2.5], [48, 60, 2]]) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
      eye(g, 50, 60, 9, blink, gc); eye(g, 80, 60, 9, blink, gc); if (!blink) line(g, [[58, 80], [64, 84], [70, 80]], 2.6, '#0a0c14'); break;
    }
    case 'grey': {   // リトルグレイ: 大きな頭・黒い目・宇宙服とヘルメット
      solid(g, ellP(64, 100, 22, 16), 215, 15, 82, { metal: true, lw: 2.6 }); solid(g, ellP(64, 98, 10, 7), glowH, 80, 55, { lw: 1.5 }); glowAt(g, 64, 98, 6, gc, 0.8);
      const head = P(); head.moveTo(64, 88); head.bezierCurveTo(22, 82, 20, 22, 64, 18); head.bezierCurveTo(108, 22, 106, 82, 64, 88); head.closePath();
      solid(g, head, 110, 35, 58);
      if (blink) { line(g, [[36, 56], [54, 60]], 3, '#05070c'); line(g, [[74, 60], [92, 56]], 3, '#05070c'); }
      else for (const sg of [-1, 1]) { g.fillStyle = '#04060a'; g.beginPath(); g.ellipse(64 + sg * 18, 56, 12, 7.5, sg * 0.5, 0, 7); g.fill(); g.fillStyle = css(glowH, 100, 70, 0.55); g.beginPath(); g.ellipse(64 + sg * 18, 58, 7, 3, sg * 0.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(64 + sg * 18 - 4, 53, 2.4, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(170,230,255,.12)'; g.beginPath(); g.arc(64, 54, 50, 0, 7); g.fill(); g.strokeStyle = 'rgba(220,250,255,.7)'; g.lineWidth = 2.4; g.stroke(); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(40, 26, 12, 5, -0.6, 0, 7); g.fill(); break;
    }
    case 'squid': {  // コズミックイカ: 光る斑点、なびく足
      for (let i = 0; i < 6; i++) { const y = 54 + i * 4, pts = [[48, y], [28, y - 10 + i * 6], [8, y - 18 + i * 9]]; line(g, pts, 6, css(h, s, L - 18)); line(g, pts, 2, css(h, s, L + 15, 0.7)); }
      solid(g, polyP([[124, 64], [102, 34], [56, 38], [44, 64], [56, 90], [102, 94]]), h, s, L);
      solid(g, polyP([[124, 64], [110, 30], [96, 48]]), h, s, L + 10, { lw: 2.2 }); solid(g, polyP([[124, 64], [110, 98], [96, 80]]), h, s, L + 10, { lw: 2.2 });
      for (const [x, y] of [[96, 48], [104, 64], [96, 80], [84, 56], [84, 72]]) glowAt(g, x, y, 5, gc, 0.9);
      eye(g, 68, 54, 8, blink, gc); eye(g, 68, 74, 8, blink, gc); break;
    }
    case 'cyclops': {   // ひとつ目くん: 光る毛先の毛玉
      for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2, r1 = 44 + (i % 3) * 4; line(g, [[64 + Math.cos(a) * 32, 66 + Math.sin(a) * 32], [64 + Math.cos(a + 0.08) * r1, 66 + Math.sin(a + 0.08) * r1]], 5, css(h, s, L - 16)); if (i % 4 === 0) glowAt(g, 64 + Math.cos(a + 0.08) * r1, 66 + Math.sin(a + 0.08) * r1, 3.5, gc, 0.8); }
      solid(g, ellP(64, 66, 36, 36), h, s, L); eye(g, 66, 62, 17, blink, gc);
      line(g, [[56, 88], [64, 91], [72, 88]], 3, '#0a0c14'); line(g, [[44, 32], [36, 12]], 3, css(h, s, L - 20)); glowAt(g, 35, 10, 7, gc); break;
    }
    case 'jelly': {  // ソラクラゲ: 光る傘、光る触手と模様
      for (let i = 0; i < 7; i++) { const x = 34 + i * 10, pts: number[][] = []; for (let y = 66; y <= 124; y += 8) pts.push([x + Math.sin(y / 9 + i) * 4, y]); line(g, pts, 3, css(glowH, 100, 70, 0.55)); glowAt(g, pts[pts.length - 1][0], pts[pts.length - 1][1], 4, gc, 0.7); }
      const bell = P(); bell.moveTo(16, 66); bell.bezierCurveTo(16, 14, 112, 14, 112, 66); bell.bezierCurveTo(96, 74, 32, 74, 16, 66); bell.closePath();
      solid(g, bell, h, s, L + 8, { rim: css(glowH, 100, 75, 0.8) });
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 5; line(g, [[64, 60], [64 + Math.cos(a) * 40, 64 + Math.sin(a) * 36]], 1.4, css(glowH, 100, 80, 0.55)); }
      glowAt(g, 64, 48, 14, gc, 0.6); if (!blink) { g.fillStyle = '#05070c'; g.beginPath(); g.ellipse(52, 52, 3.5, 4.5, 0, 0, 7); g.ellipse(76, 52, 3.5, 4.5, 0, 0, 7); g.fill(); } break;
    }
    case 'cube': {   // キューブボット: 立方体・顔の画面・アンテナ
      solid(g, polyP([[30, 40], [88, 40], [102, 28], [44, 28]]), h, s, L + 14, { metal: true, lw: 2.4 }); solid(g, polyP([[88, 40], [102, 28], [102, 86], [88, 100]]), h, s, L - 18, { metal: true, lw: 2.4 }); solid(g, polyP([[30, 40], [88, 40], [88, 100], [30, 100]]), h, s, L, { metal: true });
      visor(g, polyP([[38, 50], [80, 50], [80, 88], [38, 88]]), gc, false);
      g.fillStyle = gc; if (blink) { g.fillRect(44, 68, 12, 3); g.fillRect(62, 68, 12, 3); } else { g.fillRect(45, 60, 8, 12); g.fillRect(65, 60, 8, 12); g.fillRect(50, 78, 18, 3); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25; for (let y = 50; y < 88; y += 3) { g.fillStyle = '#fff'; g.fillRect(38, y, 42, 1); } g.restore();
      line(g, [[66, 28], [72, 8]], 2.6, '#3a4250'); glowAt(g, 72, 7, 6, gc); rivets(g, [[33, 44], [85, 44], [33, 96], [85, 96]]); break;
    }
    case 'tv': {     // モニターボット: ブラウン管の顔・つまみ・アンテナ
      line(g, [[50, 26], [38, 6]], 2.6, '#3a3a44'); line(g, [[78, 26], [90, 6]], 2.6, '#3a3a44'); glowAt(g, 38, 6, 5, gc); glowAt(g, 90, 6, 5, gc2);
      solid(g, polyP([[14, 26], [114, 26], [114, 96], [14, 96]]), h, s, L, { metal: true });
      const scr = P(); scr.roundRect(22, 34, 66, 54, 10); visor(g, scr, gc, blink);
      if (!blink) { g.fillStyle = css(glowH, 100, 85); g.fillRect(34, 50, 10, 10); g.fillRect(64, 50, 10, 10); g.fillRect(40, 70, 28, 4); g.fillRect(36, 66, 4, 4); g.fillRect(68, 66, 4, 4); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.18; for (let y = 34; y < 88; y += 3) { g.fillStyle = '#fff'; g.fillRect(22, y, 66, 1); } g.restore();
      for (let i = 0; i < 3; i++) { solid(g, ellP(102, 44 + i * 18, 6, 6), 0, 0, 30, { metal: true, lw: 2 }); if (i === 0) glowAt(g, 102, 44, 5, gc2); }
      solid(g, polyP([[40, 96], [88, 96], [80, 112], [48, 112]]), h, s, L - 18, { metal: true, lw: 2.4 }); break;
    }
    case 'heli': {   // プロペラボット: 頭の回転翼・丸い体・光るバイザー
      g.fillStyle = 'rgba(210,235,255,.25)'; g.beginPath(); g.ellipse(64, 16, 46, 6, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(220,240,255,.6)'; g.lineWidth = 1.6; g.stroke(); line(g, [[64, 16], [64, 30]], 4, '#3a4250'); solid(g, ellP(64, 16, 6, 4), 0, 0, 40, { metal: true, lw: 2 });
      solid(g, ellP(64, 68, 34, 36), h, s, L, { metal: true }); const v = P(); v.roundRect(40, 56, 50, 24, 12); visor(g, v, gc, blink);
      if (!blink) { glowAt(g, 54, 68, 8, gc); glowAt(g, 76, 68, 8, gc); }
      for (const sg of [-1, 1]) { line(g, [[64 + sg * 32, 76], [64 + sg * 44, 92]], 5, css(h, s * 0.5, L - 20)); solid(g, ellP(64 + sg * 45, 94, 5, 5), h, s, L - 10, { metal: true, lw: 2 }); }
      glowAt(g, 64, 104, 6, gc2, 0.8); break;
    }
    case 'mech': {   // ミニメカ: 人型・肩の装甲・背中のブースター
      glowAt(g, 30, 66, 14, gc, 0.9);
      solid(g, polyP([[48, 14], [82, 14], [86, 40], [44, 40]]), h, s, L, { metal: true }); visor(g, polyP([[52, 22], [78, 22], [80, 32], [50, 32]]), gc, blink); if (!blink) glowAt(g, 65, 27, 9, gc, 0.8);
      solid(g, polyP([[36, 44], [92, 44], [86, 78], [42, 78]]), h, s, L, { metal: true }); solid(g, polyP([[54, 50], [74, 50], [70, 66], [58, 66]]), h, s, L + 14, { metal: true, lw: 2 }); glowAt(g, 64, 58, 6, gc2);
      for (const sg of [-1, 1]) { solid(g, polyP([[64 + sg * 28, 42], [64 + sg * 44, 46], [64 + sg * 42, 70], [64 + sg * 28, 66]]), h, s, L - 12, { metal: true, lw: 2.2 }); solid(g, polyP([[64 + sg * 8, 78], [64 + sg * 22, 78], [64 + sg * 24, 108], [64 + sg * 10, 108]]), h, s, L - 16, { metal: true, lw: 2.2 }); }
      rivets(g, [[42, 48], [86, 48]]); break;
    }
    case 'orbbot': { // まるボット: まんまるの体・アンテナ・ほっぺ
      line(g, [[64, 30], [72, 8]], 3, '#3a4250'); glowAt(g, 72, 7, 8, gc);
      solid(g, ellP(64, 68, 40, 40), h, s, L, { metal: true }); line(g, [[28, 72], [100, 72]], 1.5, 'rgba(0,0,0,.35)');
      const face = ellP(64, 66, 26, 19); g.fillStyle = '#eaf4ff'; g.fill(face); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke(face);
      if (blink) { line(g, [[48, 66], [58, 66]], 3, '#0a0c14'); line(g, [[70, 66], [80, 66]], 3, '#0a0c14'); } else { eye(g, 53, 64, 6, false, gc); eye(g, 75, 64, 6, false, gc); }
      g.fillStyle = 'rgba(255,110,150,.55)'; g.beginPath(); g.ellipse(42, 78, 6, 3.5, 0, 0, 7); g.ellipse(86, 78, 6, 3.5, 0, 0, 7); g.fill(); line(g, [[60, 76], [64, 79], [68, 76]], 2.2, '#0a0c14'); break;
    }
    case 'star': {   // ほしのこ: 光る星の体
      g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(64, 66, 0, 64, 66, 60); q.addColorStop(0, css(glowH, 100, 70, 0.45)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.restore();
      const pts: number[][] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 22 : 50; pts.push([64 + Math.cos(a) * r, 68 + Math.sin(a) * r]); }
      solid(g, polyP(pts), h, s, L + 12, { rim: css(glowH, 100, 80, 0.9) }); eye(g, 54, 70, 6.5, blink, gc); eye(g, 74, 70, 6.5, blink, gc); if (!blink) line(g, [[60, 82], [64, 85], [68, 82]], 2.2, '#0a0c14');
      g.fillStyle = 'rgba(255,120,160,.5)'; g.beginPath(); g.ellipse(46, 80, 4, 2.4, 0, 0, 7); g.ellipse(82, 80, 4, 2.4, 0, 0, 7); g.fill(); break;
    }
    case 'comet': {  // コメットテイル: 燃える核と長い光の尾
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const q = g.createLinearGradient(4, 0, 90, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, css(glowH + i * 25, 100, 65, 0.5)); g.fillStyle = q; g.beginPath(); g.moveTo(90, 50 + i * 4); g.quadraticCurveTo(40, 40 + i * 12, 2, 46 + i * 16); g.quadraticCurveTo(40, 70 + i * 4, 90, 78 - i * 4); g.closePath(); g.fill(); }
      g.restore();
      solid(g, ellP(92, 64, 24, 24), h, s, L + 10, { rim: css(glowH, 100, 80, 0.9) }); glowAt(g, 92, 64, 30, gc, 0.4);
      for (const [x, y, r] of [[84, 54, 4], [100, 74, 3], [96, 52, 2.5]]) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      eye(g, 88, 62, 6, blink, gc); eye(g, 102, 62, 6, blink, gc); break;
    }
    case 'koi': {    // 宇宙鯉: 光るうろこ・長いひれ
      for (const pts of [[[30, 64], [6, 36], [14, 64], [6, 92]], [[70, 40], [58, 14], [46, 42]], [[70, 88], [58, 114], [46, 86]]]) solid(g, polyP(pts), glowH, 90, 70, { gloss: false, lw: 2.2, rim: css(glowH, 100, 85, 0.8) });
      const b = P(); b.moveTo(118, 64); b.bezierCurveTo(110, 34, 60, 30, 28, 64); b.bezierCurveTo(60, 98, 110, 94, 118, 64); b.closePath();
      solid(g, b, 30, 20, 92); g.save(); g.clip(b);
      for (const [x, y, rx, ry] of [[72, 52, 16, 11], [48, 70, 12, 9], [96, 74, 9, 7]]) solid(g, ellP(x, y, rx, ry), h, s, L, { gloss: false, lw: 0 });
      for (let x = 40; x < 116; x += 9) for (let y = 40; y < 92; y += 9) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(x + ((y / 9) % 2) * 4, y, 4.5, 0.2, Math.PI - 0.2); g.stroke(); }
      g.restore(); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(b); eye(g, 102, 58, 5, blink, gc); line(g, [[116, 64], [124, 56]], 1.4, 'rgba(255,255,255,.6)'); break;
    }
    case 'owl': {    // スターフクロウ: 光る大きな目・星の翼
      for (const sg of [-1, 1]) solid(g, polyP([[64 + sg * 18, 50], [64 + sg * 54, 60], [64 + sg * 46, 92], [64 + sg * 22, 88]]), h, s, L - 14, { lw: 2.6 });
      solid(g, ellP(64, 70, 30, 34), h, s, L); solid(g, ellP(64, 82, 18, 18), h, s * 0.4, L + 25, { gloss: false, lw: 0 });
      solid(g, polyP([[40, 44], [36, 18], [54, 38]]), h, s, L, { lw: 2.2 }); solid(g, polyP([[88, 44], [92, 18], [74, 38]]), h, s, L, { lw: 2.2 });
      for (const sg of [-1, 1]) { solid(g, ellP(64 + sg * 13, 58, 13, 13), 45, 90, 80, { gloss: false, lw: 2.4 }); eye(g, 64 + sg * 13, 58, 9, blink, gc); }
      solid(g, polyP([[60, 70], [68, 70], [64, 78]]), 35, 95, 55, { gloss: false, lw: 1.6 });
      for (const [x, y] of [[22, 70], [106, 70], [30, 82], [98, 82]]) glowAt(g, x, y, 3.5, gc, 0.9);
      break;
    }
    case 'dragon': { // ちびドラゴン: 翼・角・光る腹
      solid(g, polyP([[58, 46], [42, 6], [30, 22], [18, 14], [20, 40], [36, 54]]), h, s, L - 16, { lw: 2.4 }); line(g, [[42, 8], [40, 48]], 1.5, 'rgba(0,0,0,.4)'); line(g, [[30, 22], [36, 50]], 1.5, 'rgba(0,0,0,.4)');
      line(g, [[36, 76], [16, 86], [4, 76]], 9, css(h, s, L - 10)); solid(g, polyP([[4, 76], [0, 66], [12, 72]]), glowH, 100, 60, { gloss: false, lw: 1.6 });
      solid(g, ellP(52, 74, 24, 20), h, s, L); solid(g, ellP(52, 80, 14, 11), 40, 80, 75, { gloss: false, lw: 0 });
      solid(g, ellP(88, 52, 22, 18), h, s, L); solid(g, polyP([[100, 58], [122, 58], [118, 70], [98, 70]]), h, s, L + 4, { lw: 2.4 });
      solid(g, polyP([[80, 38], [72, 16], [88, 34]]), 40, 30, 85, { lw: 2 }); solid(g, polyP([[94, 38], [96, 16], [102, 36]]), 40, 30, 85, { lw: 2 });
      eye(g, 92, 48, 6.5, blink, gc); glowAt(g, 118, 62, 3, gc2, 0.8);
      for (const x of [40, 62]) line(g, [[x, 90], [x, 100]], 6, css(h, s, L - 18));
      break;
    }
    // ---------------- 追加の10種 ----------------
    case 'airship': {   // ミニ飛行船: 気嚢・リブ・ゴンドラ・プロペラ
      const bag = P(); bag.ellipse(64, 46, 46, 24, 0, 0, 7); solid(g, bag, h, s, L + 4);
      g.save(); g.clip(bag); for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(64, 46, Math.abs(i) * 14 + 2, 24, 0, 0, 7); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.25)'; g.stroke(); } line(g, [[18, 46], [110, 46]], 1.5, 'rgba(255,255,255,.25)'); g.restore();
      solid(g, polyP([[18, 40], [4, 30], [4, 62], [18, 52]]), h, s, L - 12, { lw: 2.4 }); solid(g, polyP([[22, 46], [8, 46], [6, 56]]), h, s, L - 18, { gloss: false, lw: 2 });
      line(g, [[50, 68], [56, 80]], 1.6, '#3a3a44'); line(g, [[78, 68], [72, 80]], 1.6, '#3a3a44');
      solid(g, polyP([[48, 80], [82, 80], [78, 94], [52, 94]]), 30, 40, 40, { metal: true, lw: 2.4 }); for (let i = 0; i < 3; i++) glowAt(g, 56 + i * 9, 87, 4, blink ? 'rgba(80,80,80,.4)' : gc, blink ? 0.3 : 0.9);
      line(g, [[82, 87], [92, 87]], 2.4, '#3a3a44'); g.fillStyle = 'rgba(220,240,255,.35)'; g.beginPath(); g.ellipse(94, 87, 3, 10, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(220,240,255,.7)'; g.lineWidth = 1.2; g.stroke();
      glowAt(g, 108, 46, 4, '#ff5d5d'); break;
    }
    case 'gearbot': {   // ぜんまいロボ: 丸い胴・歯車・背中のぜんまい・ドームの頭
      const gear = (cx: number, cy: number, r: number, n: number) => { const p = P(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : r * 1.22; i ? p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : p.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } p.closePath(); solid(g, p, 42, 70, 50, { metal: true, lw: 2 }); g.fillStyle = '#2a2016'; g.beginPath(); g.arc(cx, cy, r * 0.35, 0, 7); g.fill(); };
      solid(g, polyP([[14, 60], [4, 48], [4, 72]]), 42, 70, 45, { metal: true, lw: 2 }); line(g, [[14, 60], [26, 60]], 4, '#5a4a30'); solid(g, ellP(6, 48, 5, 7), 42, 70, 55, { metal: true, lw: 1.6 }); solid(g, ellP(6, 72, 5, 7), 42, 70, 55, { metal: true, lw: 1.6 });
      solid(g, ellP(62, 72, 32, 28), h, s, L, { metal: true }); gear(50, 74, 9, 8); gear(74, 82, 7, 7);
      solid(g, ellP(66, 36, 20, 16), h, s, L + 8, { metal: true }); visor(g, ellP(72, 36, 11, 7), gc, blink); if (!blink) { glowAt(g, 68, 36, 5, gc); glowAt(g, 78, 36, 5, gc); }
      for (const x of [50, 74]) { line(g, [[x, 98], [x, 110]], 5, css(h, s * 0.4, L - 20)); solid(g, ellP(x, 112, 7, 3.5), h, s, L - 10, { metal: true, lw: 1.6 }); }
      rivets(g, [[36, 66], [88, 66], [62, 46]]); break;
    }
    case 'turtle': {   // 星甲ガメ: 結晶の生えた甲羅・ひれ
      for (const [x, y, r] of [[34, 92, 0.6], [92, 92, -0.6], [34, 50, -0.5], [92, 50, 0.5]] as const) solid(g, ellP(x, y, 14, 7, r), h, s, L - 6, { lw: 2.2 });
      solid(g, ellP(110, 70, 13, 11), h, s, L); eye(g, 114, 66, 4.5, blink, gc);
      solid(g, ellP(62, 72, 40, 30), h + 20, s, L - 12); g.save(); g.clip(ellP(62, 72, 40, 30));
      for (const [x, y] of [[48, 60], [72, 58], [60, 80], [40, 82], [84, 80]]) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 9); } g.closePath(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke(); }
      g.restore();
      for (const [x, y, hh] of [[54, 48, 18], [68, 44, 24], [80, 50, 14]]) { solid(g, polyP([[x - 5, y + 6], [x, y - hh], [x + 5, y + 6]]), glowH, 90, 70, { gloss: false, lw: 1.8, rim: css(glowH, 100, 85, 0.9) }); glowAt(g, x, y - hh * 0.4, 6, gc, 0.7); }
      break;
    }
    case 'manta': {   // 星海マンタ: 大きなひれ・光る模様・しっぽ
      line(g, [[20, 64], [2, 64]], 3, css(h, s, L - 20)); glowAt(g, 3, 64, 4, gc, 0.8);
      const b = P(); b.moveTo(112, 64); b.bezierCurveTo(98, 50, 74, 10, 50, 14); b.bezierCurveTo(56, 36, 40, 54, 20, 64); b.bezierCurveTo(40, 74, 56, 92, 50, 114); b.bezierCurveTo(74, 118, 98, 78, 112, 64); b.closePath();
      solid(g, b, h, s, L, { rim: css(glowH, 100, 75, 0.8) });
      for (let i = 0; i < 5; i++) { glowAt(g, 70 - i * 6, 34 + i * 5, 3.5, gc, 0.8); glowAt(g, 70 - i * 6, 94 - i * 5, 3.5, gc, 0.8); }
      line(g, [[104, 58], [116, 52]], 3, css(h, s, L - 10)); line(g, [[104, 70], [116, 76]], 3, css(h, s, L - 10)); eye(g, 96, 58, 4.5, blink, gc); eye(g, 96, 70, 4.5, blink, gc); break;
    }
    case 'beetle': {   // 鉱石コガネ: 甲羅の上に光る鉱石・脚・角
      for (let i = 0; i < 3; i++) for (const sg of [-1, 1]) line(g, [[52 + i * 14, 64 + sg * 20], [48 + i * 16, 64 + sg * 34], [42 + i * 16, 64 + sg * 40]], 4, '#2a2418');
      solid(g, ellP(100, 64, 14, 13), h, s, L - 20, { metal: true }); solid(g, polyP([[108, 56], [124, 44], [118, 60]]), 40, 30, 70, { metal: true, lw: 2 });
      solid(g, ellP(62, 64, 38, 28), h, s, L, { metal: true }); line(g, [[26, 64], [98, 64]], 2, 'rgba(0,0,0,.45)');
      for (const [x, y, r] of [[50, 50, 9], [66, 46, 11], [56, 78, 8], [76, 76, 7]]) { solid(g, polyP([[x - r, y], [x - r * 0.4, y - r], [x + r * 0.6, y - r * 0.8], [x + r, y + r * 0.2], [x, y + r * 0.7]]), glowH, 85, 60, { gloss: false, lw: 1.8, rim: css(glowH, 100, 80, 0.9) }); glowAt(g, x, y - r * 0.2, r * 0.8, gc, 0.6); }
      eye(g, 106, 60, 3.5, blink, gc); break;
    }
    case 'sprite': {   // 星雲の精: ガスの体・光の芯・尾
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { const q = g.createRadialGradient(56 - i * 10, 64 + Math.sin(i) * 6, 0, 56 - i * 10, 64, 30 - i * 4); q.addColorStop(0, css(h + i * 20, 100, 65, 0.45)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
      g.restore();
      for (let i = 0; i < 4; i++) line(g, [[50, 64], [30 - i * 4, 40 + i * 16], [8, 30 + i * 22]], 2, css(glowH, 100, 75, 0.45));
      solid(g, ellP(70, 62, 22, 24), h, s, L + 15, { rim: css(glowH, 100, 85, 0.9) }); glowAt(g, 70, 66, 16, gc, 0.6);
      eye(g, 62, 58, 6, blink, gc); eye(g, 80, 58, 6, blink, gc); if (!blink) line(g, [[66, 72], [71, 75], [76, 72]], 2.2, '#0a0c14');
      for (const [x, y] of [[96, 34], [100, 90], [44, 30]]) glowAt(g, x, y, 4, gc, 0.9); break;
    }
    case 'crab': {   // アステロイドガニ: 岩の甲羅・大きなはさみ
      for (let i = 0; i < 3; i++) for (const sg of [-1, 1]) line(g, [[50 + i * 12, 64 + sg * 20], [40 + i * 12, 64 + sg * 34], [34 + i * 12, 64 + sg * 42]], 4, css(h, s, L - 22));
      for (const sg of [-1, 1]) { line(g, [[76, 64 + sg * 22], [98, 64 + sg * 34]], 6, css(h, s, L - 14)); const c = P(); c.moveTo(96, 64 + sg * 30); c.quadraticCurveTo(122, 64 + sg * 24, 118, 64 + sg * 44); c.quadraticCurveTo(106, 64 + sg * 34, 100, 64 + sg * 44); c.quadraticCurveTo(92, 64 + sg * 40, 96, 64 + sg * 30); c.closePath(); solid(g, c, h, s, L + 4, { lw: 2.4 }); }
      const shell = polyP([[94, 64], [86, 42], [64, 34], [40, 40], [28, 58], [30, 76], [46, 90], [70, 92], [88, 84]]); solid(g, shell, h, s * 0.6, L - 6, { metal: true });
      for (const [x, y, r] of [[50, 54, 6], [66, 70, 8], [48, 76, 4], [76, 50, 4]]) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.stroke(); }
      line(g, [[90, 56], [100, 46]], 2.4, '#2a2020'); line(g, [[90, 72], [100, 82]], 2.4, '#2a2020'); eye(g, 101, 45, 4.5, blink, gc); eye(g, 101, 83, 4.5, blink, gc); break;
    }
    case 'whale': {   // ちびソラクジラ: 丸い体・おなかの縞・光の潮
      if (!blink) for (let i = 0; i < 3; i++) glowAt(g, 74 + (i - 1) * 8, 14 + Math.abs(i - 1) * 4, 5, gc, 0.8);
      line(g, [[74, 30], [74, 20]], 2, css(glowH, 100, 80, 0.7));
      solid(g, polyP([[24, 60], [4, 44], [8, 64], [4, 84]]), h, s, L - 6, { lw: 2.4 });
      const b = P(); b.moveTo(118, 66); b.bezierCurveTo(118, 32, 70, 28, 44, 46); b.bezierCurveTo(30, 56, 22, 62, 22, 64); b.bezierCurveTo(36, 80, 70, 100, 100, 92); b.bezierCurveTo(114, 86, 118, 78, 118, 66); b.closePath();
      solid(g, b, h, s, L);
      g.save(); g.clip(b); solid(g, ellP(84, 92, 34, 16), h, s * 0.3, L + 28, { gloss: false, lw: 0 }); for (let i = 0; i < 5; i++) line(g, [[62 + i * 9, 80], [60 + i * 9, 100]], 1.4, 'rgba(0,0,0,.2)'); g.restore(); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(b);
      solid(g, ellP(72, 82, 12, 6, 0.5), h, s, L - 10, { lw: 2 }); eye(g, 100, 60, 5.5, blink, gc); g.fillStyle = 'rgba(255,120,160,.45)'; g.beginPath(); g.ellipse(104, 72, 5, 3, 0, 0, 7); g.fill(); break;
    }
    case 'tank': {   // ホバー戦車: 浮く車体・砲塔・砲身・下の噴射
      glowAt(g, 50, 98, 14, gc, 0.7); glowAt(g, 82, 98, 14, gc, 0.7);
      solid(g, polyP([[16, 72], [26, 92], [104, 92], [116, 72]]), h, s, L - 8, { metal: true }); for (let i = 0; i < 6; i++) solid(g, ellP(32 + i * 14, 88, 5, 4), 0, 0, 28, { metal: true, lw: 1.4 });
      solid(g, polyP([[22, 56], [108, 56], [116, 72], [16, 72]]), h, s, L, { metal: true });
      solid(g, polyP([[84, 42], [124, 40], [124, 50], [84, 52]]), h, s * 0.4, L - 12, { metal: true, lw: 2.2 }); glowAt(g, 123, 45, 4, gc2, 0.8);
      solid(g, ellP(62, 46, 26, 16), h, s, L + 6, { metal: true }); visor(g, polyP([[62, 40], [80, 40], [80, 48], [62, 48]]), gc, blink); if (!blink) glowAt(g, 72, 44, 6, gc);
      rivets(g, [[26, 64], [104, 64], [44, 62], [86, 62]]); line(g, [[40, 34], [36, 20]], 2, '#3a4250'); glowAt(g, 36, 19, 4, '#ff5d5d'); break;
    }
    case 'moth': {   // 光虫ガ: 模様のある大きな羽・触角・光る鱗粉
      for (const sg of [-1, 1]) {
        const w1 = P(); w1.moveTo(64, 64); w1.bezierCurveTo(64 + sg * 10, 64 - 50, 64 + sg * 60, 64 - 56, 64 + sg * 56, 64 - 18); w1.bezierCurveTo(64 + sg * 52, 64 - 4, 64 + sg * 20, 64, 64, 64); solid(g, w1, h, s, L + 6, { lw: 2.4 });
        const w2 = P(); w2.moveTo(64, 66); w2.bezierCurveTo(64 + sg * 40, 74, 64 + sg * 48, 104, 64 + sg * 22, 110); w2.bezierCurveTo(64 + sg * 8, 104, 64 + sg * 4, 80, 64, 66); solid(g, w2, h, s, L - 6, { lw: 2.4 });
        solid(g, ellP(64 + sg * 34, 34, 10, 10), glowH, 90, 60, { gloss: false, lw: 1.6 }); glowAt(g, 64 + sg * 34, 34, 8, gc, 0.8); g.fillStyle = '#05070c'; g.beginPath(); g.arc(64 + sg * 34, 34, 3.5, 0, 7); g.fill();
        line(g, [[64 + sg * 3, 46], [64 + sg * 14, 24], [64 + sg * 22, 20]], 2, '#3a3020'); glowAt(g, 64 + sg * 22, 20, 4, gc, 0.9);
      }
      solid(g, ellP(64, 70, 9, 24), 40, 40, 70); eye(g, 59, 52, 4, blink, '#101820'); eye(g, 69, 52, 4, blink, '#101820'); break;
    }
    // ---------------- 追加の30種（id 150〜299） ----------------
    case 'core': {   // コアシェル: 光るコアを浮いた装甲片が包む
      glowAt(g, 64, 64, 30, gc, 0.8);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, c = Math.cos(a), sn = Math.sin(a), r0 = 18, r1 = 40;
        solid(g, polyP([[64 + c * r0 - sn * 10, 64 + sn * r0 + c * 10], [64 + c * r1 - sn * 14, 64 + sn * r1 + c * 14], [64 + c * (r1 + 4), 64 + sn * (r1 + 4)], [64 + c * r1 + sn * 14, 64 + sn * r1 - c * 14], [64 + c * r0 + sn * 10, 64 + sn * r0 - c * 10]]), h, s, L + 4, { metal: true, lw: 2.2 }); }
      solid(g, ellP(64, 64, 15, 15), glowH, 90, 55, { gloss: false, rim: css(glowH, 100, 85, 0.9) });
      if (!blink) { glowAt(g, 64, 64, 14, gc); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 4, 0, 7); g.fill(); } else line(g, [[56, 64], [72, 64]], 3, '#0a0c14');
      break;
    }
    case 'cleaner': {   // お掃除ディスク: 円盤・バンパー・ブラシ・顔の表示
      for (const [x, y] of [[30, 98], [98, 98]]) { g.save(); g.translate(x, y); for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); line(g, [[0, 0], [12, 0]], 2, css(h + 30, 60, 70)); } g.restore(); }
      solid(g, ellP(64, 70, 48, 28), h, s * 0.3, 30, { metal: true }); solid(g, ellP(64, 64, 46, 26), h, s, L, { metal: true });
      solid(g, ellP(64, 58, 26, 13), 0, 0, 18, { gloss: false, lw: 2 }); visor(g, ellP(64, 58, 22, 10), gc, blink);
      if (!blink) { glowAt(g, 56, 57, 5, gc); glowAt(g, 72, 57, 5, gc); line(g, [[58, 63], [64, 65], [70, 63]], 1.8, gc); }
      line(g, [[18, 70], [110, 70]], 2, 'rgba(0,0,0,.35)'); glowAt(g, 108, 66, 3.5, '#5dff8a'); rivets(g, [[26, 62], [102, 62]]); break;
    }
    case 'peeper': {   // ギョロメ魚: 体の半分が目
      solid(g, polyP([[30, 64], [6, 44], [14, 64], [6, 84]]), h, s, L - 8, { lw: 2.4 });
      solid(g, polyP([[60, 40], [72, 22], [84, 42]]), h, s, L - 4, { lw: 2.2 }); solid(g, polyP([[60, 88], [70, 104], [80, 86]]), h, s, L - 4, { lw: 2.2 });
      const b = P(); b.ellipse(70, 64, 42, 30, 0, 0, 7); solid(g, b, h, s, L + 4);
      g.save(); g.clip(b); for (let i = 0; i < 4; i++) line(g, [[44 + i * 8, 40], [40 + i * 8, 88]], 1.4, 'rgba(0,0,0,.18)'); g.restore();
      eye(g, 88, 60, 19, blink, gc); line(g, [[108, 76], [114, 74]], 2.4, '#3a1010'); break;
    }
    case 'axolotl': {   // ソラウーパー: えらのふさ・にこにこ顔
      solid(g, polyP([[36, 70], [6, 58], [10, 72], [4, 86]]), h, s, L - 6, { lw: 2.2 });
      solid(g, ellP(54, 76, 30, 18), h, s, L); for (const x of [40, 64]) { line(g, [[x, 90], [x - 4, 104]], 6, css(h, s, L - 8)); }
      for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) {   // えらのふさ（頭の両脇に3本ずつ、羽のような枝）
        const x0 = 72 + i * 4, y0 = 56 + sg * 12, a = sg * (1.2 + i * 0.35), x1 = x0 - Math.cos(a) * 6 - 14 + i * 6, y1 = y0 + sg * (16 + (2 - i) * 4) - 4;
        line(g, [[x0, y0], [x1, y1]], 5, css(h + 15, s + 20, L - 6)); for (let j = 1; j <= 3; j++) { const fx = x0 + (x1 - x0) * j / 3.4, fy = y0 + (y1 - y0) * j / 3.4; line(g, [[fx, fy], [fx - 5, fy + sg * 4]], 2.6, css(h + 15, s + 25, L + 8)); }
        glowAt(g, x1, y1, 3, gc, 0.6);
      }
      solid(g, ellP(88, 56, 28, 24), h, s, L + 6);
      eye(g, 80, 52, 5, blink, '#101018'); eye(g, 100, 52, 5, blink, '#101018'); line(g, [[84, 66], [90, 70], [96, 66]], 2.2, '#3a1020');
      g.fillStyle = 'rgba(255,110,150,.5)'; for (const x of [74, 106]) { g.beginPath(); g.ellipse(x, 62, 5, 3, 0, 0, 7); g.fill(); } break;
    }
    case 'fox': {   // 星狐: 星雲の尾
      g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const q = g.createRadialGradient(28 - i * 3, 56 - i * 6, 0, 28 - i * 3, 56 - i * 6, 22); q.addColorStop(0, css(glowH + i * 15, 100, 65, 0.5)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } g.restore();
      const tail = P(); tail.moveTo(50, 76); tail.bezierCurveTo(30, 80, 8, 60, 18, 30); tail.bezierCurveTo(30, 44, 40, 58, 56, 64); tail.closePath(); solid(g, tail, h, s, L + 4, { rim: css(glowH, 100, 80, 0.9) });
      solid(g, ellP(62, 78, 24, 16), h, s, L); for (const x of [50, 72]) line(g, [[x, 90], [x, 104]], 6, css(h, s, L - 14));
      solid(g, polyP([[78, 44], [82, 18], [92, 40]]), h, s, L + 2, { lw: 2.2 }); solid(g, polyP([[96, 40], [108, 18], [108, 46]]), h, s, L + 2, { lw: 2.2 });
      const head = P(); head.moveTo(72, 52); head.quadraticCurveTo(92, 34, 110, 50); head.lineTo(122, 64); head.quadraticCurveTo(100, 76, 78, 70); head.closePath(); solid(g, head, h, s, L + 6);
      solid(g, polyP([[98, 66], [122, 64], [104, 74]]), h, s * 0.2, 92, { gloss: false, lw: 1.6 }); g.fillStyle = '#0a0c14'; g.beginPath(); g.arc(121, 63, 2.4, 0, 7); g.fill();
      eye(g, 96, 54, 4.5, blink, gc); for (const [x, y] of [[14, 24], [26, 14], [6, 44]]) glowAt(g, x, y, 3.5, gc, 0.9); break;
    }
    case 'cat': {   // ヘルメットねこ: ガラスのヘルメット・耳・しっぽ
      line(g, [[34, 96], [18, 92], [12, 74]], 6, css(h, s, L - 10));
      solid(g, ellP(52, 92, 24, 16), 210, 20, 80, { metal: true }); glowAt(g, 52, 92, 4, gc, 0.8);
      for (const x of [44, 84]) solid(g, polyP([[x - 10, 46], [x - 6, 26], [x + 6, 42]]), h, s, L, { lw: 2.2 });
      solid(g, ellP(64, 56, 30, 24), h, s, L + 4);
      eye(g, 54, 54, 6, blink, gc); eye(g, 76, 54, 6, blink, gc); solid(g, polyP([[62, 64], [66, 64], [64, 67]]), 350, 70, 70, { gloss: false, lw: 1.2 });
      line(g, [[60, 70], [64, 72], [68, 70]], 1.8, '#1a1010'); for (const sg of [-1, 1]) { line(g, [[64 + sg * 12, 66], [64 + sg * 30, 62]], 1, 'rgba(255,255,255,.7)'); line(g, [[64 + sg * 12, 68], [64 + sg * 30, 70]], 1, 'rgba(255,255,255,.7)'); }
      const hel = ellP(64, 54, 42, 36); g.fillStyle = 'rgba(160,220,255,.12)'; g.fill(hel); g.lineWidth = 3; g.strokeStyle = 'rgba(200,235,255,.75)'; g.stroke(hel);
      g.save(); g.clip(hel); const gl = g.createLinearGradient(30, 20, 60, 50); gl.addColorStop(0, 'rgba(255,255,255,.6)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.ellipse(46, 34, 14, 8, -0.6, 0, 7); g.fill(); g.restore(); break;
    }
    case 'robodog': {   // ロボわん: アンテナの耳・しっぽ・足
      line(g, [[28, 58], [14, 44], [10, 32]], 4, css(h, s * 0.4, L - 10)); glowAt(g, 10, 30, 4, gc, 0.9);
      for (const x of [36, 54, 72, 88]) { line(g, [[x, 78], [x, 102]], 6, css(h, s * 0.4, L - 22)); solid(g, ellP(x, 104, 6, 3.5), h, s, L - 10, { metal: true, lw: 1.4 }); }
      solid(g, polyP([[26, 56], [96, 52], [100, 82], [30, 84]]), h, s, L, { metal: true }); rivets(g, [[36, 62], [86, 60], [40, 78], [88, 76]]);
      solid(g, polyP([[88, 32], [116, 34], [124, 56], [112, 66], [88, 62]]), h, s, L + 6, { metal: true });
      line(g, [[94, 34], [86, 14]], 3, '#3a4250'); line(g, [[108, 34], [114, 14]], 3, '#3a4250'); glowAt(g, 86, 13, 4, gc2); glowAt(g, 114, 13, 4, gc2);
      visor(g, polyP([[96, 40], [118, 42], [120, 50], [98, 50]]), gc, blink); if (!blink) glowAt(g, 112, 46, 5, gc); g.fillStyle = '#0a0c14'; g.beginPath(); g.arc(122, 56, 3, 0, 7); g.fill(); break;
    }
    case 'balloon': {   // 熱気球ポッド: 縞の球皮・バーナー・かご
      const bal = P(); bal.moveTo(64, 10); bal.bezierCurveTo(104, 10, 108, 52, 78, 74); bal.lineTo(50, 74); bal.bezierCurveTo(20, 52, 24, 10, 64, 10); bal.closePath(); solid(g, bal, h, s, L + 4);
      g.save(); g.clip(bal); for (let i = -2; i <= 2; i += 2) { g.beginPath(); g.ellipse(64, 40, Math.abs(i) * 9 + 8, 40, 0, 0, 7); g.fillStyle = css(h + 180, s, L + 10, 0.55); if (i === 0) g.fill(); else { g.lineWidth = 6; g.strokeStyle = css(h + 180, s, L + 10, 0.55); g.stroke(); } } g.restore(); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(bal);
      line(g, [[52, 74], [54, 92]], 1.6, '#3a3020'); line(g, [[76, 74], [74, 92]], 1.6, '#3a3020');
      if (!blink) { glowAt(g, 64, 80, 10, 'rgba(255,170,60,.9)'); } solid(g, polyP([[50, 92], [78, 92], [74, 112], [54, 112]]), 30, 50, 40, { lw: 2.2 });
      for (let i = 0; i < 3; i++) line(g, [[52 + i * 2, 98 + i * 5], [76 - i * 2, 98 + i * 5]], 1.2, 'rgba(0,0,0,.3)'); break;
    }
    case 'zeppelin': {   // 鋼鉄ツェッペリン: 装甲板・尾翼・砲塔・ゴンドラ
      for (const sg of [-1, 1]) solid(g, polyP([[26, 64 + sg * 4], [6, 64 + sg * 26], [20, 64 + sg * 24], [36, 64 + sg * 8]]), h, s, L - 14, { metal: true, lw: 2.2 });
      const hull = P(); hull.ellipse(66, 60, 54, 22, 0, 0, 7); solid(g, hull, h, s * 0.5, L, { metal: true });
      g.save(); g.clip(hull); for (let i = 0; i < 7; i++) line(g, [[22 + i * 14, 36], [22 + i * 14, 84]], 1.4, 'rgba(0,0,0,.3)'); line(g, [[12, 60], [120, 60]], 1.4, 'rgba(255,255,255,.2)'); g.restore();
      rivets(g, [[36, 50], [64, 46], [92, 50], [50, 70], [80, 70]]);
      solid(g, polyP([[50, 80], [86, 80], [82, 92], [54, 92]]), h, s * 0.4, L - 16, { metal: true, lw: 2.2 }); for (let i = 0; i < 3; i++) glowAt(g, 58 + i * 10, 86, 3.5, blink ? 'rgba(80,80,80,.3)' : gc, 0.9);
      solid(g, ellP(76, 38, 9, 6), h, s * 0.4, L - 8, { metal: true, lw: 2 }); line(g, [[80, 36], [98, 30]], 3, '#2a3038'); glowAt(g, 118, 60, 4, '#ff5d5d'); break;
    }
    case 'sailship': {   // 星帆船: 光の帆・船体・マスト
      line(g, [[56, 86], [56, 14]], 3, '#4a3a28'); line(g, [[80, 86], [80, 30]], 2.6, '#4a3a28');
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [x, y0, y1, w] of [[56, 18, 70, 30], [80, 32, 72, 22]] as const) { const q = g.createLinearGradient(x, y0, x + w, y1); q.addColorStop(0, css(glowH, 100, 75, 0.85)); q.addColorStop(1, css(glowH + 40, 100, 55, 0.25)); g.fillStyle = q; g.beginPath(); g.moveTo(x + 2, y0); g.quadraticCurveTo(x + w * 1.3, (y0 + y1) / 2, x + 2, y1); g.closePath(); g.fill(); }
      g.restore(); line(g, [[58, 18], [58 + 30 * 0.65, 44], [58, 70]], 1.2, 'rgba(255,255,255,.6)');
      const hull = P(); hull.moveTo(14, 80); hull.lineTo(118, 78); hull.quadraticCurveTo(110, 100, 92, 104); hull.lineTo(34, 104); hull.quadraticCurveTo(18, 96, 14, 80); hull.closePath(); solid(g, hull, h, s, L - 4);
      line(g, [[20, 88], [112, 86]], 2, 'rgba(255,220,150,.5)'); for (let i = 0; i < 4; i++) glowAt(g, 38 + i * 16, 94, 3.5, blink ? 'rgba(60,60,60,.3)' : gc, 0.9);
      solid(g, polyP([[110, 80], [126, 70], [116, 84]]), h, s, L + 6, { lw: 2 }); glowAt(g, 56, 12, 4, gc2); break;
    }
    case 'rocket': {   // ちびロケット: まるい窓・ひれ・炎
      if (!blink) { glowAt(g, 18, 64, 16, 'rgba(255,150,50,.9)'); glowAt(g, 8, 64, 9, gc, 0.6); }
      for (const sg of [-1, 1]) solid(g, polyP([[40, 64 + sg * 14], [22, 64 + sg * 34], [24, 64 + sg * 16]]), h, s, L - 6, { lw: 2.4 });
      const b = P(); b.moveTo(26, 52); b.lineTo(86, 46); b.quadraticCurveTo(120, 52, 124, 64); b.quadraticCurveTo(120, 76, 86, 82); b.lineTo(26, 76); b.closePath(); solid(g, b, 0, 0, 86, { metal: true });
      g.save(); g.clip(b); g.fillStyle = css(h, s, L); g.fillRect(96, 30, 40, 70); g.fillRect(20, 30, 12, 70); g.restore(); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(b);
      solid(g, polyP([[52, 64], [40, 64], [30, 64]]), h, s, L, { lw: 2 }); solid(g, ellP(72, 64, 11, 11), 210, 20, 70, { metal: true, lw: 2.4 }); visor(g, ellP(72, 64, 7.5, 7.5), gc, blink); if (!blink) glowAt(g, 72, 64, 6, gc);
      rivets(g, [[50, 54], [50, 74], [92, 52], [92, 76]]); break;
    }
    case 'satellite': {   // スプートニク: 丸い本体と4本のアンテナ
      for (const [ax, ay] of [[-1, -0.6], [-1, -0.2], [-1, 0.2], [-1, 0.6]]) line(g, [[56, 64 + ay * 20], [56 + ax * 50, 64 + ay * 70]], 2.2, '#c8ccd4');
      solid(g, ellP(64, 64, 26, 26), h, s * 0.4, L + 10, { metal: true }); line(g, [[40, 64], [88, 64]], 2, 'rgba(0,0,0,.35)');
      g.beginPath(); g.ellipse(64, 64, 26, 10, 0, 0, 7); g.lineWidth = 1.4; g.strokeStyle = 'rgba(0,0,0,.25)'; g.stroke();
      eye(g, 76, 58, 5, blink, gc); if (!blink) for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(92, 52, 8 + i * 8, -0.7, 0.3); g.lineWidth = 2; g.strokeStyle = css(glowH, 100, 70, 0.8 - i * 0.22); g.stroke(); }
      rivets(g, [[50, 52], [52, 78], [64, 40]]); break;
    }
    case 'amoeba': {   // ぷよアメーバ: 透き通った体・核・小胞
      const b = P(); b.moveTo(64, 22); b.bezierCurveTo(98, 16, 118, 44, 108, 70); b.bezierCurveTo(114, 98, 80, 112, 60, 104); b.bezierCurveTo(30, 112, 12, 86, 22, 62); b.bezierCurveTo(14, 36, 38, 24, 64, 22); b.closePath();
      g.save(); g.globalAlpha = 0.75; solid(g, b, h, s, L + 12, { rim: css(glowH, 100, 85, 0.9) }); g.restore(); g.lineWidth = 2.4; g.strokeStyle = OUT; g.stroke(b);
      solid(g, ellP(70, 58, 16, 14), h + 40, s, L - 10, { lw: 2 }); glowAt(g, 70, 58, 10, gc, 0.7);
      for (const [x, y, r] of [[40, 80, 6], [86, 88, 5], [46, 44, 4], [92, 40, 3.5]]) { g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.stroke(); }
      eye(g, 62, 56, 4, blink, '#101018'); eye(g, 78, 56, 4, blink, '#101018'); break;
    }
    case 'tardigrade': {   // ソラクマムシ: むちむちの体・たくさんの足・丸い口
      for (let i = 0; i < 4; i++) for (const sg of [-1, 1]) { line(g, [[34 + i * 18, 64 + sg * 16], [32 + i * 18, 64 + sg * 30]], 9, css(h, s, L - 8)); g.fillStyle = '#2a2018'; for (let j = -1; j <= 1; j++) { g.beginPath(); g.arc(32 + i * 18 + j * 3, 64 + sg * 35, 1.6, 0, 7); g.fill(); } }
      const b = P(); b.moveTo(18, 64); for (let i = 0; i <= 4; i++) b.quadraticCurveTo(20 + i * 20, 34, 30 + i * 20, 38); b.quadraticCurveTo(122, 46, 120, 64); b.quadraticCurveTo(122, 82, 110, 90); for (let i = 4; i >= 0; i--) b.quadraticCurveTo(20 + i * 20, 94, 18 + i * 20, 88); b.closePath(); solid(g, b, h, s, L + 4);
      g.save(); g.clip(b); for (let i = 0; i < 5; i++) line(g, [[28 + i * 20, 38], [28 + i * 20, 90]], 1.5, 'rgba(0,0,0,.18)'); g.restore();
      solid(g, ellP(116, 64, 6, 7), h, s, L - 20, { gloss: false, lw: 1.8 }); eye(g, 104, 54, 3.5, blink, '#101018'); eye(g, 104, 74, 3.5, blink, '#101018'); break;
    }
    case 'spore': {   // 胞子ふわり: ふわふわの毛・光る芯
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; line(g, [[64 + Math.cos(a) * 22, 64 + Math.sin(a) * 22], [64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44]], 1.4, css(h, s * 0.5, 85, 0.8)); glowAt(g, 64 + Math.cos(a) * 45, 64 + Math.sin(a) * 45, 3, gc, 0.7); }
      solid(g, ellP(64, 64, 24, 24), h, s, L + 8, { rim: css(glowH, 100, 80, 0.9) }); glowAt(g, 64, 66, 14, gc, 0.5);
      eye(g, 56, 62, 4.5, blink, '#101018'); eye(g, 72, 62, 4.5, blink, '#101018'); line(g, [[60, 72], [64, 74], [68, 72]], 1.8, '#1a1010'); break;
    }
    case 'eel': {   // イナズマウナギ: 長い体・光る斑点・電気
      const pts: number[][] = []; for (let i = 0; i <= 12; i++) { const x = 8 + i * 9, y = 64 + Math.sin(i * 0.7) * 16; pts.push([x, y]); }
      line(g, pts, 24, OUT); line(g, pts, 19, css(h, s, L)); line(g, pts.map(([x, y]) => [x, y - 4]), 6, css(h, s, L + 18, 0.6));
      for (let i = 1; i < 11; i += 2) glowAt(g, pts[i][0], pts[i][1] + 3, 4, gc, 0.9);
      solid(g, ellP(114, pts[12][1], 12, 11), h, s, L + 4); eye(g, 118, pts[12][1] - 3, 4, blink, gc);
      if (!blink) for (const [x, y] of [[40, 34], [74, 92], [96, 36]]) line(g, [[x, y], [x + 6, y + 6], [x + 1, y + 9], [x + 8, y + 16]], 2, css(glowH, 100, 75, 0.9)); break;
    }
    case 'nautilus': {   // 星オウムガイ: うずまきの殻・触手
      for (let i = 0; i < 6; i++) line(g, [[96, 58 + i * 3], [112 + (i % 2) * 6, 52 + i * 7], [122, 56 + i * 8]], 3, css(h + 20, s, L - 6));
      solid(g, ellP(64, 64, 42, 40), h, s * 0.6, L + 12);
      g.save(); g.clip(ellP(64, 64, 42, 40)); for (let i = 0; i < 8; i++) { const a = i * 0.8; line(g, [[64, 64], [64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50]], 5, css(h, s, L - 8, 0.5)); } g.restore();
      g.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = 3 + t * 2.6, x = 60 + Math.cos(t) * r, y = 64 + Math.sin(t) * r; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = 2.4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke();
      glowAt(g, 60, 64, 9, gc, 0.8); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(ellP(64, 64, 42, 40));
      solid(g, ellP(100, 62, 10, 14), h + 20, s, L, { lw: 2 }); eye(g, 102, 56, 4, blink, gc); break;
    }
    case 'bat': {   // 星影コウモリ: 大きな耳と膜の翼
      for (const sg of [-1, 1]) { const w = P(); w.moveTo(64, 60); w.quadraticCurveTo(64 + sg * 30, 30, 64 + sg * 60, 40); w.lineTo(64 + sg * 52, 58); w.lineTo(64 + sg * 44, 54); w.lineTo(64 + sg * 38, 72); w.lineTo(64 + sg * 28, 66); w.lineTo(64 + sg * 18, 80); w.closePath(); solid(g, w, h, s, L - 10, { lw: 2.4, rim: css(glowH, 100, 70, 0.7) });
        line(g, [[64, 60], [64 + sg * 52, 42]], 1.4, 'rgba(0,0,0,.35)'); }
      for (const sg of [-1, 1]) solid(g, polyP([[64 + sg * 4, 50], [64 + sg * 20, 22], [64 + sg * 18, 52]]), h, s, L, { lw: 2.2 });
      solid(g, ellP(64, 64, 18, 20), h, s, L + 4); eye(g, 57, 60, 5, blink, gc); eye(g, 71, 60, 5, blink, gc);
      solid(g, polyP([[60, 72], [62, 77], [64, 72]]), 0, 0, 95, { gloss: false, lw: 1 }); solid(g, polyP([[64, 72], [66, 77], [68, 72]]), 0, 0, 95, { gloss: false, lw: 1 }); break;
    }
    case 'snail': {   // 隕石カタツムリ: 岩の殻・光る跡・触角
      g.save(); g.globalCompositeOperation = 'lighter'; const tr = g.createLinearGradient(0, 0, 40, 0); tr.addColorStop(0, 'rgba(0,0,0,0)'); tr.addColorStop(1, css(glowH, 100, 60, 0.5)); g.fillStyle = tr; g.fillRect(0, 92, 44, 8); g.restore();
      const foot = P(); foot.moveTo(20, 100); foot.lineTo(104, 98); foot.quadraticCurveTo(118, 96, 116, 80); foot.quadraticCurveTo(112, 66, 100, 70); foot.lineTo(96, 88); foot.lineTo(24, 92); foot.closePath(); solid(g, foot, h, s, L + 6);
      line(g, [[104, 72], [108, 48]], 3, css(h, s, L)); line(g, [[112, 74], [122, 52]], 3, css(h, s, L)); eye(g, 108, 46, 4, blink, gc); eye(g, 122, 50, 4, blink, gc);
      const shell = polyP([[30, 90], [24, 64], [36, 38], [60, 30], [82, 40], [90, 64], [82, 90]]); solid(g, shell, h + 20, s * 0.4, L - 14, { metal: true });
      g.beginPath(); for (let t = 0; t < 12; t += 0.1) { const r = 2 + t * 2.4, x = 58 + Math.cos(t) * r, y = 62 + Math.sin(t) * r; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = 2.4; g.strokeStyle = css(glowH, 100, 65, 0.8); g.stroke(); glowAt(g, 58, 62, 6, gc, 0.8); break;
    }
    case 'golem': {   // ちびゴーレム: 岩の塊・光る割れ目と目
      for (const [x, y, w, hh] of [[30, 64, 14, 18], [98, 64, 14, 18], [48, 104, 12, 10], [80, 104, 12, 10]]) solid(g, polyP([[x - w, y - hh * 0.6], [x - w * 0.3, y - hh], [x + w, y - hh * 0.4], [x + w * 0.8, y + hh * 0.7], [x - w * 0.5, y + hh]]), h, s * 0.4, L - 14, { metal: true, lw: 2.4 });
      const body = polyP([[42, 36], [70, 26], [92, 40], [96, 74], [82, 96], [50, 98], [34, 76]]); solid(g, body, h, s * 0.4, L - 4, { metal: true });
      line(g, [[50, 46], [60, 60], [54, 78], [64, 90]], 2.4, css(glowH, 100, 65)); line(g, [[80, 50], [74, 66], [84, 82]], 2.4, css(glowH, 100, 65)); glowAt(g, 60, 60, 8, gc, 0.6);
      if (!blink) { glowAt(g, 58, 48, 6, gc); glowAt(g, 80, 48, 6, gc); } else { line(g, [[52, 48], [64, 48]], 3, '#0a0c14'); line(g, [[74, 48], [86, 48]], 3, '#0a0c14'); }
      solid(g, polyP([[56, 26], [62, 12], [70, 26]]), glowH, 80, 60, { gloss: false, lw: 1.6, rim: css(glowH, 100, 85, 0.9) }); break;
    }
    case 'wisp': {   // ひのたま: ゆらめく炎の体
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) { const q = g.createRadialGradient(52 - i * 8, 64 - i * 2, 0, 52 - i * 8, 64, 30 - i * 4); q.addColorStop(0, css(h + 10, 100, 60, 0.55)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } g.restore();
      const f = P(); f.moveTo(96, 64); f.bezierCurveTo(96, 88, 60, 96, 44, 80); f.bezierCurveTo(30, 70, 20, 60, 6, 56); f.bezierCurveTo(24, 50, 30, 44, 22, 30); f.bezierCurveTo(44, 40, 50, 28, 46, 18); f.bezierCurveTo(70, 26, 96, 36, 96, 64); f.closePath();
      solid(g, f, h, s + 20, L + 6, { rim: css(h + 40, 100, 80, 0.9), lw: 2 });
      solid(g, ellP(72, 64, 16, 15), h + 40, 100, 80, { gloss: false, lw: 0 }); glowAt(g, 72, 64, 14, gc, 0.7);
      eye(g, 66, 62, 4.5, blink, '#301000'); eye(g, 80, 62, 4.5, blink, '#301000'); break;
    }
    case 'mushroom': {   // キノコ星人: 光るかさ・水玉・小さな体
      solid(g, polyP([[50, 70], [78, 70], [82, 104], [46, 104]]), 40, 30, 88, { lw: 2.6 }); eye(g, 56, 84, 5, blink, '#101018'); eye(g, 72, 84, 5, blink, '#101018'); line(g, [[60, 94], [64, 96], [68, 94]], 1.8, '#3a1010');
      for (const sg of [-1, 1]) line(g, [[64 + sg * 18, 88], [64 + sg * 28, 96]], 5, css(40, 30, 80));
      const cap = P(); cap.moveTo(14, 70); cap.bezierCurveTo(16, 20, 112, 20, 114, 70); cap.quadraticCurveTo(64, 80, 14, 70); cap.closePath(); solid(g, cap, h, s, L, { rim: css(glowH, 100, 75, 0.8) });
      g.save(); g.clip(cap); for (let i = 0; i < 9; i++) line(g, [[64, 74], [14 + i * 12.5, 20]], 1.2, 'rgba(0,0,0,.18)'); g.restore();
      for (const [x, y, r] of [[40, 48, 5], [64, 36, 6], [88, 50, 4.5], [52, 62, 3.5], [78, 62, 4]]) glowAt(g, x, y, r + 5, gc, 0.95); break;
    }
    case 'octo': {   // タコ星人: 大きな頭・吸盤の足・ゴーグル
      for (let i = 0; i < 6; i++) { const x0 = 38 + i * 10, sw = (i - 2.5) * 6; line(g, [[x0, 76], [x0 + sw, 96], [x0 + sw * 1.6, 112]], 8, OUT); line(g, [[x0, 76], [x0 + sw, 96], [x0 + sw * 1.6, 112]], 5.6, css(h, s, L - 4)); g.fillStyle = css(h, s * 0.4, 88); for (let j = 1; j < 3; j++) { g.beginPath(); g.arc(x0 + sw * j * 0.6, 84 + j * 9, 1.5, 0, 7); g.fill(); } }
      solid(g, ellP(64, 50, 38, 36), h, s, L + 4);
      for (const [x, y, r] of [[44, 30, 4], [80, 26, 3], [92, 44, 3.5]]) { g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      line(g, [[28, 58], [100, 58]], 5, '#2a3038'); for (const x of [52, 76]) { solid(g, ellP(x, 58, 11, 10), 210, 20, 60, { metal: true, lw: 2.2 }); visor(g, ellP(x, 58, 7.5, 7), gc, blink); if (!blink) glowAt(g, x, 58, 6, gc); } break;
    }
    case 'horned': {   // ツノ星人: 2本のツノ・とがった耳・マント
      solid(g, polyP([[40, 70], [88, 70], [104, 112], [24, 112]]), h + 180, s * 0.6, 30, { lw: 2.6 }); solid(g, ellP(64, 76, 8, 5), 45, 80, 55, { metal: true, lw: 1.6 });
      for (const sg of [-1, 1]) { solid(g, polyP([[64 + sg * 14, 30], [64 + sg * 34, 6], [64 + sg * 22, 30]]), h, s * 0.3, L + 20, { lw: 2.2 }); glowAt(g, 64 + sg * 33, 8, 5, gc); solid(g, polyP([[64 + sg * 26, 48], [64 + sg * 44, 40], [64 + sg * 28, 58]]), h, s, L, { lw: 2 }); }
      solid(g, ellP(64, 50, 26, 24), h, s, L + 4); eye(g, 54, 50, 6, blink, gc); eye(g, 74, 50, 6, blink, gc);
      line(g, [[48, 40], [58, 44]], 2.6, '#1a1010'); line(g, [[80, 40], [70, 44]], 2.6, '#1a1010'); line(g, [[58, 64], [70, 64]], 2, '#1a1010'); break;
    }
    case 'hamster': {   // ボールハムスター: 透明なボールの中のハムスター
      solid(g, ellP(64, 72, 26, 20), h, s, L + 8); solid(g, ellP(64, 80, 14, 10), h, s * 0.3, 90, { gloss: false, lw: 0 });
      for (const x of [48, 80]) solid(g, ellP(x, 52, 7, 7), h, s, L, { lw: 2 }); for (const x of [48, 80]) { g.fillStyle = 'rgba(255,140,160,.6)'; g.beginPath(); g.arc(x, 52, 3.5, 0, 7); g.fill(); }
      eye(g, 56, 66, 4.5, blink, '#101018'); eye(g, 72, 66, 4.5, blink, '#101018'); g.fillStyle = '#ff8aa8'; g.beginPath(); g.arc(64, 72, 2.4, 0, 7); g.fill();
      for (const x of [52, 76]) { g.fillStyle = 'rgba(255,120,150,.4)'; g.beginPath(); g.ellipse(x, 74, 4, 2.5, 0, 0, 7); g.fill(); }
      const ball = ellP(64, 66, 50, 50); g.fillStyle = 'rgba(170,230,255,.12)'; g.fill(ball); g.lineWidth = 3; g.strokeStyle = css(glowH, 80, 75, 0.8); g.stroke(ball);
      g.save(); g.clip(ball); line(g, [[16, 66], [112, 66]], 1.6, css(glowH, 80, 75, 0.35)); g.beginPath(); g.ellipse(64, 66, 18, 50, 0, 0, 7); g.lineWidth = 1.6; g.strokeStyle = css(glowH, 80, 75, 0.35); g.stroke();
      const gl = g.createLinearGradient(20, 20, 60, 60); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.ellipse(40, 36, 16, 9, -0.7, 0, 7); g.fill(); g.restore(); break;
    }
    case 'bee': {   // メカバチ: 縞の胴・透明な羽・針
      for (const [y, r] of [[36, -0.5], [92, 0.5]] as const) { const w = ellP(56, y, 24, 12, r); g.fillStyle = 'rgba(200,235,255,.3)'; g.fill(w); g.lineWidth = 2; g.strokeStyle = 'rgba(220,240,255,.8)'; g.stroke(w); line(g, [[44, y], [70, y]], 1, 'rgba(255,255,255,.5)'); }
      solid(g, polyP([[16, 64], [4, 62], [16, 60]]), 0, 0, 30, { metal: true, lw: 1.6 });
      const ab = ellP(40, 64, 26, 18); solid(g, ab, h, s, L, { metal: true }); g.save(); g.clip(ab); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(10,10,16,.85)'; g.fillRect(22 + i * 14, 40, 6, 50); } g.restore(); g.lineWidth = 3; g.strokeStyle = OUT; g.stroke(ab);
      solid(g, ellP(76, 64, 14, 12), h, s * 0.4, L - 16, { metal: true }); solid(g, ellP(98, 64, 16, 15), h, s, L + 4, { metal: true });
      visor(g, ellP(104, 62, 9, 9), gc, blink); if (!blink) glowAt(g, 104, 62, 7, gc);
      line(g, [[96, 50], [102, 34]], 2, '#2a3038'); line(g, [[104, 50], [114, 36]], 2, '#2a3038'); glowAt(g, 102, 33, 3.5, gc2); glowAt(g, 114, 35, 3.5, gc2); break;
    }
    case 'monitor': {   // ガイドスフィア: 球の殻・ひとつ目・回る輪
      g.beginPath(); g.ellipse(64, 64, 54, 14, -0.3, 0, 7); g.lineWidth = 3; g.strokeStyle = css(glowH, 100, 65, 0.7); g.stroke();
      solid(g, ellP(64, 64, 32, 32), h, s * 0.3, L + 14, { metal: true });
      g.save(); g.clip(ellP(64, 64, 32, 32)); line(g, [[32, 52], [96, 52]], 2, 'rgba(0,0,0,.3)'); line(g, [[32, 76], [96, 76]], 2, 'rgba(0,0,0,.3)'); line(g, [[64, 32], [64, 44]], 2, 'rgba(0,0,0,.3)'); g.restore();
      solid(g, ellP(70, 64, 14, 14), 0, 0, 14, { gloss: false, lw: 2 });
      if (!blink) { glowAt(g, 70, 64, 14, gc); g.fillStyle = '#fff'; g.beginPath(); g.arc(70, 64, 4, 0, 7); g.fill(); } else line(g, [[60, 64], [80, 64]], 2.6, css(glowH, 100, 60, 0.6));
      g.beginPath(); g.ellipse(64, 64, 54, 14, -0.3, Math.PI * 1.05, Math.PI * 1.95); g.lineWidth = 3; g.strokeStyle = css(glowH, 100, 75, 0.95); g.stroke(); break;
    }
    case 'drill': {   // ドリルモグラ: 鼻先のドリル・爪・ゴーグル
      const dr = polyP([[96, 46], [126, 64], [96, 82]]); solid(g, dr, 40, 20, 70, { metal: true, lw: 2.4 }); g.save(); g.clip(dr); for (let i = 0; i < 5; i++) line(g, [[96 + i * 7, 44], [104 + i * 7, 84]], 2, 'rgba(0,0,0,.35)'); g.restore();
      for (const sg of [-1, 1]) { line(g, [[70, 64 + sg * 22], [84, 64 + sg * 36]], 7, css(h, s, L - 14)); for (let j = -1; j <= 1; j++) line(g, [[84, 64 + sg * 36], [92 + j * 3, 64 + sg * 44]], 2.4, '#d8d0c0'); }
      solid(g, ellP(56, 64, 42, 30), h, s, L); g.save(); g.clip(ellP(56, 64, 42, 30)); g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(20 + (i * 37) % 76, 40 + (i * 53) % 50, 1.4, 0, 7); g.fill(); } g.restore();
      line(g, [[60, 46], [96, 46]], 5, '#2a3038'); solid(g, ellP(80, 48, 9, 8), 210, 20, 60, { metal: true, lw: 2 }); visor(g, ellP(80, 48, 6, 5.5), gc, blink); if (!blink) glowAt(g, 80, 48, 5, gc);
      g.fillStyle = 'rgba(255,140,160,.6)'; g.beginPath(); g.ellipse(88, 66, 5, 3.5, 0, 0, 7); g.fill(); break;
    }
    case 'holo': {   // ホロちゃん: ホログラムの小さなAI（半透明・走査線・投影台）
      solid(g, ellP(64, 112, 22, 6), h, s * 0.3, 30, { metal: true, lw: 2 }); glowAt(g, 64, 110, 10, gc, 0.8);
      g.save(); g.globalCompositeOperation = 'lighter'; const cone = g.createLinearGradient(0, 110, 0, 20); cone.addColorStop(0, css(glowH, 100, 60, 0.35)); cone.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = cone; g.beginPath(); g.moveTo(44, 110); g.lineTo(84, 110); g.lineTo(100, 20); g.lineTo(28, 20); g.closePath(); g.fill(); g.restore();
      g.save(); g.globalAlpha = 0.8;
      solid(g, polyP([[48, 64], [80, 64], [88, 100], [40, 100]]), glowH, 80, 62, { lw: 2, rim: css(glowH, 100, 85, 0.9) });
      solid(g, ellP(64, 46, 20, 20), glowH, 80, 68, { lw: 2, rim: css(glowH, 100, 85, 0.9) }); g.restore();
      solid(g, polyP([[44, 40], [64, 24], [84, 40], [82, 52], [76, 36], [52, 36], [46, 52]]), glowH, 90, 55, { lw: 1.6, gloss: false });
      eye(g, 57, 48, 4, blink, '#ffffff'); eye(g, 71, 48, 4, blink, '#ffffff');
      g.save(); g.globalCompositeOperation = 'lighter'; for (let y = 24; y < 102; y += 4) { g.fillStyle = css(glowH, 100, 80, 0.12); g.fillRect(34, y, 60, 1.5); } g.restore(); break;
    }
    case 'penguin': {   // ソラペンギン: 宇宙服のペンギン
      for (const x of [52, 76]) solid(g, ellP(x, 110, 10, 5), 35, 95, 55, { lw: 2 });
      solid(g, ellP(64, 76, 30, 34), h, s * 0.5, 22); solid(g, ellP(64, 82, 20, 26), 0, 0, 94, { gloss: false, lw: 0 });
      for (const sg of [-1, 1]) solid(g, ellP(64 + sg * 30, 80, 7, 18, sg * 0.4), h, s * 0.5, 22, { lw: 2.2 });
      solid(g, ellP(64, 44, 22, 20), h, s * 0.5, 22); solid(g, polyP([[58, 52], [70, 52], [64, 60]]), 35, 95, 55, { lw: 1.6 });
      eye(g, 56, 44, 4.5, blink, '#101018'); eye(g, 72, 44, 4.5, blink, '#101018');
      solid(g, polyP([[40, 66], [88, 66], [86, 72], [42, 72]]), h, s, L, { metal: true, lw: 2 }); glowAt(g, 64, 69, 4, gc, 0.9);
      const hel = ellP(64, 44, 32, 30); g.fillStyle = 'rgba(160,220,255,.1)'; g.fill(hel); g.lineWidth = 3; g.strokeStyle = css(h, s, L + 20, 0.8); g.stroke(hel);
      g.save(); g.clip(hel); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(48, 28, 10, 5, -0.6, 0, 7); g.fill(); g.restore(); break;
    }
  }
}

const cache = new Map<string, HTMLCanvasElement>();
/** ペットの絵（size×size）。blink=まばたき中・ランプ消灯 */
export function paintPet(id: number, size = 128, blink = false): HTMLCanvasElement {
  const key = `${id}|${size}|${blink ? 1 : 0}`; const hit = cache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, p = petDef(id); if (!p) return c;
  g.save(); g.scale(size / 128, size / 128); drawPet(g, p, blink);
  if (p.tier >= 4) {   // ミシック: 虹色のつやを重ねる
    g.globalCompositeOperation = 'source-atop'; const q = g.createLinearGradient(0, 0, 128, 128);
    for (let k = 0; k <= 6; k++) q.addColorStop(k / 6, `hsla(${p.hue + k * 50},100%,70%,0.22)`); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  }
  g.restore(); cache.set(key, c); return c;
}
const urls = new Map<number, string>();
export function petUrl(id: number): string { let u = urls.get(id); if (!u) { u = paintPet(id, 128).toDataURL(); urls.set(id, u); } return u; }
export function petKey(scene: Phaser.Scene, id: number, blink = false) {
  const key = `pet_${id}${blink ? '_b' : ''}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paintPet(id, 128, blink));
  return key;
}
/** 気持ちのマーク（♪・♥・z・！・✦・涙・怒り・？・…・汗）の絵 */
type Emo = 'note' | 'heart' | 'zz' | 'bang' | 'spark' | 'tear' | 'anger' | 'q' | 'dots' | 'sweat';
const EMO_T: Record<Emo, [string, string]> = { note: ['♪', '#9fe6ff'], heart: ['♥', '#ff7ab0'], zz: ['z', '#d8e4ff'], bang: ['!', '#ffd36a'], spark: ['✦', '#fff2a0'], tear: ['💧', '#7fc8ff'], anger: ['💢', '#ff5d5d'], q: ['?', '#c8a8ff'], dots: ['…', '#d8e4ff'], sweat: ['💦', '#9fd8ff'] };
const emoCache = new Map<Emo, HTMLCanvasElement>();
function emoCanvas(e: Emo) {
  const hit = emoCache.get(e); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, [t, col] = EMO_T[e];
  g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(5,8,16,.9)';
  g.strokeText(t, 16, 17); g.fillStyle = col; g.fillText(t, 16, 17); emoCache.set(e, c); return c;
}
function emoKey(scene: Phaser.Scene, e: Emo) { const k = `pemo_${e}`; if (!scene.textures.exists(k)) scene.textures.addCanvas(k, emoCanvas(e)); return k; }

// =====================================================================
// 動き（ゲーム画面とプレビューで同じ計算）
// =====================================================================
interface PPt { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number }
interface PEmo { e: Emo; x: number; y: number; vy: number; life: number; max: number }
/** 動いている全ペット（近くのペット同士で遊ぶため） */
const live = new Set<PetSim>();
/** ひとりの時の動き */
type Act = 'none' | 'cuddle' | 'loop' | 'flip' | 'dance' | 'nap' | 'scan' | 'fire' | 'hop' | 'spin' | 'stare' | 'circle' | 'shake' | 'roll' | 'zoom' | 'peek' | 'tumble' | 'twinkle' | 'yawn' | 'tail' | 'wave' | 'beam' | 'ink' | 'gear' | 'spout' | 'snap' | 'dust';
/** エモートの演出（shared/progress.ts の PET_EMOTES と同じ並び） */
type EmoFx = 'hearts' | 'stars' | 'confetti' | 'fireworks' | 'sparks';
const EMOTE_ANIM: { act: Act; len: number; emo: Emo[]; fx?: EmoFx }[] = [
  { act: 'cuddle', len: 2.2, emo: ['heart', 'heart'] }, { act: 'wave', len: 1.8, emo: ['note'] },
  { act: 'hop', len: 1.8, emo: ['note', 'note'] }, { act: 'spin', len: 1.2, emo: ['spark'] },
  { act: 'cuddle', len: 2.6, emo: ['heart', 'heart', 'heart'] }, { act: 'dance', len: 3, emo: ['note', 'note', 'note'] },
  { act: 'flip', len: 1, emo: ['spark'], fx: 'stars' }, { act: 'circle', len: 2.6, emo: ['note', 'spark'] },
  { act: 'cuddle', len: 1.4, emo: ['bang'], fx: 'sparks' }, { act: 'shake', len: 1.2, emo: ['bang', 'sweat'] },
  { act: 'nap', len: 4, emo: ['zz', 'zz', 'zz'] }, { act: 'twinkle', len: 2.2, emo: ['spark', 'spark'], fx: 'stars' },
  { act: 'loop', len: 2.4, emo: ['heart', 'heart', 'heart'] }, { act: 'tumble', len: 1.6, emo: ['note'] },
  { act: 'hop', len: 2.4, emo: ['heart'], fx: 'hearts' }, { act: 'dance', len: 3, emo: ['spark', 'note'], fx: 'stars' },
  { act: 'cuddle', len: 2.6, emo: ['dots', 'q', 'heart'] }, { act: 'loop', len: 3, emo: ['heart', 'spark', 'heart'], fx: 'hearts' },
  { act: 'spin', len: 2.4, emo: ['bang'], fx: 'fireworks' }, { act: 'hop', len: 2.2, emo: ['note'], fx: 'confetti' },
  { act: 'hop', len: 2, emo: ['spark', 'spark', 'spark'] }, { act: 'stare', len: 1.8, emo: ['bang'] },
  { act: 'cuddle', len: 2, emo: ['heart'], fx: 'hearts' }, { act: 'flip', len: 2, emo: ['spark'], fx: 'fireworks' },
  { act: 'dance', len: 3, emo: ['note', 'note', 'note', 'note'] }, { act: 'shake', len: 2, emo: ['tear', 'tear', 'tear'] },
  { act: 'shake', len: 1.6, emo: ['anger', 'anger'] }, { act: 'stare', len: 1.8, emo: ['q', 'q'] },
  { act: 'peek', len: 2.4, emo: ['heart', 'sweat'] }, { act: 'dance', len: 3, emo: ['note', 'spark'], fx: 'confetti' },
];
/** 形ごとの得意な動き（ひとりで遊ぶ時に選ばれやすい） */
const KIND_ACTS: Partial<Record<PetShape, Act[]>> = {
  quad: ['roll', 'scan', 'circle'], eye: ['stare', 'scan', 'peek'], ufo: ['beam', 'circle', 'spin'], probe: ['scan', 'spin'], wing: ['loop', 'roll', 'circle'],
  slime: ['hop', 'tumble', 'shake'], grey: ['wave', 'peek', 'beam'], squid: ['ink', 'loop', 'dance'], cyclops: ['stare', 'shake', 'hop'], jelly: ['twinkle', 'nap', 'spin'],
  cube: ['tumble', 'spin', 'dance'], tv: ['dance', 'shake', 'stare'], heli: ['spin', 'loop', 'roll'], mech: ['shake', 'dance', 'scan'], orbbot: ['hop', 'tumble', 'wave'],
  star: ['twinkle', 'spin', 'dance'], comet: ['loop', 'circle', 'zoom'], koi: ['loop', 'tail', 'nap'], owl: ['stare', 'peek', 'nap'], dragon: ['fire', 'tail', 'roll'],
  airship: ['nap', 'circle', 'yawn'], gearbot: ['gear', 'dance', 'shake'], turtle: ['nap', 'yawn', 'tumble'], manta: ['loop', 'roll', 'twinkle'], beetle: ['dust', 'hop', 'shake'],
  sprite: ['twinkle', 'peek', 'circle'], crab: ['snap', 'shake', 'tail'], whale: ['spout', 'loop', 'nap'], tank: ['scan', 'spin', 'fire'], moth: ['dust', 'circle', 'twinkle'],
  core: ['scan', 'spin', 'twinkle'], cleaner: ['circle', 'spin', 'dust'], peeper: ['stare', 'zoom', 'peek'], axolotl: ['nap', 'wave', 'yawn'], fox: ['tail', 'hop', 'twinkle'],
  cat: ['yawn', 'nap', 'stare'], robodog: ['tail', 'hop', 'scan'], balloon: ['nap', 'yawn', 'circle'], zeppelin: ['scan', 'fire', 'circle'], sailship: ['loop', 'circle', 'twinkle'],
  rocket: ['zoom', 'loop', 'roll'], satellite: ['scan', 'spin', 'beam'], amoeba: ['shake', 'hop', 'tumble'], tardigrade: ['tumble', 'shake', 'hop'], spore: ['dust', 'spin', 'nap'],
  eel: ['shake', 'loop', 'beam'], nautilus: ['spin', 'nap', 'ink'], bat: ['loop', 'peek', 'zoom'], snail: ['nap', 'peek', 'yawn'], golem: ['shake', 'stare', 'hop'],
  wisp: ['twinkle', 'zoom', 'circle'], mushroom: ['dust', 'hop', 'dance'], octo: ['ink', 'wave', 'dance'], horned: ['stare', 'shake', 'beam'], hamster: ['roll', 'tumble', 'hop'],
  bee: ['circle', 'zoom', 'dance'], monitor: ['scan', 'circle', 'stare'], drill: ['spin', 'dust', 'shake'], holo: ['dance', 'wave', 'twinkle'], penguin: ['hop', 'wave', 'tumble'],
};
const ACT_LEN: Partial<Record<Act, number>> = { nap: 6, dance: 3, loop: 2.2, circle: 2.6, stare: 2, peek: 3, tail: 2.4, yawn: 1.6, beam: 2, ink: 1.2, gear: 2, spout: 1.6, snap: 1.4, dust: 2, twinkle: 2, tumble: 1.4, hop: 1.6, wave: 1.6 };
/** 2匹で遊ぶ場面 */
type DuoKind = 'hug' | 'tag' | 'fight' | 'shy' | 'inspect' | 'nap';
interface Duo { a: PetSim; b: PetSim; kind: DuoKind; t0: number; len: number; mx: number; my: number; win: PetSim; makeup: boolean; shy: PetSim; done?: boolean; sparkT: number }
const duos = new Map<PetSim, Duo>();
const now = () => performance.now() / 1000;
/** 性格の組み合わせで、2匹が何をするか決める */
function pickDuo(a: PetSim, b: PetSim): Omit<Duo, 't0' | 'mx' | 'my' | 'sparkT'> {
  const T = [a.def.trait, b.def.trait], has = (t: string) => T.includes(t as never), r = Math.random();
  const base = { a, b, win: a, makeup: false, shy: a };
  if (has('lazy') && (T[0] === T[1] || r < 0.45)) return { ...base, kind: 'nap', len: 6 };
  if (has('shy')) return { ...base, kind: 'shy', len: 4.5, shy: b.def.trait === 'shy' && a.def.trait !== 'shy' ? b : a };
  if ((has('brave') || has('grumpy')) && r < 0.7) {
    const sa = a.def.trait === 'brave' ? 0.65 : a.def.trait === 'grumpy' ? 0.4 : 0.5, sb = b.def.trait === 'brave' ? 0.65 : b.def.trait === 'grumpy' ? 0.4 : 0.5;
    const win = Math.random() < sa / (sa + sb) ? a : b, makeup = Math.random() < (has('friendly') ? 0.75 : 0.35);
    return { ...base, kind: 'fight', len: makeup ? 8 : 6.4, win, makeup };
  }
  if (has('playful')) return { ...base, kind: 'tag', len: 6 };
  if (has('curious')) return { ...base, kind: 'inspect', len: 4.5, shy: a.def.trait === 'curious' ? b : a };
  return { ...base, kind: 'hug', len: 5 };
}
/**
 * 1匹ぶんの動き。位置は「機体からのずれ」をなめらかに追うので、機体がどんなに速く動いてもぴったりついてくる。
 * 機体が止まっていると周りで遊び、形ごとの得意な動きをする。ほかのペットと会うと性格どおりにふるまう
 */
export class PetSim {
  x = 0; y = 0; t = Math.random() * 10; face = 1; tilt = 0; sx = 1; sy = 1; spin = 0; jx = 0; jy = 0; blink = false; act: Act = 'none'; isMoving = false;
  pts: PPt[] = []; emos: PEmo[] = []; private nextBlink = 2 + Math.random() * 3; private emit = 0;
  private ox = -50; private oy = 20; private vxs = 0; private vys = 0; private px = NaN; private py = NaN; private hx = 0; private hy = 0;
  private still = 0; private wanderT = 0; private actT = 0; private actLen = 0; private nextRare = 4 + Math.random() * 6; private wx = -50; private wy = 20; private emoT = 0; private zipT = 0;
  private duoCd = 3 + Math.random() * 4; private lastPhase = -1;
  readonly def: PetDef; readonly glow: number; readonly glow2: number;
  /** 持ち主の位置（ほかのペットとの遊び用） */ ownerX = 0; ownerY = 0;
  constructor(id: number, public quality = 1) { this.def = petDef(id)!; const c = petColors(this.def); this.glow = c.glow; this.glow2 = c.glow2; live.add(this); }
  dispose() { live.delete(this); const d = duos.get(this); if (d) { d.done = true; duos.delete(d.a); duos.delete(d.b); } }
  private start(a: Act, len: number) { this.act = a; this.actT = 0; this.actLen = len; this.hx = this.ox; this.hy = this.oy; }
  /** エモート中の残り秒（この間は、機体が動いていてもエモートの動きを続ける） */
  private forceT = 0; private emoQ: { t: number; e: Emo; n: number }[] = []; private fxQ: { t: number; fx: EmoFx }[] = [];
  /** エモートをする（持ち主の操作。ほかの人の画面でも同じ動き） */
  emote(id: number) {
    const A = EMOTE_ANIM[id]; if (!A) return;
    const duo = duos.get(this); if (duo) { duo.done = true; duos.delete(duo.a); duos.delete(duo.b); }
    this.start(A.act, A.len); this.forceT = A.len; this.emoQ = []; this.fxQ = [];
    A.emo.forEach((e, i) => this.emoQ.push({ t: (i * A.len) / Math.max(1, A.emo.length), e, n: i === 0 ? 2 : 1 }));
    if (A.fx) for (let i = 0; i < (A.fx === 'fireworks' ? 3 : 4); i++) this.fxQ.push({ t: (i * A.len) / 4 + 0.1, fx: A.fx });
  }
  private emoteTick(dt: number) {
    if (this.forceT <= 0) return;
    this.forceT -= dt; const u = this.actT;
    while (this.emoQ.length && this.emoQ[0].t <= u) { const q = this.emoQ.shift()!; this.emo(q.e, q.n); }
    while (this.fxQ.length && this.fxQ[0].t <= u) {
      const q = this.fxQ.shift()!, Q = this.quality;
      if (q.fx === 'hearts') { for (let i = 0; i < 3; i++) this.emos.push({ e: 'heart', x: this.x + (Math.random() - 0.5) * 70, y: this.y - 20 - Math.random() * 30, life: 1.4, max: 1.4, vy: -30 }); this.burst(this.x, this.y, Math.round(10 * Q), [0xff7ab0, 0xffb0d0, 0xffffff], 90); }
      else if (q.fx === 'stars') this.burst(this.x, this.y, Math.round(18 * Q), [0xfff1a0, 0xffd36a, 0xffffff, 0x9fe6ff], 140);
      else if (q.fx === 'confetti') this.burst(this.x, this.y - 20, Math.round(26 * Q), [0xff5d8a, 0x5dd8ff, 0xffe14a, 0x7dff9a, 0xc79bff], 200);
      else if (q.fx === 'fireworks') { const fx = this.x + (Math.random() - 0.5) * 80, fy = this.y - 60 - Math.random() * 40, c = [0xff5d5d, 0x5dd8ff, 0xffe14a, 0xc79bff][Math.floor(Math.random() * 4)]; this.burst(fx, fy, Math.round(30 * Q), [c, 0xffffff, c], 170); }
      else if (q.fx === 'sparks') this.burst(this.ownerX + (this.x - this.ownerX) * 0.5, this.ownerY + (this.y - this.ownerY) * 0.5, Math.round(16 * Q), [0xffffff, 0xffe8a0, 0x9fe4ff], 220);
    }
    if (this.forceT <= 0) { this.act = 'none'; this.emoQ = []; this.fxQ = []; }
  }
  private emo(e: Emo, n = 1, vy = -22) { for (let i = 0; i < n; i++) this.emos.push({ e, x: this.x + (Math.random() - 0.5) * 16 + (e === 'tear' ? this.face * 6 : 0), y: this.y - (e === 'tear' ? 4 : 18) - i * 8, vy: e === 'tear' ? 30 : vy, life: 1.4, max: 1.4 }); }
  private burst(x: number, y: number, n: number, cols: number[], sp = 120) { for (let i = 0; i < n && this.pts.length < 90; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.6); this.pts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, max: 0.45, r: 2.4, c: cols[i % cols.length] }); } }
  /** 2匹の場面での、目標の位置（世界の座標）。なければ null */
  private duoTarget(D: Duo, ox: number, oy: number): [number, number, number] | null {
    const me = this, other = D.a === me ? D.b : D.a, u = now() - D.t0, sideSign = D.a === me ? -1 : 1, mx = D.mx, my = D.my;
    const dx = other.x - me.x; if (Math.abs(dx) > 4) this.face = dx < 0 ? -1 : 1;
    const ph = (p: number) => { if (this.lastPhase !== p) { this.lastPhase = p; return true; } return false; };
    switch (D.kind) {
      case 'hug': {   // なかよし: くっついてくるくる回る
        const a = u * 2.2 + (sideSign < 0 ? 0 : Math.PI); this.emoT -= 1 / 60; if (this.emoT <= 0) { this.emoT = 0.8 + Math.random() * 0.6; this.emo('heart'); }
        this.tilt = 0.2 * this.face; return [mx + Math.cos(a) * 18, my + Math.sin(a) * 12, 6];
      }
      case 'tag': {   // 追いかけっこ: b が逃げて a が追う
        const a = u * 2.6 + (D.a === me ? -0.8 : 0), r = 70;
        if (ph(Math.floor(u / 1.5))) this.emo(D.a === me ? 'bang' : 'note');
        return [mx + Math.cos(a) * r, my + Math.sin(a) * r * 0.65, 9];
      }
      case 'nap': {   // のんびり同士: 並んで昼寝
        this.blink = true; this.tilt = 0.28 * this.face; this.emoT -= 1 / 60; if (this.emoT <= 0) { this.emoT = 0.9 + Math.random() * 0.5; this.emo('zz'); }
        return [mx + sideSign * 22, my + Math.sin(this.t * 1.2) * 2, 2];
      }
      case 'inspect': {   // 好奇心: 相手の周りをぐるぐる調べる。相手は「…」
        if (D.shy === me) { if (ph(Math.floor(u / 1.6))) this.emo('dots'); return null; }
        if (ph(Math.floor(u / 1.2))) this.emo('q');
        const a = u * 2.4; return [other.x + Math.cos(a) * 44, other.y + Math.sin(a) * 34, 7];
      }
      case 'shy': {   // はずかしがり: 機体の後ろに隠れて、ときどきのぞく
        if (D.shy === me) {
          const ax = ox - other.x, ay = oy - other.y, l = Math.hypot(ax, ay) || 1, peek = Math.sin(u * 2.2) > 0.6;
          if (ph(Math.floor(u / 1.4))) this.emo(peek ? 'bang' : 'sweat');
          this.jx = (Math.random() - 0.5) * 1.5; this.face = -Math.sign(ax) || this.face;
          return [ox + (ax / l) * (peek ? 26 : 44), oy + (ay / l) * (peek ? 26 : 44) - (peek ? 10 : 0), 8];
        }
        if (ph(Math.floor(u / 1.5))) this.emo(other.def.trait === 'shy' ? 'q' : 'note');
        return [D.shy.ownerX + (me.x - D.shy.ownerX) * 0.7, D.shy.ownerY + (me.y - D.shy.ownerY) * 0.7 - 10, 2];
      }
      case 'fight': {   // けんか: にらみ合い → ぶつかり合い → 負けた方は泣いて逃げる（ときどき仲直り）
        const lose = D.win !== me, ang = Math.atan2(other.y - me.y, other.x - me.x);
        if (u < 1) { if (ph(0)) this.emo('anger'); this.jx = (Math.random() - 0.5) * 2; return [mx - Math.cos(ang) * 62, my - Math.sin(ang) * 62, 7]; }
        if (u < 3.4) {
          const k = Math.abs(Math.sin(u * 5)), d = 14 + 42 * k;
          if (D.a === me && k < 0.15 && u - D.sparkT > 0.25) { D.sparkT = u; this.burst(mx, my, 10, [0xffd36a, 0xffffff, 0xff7a1f], 160); this.emo(Math.random() < 0.5 ? 'bang' : 'anger'); }
          this.spin = Math.sin(u * 20) * 0.25; return [mx - Math.cos(ang) * d, my - Math.sin(ang) * d, 16];
        }
        if (D.makeup && u > 6.2) { if (ph(9)) this.emo('heart', 2); this.tilt = 0.2 * this.face; return [mx + sideSign * 16, my, 5]; }   // 仲直り
        if (lose) {   // 負け: その場で泣いてから、持ち主の後ろへ逃げる（ふるえながら）
          this.sy = 0.88; this.jx = (Math.random() - 0.5) * 2.4; this.blink = true;
          this.emoT -= 1 / 60; if (this.emoT <= 0) { this.emoT = 0.35; this.emo('tear'); }
          if (u < 4.3) return [mx - Math.cos(ang) * 40, my - Math.sin(ang) * 40, 6];
          if (ph(5)) this.emo('sweat');
          const ax = ox - other.x, ay = oy - other.y, l = Math.hypot(ax, ay) || 1; return [ox + (ax / l) * 48, oy + (ay / l) * 48, 10];
        }
        // 勝ち: 跳ねて喜ぶ
        if (ph(4)) this.emo('spark', 2);
        this.emoT -= 1 / 60; if (this.emoT <= 0) { this.emoT = 0.7; this.emo(Math.random() < 0.5 ? 'note' : 'spark'); }
        return [mx, my - Math.abs(Math.sin(u * 7)) * 18, 12];
      }
    }
    return null;
  }
  update(dt: number, ox: number, oy: number, rot: number) {
    const d = this.def; dt = Math.min(dt, 0.1); this.t += dt; const t = this.t;
    this.ownerX = ox; this.ownerY = oy; this.jx = 0; this.jy = 0;
    // 持ち主の速さ（ゆれを取るために平らにならす）。ワープなど大きく飛んだら測り直し
    if (Number.isNaN(this.px) || Math.hypot(ox - this.px, oy - this.py) > 600) { this.px = ox; this.py = oy; this.vxs = this.vys = 0; }
    const ivx = (ox - this.px) / Math.max(dt, 1e-3), ivy = (oy - this.py) / Math.max(dt, 1e-3); this.px = ox; this.py = oy;
    const kv = 1 - Math.exp(-dt * 5); this.vxs += (ivx - this.vxs) * kv; this.vys += (ivy - this.vys) * kv;
    const spd = Math.hypot(this.vxs, this.vys), moving = spd > 60; this.isMoving = moving;
    this.still = moving ? 0 : this.still + dt;
    const bx = spd > 20 ? -this.vxs / spd : -Math.cos(rot), by = spd > 20 ? -this.vys / spd : -Math.sin(rot), sxv = -by, syv = bx;
    this.sx = 1; this.sy = 1; this.spin = 0;
    this.emoteTick(dt);
    // ---- 2匹の場面 ----
    let D = duos.get(this);
    if (D && (D.done || moving || D.a.isMoving || D.b.isMoving || now() - D.t0 > D.len || !live.has(D.a) || !live.has(D.b))) {
      D.done = true; duos.delete(D.a); duos.delete(D.b); D.a.duoCd = D.b.duoCd = 9 + Math.random() * 10; D = undefined; this.lastPhase = -1;
    }
    this.duoCd -= dt;
    if (!D && !moving && this.still > 1.2 && this.duoCd <= 0 && this.act === 'none' && this.forceT <= 0) {
      for (const o of live) if (o !== this && !duos.has(o) && !o.isMoving && o.duoCd <= 0 && Math.hypot(o.ownerX - ox, o.ownerY - oy) > 20 && Math.hypot(o.x - this.x, o.y - this.y) < 240) {
        const P0 = pickDuo(this, o); D = { ...P0, t0: now(), mx: (this.x + o.x) / 2, my: (this.y + o.y) / 2 - 10, sparkT: -1 };
        duos.set(this, D); duos.set(o, D); this.lastPhase = o.lastPhase = -1; o.act = 'none'; break;
      }
    }
    // ---- ひとりの時のレアな動き ----
    this.nextRare -= dt;
    if (D) this.act = 'none';
    else if (this.act !== 'none') { this.actT += dt; if (this.actT >= this.actLen || (moving && this.forceT <= 0 && !['roll', 'zoom'].includes(this.act))) this.act = 'none'; }
    else if (this.nextRare <= 0) {
      this.nextRare = 5 + Math.random() * 9;
      if (moving) this.start(Math.random() < 0.5 ? 'roll' : 'zoom', 1);
      else if (this.still > 1.5) {
        const pool: Act[] = [...(KIND_ACTS[d.kind] ?? []), ...(KIND_ACTS[d.kind] ?? []), 'loop', 'flip', 'dance', 'hop', 'spin', 'wave', d.trait === 'lazy' ? 'nap' : 'circle', d.trait === 'lazy' ? 'yawn' : 'stare'];
        const a = pool[Math.floor(Math.random() * pool.length)]; this.start(a, ACT_LEN[a] ?? 1.4);
        const e: Partial<Record<Act, Emo>> = { dance: 'note', flip: 'spark', scan: 'bang', stare: 'q', peek: 'dots', wave: 'note', yawn: 'zz', snap: 'anger', spout: 'spark', twinkle: 'spark', gear: 'note' }; if (e[a]) this.emo(e[a]!);
      }
    }
    // ---- 目標の「機体からのずれ」 ----
    let tx: number, ty: number, stiff: number;
    const dt0 = D ? this.duoTarget(D, ox, oy) : null;
    if (dt0) { tx = dt0[0] - ox; ty = dt0[1] - oy; stiff = dt0[2]; }
    else if (moving && this.forceT <= 0) {   // ついてくる位置（形ごと）: 後ろ・斜め後ろ・周りを回る
      if (d.motion === 'orbit') { const a = t * 1.8; tx = Math.cos(a) * 56; ty = Math.sin(a) * 56; stiff = 8; }
      else if (d.motion === 'zip') { this.zipT -= dt; if (this.zipT <= 0) { this.zipT = 0.6 + Math.random() * 0.6; this.wx = (Math.random() - 0.5) * 90; this.wy = (Math.random() - 0.5) * 90; } tx = bx * 50 + this.wx * 0.6; ty = by * 50 + this.wy * 0.6; stiff = 6; }
      else { const side = d.motion === 'hover' ? 30 : d.motion === 'bob' ? -30 : d.motion === 'drift' ? 16 * Math.sin(t * 0.8) : 0, back = d.motion === 'follow' ? 64 : 54; tx = bx * back + sxv * side; ty = by * back + syv * side; stiff = d.motion === 'drift' ? 3 : 5; }
      tx += Math.sin(t * 2.1) * 4; ty += Math.cos(t * 1.7) * 4;
      if (this.act === 'zoom') { const kz = Math.sin((this.actT / this.actLen) * Math.PI); tx -= bx * 160 * kz; ty -= by * 160 * kz; stiff = 10; }   // 前へ飛び出してから戻る
    } else {        // 止まっている: 周りをうろうろ（時々別の場所へ）
      this.wanderT -= dt;
      if (this.wanderT <= 0) { this.wanderT = 1.2 + Math.random() * 1.8; const a = Math.random() * Math.PI * 2, r = 52 + Math.random() * 46; this.wx = Math.cos(a) * r; this.wy = Math.sin(a) * r; }
      tx = this.wx; ty = this.wy + Math.sin(t * 3) * 4; stiff = 2.5;
      const u = this.actT, k = this.actLen ? u / this.actLen : 0;
      switch (this.act) {
        case 'loop': { const a = k * Math.PI * 2; tx = Math.cos(a) * 84; ty = Math.sin(a) * 84; stiff = 10; break; }
        case 'circle': { const a = k * Math.PI * 4; tx = Math.cos(a) * 60; ty = Math.sin(a) * 60; stiff = 12; break; }
        case 'cuddle': { const l = Math.hypot(this.hx, this.hy) || 1; tx = (this.hx / l) * 40 + Math.sin(u * 7) * 3; ty = (this.hy / l) * 40 + Math.cos(u * 5) * 2; stiff = 9; this.face = this.hx > 0 ? -1 : 1; this.tilt = Math.sin(u * 6) * 0.15; break; }   // 機体に寄りそう
        case 'nap': case 'yawn': tx = this.hx; ty = this.hy + Math.sin(t * 1.2) * 2; stiff = 2; break;
        case 'dance': tx = this.hx + Math.sin(u * 10) * 10; ty = this.hy - Math.abs(Math.sin(u * 8)) * 16; stiff = 14; break;
        case 'hop': tx = this.hx; ty = this.hy - Math.abs(Math.sin(u * 9)) * 22; stiff = 16; break;
        case 'stare': { const l = Math.hypot(this.hx, this.hy) || 1; tx = (this.hx / l) * 48; ty = (this.hy / l) * 48; stiff = 6; this.face = this.hx > 0 ? -1 : 1; break; }   // 機体をじっと見つめる
        case 'peek': { const p = Math.sin(u * 3) > 0; tx = this.hx * (p ? 0.6 : 1.4); ty = this.hy * (p ? 0.6 : 1.4); stiff = 8; break; }
        case 'tail': { const a = u * 9; tx = this.hx + Math.cos(a) * 12; ty = this.hy + Math.sin(a) * 12; stiff = 16; this.face = Math.sin(a) > 0 ? 1 : -1; break; }   // 自分のしっぽを追いかけてくるくる
        case 'beam': case 'spout': case 'ink': case 'snap': case 'gear': case 'dust': case 'twinkle': case 'scan': case 'fire': case 'shake': case 'wave': tx = this.hx; ty = this.hy + Math.sin(t * 2) * 3; stiff = 6; break;
      }
    }
    { const dd = Math.hypot(tx, ty) || 1; if (dd < 40) { tx = (tx / dd) * 40; ty = (ty / dd) * 40; } }   // 機体に重ならない
    const k = 1 - Math.exp(-stiff * dt), pox = this.ox;
    this.ox += (tx - this.ox) * k; this.oy += (ty - this.oy) * k;
    this.x = ox + this.ox; this.y = oy + this.oy;
    // 向き: 機体が動いている時は進む向き、止まっている時は自分の動く向き（2匹の場面では相手の方）
    if (!D) { const fv = moving ? this.vxs : (this.ox - pox) / Math.max(dt, 1e-3); if (Math.abs(fv) > 15) this.face = fv < 0 ? -1 : 1; }
    if (!D) this.tilt = moving ? Math.max(-0.3, Math.min(0.3, this.vys / 1600)) * this.face : Math.sin(t * 1.3) * 0.06;
    if (d.kind === 'slime' || d.motion === 'bob') { const q = Math.sin(t * 8) * 0.07; this.sx *= 1 + q; this.sy *= 1 - q; }
    if (d.kind === 'jelly') { const q = Math.sin(t * 3) * 0.09; this.sx *= 1 - q; this.sy *= 1 + q; }
    if (!moving && !D && (d.kind === 'cube' || d.kind === 'star')) this.tilt = Math.sin(t * 2) * 0.25;
    // ---- ひとりの動きの見た目 ----
    const u = this.actT, R = Math.random;
    switch (this.act) {
      case 'flip': case 'roll': this.spin = (u / this.actLen) * Math.PI * 2 * this.face; break;
      case 'spin': this.spin = (u / this.actLen) * Math.PI * 4 * this.face; break;
      case 'tumble': this.spin = (u / this.actLen) * Math.PI * 2 * this.face; this.sy *= 0.9 + 0.1 * Math.abs(Math.cos(u * 8)); break;
      case 'nap': this.tilt = 0.25 * this.face; this.emoT -= dt; if (this.emoT <= 0) { this.emoT = 0.8; this.emo('zz'); } break;
      case 'yawn': this.sy *= 1 + 0.12 * Math.sin((u / this.actLen) * Math.PI); this.blink = u > 0.4; break;
      case 'shake': this.jx = (R() - 0.5) * 4; this.jy = (R() - 0.5) * 2; break;
      case 'wave': this.tilt = Math.sin(u * 12) * 0.35; break;
      case 'scan': if (this.pts.length < 60 && R() < dt * 20) { const a = R() * Math.PI * 2; this.pts.push({ x: this.x, y: this.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.4, max: 0.4, r: 2, c: this.glow }); } break;
      case 'beam': if (this.pts.length < 80 && R() < dt * 40) this.pts.push({ x: this.x + (R() - 0.5) * 16, y: this.y + 40, vx: 0, vy: -70, life: 0.6, max: 0.6, r: 2.4, c: this.glow }); break;   // UFO の吸いこみビーム
      case 'ink': if (u < 0.3 && this.pts.length < 80) for (let i = 0; i < 3; i++) this.pts.push({ x: this.x - this.face * 14, y: this.y, vx: -this.face * (40 + R() * 60), vy: (R() - 0.5) * 60, life: 0.9, max: 0.9, r: 4, c: 0x3a2a5a }); break;
      case 'spout': if (this.pts.length < 80 && R() < dt * 50) this.pts.push({ x: this.x + this.face * 6, y: this.y - 16, vx: (R() - 0.5) * 50, vy: -80 - R() * 50, life: 0.7, max: 0.7, r: 2.4, c: R() < 0.5 ? this.glow : 0xffffff }); break;   // クジラの潮ふき
      case 'snap': this.tilt = Math.sin(u * 18) * 0.25; if (R() < dt * 6) this.burst(this.x + this.face * 20, this.y, 4, [0xffffff, this.glow], 60); break;
      case 'gear': this.spin = Math.sin(u * 6) * 0.2; if (R() < dt * 8) this.burst(this.x - this.face * 16, this.y - 4, 2, [0xffd36a], 50); break;
      case 'dust': case 'twinkle': if (this.pts.length < 80 && R() < dt * 30) { const a = R() * Math.PI * 2; this.pts.push({ x: this.x + Math.cos(a) * 20, y: this.y + Math.sin(a) * 20, vx: 0, vy: this.act === 'dust' ? 20 : -12, life: 0.9, max: 0.9, r: 2, c: this.act === 'twinkle' ? 0xffffff : this.glow }); } break;
      case 'stare': this.blink = Math.sin(u * 3) > 0.97; break;
    }
    // まばたき（寝ている間はずっと閉じる）
    const asleep = this.act === 'nap' || (D?.kind === 'nap');
    this.nextBlink -= dt; this.blink = this.blink || asleep || this.nextBlink < 0.12; if (this.nextBlink < 0) this.nextBlink = 2 + Math.random() * 3.5;
    // 粒: エピック以上は光の粒、レジェンダリーは光の航跡、ミシックは七色の星
    for (let i = this.pts.length - 1; i >= 0; i--) { const q = this.pts[i]; q.life -= dt; if (q.life <= 0) { this.pts.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; }
    for (let i = this.emos.length - 1; i >= 0; i--) { const q = this.emos[i]; q.life -= dt; q.y += q.vy * dt; if (q.life <= 0) this.emos.splice(i, 1); }
    this.emit += dt; const every = d.tier >= 4 ? 0.035 : d.tier >= 3 ? 0.05 : 0.16;
    if (d.tier >= 2 && this.emit > every / Math.max(0.3, this.quality) && this.pts.length < 70) {
      this.emit = 0; const c = d.tier >= 4 ? hslNum(d.hue + R() * 360, 100, 70) : R() < 0.5 ? this.glow : this.glow2;
      if (d.tier >= 3 && moving) this.pts.push({ x: this.x + (R() - 0.5) * 8, y: this.y + (R() - 0.5) * 8, vx: -this.vxs * 0.1 + (R() - 0.5) * 20, vy: -this.vys * 0.1 + (R() - 0.5) * 20, life: 0.6, max: 0.6, r: d.tier >= 4 ? 2.8 : 2.2, c });
      else this.pts.push({ x: this.x + (R() - 0.5) * 30, y: this.y + (R() - 0.5) * 30, vx: 0, vy: -12, life: 0.9, max: 0.9, r: 1.8, c });
    }
    if ((d.kind === 'dragon' || d.kind === 'tank') && (this.act === 'fire' || (d.kind === 'dragon' && d.tier >= 1 && R() < dt * 0.15))) for (let i = 0; i < (this.act === 'fire' ? 3 : 6); i++) this.pts.push({ x: this.x + this.face * 18, y: this.y - 2, vx: this.face * (90 + R() * 60), vy: (R() - 0.5) * 40, life: 0.4, max: 0.4, r: 3, c: R() < 0.5 ? 0xff7a1f : 0xffd36a });
    void sxv; void syv;
  }
}

/**
 * アクセサリー1つの置き場所。cx,cy = ペットの真ん中、sx,sy = ペットの絵の大きさ（左右の向きは sx の符号）、r = ペットの傾き
 * 戻り値の sx,sy はアクセサリーの絵（96px）の大きさ
 */
export function decoAt(d: Deco, cx: number, cy: number, sx: number, sy: number, r: number) {
  const lx = d[1] * sx, ly = d[2] * sy, c = Math.cos(r), s = Math.sin(r), k = (d[3] / 100) * ACC_UNIT, face = sx < 0 ? -1 : 1, flip = (d[5] & 1 ? -1 : 1) * face;
  return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c, sx: Math.abs(sx) * k * flip, sy: Math.abs(sy) * k, rot: r + (d[4] * Math.PI / 180) * face };
}
/** キャンバスにアクセサリーを描く（前か後ろか: back=true で後ろの物だけ） */
export function drawDecos(g: CanvasRenderingContext2D, deco: Deco[], cx: number, cy: number, sx: number, sy: number, r: number, back: boolean) {
  for (const d of deco) {
    if (!!(d[5] & 2) !== back) continue;
    const t = decoAt(d, cx, cy, sx, sy, r);
    g.save(); g.translate(t.x, t.y); g.rotate(t.rot); g.scale(t.sx, t.sy); g.drawImage(accCanvas(d[0]), -48, -48); g.restore();
  }
}
/** Phaser 用: ペット1匹（絵・影・光・粒・気持ちのマーク）。owner が消えたら destroy */
export interface PetInst { id: number; update(dt: number, x: number, y: number, rot: number, moving: boolean, alpha: number): void; destroy(): void; /** 名前（空なら出さない） */ setName(n: string): void; /** 付けているアクセサリー */ setDeco(d: Deco[]): void; /** エモートをする */ emote(id: number): void }
const PET_SCALE = 0.34;   // 128px の絵を約44px で表示
export function makePet(scene: Phaser.Scene, id: number): PetInst | null {
  const d = petDef(id); if (!d) return null;
  const sim = new PetSim(id, [0.3, 0.55, 0.8, 1][settings.gfx.particles] ?? 0.8);
  const kOpen = petKey(scene, id), kBlink = petKey(scene, id, true);
  const shadow = scene.add.image(0, 0, kOpen).setDepth(3.75).setTintFill(0x000000);
  const glow = d.tier >= 3 ? scene.add.image(0, 0, 'glow').setDepth(3.8).setBlendMode(Phaser.BlendModes.ADD).setTint(sim.glow) : null;
  const img = scene.add.image(0, 0, kOpen).setDepth(3.9).setScale(PET_SCALE);
  const g = scene.add.graphics().setDepth(3.85).setBlendMode(Phaser.BlendModes.ADD);
  const emos: Phaser.GameObjects.Image[] = [];
  let label: Phaser.GameObjects.Text | null = null, nm = '', decoKey = '', decoImgs: { d: Deco; img: Phaser.GameObjects.Image }[] = [];
  return {
    id,
    emote(id: number) { sim.emote(id); },
    setDeco(d: Deco[]) {
      const k = JSON.stringify(d); if (k === decoKey) return; decoKey = k;
      for (const o of decoImgs) o.img.destroy();
      decoImgs = d.map(x => ({ d: x, img: scene.add.image(0, 0, accKey(scene, x[0])).setDepth(x[5] & 2 ? 3.88 : 3.92) }));
    },
    setName(n: string) {
      if (n === nm) return; nm = n; label?.destroy(); label = null;
      if (n) label = scene.add.text(0, 0, n, { fontSize: '11px', color: '#e8f4ff', fontFamily: 'sans-serif', stroke: '#000', strokeThickness: 3, resolution: Math.min(3, devicePixelRatio || 1) }).setOrigin(0.5, 0).setDepth(6.9);
    },
    update(dt, x, y, rot, _moving, alpha) {
      sim.update(dt, x, y, rot);
      const v = scene.cameras.main.worldView, on = sim.x > v.x - 200 && sim.x < v.right + 200 && sim.y > v.y - 200 && sim.y < v.bottom + 200 && alpha > 0.02;
      img.setVisible(on); shadow.setVisible(on); g.clear(); glow?.setVisible(on); label?.setVisible(on && settings.gfx.names);
      for (const o of decoImgs) o.img.setVisible(on);
      for (const e of emos) e.setVisible(false);
      if (!on) return;
      const sx = PET_SCALE * sim.sx * sim.face, sy = PET_SCALE * sim.sy, r = sim.tilt + sim.spin;
      img.setTexture(sim.blink ? kBlink : kOpen).setPosition(sim.x + sim.jx, sim.y + sim.jy).setScale(sx, sy).setRotation(r).setAlpha(alpha);
      shadow.setTexture(img.texture.key).setPosition(sim.x + 3, sim.y + 7).setScale(sx, sy).setRotation(r).setAlpha(0.3 * alpha);
      label?.setPosition(sim.x, sim.y + 22).setAlpha(alpha);
      for (const o of decoImgs) { const t = decoAt(o.d, sim.x + sim.jx, sim.y + sim.jy, sx, sy, r); o.img.setPosition(t.x, t.y).setScale(t.sx, t.sy).setRotation(t.rot).setAlpha(alpha); }
      glow?.setPosition(sim.x, sim.y).setScale(1.3 + 0.12 * Math.sin(sim.t * 3)).setAlpha(0.32 * alpha);
      for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle(q.c, k * alpha); g.fillCircle(q.x, q.y, q.r * (0.4 + 0.6 * k)); }
      sim.emos.forEach((q, i) => { const o = emos[i] ?? (emos[i] = scene.add.image(0, 0, emoKey(scene, q.e)).setDepth(7)); const k = q.life / q.max; o.setTexture(emoKey(scene, q.e)).setVisible(true).setPosition(q.x, q.y).setAlpha(Math.min(1, k * 2) * alpha).setScale(0.7 + 0.3 * (1 - k)); });
    },
    destroy() { sim.dispose(); label?.destroy(); for (const o of decoImgs) o.img.destroy(); img.destroy(); shadow.destroy(); g.destroy(); glow?.destroy(); for (const e of emos) e.destroy(); },
  };
}

/** キャンバスのプレビュー（ペット画面）。機体が飛んだり止まったりする周りでペットが動く。止める関数を返す */
export function startPetPreview(cv: HTMLCanvasElement, id: number, ship: HTMLCanvasElement | HTMLImageElement | null, buddyId = -1, deco: () => Deco[] = () => []): () => void {
  const g = cv.getContext('2d')!, sim = new PetSim(id, 1), W = cv.width, H = cv.height;
  const buddy = buddyId >= 0 ? new PetSim(buddyId, 1) : null, bx0 = W * 0.82, by0 = H * 0.42;   // 止まると、近くにいるほかのペットと性格どおりに遊ぶ
  let last = performance.now(), raf = 0, alive = true, tt = 0, x = W / 2, y = H / 2, rot = 0;
  const frame = (now: number) => {
    if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; tt += dt;
    if (tt % 10 < 6) { const a = tt * 0.9, nx = W / 2 + Math.cos(a) * W * 0.22, ny = H / 2 + Math.sin(a * 2) * H * 0.16; rot = Math.atan2(ny - y, nx - x) || rot; x = nx; y = ny; }   // 6秒飛んで4秒止まる（止まると遊ぶ）
    sim.update(dt, x, y, rot); buddy?.update(dt, bx0, by0, Math.PI);
    g.clearRect(0, 0, W, H);
    if (ship) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(ship, -40, -40, 80, 80); g.restore(); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle = `rgba(${(q.c >> 16) & 255},${(q.c >> 8) & 255},${q.c & 255},${k})`; g.beginPath(); g.arc(q.x, q.y, q.r * (0.4 + 0.6 * k), 0, 7); g.fill(); }
    if (sim.def.tier >= 3) { const r = 34, q = g.createRadialGradient(sim.x, sim.y, 0, sim.x, sim.y, r), c = sim.glow; q.addColorStop(0, `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},.35)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(sim.x, sim.y, r, 0, 7); g.fill(); }
    g.restore();
    for (const P0 of buddy ? [buddy, sim] : [sim]) {
      const im = paintPet(P0.def.id, 128, P0.blink), dk = P0 === sim ? deco() : [], psx = P0.face * P0.sx * 0.46, psy = P0.sy * 0.46, pr = P0.tilt + P0.spin;
      if (dk.length) drawDecos(g, dk, P0.x + P0.jx, P0.y + P0.jy, psx, psy, pr, true);
      g.save(); g.globalAlpha = P0 === buddy ? 0.85 : 1; g.translate(P0.x + P0.jx, P0.y + P0.jy); g.rotate(pr); g.scale(psx, psy); g.drawImage(im, -64, -64); g.restore();
      if (dk.length) drawDecos(g, dk, P0.x + P0.jx, P0.y + P0.jy, psx, psy, pr, false);
    }
    for (const q of [...sim.emos, ...(buddy?.emos ?? [])]) { const k = q.life / q.max; g.globalAlpha = Math.min(1, k * 2); g.drawImage(emoCanvas(q.e), q.x - 12, q.y - 12, 24, 24); g.globalAlpha = 1; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); sim.dispose(); buddy?.dispose(); };
}
