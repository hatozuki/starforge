// アイテムのアイコン（64×64）。画像ファイルを使わず、起動時にキャンバスで描いて使い回す
const cache = new Map<string, string>();
type G = CanvasRenderingContext2D;

const grad = (g: G, y0: number, y1: number, a: string, b: string) => { const x = g.createLinearGradient(0, y0, 0, y1); x.addColorStop(0, a); x.addColorStop(1, b); return x; };
const poly = (g: G, pts: number[][]) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); };
const outline = (g: G, w = 2.5) => { g.lineWidth = w; g.strokeStyle = 'rgba(5,8,16,.9)'; g.stroke(); };
const glow = (g: G, x: number, y: number, r: number, c: string) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };

function rock(g: G, base: string, light: string, dark: string, gems?: string) {
  poly(g, [[14, 40], [12, 26], [22, 14], [38, 12], [52, 22], [54, 40], [42, 52], [24, 52]]);
  g.fillStyle = grad(g, 12, 52, light, dark); g.fill(); outline(g);
  g.fillStyle = base; poly(g, [[22, 14], [38, 12], [34, 26], [20, 28]]); g.fill();
  if (gems) { g.fillStyle = gems; for (const [x, y] of [[30, 36], [42, 30], [22, 40]]) { poly(g, [[x, y - 5], [x + 4, y], [x, y + 5], [x - 4, y]]); g.fill(); } }
}
function crystal(g: G) {
  glow(g, 32, 34, 28, 'rgba(90,220,255,.45)');
  for (const [x, h, c] of [[22, 26, '#4fd0ff'], [36, 36, '#9ff0ff'], [46, 22, '#3aa8e8']] as const) {
    poly(g, [[x - 7, 52], [x - 7, 52 - h], [x, 52 - h - 10], [x + 7, 52 - h], [x + 7, 52]]);
    g.fillStyle = grad(g, 52 - h - 10, 52, '#ffffff', c); g.fill(); outline(g, 2);
  }
}
function gear(g: G, c1: string, c2: string) {
  g.save(); g.translate(32, 32); g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? 16 : 22; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fillStyle = grad(g, -22, 22, c1, c2); g.fill(); outline(g);
  g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#1a2230'; g.fill(); g.restore();
  g.strokeStyle = 'rgba(255,140,60,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(44, 12); g.lineTo(52, 20); g.stroke();
}
function chipBoard(g: G, body: string, pin: string, mark?: string, markColor = '#fff') {
  g.fillStyle = pin; for (let i = 0; i < 4; i++) { g.fillRect(18 + i * 8, 8, 4, 8); g.fillRect(18 + i * 8, 48, 4, 8); g.fillRect(8, 18 + i * 8, 8, 4); g.fillRect(48, 18 + i * 8, 8, 4); }
  g.beginPath(); g.roundRect(14, 14, 36, 36, 5); g.fillStyle = grad(g, 14, 50, body, '#111823'); g.fill(); outline(g);
  if (mark) { g.fillStyle = markColor; g.font = `bold ${mark.length > 1 ? 16 : 20}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(mark, 32, 33); }
}
function plate(g: G) {
  for (let i = 2; i >= 0; i--) { g.beginPath(); g.roundRect(10 + i * 3, 18 + i * 6, 42, 14, 3); g.fillStyle = grad(g, 18 + i * 6, 32 + i * 6, '#e4ebf2', '#7d8a96'); g.fill(); outline(g, 2); }
}
function circuit(g: G) {
  g.beginPath(); g.roundRect(8, 14, 48, 36, 4); g.fillStyle = grad(g, 14, 50, '#3fbf6a', '#176b35'); g.fill(); outline(g);
  g.strokeStyle = '#ffd36a'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 24); g.lineTo(28, 24); g.lineTo(32, 30); g.lineTo(50, 30); g.moveTo(14, 40); g.lineTo(36, 40); g.lineTo(40, 36); g.stroke();
  g.fillStyle = '#20252e'; g.fillRect(36, 18, 12, 9); g.fillRect(18, 33, 10, 8);
}
function orb(g: G) {
  glow(g, 32, 32, 30, 'rgba(255,120,80,.55)');
  g.beginPath(); g.arc(32, 32, 16, 0, 7); const q = g.createRadialGradient(27, 26, 2, 32, 32, 16); q.addColorStop(0, '#fff6d0'); q.addColorStop(0.4, '#ffb547'); q.addColorStop(1, '#c0392b'); g.fillStyle = q; g.fill(); outline(g);
  g.strokeStyle = '#7a8796'; g.lineWidth = 4; g.beginPath(); g.ellipse(32, 32, 24, 8, -0.5, 0, 7); g.stroke();
}
function missile(g: G, n = 1) {
  for (let k = 0; k < n; k++) {
    g.save(); g.translate(18 + k * 14, 32 + (k % 2 ? 6 : -6)); g.rotate(-Math.PI / 4 - 0.2);
    poly(g, [[0, -22], [6, -12], [6, 14], [-6, 14], [-6, -12]]); g.fillStyle = grad(g, -22, 14, '#eef2f6', '#7d8a96'); g.fill(); outline(g, 2);
    g.fillStyle = '#ff5d5d'; g.fillRect(-6, -14, 12, 5);
    g.fillStyle = '#55606c'; poly(g, [[-6, 6], [-12, 16], [-6, 14]]); g.fill(); poly(g, [[6, 6], [12, 16], [6, 14]]); g.fill();
    g.restore();
  }
}
function mine(g: G) {
  g.strokeStyle = '#3a4250'; g.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(32 + Math.cos(a) * 12, 34 + Math.sin(a) * 12); g.lineTo(32 + Math.cos(a) * 22, 34 + Math.sin(a) * 22); g.stroke(); }
  g.beginPath(); g.arc(32, 34, 15, 0, 7); g.fillStyle = grad(g, 19, 49, '#5a6270', '#1c2028'); g.fill(); outline(g);
  glow(g, 32, 34, 9, 'rgba(255,80,80,.9)'); g.fillStyle = '#ff5d5d'; g.beginPath(); g.arc(32, 34, 4, 0, 7); g.fill();
}
function gun(g: G, barrels: number, body: string, accent: string) {
  g.beginPath(); g.roundRect(10, 26, 26, 18, 4); g.fillStyle = grad(g, 26, 44, body, '#2a313c'); g.fill(); outline(g);
  for (let i = 0; i < barrels; i++) { const y = 30 + i * (barrels > 1 ? 10 / (barrels - 1) : 0) - (barrels > 1 ? 0 : -4); g.beginPath(); g.roundRect(34, y, 22, barrels > 1 ? 4 : 6, 2); g.fillStyle = '#9aa7b8'; g.fill(); outline(g, 1.5); }
  g.fillStyle = accent; g.fillRect(14, 30, 8, 4); glow(g, 58, 34, 8, accent);
  g.fillStyle = '#20252e'; g.fillRect(16, 42, 8, 10);
}
function launcher(g: G) { g.beginPath(); g.roundRect(8, 22, 34, 22, 5); g.fillStyle = grad(g, 22, 44, '#9aa7b8', '#3a4654'); g.fill(); outline(g); for (const y of [26, 34]) { g.beginPath(); g.arc(42, y + 2, 4, 0, 7); g.fillStyle = '#ff5d5d'; g.fill(); outline(g, 1.5); } g.fillStyle = '#20252e'; g.fillRect(14, 44, 10, 8); }
function bolt(g: G) { glow(g, 32, 32, 28, 'rgba(120,200,255,.5)'); poly(g, [[36, 6], [16, 36], [30, 36], [24, 58], [48, 26], [34, 26], [42, 6]]); g.fillStyle = grad(g, 6, 58, '#ffffff', '#4fb3ff'); g.fill(); outline(g); }
function sparkle(g: G) { glow(g, 32, 32, 26, 'rgba(255,220,120,.6)'); g.save(); g.translate(32, 32); poly(g, [[0, -24], [6, -6], [24, 0], [6, 6], [0, 24], [-6, 6], [-24, 0], [-6, -6]]); g.fillStyle = '#ffe08a'; g.fill(); outline(g, 2); g.restore(); }
function shield(g: G) { glow(g, 32, 32, 28, 'rgba(127,212,255,.45)'); poly(g, [[32, 8], [52, 16], [50, 36], [32, 56], [14, 36], [12, 16]]); g.fillStyle = grad(g, 8, 56, '#bfe9ff', '#2a6fb0'); g.fill(); outline(g); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 14); g.lineTo(32, 48); g.stroke(); }
function engine(g: G, tuned: boolean) {
  g.beginPath(); g.roundRect(12, 18, 28, 28, 6); g.fillStyle = grad(g, 18, 46, tuned ? '#ffcf7a' : '#c9d3dc', '#3c4650'); g.fill(); outline(g);
  poly(g, [[40, 22], [54, 16], [54, 48], [40, 42]]); g.fillStyle = '#4a5462'; g.fill(); outline(g);
  glow(g, 56, 32, 10, tuned ? 'rgba(255,150,60,.9)' : 'rgba(255,210,120,.7)');
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; for (const y of [26, 32, 38]) { g.beginPath(); g.moveTo(16, y); g.lineTo(36, y); g.stroke(); }
}
function booster(g: G, hi: boolean) {
  const fl = g.createLinearGradient(30, 0, 62, 0); fl.addColorStop(0, hi ? '#ffffff' : '#fff6d0'); fl.addColorStop(0.4, hi ? '#7fd4ff' : '#ffb547'); fl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fl; poly(g, [[34, 24], [62, 32], [34, 40]]); g.fill();
  g.beginPath(); g.roundRect(8, 20, 28, 24, 6); g.fillStyle = grad(g, 20, 44, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.fillStyle = hi ? '#4fb3ff' : '#ffb547'; g.fillRect(12, 28, 20, 8);
}
function cannon(g: G) {
  g.beginPath(); g.roundRect(8, 30, 30, 20, 4); g.fillStyle = grad(g, 30, 50, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(30, 30, 28, 10, 3); g.fillStyle = grad(g, 30, 40, '#e4ebf2', '#6d7a88'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(14, 20, 16, 12, 3); g.fillStyle = '#5a6270'; g.fill(); outline(g, 2); glow(g, 60, 35, 8, 'rgba(255,140,60,.8)');
}
function aimGun(g: G) {
  gun(g, 1, '#8fd0b0', '#5be37d');
  g.strokeStyle = '#ff5d5d'; g.lineWidth = 2.5; g.beginPath(); g.arc(46, 16, 9, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(46, 3); g.lineTo(46, 29); g.moveTo(33, 16); g.lineTo(59, 16); g.stroke();
}
function turnMod(g: G) {
  g.beginPath(); g.roundRect(12, 12, 40, 40, 8); g.fillStyle = grad(g, 12, 52, '#5a3a8a', '#1e1a33'); g.fill(); outline(g);
  g.strokeStyle = '#c9a8ff'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 12, -0.3, 4.6); g.stroke();
  poly(g, [[44, 22], [46, 34], [36, 28]]); g.fillStyle = '#c9a8ff'; g.fill();
}
function loadMod(g: G) {
  g.beginPath(); g.roundRect(12, 12, 40, 40, 8); g.fillStyle = grad(g, 12, 52, '#3a5a8a', '#1a2233'); g.fill(); outline(g);
  poly(g, [[22, 46], [42, 46], [38, 32], [26, 32]]); g.fillStyle = '#c9d3dc'; g.fill(); outline(g, 1.5);
  g.fillStyle = '#ffb547'; poly(g, [[32, 14], [40, 24], [35, 24], [35, 30], [29, 30], [29, 24], [24, 24]]); g.fill();
}
// ---------- 新しい素材 ----------
/** 銅鉱石: 赤茶色の岩に、緑青（ろくしょう）と光る銅の筋 */
function copperOre(g: G) {
  rock(g, '#b8734a', '#c98a5e', '#5a2f1c');
  g.strokeStyle = '#ffb27a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(18, 38); g.lineTo(28, 32); g.lineTo(34, 40); g.lineTo(46, 30); g.stroke();
  g.fillStyle = '#4fbf9a'; for (const [x, y, r] of [[40, 44, 3.5], [24, 22, 2.5], [48, 36, 2]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
}
/** チタン鉱石: 青みがかった灰色の岩に、金属光沢の結晶面 */
function titanOre(g: G) {
  rock(g, '#9fb4c8', '#b8c8d8', '#3a4656');
  for (const [x, y] of [[30, 36], [42, 28], [22, 42]]) {
    poly(g, [[x - 6, y + 2], [x - 2, y - 6], [x + 6, y - 4], [x + 4, y + 5]]);
    g.fillStyle = grad(g, y - 6, y + 5, '#ffffff', '#8fb0d0'); g.fill(); outline(g, 1.2);
  }
  glow(g, 44, 26, 8, 'rgba(200,230,255,.7)');
}
/** 生体組織: ぬめりのある有機的なかたまりと細胞 */
function bioTissue(g: G) {
  glow(g, 32, 34, 26, 'rgba(120,255,140,.3)');
  g.beginPath(); g.moveTo(14, 36); g.bezierCurveTo(10, 18, 30, 10, 40, 16); g.bezierCurveTo(56, 20, 56, 42, 44, 50); g.bezierCurveTo(32, 58, 16, 52, 14, 36); g.closePath();
  const q = g.createRadialGradient(28, 26, 2, 32, 34, 26); q.addColorStop(0, '#d8ffb0'); q.addColorStop(0.5, '#6fd36a'); q.addColorStop(1, '#1f5a2a'); g.fillStyle = q; g.fill(); outline(g);
  for (const [x, y, r] of [[26, 30, 5], [38, 26, 4], [40, 40, 6], [26, 44, 3.5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(30,90,40,.55)'; g.fill(); g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); }
}
/** プラズマジェル: 光る紫のジェルが入った小瓶 */
function plasmaGel(g: G) {
  glow(g, 32, 38, 26, 'rgba(200,100,255,.5)');
  g.beginPath(); g.roundRect(26, 8, 12, 8, 2); g.fillStyle = '#8a96a8'; g.fill(); outline(g, 2);
  g.beginPath(); g.moveTo(27, 16); g.lineTo(37, 16); g.lineTo(37, 22); g.bezierCurveTo(52, 28, 52, 56, 32, 56); g.bezierCurveTo(12, 56, 12, 28, 27, 22); g.closePath();
  g.fillStyle = 'rgba(200,230,255,.25)'; g.fill(); outline(g);
  g.save(); g.clip(); const q = g.createLinearGradient(0, 30, 0, 56); q.addColorStop(0, '#ff9ff0'); q.addColorStop(1, '#7a2ad8'); g.fillStyle = q; g.fillRect(10, 32, 44, 26);
  g.fillStyle = 'rgba(255,255,255,.7)'; for (const [x, y, r] of [[26, 42, 2.5], [36, 48, 1.8], [30, 37, 1.4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.restore();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(21, 34); g.quadraticCurveTo(20, 44, 24, 50); g.stroke();
}
/** 銅線: 巻いたコイル */
function copperWire(g: G) {
  g.beginPath(); g.ellipse(32, 32, 20, 22, 0, 0, 7); g.fillStyle = grad(g, 10, 54, '#5a3a2a', '#2a1a10'); g.fill(); outline(g);
  for (let i = 0; i < 7; i++) { const y = 16 + i * 5; g.beginPath(); g.ellipse(32, y, 18 - Math.abs(i - 3) * 1.5, 3, 0, 0, 7); g.strokeStyle = i % 2 ? '#d98a4a' : '#ffb27a'; g.lineWidth = 3; g.stroke(); }
  g.beginPath(); g.ellipse(32, 32, 6, 7, 0, 0, 7); g.fillStyle = '#1a1210'; g.fill();
  g.strokeStyle = '#ffb27a'; g.lineWidth = 3; g.beginPath(); g.moveTo(48, 46); g.quadraticCurveTo(56, 50, 58, 58); g.stroke();
}
/** チタン装甲板: 青みがかった厚い板とリベット */
function titanPlate(g: G) {
  for (let i = 1; i >= 0; i--) {
    poly(g, [[12 + i * 4, 18 + i * 10], [48 + i * 4, 14 + i * 10], [54 + i * 4, 26 + i * 10], [18 + i * 4, 30 + i * 10]]);
    g.fillStyle = grad(g, 14 + i * 10, 30 + i * 10, '#e6f0fa', '#5a7a96'); g.fill(); outline(g, 2);
    g.fillStyle = '#2a3a4a'; for (const [x, y] of [[18, 22], [46, 18], [50, 25], [22, 27]]) { g.beginPath(); g.arc(x + i * 4, y + i * 10, 1.6, 0, 7); g.fill(); }
  }
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(20, 34); g.lineTo(44, 30); g.stroke();
}
/** 蓄電セル: 縦長の電池と、残量の光 */
function powerCell(g: G) {
  glow(g, 32, 34, 24, 'rgba(90,255,180,.35)');
  g.beginPath(); g.roundRect(26, 6, 12, 6, 2); g.fillStyle = '#c9d3dc'; g.fill(); outline(g, 2);
  g.beginPath(); g.roundRect(18, 11, 28, 46, 5); g.fillStyle = grad(g, 11, 57, '#5a6270', '#1c2028'); g.fill(); outline(g);
  for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(22, 46 - i * 9, 20, 7, 2); g.fillStyle = i < 3 ? grad(g, 46 - i * 9, 53 - i * 9, '#b8ffda', '#2fcf7a') : 'rgba(255,255,255,.08)'; g.fill(); }
  g.fillStyle = '#ffe08a'; poly(g, [[34, 14], [28, 24], [32, 24], [30, 30], [36, 20], [32, 20]]); g.fill();
}
/** 生体ポリマー: 透明な容器に入った緑のゲル状の板 */
function bioPolymer(g: G) {
  for (let i = 2; i >= 0; i--) { g.beginPath(); g.roundRect(12 + i * 3, 16 + i * 8, 40, 14, 7); g.fillStyle = grad(g, 16 + i * 8, 30 + i * 8, '#c8ffc0', '#3a9a5a'); g.fill(); outline(g, 2); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.roundRect(18 + i * 3, 18 + i * 8, 20, 3, 1.5); g.fill(); }
  g.fillStyle = 'rgba(30,90,40,.6)'; for (const [x, y] of [[24, 42], [36, 44], [44, 40]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
}
/** サーボ機構: モーターと歯車と軸 */
function servo(g: G) {
  g.save(); g.translate(42, 24); g.beginPath();
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r = i % 2 ? 9 : 13; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fillStyle = grad(g, -13, 13, '#ffd88a', '#b07a2a'); g.fill(); outline(g, 2); g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fillStyle = '#2a2018'; g.fill(); g.restore();
  g.beginPath(); g.roundRect(8, 30, 34, 24, 5); g.fillStyle = grad(g, 30, 54, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(40, 38, 16, 8, 3); g.fillStyle = '#c9d3dc'; g.fill(); outline(g, 1.5);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (const x of [16, 22, 28, 34]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x, 50); g.stroke(); }
  g.fillStyle = '#4fb3ff'; g.fillRect(12, 46, 6, 4);
}
/** 収束レンズ: 金属の枠にはまった水色のレンズと、集まる光 */
function focusLens(g: G) {
  glow(g, 32, 32, 28, 'rgba(120,220,255,.45)');
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; for (const y of [22, 32, 42]) { g.beginPath(); g.moveTo(4, y); g.lineTo(32, 32); g.stroke(); }
  g.beginPath(); g.ellipse(32, 32, 10, 22, 0, 0, 7); g.fillStyle = grad(g, 10, 54, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.beginPath(); g.ellipse(32, 32, 6, 17, 0, 0, 7); const q = g.createRadialGradient(30, 26, 1, 32, 32, 17); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, '#9ff0ff'); q.addColorStop(1, '#2a8ad8'); g.fillStyle = q; g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 32); g.lineTo(60, 32); g.stroke(); glow(g, 58, 32, 7, 'rgba(255,255,255,.9)');
}
/** 量子プロセッサ: 光るコアを持つ紫のチップ */
function quantumProc(g: G) {
  chipBoard(g, '#2a1a5a', '#c9a8ff');
  glow(g, 32, 32, 16, 'rgba(200,140,255,.9)');
  g.strokeStyle = '#e0c8ff'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(32, 32, 11, 4, 0.6, 0, 7); g.stroke(); g.beginPath(); g.ellipse(32, 32, 11, 4, -0.6, 0, 7); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 3, 0, 7); g.fill();
}
/** シールド発生器: 台座の上に浮かぶ六角形のエネルギー膜 */
function shieldEmitter(g: G) {
  glow(g, 32, 26, 26, 'rgba(127,212,255,.5)');
  g.save(); g.translate(32, 24); g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; g.lineTo(Math.cos(a) * 18, Math.sin(a) * 16); } g.closePath();
  g.fillStyle = 'rgba(127,212,255,.3)'; g.fill(); g.strokeStyle = '#bfe9ff'; g.lineWidth = 2.5; g.stroke(); g.restore();
  g.beginPath(); g.roundRect(14, 44, 36, 12, 4); g.fillStyle = grad(g, 44, 56, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  poly(g, [[26, 44], [38, 44], [35, 34], [29, 34]]); g.fillStyle = '#5a6270'; g.fill(); outline(g, 1.5);
  glow(g, 32, 34, 6, 'rgba(255,255,255,.9)'); g.fillStyle = '#4fb3ff'; g.fillRect(18, 48, 4, 4); g.fillRect(42, 48, 4, 4);
}
/** スキンデータ: ホログラムの記録カードと、浮かぶ機体の影 */
function skinData(g: G) {
  glow(g, 32, 32, 30, 'rgba(255,211,106,.35)');
  g.beginPath(); g.roundRect(10, 14, 44, 34, 5);
  const q = g.createLinearGradient(10, 14, 54, 48); q.addColorStop(0, '#ff9ff0'); q.addColorStop(0.35, '#7fd4ff'); q.addColorStop(0.7, '#9fffb0'); q.addColorStop(1, '#ffd36a');
  g.fillStyle = q; g.fill(); outline(g);
  g.fillStyle = 'rgba(10,16,30,.55)'; g.beginPath(); g.roundRect(13, 17, 38, 28, 3); g.fill();
  g.fillStyle = '#ffffff'; poly(g, [[44, 31], [30, 24], [32, 29], [20, 27], [24, 31], [20, 35], [32, 33], [30, 38]]); g.fill();
  g.fillStyle = '#ffd36a'; g.fillRect(14, 50, 36, 3);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (const y of [20, 24, 40]) { g.beginPath(); g.moveTo(15, y); g.lineTo(28, y); g.stroke(); }
}
// ---------- 追加の部品・使うアイテム ----------
/** 色を変えたエンジン（本体の色・噴射の色） */
function engineC(g: G, body: string, flame: string, light = false) {
  g.beginPath(); g.roundRect(12, light ? 22 : 18, 28, light ? 20 : 28, 6); g.fillStyle = grad(g, 18, 46, body, '#2c3440'); g.fill(); outline(g);
  poly(g, [[40, 22], [54, 16], [54, 48], [40, 42]]); g.fillStyle = '#4a5462'; g.fill(); outline(g);
  glow(g, 57, 32, 11, flame);
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; for (const y of [27, 32, 37]) { g.beginPath(); g.moveTo(16, y); g.lineTo(36, y); g.stroke(); }
}
function boosterC(g: G, c1: string, c2: string, long = 28) {
  const fl = g.createLinearGradient(30, 0, 30 + long + 6, 0); fl.addColorStop(0, '#ffffff'); fl.addColorStop(0.4, c1); fl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fl; poly(g, [[34, 23], [34 + long, 32], [34, 41]]); g.fill();
  g.beginPath(); g.roundRect(8, 20, 28, 24, 6); g.fillStyle = grad(g, 20, 44, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.fillStyle = c2; g.fillRect(12, 28, 20, 8);
}
/** カスタム部品の箱（色・中の記号） */
function modBox(g: G, top: string, bottom: string, draw: (g: G) => void) {
  g.beginPath(); g.roundRect(12, 12, 40, 40, 8); g.fillStyle = grad(g, 12, 52, top, bottom); g.fill(); outline(g);
  g.save(); draw(g); g.restore();
}
function shieldC(g: G, c1: string, c2: string, glowC: string, mark?: (g: G) => void) {
  glow(g, 32, 32, 28, glowC); poly(g, [[32, 8], [52, 16], [50, 36], [32, 56], [14, 36], [12, 16]]); g.fillStyle = grad(g, 8, 56, c1, c2); g.fill(); outline(g);
  if (mark) mark(g); else { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 14); g.lineTo(32, 48); g.stroke(); }
}
function shotgun(g: G) {
  g.beginPath(); g.roundRect(8, 26, 26, 18, 4); g.fillStyle = grad(g, 26, 44, '#c98a5a', '#3a2c22'); g.fill(); outline(g);
  poly(g, [[32, 28], [50, 22], [50, 48], [32, 42]]); g.fillStyle = grad(g, 22, 48, '#c9d3dc', '#5a6270'); g.fill(); outline(g);
  g.fillStyle = '#ffb547'; for (const [x, y] of [[56, 22], [59, 30], [59, 38], [56, 46], [53, 34]]) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
  g.fillStyle = '#20252e'; g.fillRect(14, 42, 8, 10);
}
function railgun(g: G) {
  glow(g, 54, 32, 12, 'rgba(120,200,255,.8)');
  g.beginPath(); g.roundRect(6, 28, 20, 16, 4); g.fillStyle = grad(g, 28, 44, '#6a7a90', '#262c36'); g.fill(); outline(g);
  for (const y of [24, 40]) { g.beginPath(); g.roundRect(20, y, 38, 5, 2); g.fillStyle = grad(g, y, y + 5, '#e4ebf2', '#7d8a96'); g.fill(); outline(g, 1.5); }
  g.strokeStyle = '#7fd4ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(22, 34); g.lineTo(60, 34); g.stroke();
  g.fillStyle = '#4fb3ff'; for (const x of [28, 36, 44]) g.fillRect(x, 31, 3, 6);
}
function flakGun(g: G) {
  cannon(g);
  g.save(); g.translate(52, 16); g.fillStyle = '#ffd36a'; poly(g, [[0, -9], [3, -3], [9, 0], [3, 3], [0, 9], [-3, 3], [-9, 0], [-3, -3]]); g.fill(); g.restore();
  g.fillStyle = '#ff8a4a'; for (const [x, y] of [[42, 10], [60, 8], [61, 24], [44, 24]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
}
function plasmaGun(g: G) {
  cannon(g); glow(g, 54, 22, 14, 'rgba(91,227,125,.9)');
  g.beginPath(); g.arc(54, 22, 7, 0, 7); g.fillStyle = grad(g, 15, 29, '#e8ffe8', '#2ea85a'); g.fill(); outline(g, 1.5);
}
function ionGun(g: G) {
  gun(g, 1, '#7aa8d8', '#7fd4ff');
  g.strokeStyle = '#7fd4ff'; g.lineWidth = 2.5; for (const r of [6, 11]) { g.beginPath(); g.arc(50, 16, r, 0, 7); g.stroke(); }
}
function teslaCoil(g: G) {
  g.beginPath(); g.roundRect(18, 40, 28, 14, 4); g.fillStyle = grad(g, 40, 54, '#6a7a90', '#262c36'); g.fill(); outline(g);
  g.fillStyle = '#c46a3a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.roundRect(22, 34 - i * 5, 20, 4, 2); g.fill(); }
  g.beginPath(); g.arc(32, 12, 8, 0, 7); g.fillStyle = grad(g, 4, 20, '#e4ebf2', '#6d7a88'); g.fill(); outline(g, 1.5);
  glow(g, 32, 12, 18, 'rgba(120,200,255,.7)');
  g.strokeStyle = '#bfe9ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 10); g.lineTo(48, 6); g.lineTo(46, 12); g.lineTo(56, 9); g.stroke();
  g.beginPath(); g.moveTo(24, 10); g.lineTo(16, 5); g.lineTo(18, 12); g.lineTo(8, 9); g.stroke();
}
function pulseGun(g: G) {
  gun(g, 1, '#a88fd8', '#c77dff');
  g.strokeStyle = '#e8c9ff'; g.lineWidth = 3; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(40, 16); g.lineTo(62, 16); g.stroke(); g.setLineDash([]);
}
function flamer(g: G) {
  const fl = g.createRadialGradient(50, 32, 2, 50, 32, 16); fl.addColorStop(0, '#fff6d0'); fl.addColorStop(0.45, '#ff9a3c'); fl.addColorStop(1, 'rgba(255,60,30,0)');
  g.fillStyle = fl; g.beginPath(); g.ellipse(50, 32, 14, 11, 0, 0, 7); g.fill();
  g.beginPath(); g.roundRect(6, 24, 22, 22, 5); g.fillStyle = grad(g, 24, 46, '#d8584a', '#5a1f1a'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(26, 29, 14, 10, 3); g.fillStyle = '#9aa7b8'; g.fill(); outline(g, 1.5);
}
function torpedoArt(g: G, big = true) {
  g.save(); g.translate(32, 32); g.rotate(-Math.PI / 4); const s = big ? 1 : 0.8; g.scale(s, s);
  g.beginPath(); g.roundRect(-8, -26, 16, 46, 8); g.fillStyle = grad(g, -26, 20, '#ffe08a', '#8a5a1a'); g.fill(); outline(g);
  g.fillStyle = '#ff5d5d'; g.fillRect(-8, -14, 16, 4);
  g.fillStyle = '#55606c'; poly(g, [[-8, 12], [-15, 24], [-8, 20]]); g.fill(); poly(g, [[8, 12], [15, 24], [8, 20]]); g.fill();
  g.restore();
}
function pdLaser(g: G) {
  g.beginPath(); g.arc(28, 40, 14, Math.PI, 0); g.lineTo(42, 48); g.lineTo(14, 48); g.closePath(); g.fillStyle = grad(g, 26, 48, '#9aa7b8', '#3a4654'); g.fill(); outline(g);
  g.save(); g.translate(28, 36); g.rotate(-0.7); g.beginPath(); g.roundRect(0, -3, 22, 6, 2); g.fillStyle = '#e4ebf2'; g.fill(); outline(g, 1.5); g.restore();
  g.strokeStyle = '#ff5d5d'; g.lineWidth = 2; g.beginPath(); g.arc(50, 14, 7, 0, 7); g.moveTo(50, 4); g.lineTo(50, 24); g.moveTo(40, 14); g.lineTo(60, 14); g.stroke();
}
function hullPlate(g: G) {
  titanPlate(g);
  g.fillStyle = '#5be37d'; g.fillRect(41, 6, 6, 18); g.fillRect(35, 12, 18, 6); g.strokeStyle = '#0a2010'; g.lineWidth = 1.5; g.strokeRect(41, 6, 6, 18); g.strokeRect(35, 12, 18, 6);
}
function medkit(g: G, big: boolean) {
  g.beginPath(); g.roundRect(big ? 8 : 12, big ? 16 : 20, big ? 48 : 40, big ? 36 : 30, 6); g.fillStyle = grad(g, 16, 52, '#ffffff', '#b8c4d4'); g.fill(); outline(g);
  g.fillStyle = '#5a6270'; g.fillRect(26, big ? 10 : 14, 12, 6);
  const cx = 32, cy = big ? 34 : 35, w = big ? 7 : 5, l = big ? 22 : 16;
  g.fillStyle = big ? '#ffb547' : '#ff5d5d'; g.fillRect(cx - w / 2, cy - l / 2, w, l); g.fillRect(cx - l / 2, cy - w / 2, l, w);
}
function fuelCan(g: G) {
  poly(g, [[16, 14], [40, 14], [50, 24], [50, 54], [16, 54]]); g.fillStyle = grad(g, 14, 54, '#ff8a4a', '#8a2a10'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(42, 8, 10, 8, 2); g.fillStyle = '#3a4250'; g.fill(); outline(g, 1.5);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(22, 24); g.lineTo(44, 46); g.moveTo(44, 24); g.lineTo(22, 46); g.stroke();
}
function cell(g: G, c1: string, c2: string, mark: string) {
  glow(g, 32, 34, 24, c1 + '88');
  g.beginPath(); g.roundRect(18, 14, 28, 40, 6); g.fillStyle = grad(g, 14, 54, c1, c2); g.fill(); outline(g);
  g.beginPath(); g.roundRect(26, 8, 12, 7, 2); g.fillStyle = '#c9d3dc'; g.fill(); outline(g, 1.5);
  g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(mark, 32, 35);
}
// ===== 2026-12-19 追加の部品 =====
function beamGun(g: G) {
  const b = g.createLinearGradient(30, 0, 64, 0); b.addColorStop(0, '#ffffff'); b.addColorStop(0.3, '#6fe0ff'); b.addColorStop(1, 'rgba(111,224,255,0)');
  g.fillStyle = b; g.fillRect(34, 29, 30, 8); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(34, 31.5, 28, 3);
  g.beginPath(); g.roundRect(6, 22, 30, 22, 5); g.fillStyle = grad(g, 22, 44, '#6fb8d8', '#1f3a4a'); g.fill(); outline(g);
  g.beginPath(); g.arc(34, 33, 7, 0, 7); g.fillStyle = grad(g, 26, 40, '#e8fbff', '#3aa8d8'); g.fill(); outline(g, 1.5);
  g.fillStyle = '#20252e'; g.fillRect(12, 42, 8, 10);
}
function homingArt(g: G) {
  g.lineWidth = 3; g.lineCap = 'round';
  for (const [k, c] of [[0, '#7fffff'], [1, '#bfffff'], [2, '#4fd6ff']] as const) { g.strokeStyle = c; g.beginPath(); g.moveTo(14, 46 - k * 4); g.bezierCurveTo(30, 50 - k * 6, 36, 20 + k * 2, 56, 12 + k * 8); g.stroke(); glow(g, 56, 12 + k * 8, 6, 'rgba(127,255,255,.9)'); }
  g.lineCap = 'butt'; g.beginPath(); g.roundRect(6, 40, 18, 14, 4); g.fillStyle = grad(g, 40, 54, '#8fa3bd', '#2a313c'); g.fill(); outline(g, 2);
}
function clusterArt(g: G) {
  cannon(g); g.fillStyle = '#ff7a3a';
  for (const [x, y] of [[48, 12], [56, 18], [42, 18], [54, 8], [60, 26]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.strokeStyle = '#3a1a0a'; g.lineWidth = 1; g.stroke(); }
}
function napalmArt(g: G) {
  const fl = g.createRadialGradient(48, 22, 2, 48, 22, 16); fl.addColorStop(0, '#fff6d0'); fl.addColorStop(0.4, '#ff8a2a'); fl.addColorStop(1, 'rgba(200,40,10,0)');
  g.fillStyle = fl; g.beginPath(); g.arc(48, 22, 16, 0, 7); g.fill();
  g.beginPath(); g.roundRect(8, 30, 30, 18, 5); g.fillStyle = grad(g, 30, 48, '#c8583a', '#4a1a10'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(32, 32, 16, 9, 3); g.fillStyle = '#8a96a6'; g.fill(); outline(g, 1.5);
  g.fillStyle = '#ffb547'; for (const [x, y] of [[44, 48], [52, 54], [38, 56]]) { g.beginPath(); g.ellipse(x, y, 2.2, 3.2, 0, 0, 7); g.fill(); }
}
function gravArt(g: G) {
  glow(g, 32, 30, 28, 'rgba(176,112,255,.55)');
  g.strokeStyle = '#d0b0ff'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(32, 30, 8 + i * 6, i * 2 + 0.3, i * 2 + 2.4); g.stroke(); }
  g.beginPath(); g.arc(32, 30, 7, 0, 7); g.fillStyle = '#0a0014'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.roundRect(18, 48, 28, 10, 3); g.fillStyle = grad(g, 48, 58, '#8a7ab8', '#2a2040'); g.fill(); outline(g, 2);
}
function gaussArt(g: G) {
  g.beginPath(); g.roundRect(6, 26, 18, 18, 4); g.fillStyle = grad(g, 26, 44, '#5a6a80', '#1f2630'); g.fill(); outline(g);
  g.beginPath(); g.roundRect(20, 30, 40, 10, 3); g.fillStyle = grad(g, 30, 40, '#e4ebf2', '#6d7a88'); g.fill(); outline(g, 1.5);
  for (const x of [26, 34, 42, 50]) { g.beginPath(); g.ellipse(x, 35, 2.5, 9, 0, 0, 7); g.strokeStyle = '#4fd6ff'; g.lineWidth = 2; g.stroke(); }
  glow(g, 60, 35, 9, 'rgba(143,216,255,.95)');
}
function sawArt(g: G) {
  g.save(); g.translate(32, 32); g.beginPath();
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, r = i % 2 ? 17 : 25; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fillStyle = grad(g, -25, 25, '#ffffff', '#6d7a88'); g.fill(); outline(g, 2);
  g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#ff7a3a'; g.fill(); outline(g, 1.5); g.restore();
  g.strokeStyle = 'rgba(255,240,192,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 29, -0.8, 0.4); g.stroke();
}
function vulcanArt(g: G) {
  g.beginPath(); g.roundRect(6, 24, 22, 22, 5); g.fillStyle = grad(g, 24, 46, '#c9b08a', '#3a2c22'); g.fill(); outline(g);
  for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(26, 25 + i * 5, 28, 4, 2); g.fillStyle = i % 2 ? '#9aa7b8' : '#c9d3dc'; g.fill(); outline(g, 1); }
  g.beginPath(); g.roundRect(34, 22, 5, 26, 2); g.fillStyle = '#5a6270'; g.fill(); outline(g, 1.5);
  glow(g, 58, 34, 9, 'rgba(255,200,90,.9)'); g.fillStyle = '#e0b040'; g.fillRect(14, 48, 5, 8); g.fillRect(21, 50, 5, 8);
}
function novaArt(g: G) {
  glow(g, 32, 32, 30, 'rgba(159,228,255,.5)');
  g.strokeStyle = '#bfeaff'; for (const [r, w] of [[24, 2], [17, 3], [10, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); }
  g.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; poly(g, [[32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26], [32 + Math.cos(a + 0.15) * 20, 32 + Math.sin(a + 0.15) * 20], [32 + Math.cos(a - 0.15) * 20, 32 + Math.sin(a - 0.15) * 20]]); g.fill(); }
  g.beginPath(); g.arc(32, 32, 6, 0, 7); g.fillStyle = '#4fb3ff'; g.fill(); outline(g, 1.5);
}
function droneArt(g: G, c: string) {
  g.strokeStyle = 'rgba(127,255,224,.35)'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.arc(32, 34, 20, 0, 7); g.stroke(); g.setLineDash([]);
  poly(g, [[46, 14], [30, 8], [34, 14], [30, 20]]); g.fillStyle = grad(g, 8, 20, '#e4ebf2', '#6d7a88'); g.fill(); outline(g, 1.5); glow(g, 36, 14, 6, c);
  g.beginPath(); g.arc(32, 36, 9, 0, 7); g.fillStyle = grad(g, 27, 45, '#9aa7b8', '#3a4654'); g.fill(); outline(g, 2);
}
function engineX(g: G, body: string, flame: string, deco?: (g: G) => void) { engineC(g, body, flame); if (deco) deco(g); }

function frame(g: G) { g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 63, 63); }

const DRAW: Record<string, (g: G) => void> = {
  ore_iron: g => rock(g, '#8a8f99', '#a8adb6', '#4a4f58', '#c46a3a'),
  ore_crystal: crystal,
  scrap: g => gear(g, '#b8c0ca', '#5a6270'),
  core_chip: g => chipBoard(g, '#3a2a6a', '#ffd36a', '◆', '#c9a8ff'),
  boss_core: orb,
  alloy: plate,
  circuit: circuit,
  ammo_missile: g => missile(g, 2),
  ammo_mine: mine,
  laser_mk1: g => gun(g, 1, '#8fa3bd', '#4fb3ff'),
  laser_mk2: g => gun(g, 1, '#c9a8ff', '#c77dff'),
  minigun: g => gun(g, 3, '#c9b08a', '#ffb547'),
  missile_launcher: launcher,
  mine_layer: g => { mine(g); g.fillStyle = '#ffb547'; g.font = 'bold 13px sans-serif'; g.fillText('▼', 46, 18); },
  emp: bolt, flare: sparkle, barrier: shield,
  engine_std: g => engine(g, false), engine_tuned: g => engine(g, true),
  booster_std: g => booster(g, false), booster_hi: g => booster(g, true),
  chip_bank_slot: g => chipBoard(g, '#1f4a3a', '#9fe8b4', 'M+', '#5be37d'),
  chip_bank_kg: g => chipBoard(g, '#1f4a3a', '#9fe8b4', 'Mk', '#5be37d'),
  chip_cargo_slot: g => chipBoard(g, '#4a3a1f', '#ffd36a', 'C+', '#ffb547'),
  chip_cargo_kg: g => chipBoard(g, '#4a3a1f', '#ffd36a', 'Ck', '#ffb547'),
  chip_tank_slot: g => chipBoard(g, '#4a1f2a', '#ffb3b3', 'T+', '#ff8a8a'),
  chip_radar: g => chipBoard(g, '#1f3a4a', '#9fd8ff', 'R', '#4fb3ff'),
  chip_tank_kg: g => chipBoard(g, '#4a1f2a', '#ffb3b3', 'Tk', '#ff8a8a'),
  cannon, aim_gun: aimGun, cus_turn: turnMod, cus_load: loadMod,
  ore_copper: copperOre, ore_titan: titanOre, bio_tissue: bioTissue, plasma_gel: plasmaGel,
  copper_wire: copperWire, titan_plate: titanPlate, power_cell: powerCell, bio_polymer: bioPolymer,
  servo, focus_lens: focusLens, quantum_proc: quantumProc, shield_emitter: shieldEmitter,
  shotgun, twin_laser: g => gun(g, 2, '#8fd0b0', '#5be37d'), railgun, flak: flakGun, plasma_cannon: plasmaGun, ion_blaster: ionGun, tesla: teslaCoil,
  pulse_beam: pulseGun, flamethrower: flamer, swarm: g => missile(g, 3), torpedo: g => { torpedoArt(g); glow(g, 52, 50, 9, 'rgba(255,120,60,.8)'); }, ammo_torpedo: g => torpedoArt(g, false),
  barrier_hi: g => shieldC(g, '#fff0c0', '#b07a1a', 'rgba(255,200,90,.5)', g => { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; poly(g, [[32, 16], [44, 21], [43, 34], [32, 46], [21, 34], [20, 21]]); g.stroke(); }),
  reflect_shield: g => shieldC(g, '#ffffff', '#6d7a88', 'rgba(220,230,255,.5)', g => { g.strokeStyle = '#4fb3ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 40); g.lineTo(32, 24); g.lineTo(44, 40); g.stroke(); poly(g, [[38, 20], [46, 18], [44, 26]]); g.fillStyle = '#4fb3ff'; g.fill(); }),
  absorb_shield: g => shieldC(g, '#e8c9ff', '#5a2a8a', 'rgba(199,125,255,.5)', g => { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(32, 32, 9, 0.3, 5.6); g.stroke(); g.beginPath(); g.arc(32, 32, 3, 0, 7); g.fillStyle = '#fff'; g.fill(); }),
  armor_plate: g => { titanPlate(g); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; for (const x of [22, 32, 42]) { g.beginPath(); g.arc(x, 24, 2.5, 0, 7); g.stroke(); } },
  pd_laser: pdLaser, hull_plate: hullPlate,
  engine_light: g => engineC(g, '#e4ebf2', 'rgba(140,220,255,.85)', true), engine_eco: g => engineC(g, '#9fe8b4', 'rgba(91,227,125,.8)'),
  engine_vector: g => { engineC(g, '#c9a8ff', 'rgba(199,125,255,.85)'); g.strokeStyle = '#c9a8ff'; g.lineWidth = 3; g.beginPath(); g.arc(26, 12, 7, 3.6, 6.8); g.stroke(); },
  engine_accel: g => { engineC(g, '#ffd36a', 'rgba(255,180,60,.9)'); g.fillStyle = '#ffd36a'; poly(g, [[8, 10], [22, 10], [18, 6], [26, 12], [18, 18], [22, 14], [8, 14]]); g.fill(); },
  engine_ion: g => engineC(g, '#7fd4ff', 'rgba(79,179,255,1)'),
  booster_eco: g => boosterC(g, '#5be37d', '#5be37d', 20), booster_long: g => boosterC(g, '#ffd36a', '#ffd36a', 26), booster_after: g => boosterC(g, '#ff5d3c', '#ff8a4a', 30),
  warp_drive: g => { boosterC(g, '#4fd6ff', '#9fe8ff', 10); g.strokeStyle = '#bff2ff'; g.lineWidth = 2; g.beginPath(); g.arc(54, 32, 7, 0, Math.PI * 2); g.stroke(); g.setLineDash([2, 3]); g.beginPath(); g.moveTo(40, 32); g.lineTo(47, 32); g.stroke(); g.setLineDash([]); g.fillStyle = '#e6fbff'; g.beginPath(); g.arc(54, 32, 2.5, 0, Math.PI * 2); g.fill(); },
  booster_blink: g => { boosterC(g, '#c77dff', '#c77dff', 10); g.strokeStyle = '#e8c9ff'; g.lineWidth = 2; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(44, 32); g.lineTo(62, 32); g.stroke(); g.setLineDash([]); },
  cus_turret: g => modBox(g, '#5a4a2a', '#1e1a12', g => { g.beginPath(); g.arc(30, 36, 9, 0, 7); g.fillStyle = '#c9d3dc'; g.fill(); outline(g, 1.5); g.fillStyle = '#e4ebf2'; g.fillRect(30, 22, 4, 14); g.strokeStyle = '#ffb547'; g.lineWidth = 2; g.beginPath(); g.arc(44, 20, 5, 0, 7); g.stroke(); }),
  cus_regen: g => modBox(g, '#2a5a3a', '#122218', g => { g.fillStyle = '#5be37d'; g.fillRect(28, 20, 8, 24); g.fillRect(20, 28, 24, 8); for (const [x, y] of [[18, 18], [46, 46], [46, 18]]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } }),
  cus_magnet: g => modBox(g, '#5a2a2a', '#221212', g => { g.strokeStyle = '#ff5d5d'; g.lineWidth = 7; g.beginPath(); g.arc(32, 30, 10, Math.PI, 0); g.stroke(); g.fillStyle = '#e4ebf2'; g.fillRect(18, 30, 8, 10); g.fillRect(38, 30, 8, 10); }),
  cus_amp: g => modBox(g, '#5a2a1a', '#22120a', g => { g.fillStyle = '#ff8a4a'; poly(g, [[32, 16], [44, 34], [36, 34], [36, 48], [28, 48], [28, 34], [20, 34]]); g.fill(); }),
  cus_overclock: g => modBox(g, '#2a3a5a', '#121a22', g => { g.strokeStyle = '#7fd4ff'; g.lineWidth = 3; g.beginPath(); g.arc(32, 34, 12, 0, 7); g.stroke(); g.beginPath(); g.moveTo(32, 34); g.lineTo(40, 26); g.stroke(); g.fillStyle = '#7fd4ff'; g.fillRect(29, 16, 6, 5); }),
  cus_energy: g => modBox(g, '#1a3a5a', '#0a1a22', bolt),
  cus_jammer: g => modBox(g, '#3a3a3a', '#141414', g => { g.strokeStyle = '#c9d3dc'; g.lineWidth = 2.5; for (const r of [6, 11, 16]) { g.beginPath(); g.arc(32, 38, r, -2.4, -0.7); g.stroke(); } g.strokeStyle = '#ff5d5d'; g.lineWidth = 3; g.beginPath(); g.moveTo(18, 18); g.lineTo(46, 46); g.stroke(); }),
  cus_expand: g => modBox(g, '#2f4a5a', '#10202a', g => { g.fillStyle = '#7fd4ff'; g.fillRect(20, 18, 18, 10); g.fillStyle = '#ffd36a'; g.fillRect(14, 34, 12, 10); g.fillRect(32, 34, 12, 10); g.strokeStyle = '#bfeaff'; g.lineWidth = 2; g.beginPath(); g.moveTo(29, 28); g.lineTo(29, 31); g.moveTo(20, 31); g.lineTo(38, 31); g.moveTo(20, 31); g.lineTo(20, 34); g.moveTo(38, 31); g.lineTo(38, 34); g.stroke(); }),
  cus_salvage: g => modBox(g, '#4a3a5a', '#1a1222', g => { g.strokeStyle = '#ffd36a'; g.lineWidth = 3; g.beginPath(); g.arc(29, 29, 9, 0, 7); g.stroke(); g.beginPath(); g.moveTo(36, 36); g.lineTo(46, 46); g.stroke(); g.fillStyle = '#c77dff'; g.beginPath(); g.arc(29, 29, 3.5, 0, 7); g.fill(); }),
  repair_kit: g => medkit(g, false), repair_kit_l: g => medkit(g, true), fuel_can: fuelCan,
  shield_cell: g => cell(g, '#7fd4ff', '#1f5a8a', '◆'), energy_cell: g => cell(g, '#ffd36a', '#8a5a1a', '⚡'),
  // 2026-12-19 追加
  beam_laser: beamGun, homing_laser: homingArt, cluster: clusterArt, napalm: napalmArt, gravity_bomb: gravArt, gauss: gaussArt, ripper: sawArt, vulcan: vulcanArt, nova: novaArt,
  deflector: g => shieldC(g, '#fff6d0', '#a07a1a', 'rgba(255,240,160,.5)', g => { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(18, 40); g.lineTo(32, 26); g.lineTo(46, 40); g.stroke(); g.beginPath(); g.moveTo(32, 26); g.lineTo(32, 16); g.stroke(); poly(g, [[27, 20], [32, 12], [37, 20]]); g.fillStyle = '#fff'; g.fill(); }),
  phase_shield: g => shieldC(g, '#bfffff', '#1a6a8a', 'rgba(127,255,255,.5)', g => { g.globalAlpha = 0.6; for (const dx of [-4, 0, 4]) { g.strokeStyle = dx ? '#7fffff' : '#fff'; g.lineWidth = 2; poly(g, [[32 + dx, 18], [42 + dx, 24], [40 + dx, 36], [32 + dx, 44], [24 + dx, 36], [22 + dx, 24]]); g.stroke(); } g.globalAlpha = 1; }),
  reactive_armor: g => { titanPlate(g); g.fillStyle = '#ff7a3a'; for (const [x, y] of [[20, 24], [34, 24], [48, 24], [27, 38], [41, 38]]) { g.beginPath(); g.roundRect(x - 5, y - 4, 10, 8, 2); g.fill(); g.strokeStyle = '#3a1a0a'; g.lineWidth = 1.2; g.stroke(); } glow(g, 52, 12, 10, 'rgba(255,160,60,.8)'); },
  overshield: g => { glow(g, 32, 32, 30, 'rgba(127,212,255,.5)'); g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fillStyle = 'rgba(127,212,255,.25)'; g.fill(); g.strokeStyle = '#bfeaff'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 18, 3.6, 4.8); g.stroke(); g.beginPath(); g.moveTo(26, 34); g.lineTo(32, 26); g.lineTo(38, 34); g.closePath(); g.fillStyle = '#4fb3ff'; g.fill(); outline(g, 1.5); },
  spike_armor: g => { titanPlate(g); g.fillStyle = '#c9d3dc'; for (let i = 0; i < 5; i++) { poly(g, [[12 + i * 10, 14], [17 + i * 10, 2], [22 + i * 10, 14]]); g.fill(); outline(g, 1.2); } },
  guard_drone: g => droneArt(g, 'rgba(127,255,224,.9)'),
  cus_option: g => modBox(g, '#5a3a1a', '#221208', g => { for (const x of [22, 42]) { glow(g, x, 32, 11, 'rgba(127,255,224,.8)'); g.beginPath(); g.arc(x, 32, 6, 0, 7); g.fillStyle = '#ff7a3a'; g.fill(); outline(g, 1.5); } g.fillStyle = '#e4ebf2'; poly(g, [[32, 22], [36, 34], [32, 42], [28, 34]]); g.fill(); }),
  cus_orbit: g => modBox(g, '#2a4a5a', '#0a1a22', g => { g.strokeStyle = 'rgba(159,228,255,.5)'; g.lineWidth = 1.5; g.beginPath(); g.arc(32, 32, 13, 0, 7); g.stroke(); for (let i = 0; i < 3; i++) { const a = i * 2.09 - 1.2; g.save(); g.translate(32 + Math.cos(a) * 13, 32 + Math.sin(a) * 13); g.rotate(a + 1.57); poly(g, [[7, 0], [2, -3], [-6, -2], [-1, 0], [-6, 2], [2, 3]]); g.fillStyle = '#e4ebf2'; g.fill(); g.restore(); } }),
  cus_overdrive: g => modBox(g, '#6a1a10', '#220806', g => { glow(g, 32, 34, 16, 'rgba(255,80,40,.8)'); poly(g, [[32, 16], [38, 28], [44, 24], [42, 40], [32, 48], [22, 40], [20, 24], [26, 28]]); g.fillStyle = grad(g, 16, 48, '#fff0a0', '#ff3a1a'); g.fill(); outline(g, 1.5); }),
  cus_leech: g => modBox(g, '#1a4a2a', '#08200e', g => { g.fillStyle = '#5be37d'; g.beginPath(); g.moveTo(32, 16); g.bezierCurveTo(44, 30, 44, 46, 32, 46); g.bezierCurveTo(20, 46, 20, 30, 32, 16); g.fill(); outline(g, 1.5); g.fillStyle = '#fff'; g.fillRect(30, 30, 4, 12); g.fillRect(26, 34, 12, 4); }),
  cus_crit: g => modBox(g, '#4a3a0a', '#1a1404', g => { g.strokeStyle = '#ffe14a'; g.lineWidth = 2.5; g.beginPath(); g.arc(32, 32, 12, 0, 7); g.stroke(); g.beginPath(); g.moveTo(32, 14); g.lineTo(32, 24); g.moveTo(32, 40); g.lineTo(32, 50); g.moveTo(14, 32); g.lineTo(24, 32); g.moveTo(40, 32); g.lineTo(50, 32); g.stroke(); g.fillStyle = '#ff5d5d'; g.beginPath(); g.arc(32, 32, 3, 0, 7); g.fill(); }),
  cus_adren: g => modBox(g, '#5a1a2a', '#220810', g => { g.strokeStyle = '#ff7070'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 34); g.lineTo(22, 34); g.lineTo(26, 24); g.lineTo(32, 44); g.lineTo(36, 30); g.lineTo(40, 34); g.lineTo(50, 34); g.stroke(); }),
  engine_plasma: g => engineX(g, '#c9a8ff', 'rgba(199,125,255,1)', g => { g.strokeStyle = '#e8c9ff'; g.lineWidth = 2; for (const r of [5, 9]) { g.beginPath(); g.arc(58, 32, r, 0, 7); g.stroke(); } }),
  engine_fusion: g => engineX(g, '#bfeaff', 'rgba(159,216,255,1)', g => { g.fillStyle = '#fff'; for (const x of [58, 62]) { poly(g, [[x, 28], [x + 2, 32], [x, 36], [x - 2, 32]]); g.fill(); } g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(26, 32, 5, 0, 7); g.fill(); outline(g, 1.2); }),
  engine_solar: g => { g.fillStyle = 'rgba(255,211,106,.35)'; poly(g, [[22, 30], [8, 6], [30, 18]]); g.fill(); poly(g, [[22, 34], [8, 58], [30, 46]]); g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = 1.5; poly(g, [[22, 30], [8, 6], [30, 18]]); g.stroke(); poly(g, [[22, 34], [8, 58], [30, 46]]); g.stroke(); engineC(g, '#ffe08a', 'rgba(255,211,106,.9)', true); },
  engine_antimatter: g => engineX(g, '#ff8ad8', 'rgba(255,74,216,1)', g => { g.beginPath(); g.arc(57, 32, 5, 0, 7); g.fillStyle = '#14001a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke(); }),
  engine_drift: g => engineX(g, '#9fe8b4', 'rgba(91,227,125,.95)', g => { g.strokeStyle = '#5be37d'; g.lineWidth = 2.5; g.beginPath(); g.arc(26, 10, 7, 3.4, 6.6); g.stroke(); g.beginPath(); g.arc(26, 54, 7, 0.2, 3.0); g.stroke(); }),
  engine_overcharge: g => engineX(g, '#fff07a', 'rgba(255,240,122,1)', g => { g.strokeStyle = '#fffbd0'; g.lineWidth = 2; g.beginPath(); g.moveTo(50, 18); g.lineTo(56, 26); g.lineTo(52, 28); g.lineTo(60, 38); g.stroke(); }),
  booster_twin: g => { boosterC(g, '#9fdcff', '#9fdcff', 14); g.strokeStyle = '#bfeaff'; g.lineWidth = 2; g.setLineDash([4, 3]); for (const y of [26, 38]) { g.beginPath(); g.moveTo(44, y); g.lineTo(62, y); g.stroke(); } g.setLineDash([]); },
  booster_ram: g => { boosterC(g, '#ff8050', '#ff5d3c', 22); g.strokeStyle = '#ffd0b0'; g.lineWidth = 3; g.beginPath(); g.arc(4, 32, 14, -1.1, 1.1); g.stroke(); },
  booster_shield: g => { boosterC(g, '#7fd4ff', '#4fb3ff', 22); g.beginPath(); g.arc(22, 32, 20, 0, 7); g.strokeStyle = 'rgba(159,220,255,.8)'; g.lineWidth = 2.5; g.stroke(); },
  booster_cruise: g => { boosterC(g, '#ffffff', '#cfe8ff', 34); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; for (const y of [12, 52]) { g.beginPath(); g.moveTo(20, y); g.lineTo(60, y); g.stroke(); } },
  booster_phase: g => { g.globalAlpha = 0.35; boosterC(g, '#7fffff', '#7fffff', 10); g.translate(8, 0); g.globalAlpha = 1; boosterC(g, '#7fffff', '#bfffff', 10); g.translate(-8, 0); },
  booster_rocket: g => { const fl = g.createRadialGradient(52, 32, 2, 52, 32, 14); fl.addColorStop(0, '#fff6d0'); fl.addColorStop(0.5, '#ff8a2a'); fl.addColorStop(1, 'rgba(200,40,10,0)'); g.fillStyle = fl; g.beginPath(); g.arc(52, 32, 14, 0, 7); g.fill(); boosterC(g, '#ffb547', '#ff5d3c', 18); },
};

/** アイテムのアイコン（data URL）。知らないアイテムは頭文字で描く */
export function icon(def: string, name = '?'): string {
  def = def.split('~')[0];   // レアリティ付きの部品も元の部品の絵
  const ck = def.startsWith('skin_') ? 'skin_' : def, hit = cache.get(ck); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d')!; g.lineJoin = 'round';
  const f = def.startsWith('skin_') ? skinData : DRAW[def];   // スキンデータはどれも同じ絵
  if (f) f(g); else { g.fillStyle = '#2a3a52'; g.beginPath(); g.roundRect(10, 10, 44, 44, 8); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name.slice(0, 1), 32, 33); }
  frame(g);
  const url = c.toDataURL('image/png'); cache.set(ck, url); return url;
}
