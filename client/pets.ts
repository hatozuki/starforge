/**
 * ペット（機体についてくる見た目だけの仲間）。100種 = 形20 × 色違い5（shared/progress.ts の PETS）。
 *  - 絵はキャンバスで 128px で描く（金属の陰影・発光部・パネル線・つやで、宇宙SFの世界に合う質感に）
 *  - 動き: 機体を基準にした位置をなめらかに追う（速く飛んでもガクガクしない）。止まると周りで遊び、
 *    ときどきレアな動き（宙返り・昼寝・ダンス・スキャン・火を吹く…）。近くにほかのペットがいると一緒に遊ぶ
 *  - 攻略や戦闘には何の効果もない
 */
import Phaser from 'phaser';
import { petDef, type PetDef, type PetShape } from '../shared/progress';
import { settings } from './settings';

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
/** 気持ちのマーク（♪・♥・z・！・✦）の絵 */
type Emo = 'note' | 'heart' | 'zz' | 'bang' | 'spark';
const emoCache = new Map<Emo, HTMLCanvasElement>();
function emoCanvas(e: Emo) {
  const hit = emoCache.get(e); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!;
  g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(5,8,16,.9)';
  const t = { note: '♪', heart: '♥', zz: 'z', bang: '!', spark: '✦' }[e], col = { note: '#9fe6ff', heart: '#ff7ab0', zz: '#d8e4ff', bang: '#ffd36a', spark: '#fff2a0' }[e];
  g.strokeText(t, 16, 17); g.fillStyle = col; g.fillText(t, 16, 17); emoCache.set(e, c); return c;
}
function emoKey(scene: Phaser.Scene, e: Emo) { const k = `pemo_${e}`; if (!scene.textures.exists(k)) scene.textures.addCanvas(k, emoCanvas(e)); return k; }

// =====================================================================
// 動き（ゲーム画面とプレビューで同じ計算）
// =====================================================================
interface PPt { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number }
interface PEmo { e: Emo; x: number; y: number; life: number; max: number }
/** 動いている全ペット（近くのペット同士で遊ぶため） */
const live = new Set<PetSim>();
type Act = 'none' | 'loop' | 'flip' | 'nap' | 'dance' | 'scan' | 'roll' | 'zoom' | 'fire' | 'play';
/**
 * 1匹ぶんの動き。位置は「機体からのずれ」をなめらかに追うので、機体がどんなに速く動いてもぴったりついてくる。
 * 機体が止まっていると周りで遊び、ときどきレアな動きをする
 */
export class PetSim {
  x = 0; y = 0; t = Math.random() * 10; face = 1; tilt = 0; sx = 1; sy = 1; spin = 0; blink = false; act: Act = 'none';
  pts: PPt[] = []; emos: PEmo[] = []; private nextBlink = 2 + Math.random() * 3; private emit = 0;
  private ox = -50; private oy = 20; private vxs = 0; private vys = 0; private px = NaN; private py = NaN; private hx = 0; private hy = 0;
  private still = 0; private wanderT = 0; private actT = 0; private actLen = 0; private nextRare = 6 + Math.random() * 10; private wx = -50; private wy = 20; private emoT = 0; private zipT = 0;
  readonly def: PetDef; readonly glow: number; readonly glow2: number;
  /** 持ち主の位置（ほかのペットとの遊び用） */ ownerX = 0; ownerY = 0;
  constructor(id: number, public quality = 1) { this.def = petDef(id)!; const c = petColors(this.def); this.glow = c.glow; this.glow2 = c.glow2; live.add(this); }
  dispose() { live.delete(this); }
  private start(a: Act, len: number) { this.act = a; this.actT = 0; this.actLen = len; this.hx = this.ox; this.hy = this.oy; }
  private emo(e: Emo, n = 1) { for (let i = 0; i < n; i++) this.emos.push({ e, x: this.x + (Math.random() - 0.5) * 14, y: this.y - 18 - i * 8, life: 1.4, max: 1.4 }); }
  update(dt: number, ox: number, oy: number, rot: number) {
    const d = this.def; dt = Math.min(dt, 0.1); this.t += dt; const t = this.t;
    this.ownerX = ox; this.ownerY = oy;
    // 持ち主の速さ（ゆれを取るために平らにならす）。ワープなど大きく飛んだら測り直し
    if (Number.isNaN(this.px) || Math.hypot(ox - this.px, oy - this.py) > 600) { this.px = ox; this.py = oy; this.vxs = this.vys = 0; }
    const ivx = (ox - this.px) / Math.max(dt, 1e-3), ivy = (oy - this.py) / Math.max(dt, 1e-3); this.px = ox; this.py = oy;
    const kv = 1 - Math.exp(-dt * 5); this.vxs += (ivx - this.vxs) * kv; this.vys += (ivy - this.vys) * kv;
    const spd = Math.hypot(this.vxs, this.vys), moving = spd > 60;
    this.still = moving ? 0 : this.still + dt;
    const bx = spd > 20 ? -this.vxs / spd : -Math.cos(rot), by = spd > 20 ? -this.vys / spd : -Math.sin(rot), sxv = -by, syv = bx;
    // ---- 近くのほかのペット（ほかの機体の子）と遊ぶ ----
    let pal: PetSim | null = null;
    if (!moving) for (const o of live) if (o !== this && Math.hypot(o.ownerX - ox, o.ownerY - oy) > 20 && Math.hypot(o.x - this.x, o.y - this.y) < 220) { pal = o; break; }
    // ---- レアな動きを決める ----
    this.nextRare -= dt;
    if (this.act !== 'none') { this.actT += dt; if (this.actT >= this.actLen || (this.act === 'play' && !pal) || (moving && ['nap', 'dance', 'loop', 'scan', 'fire', 'flip', 'play'].includes(this.act))) this.act = 'none'; }
    else if (pal && this.still > 1) { this.start('play', 4 + Math.random() * 3); this.emo(Math.random() < 0.5 ? 'heart' : 'note'); }
    else if (this.nextRare <= 0) {
      this.nextRare = 8 + Math.random() * 14;
      const r = Math.random();
      if (moving) this.start(r < 0.5 ? 'roll' : 'zoom', r < 0.5 ? 0.8 : 1.2);
      else if (this.still > 2) {
        const pool: Act[] = ['loop', 'flip', 'dance', 'nap', d.kind === 'dragon' ? 'fire' : 'scan'];
        const a = pool[Math.floor(Math.random() * pool.length)]; this.start(a, a === 'nap' ? 6 : a === 'dance' ? 3 : a === 'loop' ? 2.2 : 1.4);
        if (a === 'dance') this.emo('note', 2); if (a === 'flip') this.emo('spark'); if (a === 'scan') this.emo('bang');
      }
    }
    // ---- 目標の「機体からのずれ」 ----
    let tx: number, ty: number, stiff: number;
    if (moving) {   // ついてくる位置（形ごと）: 後ろ・斜め後ろ・周りを回る
      if (d.motion === 'orbit') { const a = t * 1.8; tx = Math.cos(a) * 56; ty = Math.sin(a) * 56; stiff = 8; }
      else if (d.motion === 'zip') { this.zipT -= dt; if (this.zipT <= 0) { this.zipT = 0.6 + Math.random() * 0.6; this.wx = (Math.random() - 0.5) * 90; this.wy = (Math.random() - 0.5) * 90; } tx = bx * 50 + this.wx * 0.6; ty = by * 50 + this.wy * 0.6; stiff = 6; }
      else { const side = d.motion === 'hover' ? 30 : d.motion === 'bob' ? -30 : d.motion === 'drift' ? 16 * Math.sin(t * 0.8) : 0, back = d.motion === 'follow' ? 64 : 54; tx = bx * back + sxv * side; ty = by * back + syv * side; stiff = d.motion === 'drift' ? 3 : 5; }
      tx += Math.sin(t * 2.1) * 4; ty += Math.cos(t * 1.7) * 4;
      if (this.act === 'zoom') { const kz = Math.sin((this.actT / this.actLen) * Math.PI); tx -= bx * 160 * kz; ty -= by * 160 * kz; stiff = 10; }   // 前へ飛び出してから戻る
    } else {        // 止まっている: 周りをうろうろ（時々別の場所へ）
      this.wanderT -= dt;
      if (this.wanderT <= 0) { this.wanderT = 1.2 + Math.random() * 1.8; const a = Math.random() * Math.PI * 2, r = 52 + Math.random() * 46; this.wx = Math.cos(a) * r; this.wy = Math.sin(a) * r; }
      tx = this.wx; ty = this.wy + Math.sin(t * 3) * 4; stiff = 2.5;
      if (this.act === 'loop') { const a = (this.actT / this.actLen) * Math.PI * 2; tx = Math.cos(a) * 84; ty = Math.sin(a) * 84; stiff = 10; }
      if (this.act === 'nap') { tx = this.hx; ty = this.hy + Math.sin(t * 1.2) * 2; stiff = 2; }
      if (this.act === 'dance') { tx = this.hx + Math.sin(this.actT * 10) * 10; ty = this.hy - Math.abs(Math.sin(this.actT * 8)) * 16; stiff = 14; }
      if (this.act === 'play' && pal) {   // 相手のペットとの真ん中あたりをくるくる回る
        const mx = (pal.x + this.x) / 2 - ox, my = (pal.y + this.y) / 2 - oy, a = t * 3 + (this.def.id <= pal.def.id ? 0 : Math.PI);
        tx = mx + Math.cos(a) * 26; ty = my + Math.sin(a) * 18; stiff = 5;
        this.emoT -= dt; if (this.emoT <= 0) { this.emoT = 0.9 + Math.random(); this.emo(Math.random() < 0.6 ? 'heart' : 'note'); }
      }
    }
    { const dd = Math.hypot(tx, ty) || 1; if (dd < 46) { tx = (tx / dd) * 46; ty = (ty / dd) * 46; } }   // 機体に重ならない
    const k = 1 - Math.exp(-stiff * dt), pox = this.ox;
    this.ox += (tx - this.ox) * k; this.oy += (ty - this.oy) * k;
    this.x = ox + this.ox; this.y = oy + this.oy;
    // 向き: 機体が動いている時は進む向き、止まっている時は自分の動く向き
    const fv = moving ? this.vxs : (this.ox - pox) / Math.max(dt, 1e-3); if (Math.abs(fv) > 15) this.face = fv < 0 ? -1 : 1;
    this.tilt = moving ? Math.max(-0.3, Math.min(0.3, this.vys / 1600)) * this.face : Math.sin(t * 1.3) * 0.06;
    this.sx = 1; this.sy = 1; this.spin = 0;
    if (d.kind === 'slime' || d.motion === 'bob') { const q = Math.sin(t * 8) * 0.07; this.sx = 1 + q; this.sy = 1 - q; }
    if (d.kind === 'jelly') { const q = Math.sin(t * 3) * 0.09; this.sx = 1 - q; this.sy = 1 + q; }
    if (!moving && (d.kind === 'cube' || d.kind === 'star')) this.tilt = Math.sin(t * 2) * 0.25;
    if (this.act === 'flip' || this.act === 'roll') this.spin = (this.actT / this.actLen) * Math.PI * 2 * this.face;
    if (this.act === 'nap') { this.tilt = 0.25 * this.face; this.emoT -= dt; if (this.emoT <= 0) { this.emoT = 0.8; this.emo('zz'); } }
    if (this.act === 'scan' && this.pts.length < 60 && Math.random() < dt * 20) { const a = Math.random() * Math.PI * 2; this.pts.push({ x: this.x, y: this.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.4, max: 0.4, r: 2, c: this.glow }); }
    // まばたき（昼寝中はずっと閉じる）
    this.nextBlink -= dt; this.blink = this.act === 'nap' || this.nextBlink < 0.12; if (this.nextBlink < 0) this.nextBlink = 2 + Math.random() * 3.5;
    // 粒: エピック以上は光の粒、レジェンダリーは光の航跡、ミシックは七色の星
    for (let i = this.pts.length - 1; i >= 0; i--) { const q = this.pts[i]; q.life -= dt; if (q.life <= 0) { this.pts.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; }
    for (let i = this.emos.length - 1; i >= 0; i--) { const q = this.emos[i]; q.life -= dt; q.y -= 22 * dt; if (q.life <= 0) this.emos.splice(i, 1); }
    this.emit += dt; const every = d.tier >= 4 ? 0.035 : d.tier >= 3 ? 0.05 : 0.16;
    if (d.tier >= 2 && this.emit > every / Math.max(0.3, this.quality) && this.pts.length < 70) {
      this.emit = 0; const R = Math.random, c = d.tier >= 4 ? hslNum(d.hue + R() * 360, 100, 70) : R() < 0.5 ? this.glow : this.glow2;
      if (d.tier >= 3 && moving) this.pts.push({ x: this.x + (R() - 0.5) * 8, y: this.y + (R() - 0.5) * 8, vx: -this.vxs * 0.1 + (R() - 0.5) * 20, vy: -this.vys * 0.1 + (R() - 0.5) * 20, life: 0.6, max: 0.6, r: d.tier >= 4 ? 2.8 : 2.2, c });
      else this.pts.push({ x: this.x + (R() - 0.5) * 30, y: this.y + (R() - 0.5) * 30, vx: 0, vy: -12, life: 0.9, max: 0.9, r: 1.8, c });
    }
    if (d.kind === 'dragon' && (this.act === 'fire' || (d.tier >= 1 && Math.random() < dt * 0.15))) for (let i = 0; i < (this.act === 'fire' ? 3 : 6); i++) this.pts.push({ x: this.x + this.face * 18, y: this.y - 2, vx: this.face * (90 + Math.random() * 60), vy: (Math.random() - 0.5) * 40, life: 0.4, max: 0.4, r: 3, c: Math.random() < 0.5 ? 0xff7a1f : 0xffd36a });
  }
}

/** Phaser 用: ペット1匹（絵・影・光・粒・気持ちのマーク）。owner が消えたら destroy */
export interface PetInst { id: number; update(dt: number, x: number, y: number, rot: number, moving: boolean, alpha: number): void; destroy(): void }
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
  return {
    id,
    update(dt, x, y, rot, _moving, alpha) {
      sim.update(dt, x, y, rot);
      const v = scene.cameras.main.worldView, on = sim.x > v.x - 200 && sim.x < v.right + 200 && sim.y > v.y - 200 && sim.y < v.bottom + 200 && alpha > 0.02;
      img.setVisible(on); shadow.setVisible(on); g.clear(); glow?.setVisible(on);
      for (const e of emos) e.setVisible(false);
      if (!on) return;
      const sx = PET_SCALE * sim.sx * sim.face, sy = PET_SCALE * sim.sy, r = sim.tilt + sim.spin;
      img.setTexture(sim.blink ? kBlink : kOpen).setPosition(sim.x, sim.y).setScale(sx, sy).setRotation(r).setAlpha(alpha);
      shadow.setTexture(img.texture.key).setPosition(sim.x + 3, sim.y + 7).setScale(sx, sy).setRotation(r).setAlpha(0.3 * alpha);
      glow?.setPosition(sim.x, sim.y).setScale(1.3 + 0.12 * Math.sin(sim.t * 3)).setAlpha(0.32 * alpha);
      for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle(q.c, k * alpha); g.fillCircle(q.x, q.y, q.r * (0.4 + 0.6 * k)); }
      sim.emos.forEach((q, i) => { const o = emos[i] ?? (emos[i] = scene.add.image(0, 0, emoKey(scene, q.e)).setDepth(7)); const k = q.life / q.max; o.setTexture(emoKey(scene, q.e)).setVisible(true).setPosition(q.x, q.y).setAlpha(Math.min(1, k * 2) * alpha).setScale(0.7 + 0.3 * (1 - k)); });
    },
    destroy() { sim.dispose(); img.destroy(); shadow.destroy(); g.destroy(); glow?.destroy(); for (const e of emos) e.destroy(); },
  };
}

/** キャンバスのプレビュー（ペット画面）。機体が飛んだり止まったりする周りでペットが動く。止める関数を返す */
export function startPetPreview(cv: HTMLCanvasElement, id: number, ship: HTMLCanvasElement | HTMLImageElement | null): () => void {
  const g = cv.getContext('2d')!, sim = new PetSim(id, 1), W = cv.width, H = cv.height;
  let last = performance.now(), raf = 0, alive = true, tt = 0, x = W / 2, y = H / 2, rot = 0;
  const frame = (now: number) => {
    if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; tt += dt;
    if (tt % 10 < 6) { const a = tt * 0.9, nx = W / 2 + Math.cos(a) * W * 0.22, ny = H / 2 + Math.sin(a * 2) * H * 0.16; rot = Math.atan2(ny - y, nx - x) || rot; x = nx; y = ny; }   // 6秒飛んで4秒止まる（止まると遊ぶ）
    sim.update(dt, x, y, rot);
    g.clearRect(0, 0, W, H);
    if (ship) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(ship, -40, -40, 80, 80); g.restore(); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const q of sim.pts) { const k = q.life / q.max; g.fillStyle = `rgba(${(q.c >> 16) & 255},${(q.c >> 8) & 255},${q.c & 255},${k})`; g.beginPath(); g.arc(q.x, q.y, q.r * (0.4 + 0.6 * k), 0, 7); g.fill(); }
    if (sim.def.tier >= 3) { const r = 34, q = g.createRadialGradient(sim.x, sim.y, 0, sim.x, sim.y, r), c = sim.glow; q.addColorStop(0, `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},.35)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(sim.x, sim.y, r, 0, 7); g.fill(); }
    g.restore();
    const im = paintPet(id, 128, sim.blink);
    g.save(); g.translate(sim.x, sim.y); g.rotate(sim.tilt + sim.spin); g.scale(sim.face * sim.sx * 0.46, sim.sy * 0.46); g.drawImage(im, -64, -64); g.restore();
    for (const q of sim.emos) { const k = q.life / q.max; g.globalAlpha = Math.min(1, k * 2); g.drawImage(emoCanvas(q.e), q.x - 12, q.y - 12, 24, 24); g.globalAlpha = 1; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); sim.dispose(); };
}
