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
};

/** アイテムのアイコン（data URL）。知らないアイテムは頭文字で描く */
export function icon(def: string, name = '?'): string {
  def = def.split('~')[0];   // レアリティ付きの部品も元の部品の絵
  const hit = cache.get(def); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d')!; g.lineJoin = 'round';
  const f = DRAW[def];
  if (f) f(g); else { g.fillStyle = '#2a3a52'; g.beginPath(); g.roundRect(10, 10, 44, 44, 8); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name.slice(0, 1), 32, 33); }
  frame(g);
  const url = c.toDataURL('image/png'); cache.set(def, url); return url;
}
