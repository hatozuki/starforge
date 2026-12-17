/**
 * 戦闘機のスキン（200種類 = 機体の形と柄20 × 色10）。
 *  - 標準塗装・レーシングストライプは元の機体の絵を塗り替える
 *  - それ以外は、柄ごとにまったく違う機体の形をキャンバスで描く（画像ファイルは増やさない）
 *  - 珍しいスキンには、ゲーム中に動くエフェクト（オーラ・炎・電撃・残像・星屑…）が付く
 */
import { COLORWAYS, seriesOf, skinDef, type Hull, type Pattern, type SkinFx } from '../shared/progress';
import { settings } from './settings';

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
const css = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const hexNum = (c: string) => parseInt(c.slice(1), 16);

// =====================================================================
// 機体の形（128×128、機首は右。上下対称のものは上半分だけ書いて折り返す）
// =====================================================================
type Part = { p: Path2D; k: 'body' | 'wing' | 'pod' | 'fin' | 'dark' };
interface HullDef { parts: Part[]; glass: [number, number, number, number][]; engines: [number, number, number][]; lights: [number, number][]; lines?: number[][][] }
const sym = (top: number[][]) => { const p = new Path2D(); const pts = [...top, ...[...top].reverse().map(([x, y]) => [x, 128 - y])]; pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const poly = (pts: number[][]) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const mirror = (pts: number[][]) => [poly(pts), poly(pts.map(([x, y]) => [x, 128 - y]))];
const ell = (x: number, y: number, rx: number, ry: number, r = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, r, 0, Math.PI * 2); return p; };
const P = (k: Part['k'], ...ps: Path2D[]): Part[] => ps.map(p => ({ p, k }));

const HULLS: Record<Exclude<Hull, 'base'>, () => HullDef> = {
  // インターセプター: 細い胴体と後退翼
  dart: () => ({
    parts: [...P('wing', ...mirror([[74, 56], [46, 20], [36, 18], [40, 56]])), ...P('fin', ...mirror([[34, 57], [20, 40], [14, 40], [20, 58]])),
      ...P('body', sym([[122, 64], [100, 58], [62, 54], [30, 56], [16, 60]]))],
    glass: [[88, 64, 13, 4.5]], engines: [[14, 64, 6]], lights: [[38, 19], [38, 109]],
    lines: [[[62, 56], [100, 60]], [[62, 72], [100, 68]]],
  }),
  // デルタ翼: 大きな三角の翼
  delta: () => ({
    parts: [...P('body', sym([[122, 64], [46, 16], [26, 18], [34, 38], [16, 44], [16, 58]])), ...P('dark', ...mirror([[40, 30], [30, 30], [34, 40]]))],
    glass: [[84, 64, 14, 6]], engines: [[16, 54, 6], [16, 74, 6]], lights: [[30, 19], [30, 109]],
    lines: [[[46, 18], [96, 56]], [[46, 110], [96, 72]], [[34, 64], [110, 64]]],
  }),
  // ツインブーム: 2本の胴体を翼でつないだ形
  twin: () => ({
    parts: [...P('wing', poly([[86, 38], [86, 90], [48, 90], [48, 38]])),
      ...P('pod', ...mirror([[118, 38], [104, 31], [28, 31], [18, 38], [28, 45], [104, 45]])),
      ...P('body', poly([[104, 64], [88, 56], [58, 56], [52, 64], [58, 72], [88, 72]]))],
    glass: [[88, 64, 9, 5]], engines: [[18, 38, 6], [18, 90, 6]], lights: [[116, 38], [116, 90]],
    lines: [[[30, 38], [100, 38]], [[30, 90], [100, 90]]],
  }),
  // クロスウィング: X字の4枚翼と翼端のエンジン
  xwing: () => ({
    parts: [...P('wing', ...mirror([[70, 58], [52, 14], [40, 14], [44, 58]])), ...P('pod', ...mirror([[66, 18], [36, 13], [26, 18], [36, 23]])),
      ...P('body', sym([[124, 64], [102, 59], [34, 57], [22, 60]]))],
    glass: [[80, 64, 12, 4.5]], engines: [[26, 18, 5], [26, 110, 5], [22, 64, 5]], lights: [[66, 18], [66, 110]],
    lines: [[[68, 18], [92, 18]], [[68, 110], [92, 110]]],
  }),
  // マンタ: なめらかな曲線の生き物のような形
  manta: () => {
    const p = new Path2D();
    p.moveTo(122, 64); p.bezierCurveTo(110, 50, 92, 46, 78, 44); p.bezierCurveTo(60, 30, 44, 12, 30, 10); p.bezierCurveTo(36, 30, 34, 44, 26, 54);
    p.bezierCurveTo(14, 58, 6, 60, 2, 64); p.bezierCurveTo(6, 68, 14, 70, 26, 74); p.bezierCurveTo(34, 84, 36, 98, 30, 118);
    p.bezierCurveTo(44, 116, 60, 98, 78, 84); p.bezierCurveTo(92, 82, 110, 78, 122, 64); p.closePath();
    return { parts: P('body', p), glass: [[92, 64, 12, 6]], engines: [[28, 56, 4], [28, 72, 4]], lights: [[32, 12], [32, 116]], lines: [[[40, 64], [110, 64]], [[44, 30], [70, 56]], [[44, 98], [70, 72]]] };
  },
  // ホーネット: 頭・胸・腹に分かれた虫のような形と羽
  hornet: () => ({
    parts: [...P('wing', ell(66, 38, 28, 9, -0.45), ell(66, 90, 28, 9, 0.45)), ...P('dark', poly([[18, 64], [4, 59], [4, 69]])),
      ...P('body', ell(40, 64, 24, 14), ell(74, 64, 15, 11), ell(98, 64, 12, 10))],
    glass: [[103, 64, 6, 7]], engines: [[16, 64, 4]], lights: [[94, 18], [94, 110]],
    lines: [[[32, 52], [32, 76]], [[42, 50], [42, 78]], [[52, 52], [52, 76]]],
  }),
  // ヘビーガンシップ: ごつい箱型と横の大砲
  gunship: () => ({
    parts: [...P('dark', ...mirror([[124, 34], [124, 40], [78, 40], [78, 34]])), ...P('pod', ...mirror([[80, 30], [80, 44], [44, 44], [36, 30]])),
      ...P('body', sym([[114, 64], [112, 50], [94, 44], [40, 42], [20, 50], [18, 58]]))],
    glass: [[96, 64, 10, 6]], engines: [[18, 54, 6], [18, 74, 6]], lights: [[122, 37], [122, 91]],
    lines: [[[40, 52], [94, 52]], [[40, 76], [94, 76]], [[60, 44], [60, 84]]],
  }),
  // クレセント: 三日月の刃のような翼
  crescent: () => {
    const p = new Path2D();
    p.moveTo(98, 14); p.bezierCurveTo(36, 10, 8, 40, 8, 64); p.bezierCurveTo(8, 88, 36, 118, 98, 114);
    p.bezierCurveTo(52, 104, 34, 86, 34, 64); p.bezierCurveTo(34, 42, 52, 24, 98, 14); p.closePath();
    return { parts: [...P('wing', p), ...P('body', sym([[120, 64], [96, 56], [48, 54], [32, 60]]))], glass: [[86, 64, 12, 5]], engines: [[30, 64, 5]], lights: [[96, 15], [96, 113]], lines: [[[48, 64], [108, 64]]] };
  },
  // トライデント: 3本の槍
  trident: () => ({
    parts: [...P('pod', ...mirror([[112, 36], [94, 30], [48, 32], [40, 42], [60, 48], [94, 42]])), ...P('wing', poly([[64, 40], [64, 88], [40, 92], [34, 36]])),
      ...P('body', sym([[126, 64], [102, 59], [40, 57], [22, 61]]))],
    glass: [[84, 64, 12, 4.5]], engines: [[22, 64, 5], [38, 40, 4], [38, 88, 4]], lights: [[110, 36], [110, 92]],
    lines: [[[50, 36], [104, 36]], [[50, 92], [104, 92]]],
  }),
  // ニードル: とても細長い槍と小さな翼
  needle: () => ({
    parts: [...P('fin', ...mirror([[44, 59], [26, 36], [18, 38], [26, 59]])), ...P('fin', ...mirror([[92, 60], [84, 50], [78, 51], [80, 60]])),
      ...P('body', sym([[127, 64], [74, 60], [22, 58], [8, 62]])), ...P('pod', ell(54, 64, 10, 9))],
    glass: [[66, 64, 8, 3.5]], engines: [[10, 64, 5]], lights: [[22, 37], [22, 91]], lines: [[[74, 64], [120, 64]]],
  }),
  // フェニックス: 羽根のように広がる翼
  phoenix: () => ({
    parts: [...P('wing', ...mirror([[86, 58], [70, 34], [52, 8], [52, 22], [40, 12], [42, 28], [28, 22], [34, 36], [20, 34], [36, 48], [24, 50], [50, 58]])),
      ...P('fin', ...mirror([[30, 60], [10, 50], [4, 54], [18, 62]])), ...P('body', sym([[124, 64], [100, 57], [62, 55], [36, 59], [22, 62]]))],
    glass: [[92, 64, 12, 5]], engines: [[22, 64, 5]], lights: [[52, 10], [52, 118]],
    lines: [[[56, 50], [44, 20]], [[48, 52], [34, 28]], [[56, 78], [44, 108]], [[48, 76], [34, 100]]],
  }),
  // ボルトシャード: 結晶のとがった面
  shard: () => ({
    parts: [...P('body', sym([[124, 64], [98, 50], [86, 22], [72, 44], [54, 16], [46, 46], [22, 36], [32, 58], [12, 60]]))],
    glass: [[92, 64, 10, 5]], engines: [[16, 64, 5]], lights: [[86, 24], [86, 104]],
    lines: [[[98, 50], [72, 44], [46, 46], [32, 58]], [[98, 78], [72, 84], [46, 82], [32, 70]], [[86, 22], [72, 64]], [[54, 16], [56, 64]], [[86, 106], [72, 64]], [[54, 112], [56, 64]]],
  }),
  // ネビュラリング: 輪の形の機体と前の突起
  ring: () => {
    const ring = new Path2D(); ring.arc(56, 64, 40, 0, Math.PI * 2); ring.arc(56, 64, 24, 0, Math.PI * 2, true);
    return { parts: [...P('wing', ring), ...P('body', sym([[124, 64], [92, 57], [56, 56], [40, 60]])), ...P('pod', ell(56, 64, 13, 13))],
      glass: [[56, 64, 8, 8]], engines: [[16, 64, 5]], lights: [[56, 25], [56, 103]], lines: [] };
  },
  // スターダスト: 手裏剣のような4つの星の先
  star: () => {
    const pts: number[][] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 4 === 0 ? (i === 0 ? 62 : 54) : i % 2 === 0 ? 22 : 18; pts.push([62 + Math.cos(a) * r, 64 + Math.sin(a) * r]); }
    return { parts: [...P('body', poly(pts)), ...P('pod', ell(62, 64, 14, 14))], glass: [[66, 64, 7, 7]], engines: [[10, 64, 5]], lights: [[62, 10], [62, 118]], lines: [[[16, 64], [120, 64]], [[62, 12], [62, 116]]] };
  },
  // 鏡面クローム: 鋭い矢じり
  arrow: () => ({
    parts: [...P('body', sym([[126, 64], [26, 16], [42, 50], [14, 56]]))],
    glass: [[86, 64, 14, 5]], engines: [[16, 60, 4], [16, 68, 4]], lights: [[28, 18], [28, 110]],
    lines: [[[42, 50], [110, 62]], [[42, 78], [110, 66]], [[30, 64], [120, 64]]],
  }),
  // ファントム: 全翼機（のこぎり形の後ろ）
  stealth: () => ({
    parts: [...P('body', sym([[112, 64], [62, 10], [42, 12], [50, 28], [34, 36], [44, 44], [28, 52], [36, 60]]))],
    glass: [[88, 64, 10, 5]], engines: [[44, 56, 4], [44, 72, 4]], lights: [[48, 12], [48, 116]],
    lines: [[[62, 14], [100, 58]], [[62, 114], [100, 70]]],
  }),
  // ロイヤルゴールド: 王冠のような飾りの翼と紋章
  royal: () => ({
    parts: [...P('wing', ...mirror([[88, 56], [74, 30], [60, 12], [62, 28], [48, 18], [50, 34], [34, 28], [40, 44], [26, 44], [46, 56]])),
      ...P('fin', ...mirror([[32, 58], [14, 46], [10, 50], [22, 60]])), ...P('body', sym([[124, 64], [104, 56], [64, 53], [32, 56], [18, 61]])),
      ...P('pod', poly([[64, 52], [74, 64], [64, 76], [54, 64]]))],
    glass: [[96, 64, 11, 5]], engines: [[18, 64, 5]], lights: [[60, 14], [60, 114]],
    lines: [[[46, 54], [58, 22]], [[46, 74], [58, 106]]],
  }),
  // ホロプリズム: 六角形の結晶
  prism: () => ({
    parts: [...P('body', sym([[124, 64], [88, 26], [40, 26], [8, 64]])), ...P('dark', poly([[88, 64], [64, 40], [40, 64], [64, 88]]))],
    glass: [[64, 64, 9, 9]], engines: [[12, 64, 5]], lights: [[88, 28], [88, 100]],
    lines: [[[88, 26], [64, 40], [40, 26]], [[88, 102], [64, 88], [40, 102]], [[124, 64], [88, 64]], [[8, 64], [40, 64]]],
  }),
};
const hullCache = new Map<Hull, HullDef>();
export function hullOf(h: Hull): HullDef | null { if (h === 'base') return null; let d = hullCache.get(h); if (!d) { d = HULLS[h](); hullCache.set(h, d); } return d; }

// =====================================================================
// 描く
// =====================================================================
/** スキンを描いたキャンバス（size×size）。機首は右向き */
export function paintSkin(src: CanvasImageSource | null, id: number, size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const s = skinDef(id); if (!s) { if (src) g.drawImage(src, 0, 0, size, size); return c; }
  const ser = seriesOf(id), cw = COLORWAYS[s.color], hull = hullOf(ser.hull);
  if (!hull) { if (src) recolorBase(g, src, s.series, cw, size); return c; }
  g.scale(size / 128, size / 128);
  drawHull(g, hull, s.series, cw, rng(id + 7));
  return c;
}

/** 標準の機体の絵を、陰影を残したまま塗り替える（標準塗装・レーシングストライプ） */
function recolorBase(g: CanvasRenderingContext2D, src: CanvasImageSource, pat: Pattern, cw: typeof COLORWAYS[number], size: number) {
  g.drawImage(src, 0, 0, size, size);
  const im = g.getImageData(0, 0, size, size), d = im.data;
  const [tr, tg, tb] = hsl(cw.h, cw.s, cw.l);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], gg = d[i + 1], b = d[i + 2], lum = (0.3 * r + 0.59 * gg + 0.11 * b) / 255, glow = b > 200 && r < 140 && gg > 150;
    const k = Math.min(1.7, lum * 1.75); let nr = tr * k, ng = tg * k, nb = tb * k;
    if (lum > 0.72) { const w = (lum - 0.72) / 0.28 * 0.6; nr += (255 - nr) * w; ng += (255 - ng) * w; nb += (255 - nb) * w; }
    if (glow) { nr = (nr + r) / 2; ng = (ng + gg) / 2; nb = (nb + b) / 2; }
    d[i] = Math.min(255, nr); d[i + 1] = Math.min(255, ng); d[i + 2] = Math.min(255, nb);
  }
  g.putImageData(im, 0, 0);
  g.save(); g.scale(size / 128, size / 128); g.globalCompositeOperation = 'source-atop';
  if (pat === 'stripe') { for (const y of [57, 71]) line(g, [[8, y], [120, y]], 4, cw.a, 0.85); line(g, [[8, 64], [120, 64]], 1.5, '#fff', 0.5); }
  else line(g, [[78, 64], [112, 64]], 2, cw.a, 0.55);
  g.restore();
}

function line(g: CanvasRenderingContext2D, pts: number[][], w: number, col: string, a = 1) {
  g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.globalAlpha = 1;
}
function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a = 1) { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; }

/** 形から描く: 下塗り（立体感）→ 柄 → 線と影 → 操縦席・エンジン・航行灯 */
function drawHull(g: CanvasRenderingContext2D, h: HullDef, pat: Pattern, cw: typeof COLORWAYS[number], R: () => number) {
  const chrome = pat === 'chrome', dark = pat === 'stealth', gold = pat === 'gold';
  const H = cw.h, S = chrome ? 12 : dark ? 30 : cw.s, L = chrome ? 70 : dark ? 18 : cw.l;
  const shade: Record<Part['k'], number> = { body: 0, wing: -8, pod: 4, fin: -12, dark: -30 };
  // 影（下に少しずらした暗い形）
  g.save(); g.translate(0, 2.5); g.fillStyle = 'rgba(0,0,0,.35)'; for (const pt of h.parts) g.fill(pt.p); g.restore();
  // 部品ごとの下塗り（上が明るく下が暗い）
  for (const pt of h.parts) {
    const l = L + shade[pt.k], gr = g.createLinearGradient(0, 8, 0, 120);
    if (chrome) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, css(H, 25, 78)); gr.addColorStop(0.5, css(H, 20, 38)); gr.addColorStop(0.62, css(H, 18, 70)); gr.addColorStop(1, css(H, 25, 30)); }
    else { gr.addColorStop(0, css(H, S, l + 18)); gr.addColorStop(0.5, css(H, S, l)); gr.addColorStop(1, css(H, S, l - 20)); }
    g.fillStyle = gr; g.fill(pt.p);
  }
  // 柄（機体の形の中だけ）
  g.save(); const clip = new Path2D(); for (const pt of h.parts) clip.addPath(pt.p); g.clip(clip);
  drawPattern(g, pat, cw.a, H, R);
  // 上からの光
  const hl = g.createRadialGradient(80, 40, 4, 80, 40, 80); hl.addColorStop(0, 'rgba(255,255,255,.28)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(0, 0, 128, 128);
  // パネルの線
  for (const ln of h.lines ?? []) line(g, ln, 1.2, gold ? '#ffd36a' : 'rgba(0,0,0,.45)', gold ? 0.9 : 1);
  g.restore();
  // 輪郭
  g.lineJoin = 'round';
  for (const pt of h.parts) { g.lineWidth = 2; g.strokeStyle = gold ? '#ffe08a' : 'rgba(5,8,16,.9)'; g.stroke(pt.p); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,255,255,.25)'; g.stroke(pt.p); }
  // エンジン（ノズルと光）
  for (const [x, y, r] of h.engines) {
    const q = g.createRadialGradient(x, y, 0, x, y, r * 2.2); q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, cw.a); q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 2.2, 0, 7); g.fill();
    g.fillStyle = '#1a2030'; g.beginPath(); g.arc(x + 2, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(5,8,16,.9)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = cw.a; g.globalAlpha = 0.85; g.beginPath(); g.arc(x + 1, y, r * 0.55, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  // 操縦席（ガラス）
  for (const [x, y, rx, ry] of h.glass) {
    const q = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry); q.addColorStop(0, dark ? '#ff4d6a' : '#e8fbff'); q.addColorStop(0.4, dark ? '#5a0a1a' : '#5fd0ff'); q.addColorStop(1, dark ? '#1a0008' : '#0a3a6a');
    g.fillStyle = q; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(5,8,16,.9)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x + rx * 0.25, y - ry * 0.35, rx * 0.4, ry * 0.25, 0, 0, 7); g.fill();
  }
  // 航行灯（左=赤、右=緑）
  h.lights.forEach(([x, y]) => { const col = y < 64 ? '#ff5d5d' : '#5be37d'; dot(g, x, y, 4, col, 0.35); dot(g, x, y, 1.8, '#ffffff'); });
}

function drawPattern(g: CanvasRenderingContext2D, pat: Pattern, acc: string, hue: number, R: () => number) {
  switch (pat) {
    case 'camo': for (let i = 0; i < 30; i++) { const x = R() * 128, y = R() * 128, r = 6 + R() * 12; g.globalAlpha = 0.45; g.fillStyle = i % 2 ? '#1a1f14' : acc; g.beginPath(); g.ellipse(x, y, r, r * 0.6, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; break;
    case 'digi': for (let x = 0; x < 128; x += 5) for (let y = 0; y < 128; y += 5) { const v = R(); if (v < 0.3) { g.globalAlpha = 0.5; g.fillStyle = v < 0.12 ? '#10141a' : acc; g.fillRect(x, y, 5, 5); } } g.globalAlpha = 1; break;
    case 'carbon': g.globalAlpha = 0.3; g.strokeStyle = '#05070a'; g.lineWidth = 1.2; for (let k = -128; k < 256; k += 4) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); g.beginPath(); g.moveTo(k + 128, 0); g.lineTo(k, 128); g.stroke(); } g.globalAlpha = 1; line(g, [[20, 50], [110, 50]], 3, acc, 0.9); line(g, [[20, 78], [110, 78]], 3, acc, 0.9); break;
    case 'hex': { g.globalAlpha = 0.45; g.strokeStyle = acc; g.lineWidth = 1; const r = 6; for (let y = 0, row = 0; y < 140; y += r * 1.5, row++) for (let x = (row % 2) * r * 0.87; x < 140; x += r * 1.73) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.stroke(); } g.globalAlpha = 1; break; }
    case 'checker': g.globalAlpha = 0.4; g.fillStyle = acc; for (let x = 0; x < 128; x += 8) for (let y = 0; y < 128; y += 8) if (((x + y) / 8) % 2 === 0) g.fillRect(x, y, 8, 8); g.globalAlpha = 1; break;
    case 'chevron': for (let x = 30; x < 118; x += 14) line(g, [[x, 30], [x + 12, 64], [x, 98]], 3.5, acc, 0.8); break;
    case 'tiger': for (let k = 0; k < 16; k++) { const x = 8 + k * 7 + R() * 3; const pts: number[][] = []; for (let y = 0; y <= 128; y += 8) pts.push([x + Math.sin(y / 12 + k) * 4, y]); line(g, pts, 2 + R() * 2.5, '#120a04', 0.65); } break;
    case 'splat': for (let i = 0; i < 20; i++) { const x = R() * 128, y = R() * 128; dot(g, x, y, 2 + R() * 6, i % 3 ? acc : '#fff', 0.7); for (let j = 0; j < 4; j++) dot(g, x + (R() - 0.5) * 18, y + (R() - 0.5) * 18, 0.8 + R() * 1.6, acc, 0.7); } break;
    case 'fade': { const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, acc); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); g.globalAlpha = 0.8; g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1; for (let i = 0; i < 5; i++) line(g, [[10, 30 + i * 17], [60, 50 + i * 7]], 1, '#fff', 0.3); break; }
    case 'circuit': for (let i = 0; i < 16; i++) { let x = 8 + R() * 100, y = 16 + R() * 96; const pts: number[][] = [[x, y]]; for (let k = 0; k < 3; k++) { if (k % 2) y += (R() - 0.5) * 30; else x += 8 + R() * 18; pts.push([x, y]); } line(g, pts, 2.5, acc, 0.35); line(g, pts, 1, '#ffffff', 0.9); dot(g, x, y, 2, acc); } break;
    case 'flame': for (let i = 0; i < 9; i++) { const y = 28 + i * 9, len = 50 + R() * 50; g.globalAlpha = 0.8; const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.4, i % 2 ? '#ffb02e' : '#ff4d1f'); gr.addColorStop(1, 'rgba(255,60,20,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, y - 5); g.quadraticCurveTo(len * 0.6, y - 8, len, y); g.quadraticCurveTo(len * 0.6, y + 8, 0, y + 5); g.fill(); } g.globalAlpha = 1; break;
    case 'bolt': for (let i = 0; i < 4; i++) { let x = 6, y = 24 + i * 26; const pts: number[][] = [[x, y]]; while (x < 122) { x += 7 + R() * 9; y += (R() - 0.5) * 22; pts.push([x, y]); } line(g, pts, 4, acc, 0.45); line(g, pts, 1.3, '#ffffff', 0.95); } break;
    case 'nebula': { g.fillStyle = 'rgba(8,4,24,.55)'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 7; i++) { const x = R() * 128, y = R() * 128, r = 18 + R() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `hsla(${(hue + i * 45) % 360},90%,65%,0.8)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); } for (let i = 0; i < 50; i++) dot(g, R() * 128, R() * 128, 0.4 + R() * 0.9, '#fff', 0.95); break; }
    case 'stars': g.fillStyle = 'rgba(6,10,24,.6)'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 80; i++) dot(g, R() * 128, R() * 128, 0.4 + R() * 1.1, i % 6 ? '#fff' : acc, 0.95); for (let i = 0; i < 4; i++) { const x = 20 + R() * 90, y = 30 + R() * 70; line(g, [[x - 5, y], [x + 5, y]], 1, '#fff', 0.9); line(g, [[x, y - 5], [x, y + 5]], 1, '#fff', 0.9); } break;
    case 'chrome': line(g, [[16, 64], [120, 64]], 1.5, acc, 0.9); break;
    case 'stealth': for (let y = 14; y < 120; y += 16) line(g, [[10, y], [64, y + 6], [118, 64]], 1, acc, 0.6); break;
    case 'gold': { const gr = g.createLinearGradient(0, 30, 0, 98); gr.addColorStop(0, 'rgba(255,230,150,.35)'); gr.addColorStop(1, 'rgba(120,70,0,.25)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); for (let x = 20; x < 120; x += 12) line(g, [[x, 40], [x + 6, 64], [x, 88]], 1.2, '#ffd36a', 0.7); break; }
    case 'holo': { const gr = g.createLinearGradient(0, 0, 128, 128); for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, `hsla(${(hue + k * 60) % 360},100%,65%,0.7)`); g.globalAlpha = 0.6; g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1; for (let y = 6; y < 140; y += 5) line(g, [[0, y], [128, y - 24]], 0.8, '#ffffff', 0.22); break; }
    default: break;
  }
}

// =====================================================================
// Phaser で使う
// =====================================================================
/** Phaser 用のテクスチャ名。なければ作る（-1 は機体カラーの標準の絵） */
export function skinKey(scene: Phaser.Scene, skin: number | undefined, color: string): string {
  if (skin === undefined || skin < 0 || !skinDef(skin)) return `frame_${color}`;
  const key = `skin_${skin}`;
  if (!scene.textures.exists(key)) {
    const src = scene.textures.exists('frame_blue') ? scene.textures.get('frame_blue').getSourceImage() as HTMLImageElement : null;
    if (!src && seriesOf(skin).hull === 'base') return `frame_${color}`;
    scene.textures.addCanvas(key, paintSkin(src, skin, 128));
  }
  return key;
}

/** ゲーム中のエフェクト（1機ぶん）。毎フレーム update を呼ぶ */
export interface SkinFxInst { update(x: number, y: number, rot: number, moving: boolean, dt: number, spr: Phaser.GameObjects.Image): void; destroy(): void }
interface Pt { o: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; life: number; max: number; s0: number; s1: number; a0: number }
function ensureDot(scene: Phaser.Scene) {
  if (scene.textures.exists('sfx_dot')) return;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!;
  const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 32, 32); scene.textures.addCanvas('sfx_dot', c);
}
export function makeSkinFx(scene: Phaser.Scene, skin: number | undefined): SkinFxInst | null {
  if (skin === undefined || skin < 0) return null;
  const s = skinDef(skin); if (!s) return null;
  const ser = seriesOf(skin), fx: SkinFx = ser.fx; if (fx === 'none') return null;
  ensureDot(scene);
  const cw = COLORWAYS[s.color], acc = hexNum(cw.a), [mr, mg, mb] = hsl(cw.h, Math.max(cw.s, 60), 62), main = (Math.round(mr) << 16) | (Math.round(mg) << 8) | Math.round(mb);
  const hull = hullOf(ser.hull), eng = (hull?.engines ?? [[16, 64, 5]]).map(([x, y]) => [(x - 64) * 0.5, (y - 64) * 0.5]);
  const tips = (hull?.lights ?? [[40, 20], [40, 108]]).map(([x, y]) => [(x - 64) * 0.5, (y - 64) * 0.5]);
  const amount = [0.25, 0.5, 0.8, 1][settings.gfx.particles] ?? 0.8;
  const pts: Pt[] = [], pool: Phaser.GameObjects.Image[] = [];
  const objs: Phaser.GameObjects.GameObject[] = [];
  let t = 0, emitAcc = 0, hue = cw.h;
  const spawn = (x: number, y: number, vx: number, vy: number, life: number, s0: number, s1: number, tint: number, a0 = 1) => {
    if (pts.length > 60 * amount + 6) return;
    const o = pool.pop() ?? scene.add.image(0, 0, 'sfx_dot').setDepth(3.5).setBlendMode(Phaser.BlendModes.ADD);
    o.setVisible(true).setTint(tint).setPosition(x, y).setScale(s0).setAlpha(a0);
    pts.push({ o, x, y, vx, vy, life, max: life, s0, s1, a0 });
  };
  const rotp = (ox: number, oy: number, rot: number, x: number, y: number) => [x + ox * Math.cos(rot) - oy * Math.sin(rot), y + ox * Math.sin(rot) + oy * Math.cos(rot)];
  // ずっと出ている光（オーラ・発光）
  const halo = ['glow', 'pulse', 'aura', 'holo', 'cloak', 'shine', 'sparks', 'flames'].includes(fx) ? scene.add.image(0, 0, 'sfx_dot').setDepth(3.4).setBlendMode(Phaser.BlendModes.ADD).setTint(fx === 'aura' ? 0xffd36a : fx === 'flames' ? 0xff7a1f : main) : null;
  if (halo) objs.push(halo);
  const ring = fx === 'pulse' || fx === 'aura' ? scene.add.graphics().setDepth(3.4).setBlendMode(Phaser.BlendModes.ADD) : null;
  if (ring) objs.push(ring);
  const ghosts: Phaser.GameObjects.Image[] = [];
  let ghostT = 0, dead = false;
  const every = (sec: number) => { if (emitAcc >= sec / amount) { emitAcc = 0; return true; } return false; };
  return {
    update(x, y, rot, moving, dt, spr) {
      if (dead) return;
      t += dt; emitAcc += dt;
      const vis = spr.visible;
      // 粒を動かす
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i]; p.life -= dt; if (p.life <= 0) { p.o.setVisible(false); pool.push(p.o); pts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; const k = p.life / p.max;
        p.o.setPosition(p.x, p.y).setScale(p.s1 + (p.s0 - p.s1) * k).setAlpha(p.a0 * k);
      }
      if (halo) {
        const base = fx === 'aura' ? 2.6 : fx === 'cloak' ? 1.6 : 2.0;
        halo.setVisible(vis).setPosition(x, y).setScale(base + 0.18 * Math.sin(t * 3)).setAlpha((fx === 'aura' ? 0.55 : 0.32) + 0.1 * Math.sin(t * 2.2));
      }
      ring?.clear();
      if (!vis) return;
      switch (fx) {
        case 'thruster': if (moving && every(0.03)) for (const [ox, oy] of eng) { const [px, py] = rotp(ox, oy, rot, x, y); spawn(px, py, -Math.cos(rot) * 70, -Math.sin(rot) * 70, 0.35, 0.5, 0.1, acc); } break;
        case 'glow': if (every(0.18)) { const [px, py] = rotp(-20, (Math.random() - 0.5) * 20, rot, x, y); spawn(px, py, 0, 0, 0.7, 0.3, 0.05, main); } break;
        case 'pulse': {
          const ph = (t % 1.4) / 1.4; ring!.lineStyle(2, main, (1 - ph) * 0.7).strokeCircle(x, y, 18 + ph * 44);
          const ph2 = ((t + 0.7) % 1.4) / 1.4; ring!.lineStyle(1.5, acc, (1 - ph2) * 0.5).strokeCircle(x, y, 18 + ph2 * 44); break;
        }
        case 'sparks': if (every(0.1)) {
          const g = scene.add.graphics().setDepth(3.6).setBlendMode(Phaser.BlendModes.ADD); let px = x + (Math.random() - 0.5) * 50, py = y + (Math.random() - 0.5) * 50;
          const pp: number[][] = [[px, py]]; for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 24; py += (Math.random() - 0.5) * 24; pp.push([px, py]); }
          for (const [w, c, a] of [[4, acc, 0.5], [1.5, 0xffffff, 1]] as const) { g.lineStyle(w, c, a); g.beginPath(); g.moveTo(pp[0][0], pp[0][1]); for (const q of pp.slice(1)) g.lineTo(q[0], q[1]); g.strokePath(); }
          scene.tweens.add({ targets: g, alpha: 0, duration: 170, onComplete: () => g.destroy() });
        } break;
        case 'afterimage': case 'holo':
          if (fx === 'holo') { hue = (hue + dt * 90) % 360; const [r, g2, b] = hsl(hue, 90, 72).map(Math.round); spr.setTint((r << 16) | (g2 << 8) | b, 0xffffff, (b << 16) | (r << 8) | g2, 0xffffff); halo?.setTint((r << 16) | (g2 << 8) | b); }
          ghostT += dt;
          if (moving && ghostT > 0.06 / amount && ghosts.length < 6) {
            ghostT = 0; const gimg = scene.add.image(x, y, spr.texture.key).setRotation(rot).setScale(spr.scaleX).setDepth(3.3).setAlpha(0.4).setBlendMode(Phaser.BlendModes.ADD).setTint(fx === 'holo' ? (Math.random() < 0.5 ? 0xff4dff : 0x4dffff) : main);
            ghosts.push(gimg); scene.tweens.add({ targets: gimg, alpha: 0, duration: 320, onComplete: () => { gimg.destroy(); const i = ghosts.indexOf(gimg); if (i >= 0) ghosts.splice(i, 1); } });
          }
          break;
        case 'flames': if (every(0.02)) for (const [ox, oy] of tips) {
          const [px, py] = rotp(ox * 0.8, oy * 0.8, rot, x, y), sp = 40 + Math.random() * 50;
          spawn(px + (Math.random() - 0.5) * 6, py + (Math.random() - 0.5) * 6, -Math.cos(rot) * sp + (Math.random() - 0.5) * 30, -Math.sin(rot) * sp + (Math.random() - 0.5) * 30 - 12, 0.55, 0.6, 0.05, Math.random() < 0.5 ? 0xff5a1f : 0xffd36a);
        } break;
        case 'stardust': if (every(moving ? 0.025 : 0.12)) { const [px, py] = rotp(-24, (Math.random() - 0.5) * 34, rot, x, y); spawn(px, py, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 1.6, 0.35, 0.04, Math.random() < 0.3 ? acc : 0xffffff); } break;
        case 'shine': {   // きらめきが機首から機尾へ走る
          const ph = (t % 2.2) / 2.2; if (ph < 0.45 && every(0.015)) { const [px, py] = rotp(30 - ph * 130, -5, rot, x, y); spawn(px, py, 0, 0, 0.2, 0.6, 0.2, 0xffffff); }
          break;
        }
        case 'cloak': spr.setAlpha(0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.3)) - (Math.random() < 0.03 ? 0.3 : 0)); break;
        case 'aura': {
          if (every(0.018)) { const a = t * 2.4 + Math.random() * Math.PI * 2; spawn(x + Math.cos(a) * 38, y + Math.sin(a) * 38, 0, -14, 0.7, 0.4, 0.05, Math.random() < 0.7 ? 0xffd36a : 0xffffff); }
          ring!.lineStyle(1.5, 0xffd36a, 0.35 + 0.2 * Math.sin(t * 3)).strokeCircle(x, y, 40);
          ring!.lineStyle(1, 0xffffff, 0.25).strokeCircle(x, y, 44 + 2 * Math.sin(t * 5));
          break;
        }
        default: break;
      }
    },
    destroy() { dead = true; for (const p of pts) p.o.destroy(); for (const o of pool) o.destroy(); for (const o of objs) o.destroy(); for (const gh of ghosts) gh.destroy(); pts.length = 0; pool.length = 0; },
  };
}

/** 画面（一覧・プレビュー）用の画像。エフェクト付きのスキンは雰囲気も少し描く */
const urlCache = new Map<string, string>();
export async function skinUrl(id: number, size = 96): Promise<string> {
  const k = `${id}:${size}`; const hit = urlCache.get(k); if (hit) return hit;
  const img = seriesOf(id)?.hull === 'base' ? await loadSkinBase() : null;
  const ship = paintSkin(img, id, size);
  const s = skinDef(id); let out = ship;
  if (s && seriesOf(id).fx !== 'none') {
    out = document.createElement('canvas'); out.width = out.height = size; const g = out.getContext('2d')!;
    const cw = COLORWAYS[s.color], fx = seriesOf(id).fx, R = rng(id);
    const col = fx === 'aura' ? '#ffd36a' : fx === 'flames' ? '#ff7a1f' : cw.a;
    const q = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); q.addColorStop(0, col + '88'); q.addColorStop(1, col + '00');
    g.fillStyle = q; g.fillRect(0, 0, size, size);
    if (fx === 'stardust' || fx === 'aura' || fx === 'flames' || fx === 'sparks') for (let i = 0; i < 14; i++) { g.fillStyle = i % 3 ? '#ffffff' : col; g.globalAlpha = 0.8; g.beginPath(); g.arc(R() * size * 0.45, size * 0.2 + R() * size * 0.6, 0.6 + R() * 1.6, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.drawImage(ship, 0, 0);
  }
  const u = out.toDataURL(); urlCache.set(k, u); return u;
}
