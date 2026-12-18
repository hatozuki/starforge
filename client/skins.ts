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
  // ---- 追加の機体 ----
  // スワロー: 燕のような二股の尾と後退翼
  swallow: () => ({
    parts: [...P('fin', ...mirror([[36, 58], [8, 30], [2, 32], [22, 60]])), ...P('wing', ...mirror([[84, 58], [54, 20], [42, 18], [48, 57]])),
      ...P('body', sym([[124, 64], [102, 58], [62, 55], [30, 58], [20, 62]]))],
    glass: [[92, 64, 12, 4.5]], engines: [[22, 64, 5]], lights: [[4, 32], [4, 96]],
    lines: [[[54, 22], [70, 56]], [[54, 106], [70, 72]], [[40, 64], [110, 64]]],
  }),
  // ランサー: 長い槍の機首と胴の中ほどの輪
  lancer: () => {
    const ring = new Path2D(); ring.arc(54, 64, 17, 0, Math.PI * 2); ring.arc(54, 64, 11, 0, Math.PI * 2, true);
    return { parts: [...P('wing', ...mirror([[60, 57], [40, 30], [28, 30], [32, 57]])), ...P('fin', ...mirror([[26, 59], [12, 46], [8, 48], [16, 61]])),
      ...P('body', sym([[127, 64], [96, 61.5], [66, 57], [40, 55], [22, 58], [14, 62]])), ...P('pod', ring)],
      glass: [[78, 64, 10, 3.8]], engines: [[14, 64, 5]], lights: [[30, 31], [30, 97]], lines: [[[66, 64], [122, 64]], [[40, 30], [50, 56]], [[40, 98], [50, 72]]] };
  },
  // ドラグーン: こうもりのような竜の翼・角・長い尾
  dragon: () => ({
    parts: [...P('wing', ...mirror([[78, 56], [64, 30], [56, 8], [50, 24], [42, 14], [38, 30], [28, 22], [30, 40], [20, 42], [42, 56]])),
      ...P('fin', ...mirror([[112, 58], [98, 44], [96, 50]])), ...P('dark', ...mirror([[16, 61], [2, 54], [6, 60]])),
      ...P('body', sym([[122, 64], [110, 58], [96, 57], [70, 54], [44, 57], [22, 60], [6, 62]]))],
    glass: [[100, 64, 8, 4]], engines: [[36, 58, 4], [36, 70, 4]], lights: [[56, 10], [56, 118]],
    lines: [[[56, 12], [62, 54]], [[42, 16], [52, 54]], [[28, 24], [44, 54]], [[56, 116], [62, 74]], [[42, 112], [52, 74]], [[28, 104], [44, 74]]],
  }),
  // クリスタルウィング: 透き通った結晶の大きな翼
  crystalwing: () => ({
    parts: [...P('wing', ...mirror([[84, 56], [72, 26], [46, 4], [54, 30], [34, 18], [44, 40], [26, 38], [44, 56]])),
      ...P('body', sym([[124, 64], [98, 54], [52, 54], [28, 60]])), ...P('pod', poly([[78, 64], [66, 54], [54, 64], [66, 74]]))],
    glass: [[100, 64, 10, 4.5]], engines: [[28, 64, 5]], lights: [[46, 6], [46, 122]],
    lines: [[[72, 26], [60, 56]], [[46, 4], [54, 56]], [[34, 18], [48, 56]], [[72, 102], [60, 72]], [[46, 124], [54, 72]], [[34, 110], [48, 72]]],
  }),
  // イクリプス: 日食のような輪の機体
  eclipse: () => {
    const ring = new Path2D(); ring.arc(58, 64, 48, 0, Math.PI * 2); ring.arc(58, 64, 32, 0, Math.PI * 2, true);
    const core = new Path2D(); core.arc(58, 64, 22, 0, Math.PI * 2);
    return { parts: [...P('wing', ring), ...P('dark', core), ...P('body', sym([[126, 64], [100, 58], [76, 57], [66, 60]]))],
      glass: [[58, 64, 9, 9]], engines: [[12, 50, 4], [12, 78, 4]], lights: [[58, 17], [58, 111]], lines: [[[10, 64], [26, 64]]] };
  },
  // セイバー: 片刃の剣のように反った左右ちがいの翼
  saber: () => {
    const top = new Path2D(); top.moveTo(92, 58); top.bezierCurveTo(70, 40, 44, 16, 14, 8); top.bezierCurveTo(32, 26, 40, 44, 44, 57); top.closePath();
    const bot = new Path2D(); bot.moveTo(80, 70); bot.bezierCurveTo(62, 82, 48, 98, 30, 108); bot.bezierCurveTo(38, 92, 42, 80, 44, 71); bot.closePath();
    return { parts: [...P('wing', top, bot), ...P('body', sym([[124, 64], [98, 58], [46, 56], [22, 60]])), ...P('fin', poly([[34, 60], [16, 52], [12, 56], [26, 62]]))],
      glass: [[90, 64, 11, 4.5]], engines: [[22, 64, 5]], lights: [[16, 9], [32, 107]], lines: [[[30, 18], [80, 56]], [[40, 98], [70, 72]]] };
  },
  // スカラベ: 甲虫の丸い殻と頭
  scarab: () => ({
    parts: [...P('fin', ...mirror([[70, 30], [84, 18], [88, 22], [76, 34]]), ...mirror([[52, 30], [56, 14], [60, 16], [58, 32]]), ...mirror([[36, 34], [26, 22], [30, 20], [40, 32]])),
      ...P('wing', ell(58, 50, 42, 18, -0.08), ell(58, 78, 42, 18, 0.08)), ...P('body', ell(104, 64, 15, 14)), ...P('dark', poly([[100, 64], [18, 62], [18, 66]]))],
    glass: [[108, 64, 6, 7]], engines: [[16, 56, 4], [16, 72, 4]], lights: [[86, 20], [86, 108]],
    lines: [[[30, 50], [90, 50]], [[30, 78], [90, 78]], [[58, 34], [58, 94]]],
  }),
  // リヴァイアサン: 海竜のようにうねる長い胴とひれ
  leviathan: () => {
    const b = new Path2D();
    b.moveTo(126, 64); b.bezierCurveTo(116, 52, 100, 50, 88, 54); b.bezierCurveTo(70, 60, 60, 44, 44, 46); b.bezierCurveTo(28, 48, 20, 58, 4, 56);
    b.bezierCurveTo(16, 66, 26, 74, 44, 76); b.bezierCurveTo(62, 78, 70, 68, 88, 72); b.bezierCurveTo(100, 76, 116, 74, 126, 64); b.closePath();
    return { parts: [...P('fin', poly([[92, 54], [80, 30], [72, 34], [78, 56]]), poly([[60, 50], [46, 26], [38, 32], [50, 50]]), poly([[60, 76], [48, 100], [42, 94], [52, 76]]), poly([[28, 52], [14, 40], [10, 46], [22, 56]])),
      ...P('body', b)], glass: [[110, 64, 9, 5]], engines: [[8, 56, 4]], lights: [[80, 32], [48, 98]],
      lines: [[[100, 58], [80, 62], [60, 54], [40, 56], [16, 58]], [[100, 70], [80, 70], [60, 70], [40, 68]]] };
  },
  // セラフ: 3対の光の翼
  seraph: () => ({
    parts: [...P('wing', ...mirror([[80, 56], [74, 34], [66, 10], [60, 30], [62, 56]]), ...mirror([[60, 56], [48, 30], [34, 14], [36, 34], [44, 56]]), ...mirror([[44, 58], [28, 42], [12, 36], [20, 50], [30, 58]])),
      ...P('body', sym([[124, 64], [100, 57], [60, 55], [32, 58], [22, 62]])), ...P('pod', ell(70, 64, 9, 9))],
    glass: [[96, 64, 11, 4.5]], engines: [[22, 64, 5]], lights: [[66, 12], [66, 116]],
    lines: [[[66, 14], [70, 54]], [[36, 18], [52, 54]], [[14, 38], [36, 56]], [[66, 114], [70, 74]], [[36, 110], [52, 74]], [[14, 90], [36, 72]]],
  }),
};
const hullCache = new Map<Hull, HullDef>();
export function hullOf(h: Hull): HullDef | null { if (h === 'base') return null; let d = hullCache.get(h); if (!d) { d = HULLS[h](); hullCache.set(h, d); } return d; }

// =====================================================================
// 描く
// =====================================================================
/** スキンを描いたキャンバス（size×size）。機首は右向き */
export function paintSkin(src: CanvasImageSource | null, id: number, size = 128, shiny = false): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const s = skinDef(id); if (!s) { if (src) g.drawImage(src, 0, 0, size, size); return c; }
  const ser = seriesOf(id), cw = COLORWAYS[s.color], hull = hullOf(ser.hull);
  if (!hull) { if (src) recolorBase(g, src, s.series, cw, size); }
  else { g.save(); g.scale(size / 128, size / 128); drawHull(g, hull, s.series, cw, rng(id + 7)); g.restore(); }
  if (shiny) shinyCoat(g, size, id);
  return c;
}
/** 輝く個体: 機体に虹色の薄い膜ときらめき */
function shinyCoat(g: CanvasRenderingContext2D, size: number, id: number) {
  const R = rng(id * 31 + 5);
  g.save(); g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, 0, size, size);
  for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, `hsla(${k * 60},100%,70%,0.32)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  for (let y = -size; y < size * 2; y += size / 10) { g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = size / 64; g.beginPath(); g.moveTo(0, y); g.lineTo(size, y - size * 0.6); g.stroke(); }
  g.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = size * (0.25 + R() * 0.55), y = size * (0.3 + R() * 0.4), r = size * (0.03 + R() * 0.04);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = Math.max(1, size / 128);
    g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke();
  }
  g.restore();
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
  else if (pat === 'twotone') {   // 後ろ半分を2つ目の色で塗り分け、境目に差し色の線
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.62; g.fillStyle = css(cw.h2, Math.max(25, cw.s2), Math.min(70, Math.max(30, cw.l2))); g.beginPath(); g.moveTo(0, 0); g.lineTo(58, 0); g.lineTo(70, 128); g.lineTo(0, 128); g.closePath(); g.fill();
    g.globalAlpha = 1; line(g, [[58, 0], [70, 128]], 3, cw.a, 0.95); line(g, [[80, 64], [114, 64]], 2, cw.a, 0.6);
  }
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
  const H2 = cw.h2, S2 = chrome ? 10 : dark ? 20 : cw.s2, L2 = chrome ? 55 : dark ? 12 : cw.l2;   // 翼などの2つ目の色
  const shade: Record<Part['k'], number> = { body: 0, wing: -8, pod: 4, fin: -12, dark: -30 };
  // 影（下に少しずらした暗い形）
  g.save(); g.translate(0, 2.5); g.fillStyle = 'rgba(0,0,0,.35)'; for (const pt of h.parts) g.fill(pt.p); g.restore();
  // 部品ごとの下塗り（上が明るく下が暗い）
  for (const pt of h.parts) {
    const two = pt.k === 'wing' || pt.k === 'fin', hh = two ? H2 : H, ss = two ? S2 : S;
    const l = (two ? L2 : L) + (two ? 0 : shade[pt.k]), gr = g.createLinearGradient(0, 8, 0, 120);
    if (chrome) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, css(hh, 25, 78)); gr.addColorStop(0.5, css(hh, 20, 38)); gr.addColorStop(0.62, css(hh, 18, 70)); gr.addColorStop(1, css(hh, 25, 30)); }
    else { gr.addColorStop(0, css(hh, ss, l + 18)); gr.addColorStop(0.5, css(hh, ss, l)); gr.addColorStop(1, css(hh, ss, l - 20)); }
    g.fillStyle = gr; g.fill(pt.p);
  }
  // 柄（機体の形の中だけ）
  g.save(); const clip = new Path2D(); for (const pt of h.parts) clip.addPath(pt.p); g.clip(clip);
  drawPattern(g, pat, cw.a, H, R);
  // 上からの光
  const hl = g.createRadialGradient(80, 40, 4, 80, 40, 80); hl.addColorStop(0, 'rgba(255,255,255,.28)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(0, 0, 128, 128);
  // パネルの線
  for (const ln of h.lines ?? []) line(g, ln, 1.2, gold ? '#ffd36a' : 'rgba(0,0,0,.45)', gold ? 0.9 : 1);
  // ---- 細部（機械らしさ）: 装甲板の継ぎ目・リベット・縁の陰・鏡のような反射・航行用の発光ライン ----
  if (!['nebula', 'holo', 'aurora', 'void'].includes(pat)) {
    for (const y of [46, 82]) { line(g, [[0, y], [128, y]], 0.8, 'rgba(0,0,0,.35)'); line(g, [[0, y + 1], [128, y + 1]], 0.6, 'rgba(255,255,255,.14)'); }
    for (const x of [36, 58, 84, 104]) { line(g, [[x, 0], [x, 128]], 0.8, 'rgba(0,0,0,.28)'); line(g, [[x + 1, 0], [x + 1, 128]], 0.6, 'rgba(255,255,255,.1)'); }
    for (const y of [42, 86]) for (let x = 20; x < 120; x += 9) { dot(g, x + 0.4, y + 0.4, 0.9, '#000', 0.35); dot(g, x, y, 0.7, '#ffffff', 0.45); }
  }
  for (const pt of h.parts) { g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke(pt.p); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.18)'; g.stroke(pt.p); }   // 縁の陰（立体感）
  { const sp = g.createLinearGradient(30, 20, 70, 70); sp.addColorStop(0, 'rgba(255,255,255,0)'); sp.addColorStop(0.48, 'rgba(255,255,255,0)'); sp.addColorStop(0.5, `rgba(255,255,255,${chrome ? 0.55 : 0.22})`); sp.addColorStop(0.56, 'rgba(255,255,255,0)'); g.fillStyle = sp; g.fillRect(0, 0, 128, 128); }   // 鏡のような反射の筋
  g.restore();
  // 航行用の発光ライン（機首へ向かう差し色の光の線）
  g.save(); g.globalCompositeOperation = 'lighter'; line(g, [[40, 64], [104, 64]], 3, cw.a, 0.22); line(g, [[44, 64], [100, 64]], 1, '#ffffff', 0.35); g.restore();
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
    case 'wave': for (let k = 0; k < 7; k++) { const pts: number[][] = []; for (let x = 0; x <= 128; x += 6) pts.push([x, 22 + k * 14 + Math.sin(x / 10 + k) * 4]); line(g, pts, k % 2 ? 1.4 : 3, k % 2 ? '#ffffff' : acc, k % 2 ? 0.35 : 0.7); } break;
    case 'grid': { g.globalAlpha = 0.5; g.strokeStyle = acc; g.lineWidth = 0.8; for (let x = 4; x < 128; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } for (let y = 4; y < 128; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } g.globalAlpha = 1;
      for (let i = 0; i < 14; i++) { const x = 4 + Math.floor(R() * 12) * 10, y = 4 + Math.floor(R() * 12) * 10; dot(g, x, y, 2.6, acc, 0.5); dot(g, x, y, 1.1, '#ffffff', 0.95); } break; }
    case 'scale': for (let y = 0, row = 0; y < 140; y += 7, row++) for (let x = (row % 2) * 5; x < 140; x += 10) { g.globalAlpha = 0.5; g.strokeStyle = row % 3 ? '#0a0f0a' : acc; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 5.5, 0.15, Math.PI - 0.15); g.stroke(); } g.globalAlpha = 1; break;
    case 'crystal': for (let i = 0; i < 26; i++) { const x = R() * 128, y = R() * 128, r = 6 + R() * 14, a = R() * 6; g.globalAlpha = 0.18 + R() * 0.3; g.fillStyle = i % 3 ? '#ffffff' : acc; g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a + 2.2) * r * 0.6, y + Math.sin(a + 2.2) * r * 0.6); g.lineTo(x + Math.cos(a + 4) * r * 0.8, y + Math.sin(a + 4) * r * 0.8); g.closePath(); g.fill(); } g.globalAlpha = 1; break;
    case 'void': { g.fillStyle = 'rgba(4,2,10,.72)'; g.fillRect(0, 0, 128, 128); const q = g.createRadialGradient(58, 64, 18, 58, 64, 52); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.55, acc); q.addColorStop(0.62, 'rgba(255,255,255,.85)'); q.addColorStop(0.7, acc); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.75; g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1; break; }
    case 'tribal': for (let i = 0; i < 5; i++) { const x = 18 + i * 20; g.globalAlpha = 0.75; g.fillStyle = i % 2 ? '#0c0c10' : acc; g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 10, 40, x + 22, 30); g.quadraticCurveTo(x + 12, 46, x + 8, 64); g.quadraticCurveTo(x + 12, 82, x + 22, 98); g.quadraticCurveTo(x + 10, 88, x, 64); g.fill(); } g.globalAlpha = 1; break;
    case 'magma': { g.fillStyle = 'rgba(20,8,4,.6)'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 12; i++) { let x = R() * 128, y = R() * 128; const pts: number[][] = [[x, y]]; for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 30; y += (R() - 0.5) * 30; pts.push([x, y]); } line(g, pts, 4, '#ff5a1f', 0.55); line(g, pts, 1.4, '#ffd36a', 0.95); } break; }
    case 'aurora': for (let k = 0; k < 6; k++) { const pts: number[][] = []; for (let x = 0; x <= 128; x += 8) pts.push([x, 20 + k * 17 + Math.sin(x / 18 + k * 1.3) * 9]); line(g, pts, 9, k % 2 ? '#5bffa0' : '#c77dff', 0.22); line(g, pts, 2, k % 2 ? '#bfffe0' : acc, 0.55); } break;
    case 'sakura': for (let i = 0; i < 22; i++) { const x = R() * 128, y = R() * 128, a = R() * 6, r = 3 + R() * 4; g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = 0.75; for (let k = 0; k < 5; k++) { g.rotate((Math.PI * 2) / 5); g.fillStyle = k % 2 ? '#ffd0e4' : '#ffffff'; g.beginPath(); g.ellipse(r, 0, r, r * 0.55, 0, 0, 7); g.fill(); } g.fillStyle = acc; g.beginPath(); g.arc(0, 0, r * 0.35, 0, 7); g.fill(); g.restore(); } g.globalAlpha = 1; break;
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

// =====================================================================
// エフェクト（ゲーム画面とプレビューで同じものを動かす）
// =====================================================================
/** 描き方だけを決めた口。Phaser 用とキャンバス用の2つがある */
export interface FxDraw {
  dot(x: number, y: number, r: number, color: number, alpha: number): void;          // 光の粒（加算）
  ring(x: number, y: number, r: number, w: number, color: number, alpha: number): void;
  line(pts: number[][], w: number, color: number, alpha: number): void;
  ghost(x: number, y: number, rot: number, alpha: number, tint: number): void;       // 機体の残像
}
interface FPt { x: number; y: number; vx: number; vy: number; life: number; max: number; r0: number; r1: number; c: number; a: number; drag?: number }
interface FArc { pts: number[][]; life: number; max: number; c: number }
interface FGhost { x: number; y: number; rot: number; life: number; max: number; c: number }
/** 広がる光の輪（イオンの輪など） */
interface FRing { x: number; y: number; r0: number; r1: number; life: number; max: number; c: number; w: number }
const hexOf = (c: string) => parseInt(c.slice(1), 16);
const hslNum = (h: number, s: number, l: number) => { const [r, g, b] = hsl(((h % 360) + 360) % 360, s, l).map(Math.round); return (r << 16) | (g << 8) | b; };

/**
 * 1機ぶんのエフェクト。update で動かして draw で描く。
 * stage はミシックの進化段階（1〜3）。撃墜するほど派手になる。
 */
export class SkinFxSim {
  t = 0; private acc = 0; private pts: FPt[] = []; private arcs: FArc[] = []; private ghosts: FGhost[] = []; private ghostT = 0;
  private rings: FRing[] = []; private trail: number[][] = []; private trailT = 0; private rot0 = 0;
  readonly fx: SkinFx; readonly tier: number; readonly main: number; readonly sub: number; readonly accent: number; readonly glow: number;
  private eng: number[][]; private tips: number[][]; hue: number;
  /** 機体の見た目への影響（透明度・色） */
  sprAlpha = 1; sprTint: number | null = null;
  constructor(public skin: number, public quality = 1, public shiny = false) {
    const s = skinDef(skin)!, cw = COLORWAYS[s.color], ser = seriesOf(skin);
    this.fx = ser.fx; this.tier = s.tier; this.hue = cw.h;
    this.main = hslNum(cw.h, Math.max(cw.s, 55), 60); this.sub = hslNum(cw.h2, Math.max(cw.s2, 40), 60); this.accent = hexOf(cw.a); this.glow = hexOf(cw.g);
    const hull = hullOf(ser.hull);
    this.eng = (hull?.engines ?? [[16, 54, 5], [16, 74, 5]]).map(([x, y]) => [(x - 64) * 0.5, (y - 64) * 0.5]);
    this.tips = (hull?.lights ?? [[40, 20], [40, 108]]).map(([x, y]) => [(x - 64) * 0.5, (y - 64) * 0.5]);
  }
  private add(p: FPt) { if (this.pts.length < 30 + 90 * this.quality) this.pts.push(p); }
  private every(sec: number) { if (this.acc >= sec / Math.max(0.2, this.quality)) { this.acc = 0; return true; } return false; }
  private rot(ox: number, oy: number, r: number, x: number, y: number) { return [x + ox * Math.cos(r) - oy * Math.sin(r), y + ox * Math.sin(r) + oy * Math.cos(r)]; }
  update(dt: number, x: number, y: number, rot: number, moving: boolean, stage = 1) {
    this.t += dt; this.acc += dt; const t = this.t, R = Math.random, st = this.tier >= 4 ? stage : 1;
    for (let i = this.pts.length - 1; i >= 0; i--) { const p = this.pts[i]; p.life -= dt; if (p.life <= 0) { this.pts.splice(i, 1); continue; } const d = p.drag ?? 0; p.vx *= 1 - d * dt; p.vy *= 1 - d * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (let i = this.arcs.length - 1; i >= 0; i--) { this.arcs[i].life -= dt; if (this.arcs[i].life <= 0) this.arcs.splice(i, 1); }
    for (let i = this.ghosts.length - 1; i >= 0; i--) { this.ghosts[i].life -= dt; if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1); }
    for (let i = this.rings.length - 1; i >= 0; i--) { this.rings[i].life -= dt; if (this.rings[i].life <= 0) this.rings.splice(i, 1); }
    this.rot0 = rot;
    const back = (sp: number) => [-Math.cos(rot) * sp, -Math.sin(rot) * sp];
    // レア以上: 専用カラーの航跡（エンジンから出る光の粒）
    if (this.tier >= 1 && moving && this.every(this.tier >= 3 ? 0.018 : 0.028)) for (const [ox, oy] of this.eng) {
      const [px, py] = this.rot(ox, oy, rot, x, y), [vx, vy] = back(80 + R() * 40);
      this.add({ x: px, y: py, vx: vx + (R() - 0.5) * 20, vy: vy + (R() - 0.5) * 20, life: 0.45, max: 0.45, r0: 3.2, r1: 0.6, c: R() < 0.5 ? this.glow : this.accent, a: 0.9, drag: 1.5 });
    }
    this.sprAlpha = 1; this.sprTint = null;
    switch (this.fx) {
      case 'glow': if (this.every(0.12)) { const [px, py] = this.rot((R() - 0.5) * 40, (R() - 0.5) * 30, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: 0, life: 0.9, max: 0.9, r0: 2.5, r1: 0.4, c: this.glow, a: 0.7 }); } break;
      case 'afterimage': this.ghostT += dt; if (moving && this.ghostT > 0.05) { this.ghostT = 0; this.ghosts.push({ x, y, rot, life: 0.32, max: 0.32, c: this.glow }); } break;
      case 'sparks': if (this.every(0.09)) { let px = x + (R() - 0.5) * 54, py = y + (R() - 0.5) * 54; const pts = [[px, py]]; for (let k = 0; k < 5; k++) { px += (R() - 0.5) * 26; py += (R() - 0.5) * 26; pts.push([px, py]); } this.arcs.push({ pts, life: 0.16, max: 0.16, c: this.accent }); } break;
      case 'flames': if (this.every(0.014)) for (const [ox, oy] of this.tips) {
        const [px, py] = this.rot(ox * 0.85, oy * 0.85, rot, x, y), [vx, vy] = back(30 + R() * 60);
        this.add({ x: px + (R() - 0.5) * 6, y: py + (R() - 0.5) * 6, vx: vx + (R() - 0.5) * 30, vy: vy + (R() - 0.5) * 30 - 14, life: 0.6, max: 0.6, r0: 4.5, r1: 0.5, c: R() < 0.45 ? 0xff5a1f : R() < 0.5 ? 0xffd36a : this.glow, a: 1, drag: 0.8 });
      } break;
      case 'stardust': if (this.every(moving ? 0.022 : 0.1)) { const [px, py] = this.rot(-24, (R() - 0.5) * 36, rot, x, y); this.add({ x: px, y: py, vx: (R() - 0.5) * 14, vy: (R() - 0.5) * 14, life: 1.7, max: 1.7, r0: 2.4, r1: 0.3, c: R() < 0.3 ? this.accent : 0xffffff, a: 1 }); } break;
      case 'shine': { const ph = (t % 2.0) / 2.0; if (ph < 0.4 && this.every(0.012)) { const [px, py] = this.rot(34 - ph * 160, -4, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: 0, life: 0.2, max: 0.2, r0: 5, r1: 1, c: 0xffffff, a: 1 }); } break; }
      case 'cloak': this.sprAlpha = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.3)) - (R() < 0.03 ? 0.3 : 0); if (this.every(0.08)) { const [px, py] = this.rot((R() - 0.5) * 50, (R() - 0.5) * 50, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: -10, life: 0.5, max: 0.5, r0: 1.6, r1: 0.2, c: this.accent, a: 0.8 }); } break;
      case 'aura': {
        const n = st === 3 ? 0.006 : st === 2 ? 0.01 : 0.016;
        if (this.every(n)) { const a = t * 2.4 + R() * Math.PI * 2, rr = 34 + st * 6; this.add({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, vx: 0, vy: -16 - st * 6, life: 0.8, max: 0.8, r0: 2.4 + st * 0.6, r1: 0.3, c: R() < 0.7 ? 0xffd36a : 0xffffff, a: 1 }); }
        break;
      }
      case 'holo': {
        this.hue = (this.hue + dt * (60 + st * 40)) % 360; this.sprTint = hslNum(this.hue, 90, 75);
        this.ghostT += dt; if (moving && this.ghostT > (st >= 2 ? 0.035 : 0.07)) { this.ghostT = 0; this.ghosts.push({ x, y, rot, life: 0.36, max: 0.36, c: hslNum(this.hue + 180 * R(), 100, 65) }); }
        if (st === 3 && this.every(0.03)) { const a = R() * Math.PI * 2; this.add({ x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, life: 0.5, max: 0.5, r0: 2.2, r1: 0.3, c: hslNum(this.hue + R() * 360, 100, 70), a: 1 }); }
        break;
      }
      case 'cosmic': {   // 星雲の粒が渦を巻く。進化すると腕が増え、大きくなる
        const arms = st + 1, rr = 26 + st * 10;
        if (this.every(st === 3 ? 0.006 : st === 2 ? 0.01 : 0.016)) {
          const k = Math.floor(R() * arms), a = t * 1.6 + (k * Math.PI * 2) / arms, d = rr * (0.4 + R() * 0.8);
          this.add({ x: x + Math.cos(a + d / 30) * d, y: y + Math.sin(a + d / 30) * d, vx: -Math.sin(a) * 20, vy: Math.cos(a) * 20, life: 1.0, max: 1.0, r0: 2.6, r1: 0.3, c: R() < 0.4 ? this.glow : R() < 0.5 ? this.sub : 0xffffff, a: 1 });
        }
        if (moving && this.every(0.03)) { const [px, py] = this.rot(-22, (R() - 0.5) * 30, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: 0, life: 1.4, max: 1.4, r0: 1.8, r1: 0.2, c: 0xffffff, a: 1 }); }
        break;
      }
      case 'ion': if (this.every(moving ? 0.28 : 0.6)) { const [px, py] = this.rot(-20, 0, rot, x, y); this.rings.push({ x: px, y: py, r0: 6, r1: 30, life: 0.7, max: 0.7, c: R() < 0.5 ? this.glow : this.accent, w: 2 }); } break;
      case 'embers': if (this.every(0.03)) for (const [ox, oy] of this.tips) {
        if (R() < 0.5) continue; const [px, py] = this.rot(ox, oy, rot, x, y), [vx, vy] = back(20 + R() * 40);
        this.add({ x: px, y: py, vx: vx + (R() - 0.5) * 30, vy: vy + (R() - 0.5) * 30, life: 0.9, max: 0.9, r0: 2.2, r1: 0.3, c: R() < 0.5 ? 0xff7a1f : 0xffd36a, a: 1, drag: 1 });
      } break;
      case 'shards': if (this.every(moving ? 0.04 : 0.12)) {   // 小さなひし形の結晶片が後ろへ舞う
        const [px, py] = this.rot(-10 + (R() - 0.5) * 30, (R() - 0.5) * 50, rot, x, y), s = 3 + R() * 3, a = R() * 6;
        this.arcs.push({ pts: [[px + Math.cos(a) * s, py + Math.sin(a) * s], [px + Math.cos(a + 1.6) * s * 0.5, py + Math.sin(a + 1.6) * s * 0.5], [px - Math.cos(a) * s, py - Math.sin(a) * s], [px - Math.cos(a + 1.6) * s * 0.5, py - Math.sin(a + 1.6) * s * 0.5], [px + Math.cos(a) * s, py + Math.sin(a) * s]], life: 0.6, max: 0.6, c: R() < 0.5 ? this.glow : this.accent });
      } break;
      case 'eclipse': {   // 黒い太陽: コロナの光が渦を巻いて中心へ吸いこまれる。進化で大きく
        const rr = 34 + st * 8;
        if (this.every(st === 3 ? 0.008 : st === 2 ? 0.012 : 0.02)) { const a = R() * Math.PI * 2, d = rr * (1 + R() * 0.4); this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.cos(a) * d * 1.1 - Math.sin(a) * 40, vy: -Math.sin(a) * d * 1.1 + Math.cos(a) * 40, life: 0.8, max: 0.8, r0: 2.4, r1: 0.4, c: R() < 0.6 ? this.glow : 0xffffff, a: 1 }); }
        if (st >= 2 && this.every(0.5)) this.rings.push({ x, y, r0: rr * 1.6, r1: rr * 0.4, life: 0.7, max: 0.7, c: this.accent, w: 1.6 });
        break;
      }
      case 'magma': if (this.every(0.07)) { const [px, py] = this.rot((R() - 0.5) * 40, (R() - 0.5) * 34, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: 26, life: 0.9, max: 0.9, r0: 2.6, r1: 0.5, c: R() < 0.6 ? 0xff5a1f : 0xffb02e, a: 1, drag: 0.2 }); } break;
      case 'aurora': this.trailT += dt; if (this.trailT > 0.05) { this.trailT = 0; this.trail.unshift([x, y, rot]); if (this.trail.length > 22) this.trail.pop(); } break;
      case 'halo': if (this.every(0.12)) { const a = R() * Math.PI * 2; this.add({ x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: (R() - 0.5) * 20, vy: 12 + R() * 14, life: 1.4, max: 1.4, r0: 2.6, r1: 0.6, c: R() < 0.6 ? 0xffb0d8 : 0xffffff, a: 1 }); } break;
      default: break;
    }
    // 輝く個体: ときどき機体の上で星がきらめく
    if (this.shiny && this.every(0.25)) { const [px, py] = this.rot((R() - 0.5) * 44, (R() - 0.5) * 36, rot, x, y); this.add({ x: px, y: py, vx: 0, vy: 0, life: 0.35, max: 0.35, r0: 4, r1: 0.5, c: 0xffffff, a: 1 }); }
  }
  draw(d: FxDraw, x: number, y: number, stage = 1) {
    const t = this.t, st = this.tier >= 4 ? stage : 1;
    // 常に出ている光（エピック以上）
    if (this.tier >= 2 && this.fx !== 'thruster') {
      const c = this.fx === 'aura' ? 0xffd36a : this.fx === 'flames' ? 0xff7a1f : this.glow;
      d.dot(x, y, 30 + st * 7 + 3 * Math.sin(t * 3), c, (this.fx === 'aura' ? 0.28 : 0.16) + 0.05 * Math.sin(t * 2.2) + (st - 1) * 0.06);
    }
    if (this.fx === 'pulse') for (const off of [0, 0.7]) { const ph = ((t + off) % 1.4) / 1.4; d.ring(x, y, 18 + ph * 46, 2, off ? this.accent : this.glow, (1 - ph) * 0.7); }
    if (this.fx === 'aura') { d.ring(x, y, 40 + st * 4, 1.5, 0xffd36a, 0.35 + 0.2 * Math.sin(t * 3)); if (st >= 2) d.ring(x, y, 48 + st * 4 + 2 * Math.sin(t * 5), 1, 0xffffff, 0.3); if (st === 3) for (let k = 0; k < 6; k++) { const a = t * 1.5 + (k * Math.PI) / 3; d.dot(x + Math.cos(a) * 58, y + Math.sin(a) * 58, 5, 0xffd36a, 0.8); } }
    if (this.fx === 'cosmic') { d.ring(x, y, 30 + st * 10, 1.2, this.glow, 0.25 + 0.1 * Math.sin(t * 2)); if (st === 3) d.ring(x, y, 70 + 4 * Math.sin(t * 3), 2, this.sub, 0.3); }
    if (this.fx === 'eclipse') { d.ring(x, y, 22 + st * 6, 5, this.glow, 0.32 + 0.12 * Math.sin(t * 4)); d.ring(x, y, 26 + st * 7, 1.5, 0xffffff, 0.5); if (st >= 2) for (let k = 0; k < 8; k++) { const a = t * 0.8 + (k * Math.PI) / 4, r1 = 30 + st * 7, r2 = r1 + 10 + 6 * Math.sin(t * 5 + k); d.line([[x + Math.cos(a) * r1, y + Math.sin(a) * r1], [x + Math.cos(a) * r2, y + Math.sin(a) * r2]], 2, this.glow, 0.5); } }
    if (this.fx === 'aurora' && this.trail.length > 3) for (let b = 0; b < 3; b++) {   // 通った跡にゆらめく3本の光の帯
      const off = (b - 1) * 9, pts = this.trail.map(([px, py, r], i) => [px - Math.sin(r) * (off + Math.sin(t * 3 + i * 0.5 + b) * 4), py + Math.cos(r) * (off + Math.sin(t * 3 + i * 0.5 + b) * 4)]);
      d.line(pts, 7, b === 1 ? this.glow : b ? 0x5bffa0 : 0xc77dff, 0.16); d.line(pts, 2, b === 1 ? 0xffffff : b ? 0x5bffa0 : 0xc77dff, 0.45);
    }
    if (this.fx === 'halo') {   // 光の翼: 進化するほど枚数が増える
      const n = st + 1, r = this.rot0;
      for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
        const a = r + Math.PI + side * (0.9 + k * 0.32) + Math.sin(t * 2.2 + k) * 0.06, L = 34 + k * 7;
        const pts = [[x + Math.cos(a) * 10, y + Math.sin(a) * 10], [x + Math.cos(a - side * 0.12) * L * 0.6, y + Math.sin(a - side * 0.12) * L * 0.6], [x + Math.cos(a) * L, y + Math.sin(a) * L]];
        d.line(pts, 6, 0xffd6ea, 0.18); d.line(pts, 1.6, 0xffffff, 0.7);
      }
      d.ring(x - Math.cos(r) * 4, y - Math.sin(r) * 4, 30 + st * 4, 1.2, 0xffe6f2, 0.35);
    }
    for (const q of this.rings) { const k = q.life / q.max; d.ring(q.x, q.y, q.r1 + (q.r0 - q.r1) * k, q.w, q.c, 0.75 * k); }
    for (const g of this.ghosts) d.ghost(g.x, g.y, g.rot, 0.42 * (g.life / g.max), g.c);
    for (const a of this.arcs) { const k = a.life / a.max; d.line(a.pts, 4, a.c, 0.5 * k); d.line(a.pts, 1.4, 0xffffff, k); }
    for (const p of this.pts) { const k = p.life / p.max; d.dot(p.x, p.y, p.r1 + (p.r0 - p.r1) * k, p.c, p.a * k); }
  }
}

/** Phaser に描く: 光は加算の Graphics、残像は機体の絵を薄く重ねる */
export interface SkinFxInst { update(x: number, y: number, rot: number, moving: boolean, dt: number, spr: Phaser.GameObjects.Image, stage?: number): void; destroy(): void }
export function makeSkinFx(scene: Phaser.Scene, skin: number | undefined, shiny = false): SkinFxInst | null {
  if (skin === undefined || skin < 0 || !skinDef(skin)) return null;
  if (skinDef(skin)!.tier < 1 && !shiny) return null;
  const sim = new SkinFxSim(skin, [0.3, 0.55, 0.8, 1][settings.gfx.particles] ?? 0.8, shiny);
  const g = scene.add.graphics().setDepth(3.4).setBlendMode(Phaser.BlendModes.ADD);
  const pool: Phaser.GameObjects.Image[] = []; let used = 0, spr: Phaser.GameObjects.Image | null = null;
  const glows: Phaser.GameObjects.Image[] = []; let gUsed = 0;   // 光のにじみはふちのぼけた光の絵で描く（円で塗ると丸い枠に見える）
  const draw: FxDraw = {
    // 光のにじみは段階的に薄くする（1枚の大きな円だと、ふちが丸い枠に見える）
    dot: (x, y, r, c, a) => {
      if (a <= 0.01) return;
      const o = glows[gUsed] ?? (glows[gUsed] = scene.add.image(0, 0, 'glow').setDepth(3.4).setBlendMode(Phaser.BlendModes.ADD)); gUsed++;
      o.setVisible(true).setPosition(x, y).setScale((r * 2.2) / 31).setTint(c).setAlpha(Math.min(1, a * (r > 12 ? 0.9 : 0.6)));
      if (r <= 12) { g.fillStyle(c, a); g.fillCircle(x, y, r * 0.7); }   // 小さな粒は芯をはっきり
    },
    ring: (x, y, r, w, c, a) => { if (a > 0.01) { g.lineStyle(w * 4, c, a * 0.12); g.strokeCircle(x, y, r); g.lineStyle(w * 2, c, a * 0.25); g.strokeCircle(x, y, r); g.lineStyle(w, c, a * 0.8); g.strokeCircle(x, y, r); } },   // 光の輪はにじませる
    line: (pts, w, c, a) => { g.lineStyle(w, c, a); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokePath(); },
    ghost: (x, y, rot, a, c) => {
      if (!spr) return; const o = pool[used] ?? (pool[used] = scene.add.image(0, 0, spr.texture.key).setDepth(3.3).setBlendMode(Phaser.BlendModes.ADD)); used++;
      o.setTexture(spr.texture.key).setVisible(true).setPosition(x, y).setRotation(rot).setScale(spr.scaleX).setAlpha(a).setTint(c);
    },
  };
  return {
    update(x, y, rot, moving, dt, s, stage = 1) {
      spr = s; sim.update(dt, x, y, rot, moving, stage);
      g.clear(); used = 0; gUsed = 0;
      const v = scene.cameras.main.worldView, on = x > v.x - 300 && x < v.right + 300 && y > v.y - 300 && y < v.bottom + 300;   // 画面の外では描かない
      if (s.visible && on) sim.draw(draw, x, y, stage);
      for (let i = used; i < pool.length; i++) pool[i].setVisible(false);
      for (let i = gUsed; i < glows.length; i++) glows[i].setVisible(false);
      if (sim.sprTint !== null) s.setTint(sim.sprTint, 0xffffff, sim.sprTint, 0xffffff);
      if (sim.sprAlpha < 1) s.setAlpha(Math.min(s.alpha, sim.sprAlpha));
    },
    destroy() { g.destroy(); for (const o of pool) o.destroy(); for (const o of glows) o.destroy(); },
  };
}

/** キャンバスに描く（スキン画面のプレビュー用。ゲームと同じエフェクトが動く） */
const tintCv = document.createElement('canvas');
/** 機体の形だけに色を重ねた絵（背景に色が漏れないよう別のキャンバスで作る） */
function tinted(sh: HTMLCanvasElement, css: string) {
  tintCv.width = sh.width; tintCv.height = sh.height; const t = tintCv.getContext('2d')!;
  t.drawImage(sh, 0, 0); t.globalCompositeOperation = 'source-atop'; t.fillStyle = css; t.fillRect(0, 0, sh.width, sh.height); t.globalCompositeOperation = 'source-over';
  return tintCv;
}
export function canvasFxDraw(g: CanvasRenderingContext2D, ship: () => HTMLCanvasElement | null, scale = 1): FxDraw {
  const col = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${Math.max(0, Math.min(1, a))})`;
  return {
    dot: (x, y, r, c, a) => { if (a <= 0.01) return; const q = g.createRadialGradient(x, y, 0, x, y, r * 2 * scale); q.addColorStop(0, col(c, a)); q.addColorStop(0.4, col(c, a * 0.45)); q.addColorStop(1, col(c, 0)); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 2 * scale, 0, 7); g.fill(); },
    ring: (x, y, r, w, c, a) => { g.strokeStyle = col(c, a); g.lineWidth = w * scale; g.beginPath(); g.arc(x, y, r * scale, 0, 7); g.stroke(); },
    line: (pts, w, c, a) => { g.strokeStyle = col(c, a); g.lineWidth = w * scale; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); },
    ghost: (x, y, rot, a, c) => {
      const sh = ship(); if (!sh) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot);
      const w = 64 * scale; g.drawImage(tinted(sh, col(c, 0.5)), -w / 2, -w / 2, w, w); g.restore();
    },
  };
}

/** スキン画面のプレビュー: 機体がゆっくり宙を回り、エフェクトが動く。stage を変えるとミシックの進化が見られる */
export function startPreview(cv: HTMLCanvasElement, id: number, shiny: boolean, getStage: () => number): () => void {
  const g = cv.getContext('2d')!; let stop = false, last = performance.now();
  let ship: HTMLCanvasElement | null = null;
  const s = skinDef(id);
  void (async () => { const img = seriesOf(id)?.hull === 'base' ? await loadSkinBase() : null; ship = id < 0 ? null : paintSkin(img, id, 128, shiny); })();
  const sim = s ? new SkinFxSim(id, 1, shiny) : null;
  const tracer = !!s && s.tier >= 3, shots: { x: number; y: number; vx: number; vy: number; t: number }[] = []; let shotT = 0;   // レジェンダリー以上: 専用の曳光弾も見せる
  const W = cv.width, H = cv.height, sc = W / 220;
  const stars = Array.from({ length: 50 }, () => [Math.random() * W, Math.random() * H, Math.random()]);
  const loop = () => {
    if (stop || !cv.isConnected) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#060b18'; g.fillRect(0, 0, W, H);
    for (const st of stars) { st[0] -= dt * 30 * (0.3 + st[2]); if (st[0] < 0) st[0] += W; g.fillStyle = `rgba(255,255,255,${0.3 + st[2] * 0.6})`; g.fillRect(st[0], st[1], 1.5, 1.5); }
    // 機体は画面の中で小さな円を描いて飛ぶ（動いている時のエフェクトが見えるように）
    const t = (sim?.t ?? now / 1000), cx = W / 2 + Math.cos(t * 0.8) * W * 0.12, cy = H / 2 + Math.sin(t * 1.6) * H * 0.1, rot = Math.atan2(Math.cos(t * 1.6) * H * 0.16, -Math.sin(t * 0.8) * W * 0.096);
    g.save(); g.scale(sc, sc);
    const x = cx / sc, y = cy / sc, stg = getStage();
    if (sim) { sim.update(dt, x, y, rot, true, stg); g.globalCompositeOperation = 'lighter'; sim.draw(canvasFxDraw(g, () => ship, 1), x, y, stg); g.globalCompositeOperation = 'source-over'; }
    if (tracer) {
      shotT -= dt; if (shotT <= 0) { shotT = 0.45; shots.push({ x: x + Math.cos(rot) * 22, y: y + Math.sin(rot) * 22, vx: Math.cos(rot) * 260, vy: Math.sin(rot) * 260, t: 0.7 }); }
      const gl = COLORWAYS[s!.color].g; g.globalCompositeOperation = 'lighter';
      for (let i = shots.length - 1; i >= 0; i--) {
        const b = shots[i]; b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.t <= 0) { shots.splice(i, 1); continue; }
        g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2(b.vy, b.vx)); g.globalAlpha = Math.min(1, b.t * 3);
        const q = g.createLinearGradient(-24, 0, 6, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.7, gl); q.addColorStop(1, '#ffffff');
        g.fillStyle = q; g.beginPath(); g.ellipse(-9, 0, 15, 2.6, 0, 0, 7); g.fill(); g.restore();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    if (ship) {
      g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = sim?.sprAlpha ?? 1; const c = sim?.sprTint; g.drawImage(c != null ? tinted(ship, `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},0.35)`) : ship, -32, -32, 64, 64);
      g.restore();
    }
    g.restore();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return () => { stop = true; };
}

/** 画面（一覧）用の画像。エフェクト付きは雰囲気も少し描く */
const urlCache = new Map<string, string>();
export async function skinUrl(id: number, size = 96, shiny = false): Promise<string> {
  const k = `${id}:${size}:${shiny ? 1 : 0}`; const hit = urlCache.get(k); if (hit) return hit;
  const img = seriesOf(id)?.hull === 'base' ? await loadSkinBase() : null;
  const ship = paintSkin(img, id, size, shiny);
  const s = skinDef(id); let out = ship;
  if (s && s.tier >= 2) {
    out = document.createElement('canvas'); out.width = out.height = size; const g = out.getContext('2d')!;
    const cw = COLORWAYS[s.color], fx = seriesOf(id).fx, R = rng(id);
    const col = fx === 'aura' ? '#ffd36a' : fx === 'flames' ? '#ff7a1f' : cw.g;
    const q = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); q.addColorStop(0, col + '77'); q.addColorStop(1, col + '00');
    g.fillStyle = q; g.fillRect(0, 0, size, size);
    if (s.tier >= 3) for (let i = 0; i < 16; i++) { g.fillStyle = i % 3 ? '#ffffff' : col; g.globalAlpha = 0.85; g.beginPath(); g.arc(R() * size * 0.45, size * 0.2 + R() * size * 0.6, 0.6 + R() * 1.6, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.drawImage(ship, 0, 0);
  }
  const u = out.toDataURL(); urlCache.set(k, u); return u;
}
/** 輝く個体のテクスチャ */
export function skinKeyShiny(scene: Phaser.Scene, skin: number): string {
  const key = `skin_${skin}_s`;
  if (!scene.textures.exists(key)) {
    const src = scene.textures.exists('frame_blue') ? scene.textures.get('frame_blue').getSourceImage() as HTMLImageElement : null;
    scene.textures.addCanvas(key, paintSkin(src, skin, 128, true));
  }
  return key;
}

/** 白い曳光弾の絵（色は tint で付ける） */
export function ensureTracer(scene: Phaser.Scene) {
  if (scene.textures.exists('tracer_w')) return 'tracer_w';
  const c = document.createElement('canvas'); c.width = 56; c.height = 16; const g = c.getContext('2d')!;
  const q = g.createLinearGradient(0, 0, 56, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.6, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = q; g.beginPath(); g.ellipse(30, 8, 26, 5, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(46, 8, 9, 2.4, 0, 0, 7); g.fill();
  scene.textures.addCanvas('tracer_w', c); return 'tracer_w';
}
/** スキンの光の色（曳光弾・撃墜エフェクト） */
export function skinGlow(skin: number): number { const s = skinDef(skin % 1000); return s ? hexOf(COLORWAYS[s.color].g) : 0xffffff; }
export function skinAccent(skin: number): number { const s = skinDef(skin % 1000); return s ? hexOf(COLORWAYS[s.color].a) : 0xffffff; }
/** 撃墜エフェクト（レジェンダリー以上）: スキンの色の衝撃波と破片 */
export function killFx(scene: Phaser.Scene, x: number, y: number, skin: number) {
  const c1 = skinGlow(skin), c2 = skinAccent(skin), fx = seriesOf(skin % 1000)?.fx;
  const g = scene.add.graphics().setDepth(8.5).setBlendMode(Phaser.BlendModes.ADD), o = { k: 0 };
  const shards = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * Math.PI * 2 + Math.random() * 0.3, v: 140 + Math.random() * 160, c: i % 2 ? c1 : c2 }));
  scene.tweens.add({ targets: o, k: 1, duration: 900, ease: 'Cubic.easeOut', onUpdate: () => {
    const k = o.k, a = 1 - k; g.clear();
    g.lineStyle(6 * a + 1, c1, a).strokeCircle(x, y, 20 + k * 130); g.lineStyle(2, 0xffffff, a * 0.8).strokeCircle(x, y, 12 + k * 100);
    if (fx === 'aura' || fx === 'holo' || fx === 'cosmic') for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + k * 2; g.lineStyle(3 * a, c2, a); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * 160 * k, y + Math.sin(an) * 160 * k); g.strokePath(); }
    for (const s of shards) { const d = s.v * k; g.fillStyle(s.c, a); g.fillCircle(x + Math.cos(s.a) * d, y + Math.sin(s.a) * d, 4 * a + 1); }
  }, onComplete: () => g.destroy() });
}
/** 出撃ワープエフェクト（レジェンダリー以上）: 光の柱と輪 */
export function warpFx(scene: Phaser.Scene, x: number, y: number, skin: number) {
  const c1 = skinGlow(skin), g = scene.add.graphics().setDepth(8.5).setBlendMode(Phaser.BlendModes.ADD), o = { k: 0 };
  scene.tweens.add({ targets: o, k: 1, duration: 1100, ease: 'Sine.easeOut', onUpdate: () => {
    const k = o.k, a = 1 - k; g.clear();
    g.fillStyle(c1, 0.35 * a); g.fillRect(x - 14 * (1 - k * 0.7), y - 400, 28 * (1 - k * 0.7), 800);
    g.fillStyle(0xffffff, 0.6 * a); g.fillRect(x - 3, y - 400, 6, 800);
    for (let i = 0; i < 3; i++) { const kk = Math.min(1, k * 1.4 - i * 0.15); if (kk > 0) g.lineStyle(3, i ? 0xffffff : c1, (1 - kk) * 0.9).strokeEllipse(x, y, 40 + kk * 160, 14 + kk * 50); }
  }, onComplete: () => g.destroy() });
}
