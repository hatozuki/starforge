/**
 * 武器ごとの発射・弾道・着弾の演出（レールガン以外）
 *  fx（shared/defs.ts の BULLET_FX）: 0 ふつうの弾 / 1 火炎 / 2 プラズマ / 4 電撃（テスラ・イオン） / 5 パルスビーム / 6 フラック / 7 散弾
 *     8 ガウス / 9 バルカン / 10 クラスター / 11 クラスターの破片 / 12 ナパーム / 13 重力弾 / 14 オプションの光弾 / 15 跳ね返された弾
 *  - beam  : 照射ビーム（毎フレーム、押している間）
 *  - zone  : 残る場（ナパームの炎の海・重力の渦）
 *  - nova など: 衝撃波・跳ね返し・会心などの一瞬の演出
 *  - muzzle: 撃った瞬間（砲口の光・衝撃波・薬莢・稲妻など）と音
 *  - trail : 飛んでいる弾の後ろに残る光や煙（毎フレーム）
 *  - impact: 当たった・消えた所（火花・爆発・電撃の散りなど）
 */
import Phaser from 'phaser';
import { wpnSound } from './audio';
import { hasTracer } from '../shared/progress';
import { skinGlow } from './skins';

/** 武器の光の色（レジェンダリー以上のスキンはスキンの色） */
const FX_COL: Record<number, number> = { 0: 0xcfeeff, 1: 0xffa040, 2: 0xc08bff, 4: 0x9fe4ff, 5: 0x7dffd8, 6: 0xffb24a, 7: 0xffe3a8,
  8: 0x8fd8ff, 9: 0xffd27a, 10: 0xff9a5a, 11: 0xffb060, 12: 0xff7a2a, 13: 0xb070ff, 14: 0x7fffe0, 15: 0xfff0a0 };
export const wpnCol = (fx: number, skin?: number) => skin !== undefined && skin >= 0 && hasTracer(skin % 1000) ? skinGlow(skin) : FX_COL[fx] ?? 0xcfeeff;

/** kind: 0 光の粒 1 煙 2 光の筋 3 薬莢 4 きらめき（4本のとげ） 5 濃い煙 6 炎のかたまり（白→黄→橙→赤→消える） 7 吸い込まれる粒（中心 cx,cy へ） */
type Pt = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number; kind: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; a?: number; len?: number; drag?: number; cx?: number; cy?: number; up?: number };
type Beam = { x: number; y: number; a: number; len: number; hit: boolean; c: number; /** 消える時刻（ms。重い端末でフレームが遅れても、描く前に消えないように） */ until: number; w: number; t: number };
type Zone = { x: number; y: number; r: number; t: number; max: number; z: 0 | 1; spin: number };
type Bolt = { pts: number[][]; t: number; max: number; c: number; w: number };
type Ring = { x: number; y: number; t: number; max: number; r0: number; r1: number; c: number; w: number };
const ADD = Phaser.BlendModes.ADD;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** ノヴァ: 広がる衝撃波の内側を一瞬明るく塗る */
function g0(w: WeaponFx, x: number, y: number, r: number) { for (let i = 0; i < 3; i++) w.pulse(x, y, 10 + i * 20, r * (0.6 + i * 0.12), 0.3 + i * 0.06, 0x4fb3ff, 8 - i * 2); }
export class WeaponFx {
  private g: Phaser.GameObjects.Graphics;      // 光（加算）
  private gs: Phaser.GameObjects.Graphics;     // 煙・薬莢（ふつうの重ね方）
  private pts: Pt[] = []; private bolts: Bolt[] = []; private rings: Ring[] = [];
  private beams = new Map<string, Beam>(); private zones: Zone[] = []; private beamSnd = new Map<string, number>();
  level = 3; shake = true;
  /** 音を出さない（図鑑のプレビュー） */ silent = false;
  ws(k: Parameters<typeof wpnSound>[0], x?: number, y?: number) { if (!this.silent) wpnSound(k, x, y); }
  private sndT = new Map<string, number>();
  constructor(private scene: Phaser.Scene) {
    this.gs = scene.add.graphics().setDepth(5.4);
    this.g = scene.add.graphics().setDepth(6.2).setBlendMode(ADD);
  }
  private get L() { return [0, 0.4, 0.7, 1][this.level] ?? 1; }
  private add(p: Pt) { if (this.pts.length < 1400) this.pts.push(p); }
  /** ほかの演出（gearfx.ts）から使う: 光の粒・煙・きらめき・輪・稲妻 */
  spark(x: number, y: number, vx: number, vy: number, life: number, r: number, c: number, kind: Pt['kind'] = 0, drag = 0, len?: number, ang?: number) { this.add({ x, y, vx, vy, life, max: life, r, c, kind, drag, len, a: ang ?? Math.atan2(vy, vx) }); }
  pulse(x: number, y: number, r0: number, r1: number, max: number, c: number, w = 2) { this.ring(x, y, r0, r1, max, c, w); }
  arc(x0: number, y0: number, x1: number, y1: number, c: number, w = 2, max = 0.12, seg = 6, jit = 10) { this.bolt(x0, y0, x1, y1, c, w, max, seg, jit); }
  get quality() { return this.L; }
  private ring(x: number, y: number, r0: number, r1: number, max: number, c: number, w = 2) { if (this.rings.length < 80) this.rings.push({ x, y, t: 0, max, r0, r1, c, w }); }
  private bolt(x0: number, y0: number, x1: number, y1: number, c: number, w = 2, max = 0.12, seg = 6, jit = 10) {
    const pts: number[][] = [[x0, y0]]; const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    for (let i = 1; i < seg; i++) { const f = i / seg, j = (Math.random() - 0.5) * 2 * jit; pts.push([x0 + dx * f + nx * j, y0 + dy * f + ny * j]); }
    pts.push([x1, y1]); if (this.bolts.length < 60) this.bolts.push({ pts, t: 0, max, c, w });
  }
  /** 同じ音を鳴らしすぎない（速い連射の武器） */
  private snd(key: string, gap: number, fn: () => void) { const n = performance.now(); if (n - (this.sndT.get(key) ?? 0) < gap) return; this.sndT.set(key, n); fn(); }

  /** 撃った瞬間。heavy = 威力の大きい弾（大砲など） */
  muzzle(fx: number, x: number, y: number, a: number, col: number, mine: boolean, heavy = false, sound = true) {
    const c = Math.cos(a), s = Math.sin(a), L = this.L, px = mine ? undefined : x, py = mine ? undefined : y;
    switch (fx) {
      case 1: {   // 火炎: 青い口火・吹き出す炎の舌・火の粉・黒い煙
        this.add({ x: x - c * 4, y: y - s * 4, vx: c * 30, vy: s * 30, life: 0.09, max: 0.09, r: rnd(3, 4.5), c: 0x6ab8ff, kind: 0 });   // 青い口火
        for (let i = 0; i < 3 * L + 1; i++) { const aa = a + rnd(-0.28, 0.28), sp = rnd(260, 520); this.add({ x: x + c * 6, y: y + s * 6, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.16, 0.36), max: 0.36, r: rnd(3, 6), c: 0xffffff, kind: 6, drag: 2.2 }); }
        for (let i = 0; i < 2 * L; i++) { const aa = a + rnd(-0.5, 0.5), sp = rnd(160, 420); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.3, 0.7), max: 0.7, r: rnd(0.8, 1.6), c: Math.random() < 0.5 ? 0xffe08a : 0xff8a2a, kind: 0, drag: 1.2 }); }   // 火の粉
        if (Math.random() < 0.3 * L) this.add({ x: x + c * rnd(120, 220), y: y + s * rnd(120, 220), vx: c * 70 + rnd(-25, 25), vy: s * 70 + rnd(-25, 25), life: rnd(0.8, 1.3), max: 1.3, r: rnd(9, 15), c: 0x2a2020, kind: 5, drag: 1.4 });   // 黒い煙
        if (sound) this.snd('fl' + mine, 110, () => this.ws('flame', px, py));
        break;
      }
      case 2: {   // プラズマ: 紫の衝撃波と、砲口に渦を巻く光
        this.ring(x, y, 4, 34, 0.3, col, 3); this.ring(x, y, 2, 18, 0.18, 0xffffff, 2);
        for (let i = 0; i < 10 * L; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(60, 200); this.add({ x, y, vx: Math.cos(aa) * sp + c * 80, vy: Math.sin(aa) * sp + s * 80, life: rnd(0.2, 0.4), max: 0.4, r: rnd(1.5, 3), c: col, kind: 0, drag: 4 }); }
        if (mine && this.shake) this.scene.cameras.main.shake(90, 0.003);
        if (sound) this.ws('plasma', px, py);
        break;
      }
      case 4: {   // 電撃: 砲口から稲妻が何本も走る
        for (let i = 0; i < 2 + Math.round(2 * L); i++) { const aa = a + rnd(-0.6, 0.6), d = rnd(26, 60); this.bolt(x, y, x + Math.cos(aa) * d, y + Math.sin(aa) * d, i ? col : 0xffffff, i ? 1.5 : 2.4, 0.09, 5, 7); }
        this.ring(x, y, 2, 16, 0.14, col, 2);
        if (sound) this.snd('zp' + mine, 70, () => this.ws('zap', px, py));
        break;
      }
      case 5: {   // パルスビーム: 砲口に光の輪が連なる
        for (let i = 0; i < 3; i++) this.ring(x + c * i * 12, y + s * i * 12, 2, 9 - i * 2, 0.12 + i * 0.03, col, 1.6);
        if (sound) this.snd('pb' + mine, 60, () => this.ws('pulse', px, py));
        break;
      }
      case 6: {   // フラック: 重い砲声、煙と大きな光
        this.ring(x, y, 4, 26, 0.22, 0xffc070, 3);
        for (let i = 0; i < 4 * L + 1; i++) this.add({ x, y, vx: c * rnd(30, 90) + rnd(-30, 30), vy: s * rnd(30, 90) + rnd(-30, 30), life: rnd(0.5, 0.9), max: 0.9, r: rnd(5, 9), c: 0x3a3430, kind: 1, drag: 2 });
        this.shell(x, y, a, 0xd8a040);
        if (mine && this.shake) this.scene.cameras.main.shake(80, 0.0035);
        if (sound) this.ws('flak', px, py);
        break;
      }
      case 7: {   // 散弾: 前に広がる爆炎、煙、薬莢が飛ぶ
        for (let i = 0; i < 14 * L + 2; i++) { const aa = a + rnd(-0.45, 0.45), sp = rnd(160, 520); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.08, 0.22), max: 0.22, r: rnd(1.4, 3), c: Math.random() < 0.4 ? 0xffffff : 0xffc860, kind: 0, drag: 6 }); }
        for (let i = 0; i < 5 * L + 1; i++) { const aa = a + rnd(-0.5, 0.5); this.add({ x: x + Math.cos(aa) * 10, y: y + Math.sin(aa) * 10, vx: Math.cos(aa) * rnd(40, 120), vy: Math.sin(aa) * rnd(40, 120), life: rnd(0.5, 0.9), max: 0.9, r: rnd(5, 10), c: 0x3a3836, kind: 1, drag: 2.5 }); }
        this.ring(x, y, 4, 30, 0.16, 0xffd890, 3);
        this.shell(x, y, a, 0xd03a2a);
        if (mine && this.shake) this.scene.cameras.main.shake(110, 0.005);
        if (sound) this.ws('shotgun', px, py);
        break;
      }
      case 8: {   // ガウス: 砲身に沿って電磁の輪が並び、青白い閃光と衝撃波
        for (let i = 0; i < 4; i++) this.ring(x - c * i * 9, y - s * i * 9, 3, 11 - i, 0.16 + i * 0.04, i ? col : 0xffffff, 2);
        this.ring(x, y, 4, 40, 0.3, col, 3);
        for (let i = 0; i < 8 * L; i++) { const aa = a + rnd(-0.25, 0.25); this.add({ x, y, vx: Math.cos(aa) * rnd(300, 700), vy: Math.sin(aa) * rnd(300, 700), life: rnd(0.08, 0.2), max: 0.2, r: 1, c: 0xdff6ff, kind: 2, a: aa, len: rnd(10, 22) }); }
        for (let i = 0; i < 2; i++) { const aa = a + rnd(-0.8, 0.8); this.bolt(x, y, x + Math.cos(aa) * rnd(20, 40), y + Math.sin(aa) * rnd(20, 40), col, 1.4, 0.08, 4, 6); }
        if (mine && this.shake) this.scene.cameras.main.shake(120, 0.005);
        if (sound) this.ws('gauss', px, py);
        break;
      }
      case 9: {   // バルカン: 回る砲身の左右で交互に光り、熱い薬莢が飛ぶ
        const side = (performance.now() / 45 | 0) % 2 ? 1 : -1, ox = -s * side * 3, oy = c * side * 3;
        for (let i = 0; i < 3 * L; i++) { const aa = a + rnd(-0.4, 0.4); this.add({ x: x + ox, y: y + oy, vx: Math.cos(aa) * rnd(160, 380), vy: Math.sin(aa) * rnd(160, 380), life: rnd(0.05, 0.12), max: 0.12, r: 1, c: i % 2 ? 0xffffff : 0xffc860, kind: 2, a: aa, len: rnd(5, 10) }); }
        this.add({ x: x + ox, y: y + oy, vx: 0, vy: 0, life: 0.05, max: 0.05, r: rnd(5, 8), c: 0xffe0a0, kind: 0 });
        if (Math.random() < 0.6) this.shell(x, y, a, 0xe0b040);
        if (sound) this.snd('vu' + mine, 55, () => this.ws('vulcan', px, py));
        break;
      }
      case 10: {   // クラスター: ポンッと打ち上げる。白い煙の輪
        this.ring(x, y, 4, 24, 0.22, 0xffd0a0, 3);
        for (let i = 0; i < 5 * L + 1; i++) this.add({ x, y, vx: c * rnd(20, 80) + rnd(-40, 40), vy: s * rnd(20, 80) + rnd(-40, 40), life: rnd(0.5, 1), max: 1, r: rnd(5, 9), c: 0x5a5450, kind: 1, drag: 2 });
        if (mine && this.shake) this.scene.cameras.main.shake(70, 0.003);
        if (sound) this.ws('cluster', px, py);
        break;
      }
      case 12: {   // ナパーム: 燃える塊を吐き出す
        for (let i = 0; i < 8 * L + 2; i++) { const aa = a + rnd(-0.4, 0.4), sp = rnd(80, 300); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.2, 0.5), max: 0.5, r: rnd(4, 8), c: 0xffffff, kind: 6, drag: 3 }); }
        for (let i = 0; i < 3 * L; i++) this.add({ x, y, vx: c * rnd(20, 60) + rnd(-30, 30), vy: s * rnd(20, 60) + rnd(-30, 30), life: rnd(0.7, 1.2), max: 1.2, r: rnd(8, 13), c: 0x2a2220, kind: 5, drag: 1.5 });
        if (mine && this.shake) this.scene.cameras.main.shake(80, 0.0035);
        if (sound) this.ws('napalm', px, py);
        break;
      }
      case 13: {   // 重力弾: 光が砲口へ吸い込まれてから撃ち出される
        this.ring(x, y, 36, 3, 0.28, col, 2.5); this.ring(x, y, 24, 2, 0.2, 0xffffff, 1.5);
        for (let i = 0; i < 14 * L; i++) { const aa = Math.random() * Math.PI * 2, d = rnd(24, 54); this.add({ x: x + Math.cos(aa) * d, y: y + Math.sin(aa) * d, vx: 0, vy: 0, life: rnd(0.2, 0.35), max: 0.35, r: rnd(1.2, 2.2), c: Math.random() < 0.3 ? 0xffffff : col, kind: 7, cx: x, cy: y }); }
        if (mine && this.shake) this.scene.cameras.main.shake(140, 0.004);
        if (sound) this.ws('grav', px, py);
        break;
      }
      case 11: case 14: case 15: break;   // 破片・オプション・跳ね返された弾は発射の演出なし
      default: {   // ふつうの弾: 十字の光と短い火花。重い弾は衝撃波と薬莢も
        for (let i = 0; i < (heavy ? 5 : 2) * L; i++) { const aa = a + rnd(-0.5, 0.5), sp = rnd(140, 360); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.06, 0.16), max: 0.16, r: 1, c: col, kind: 2, a: aa, len: rnd(5, 10) }); }
        if (heavy) { this.ring(x, y, 3, 22, 0.18, col, 2.4); this.shell(x, y, a, 0xc8a050); if (mine && this.shake) this.scene.cameras.main.shake(60, 0.0025); if (sound) this.ws('cannon', px, py); }
        break;
      }
    }
  }
  /** 薬莢（横へはじき出されて、くるくる回って落ちる） */
  private shell(x: number, y: number, a: number, c: number) {
    if (this.level < 2) return;
    const side = Math.random() < 0.5 ? 1 : -1, aa = a + side * Math.PI / 2 + rnd(-0.3, 0.3) + Math.PI * 0.15 * -side;
    this.add({ x: x - Math.cos(a) * 14, y: y - Math.sin(a) * 14, vx: Math.cos(aa) * rnd(90, 160), vy: Math.sin(aa) * rnd(90, 160), life: 0.7, max: 0.7, r: 2, c, kind: 3, a: Math.random() * 6, drag: 3 });
  }
  /** 飛んでいる弾の後ろ（毎フレーム、弾ごと） */
  trail(fx: number, x: number, y: number, vx: number, vy: number, col: number, dt: number) {
    const L = this.L; if (!L) return;
    const k = dt * 60 * L;
    if (fx === 2) { if (Math.random() < 0.9 * k) this.add({ x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: -vx * 0.05 + rnd(-30, 30), vy: -vy * 0.05 + rnd(-30, 30), life: rnd(0.2, 0.4), max: 0.4, r: rnd(2, 4), c: col, kind: 0, drag: 3 }); }
    else if (fx === 6) { if (Math.random() < 0.6 * k) this.add({ x, y, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.5, max: 0.5, r: rnd(2.5, 4), c: 0x5a504a, kind: 1, drag: 1 }); }
    else if (fx === 4) { if (Math.random() < 0.35 * k) { const a = Math.atan2(vy, vx) + Math.PI + rnd(-0.8, 0.8); this.bolt(x, y, x + Math.cos(a) * rnd(10, 22), y + Math.sin(a) * rnd(10, 22), col, 1.2, 0.06, 3, 5); } }
    else if (fx === 1) {   // 火炎: 火の粉と、かすかな陽炎のような熱い粒
      if (Math.random() < 0.3 * k) this.add({ x, y, vx: rnd(-50, 50) + vx * 0.1, vy: rnd(-50, 50) + vy * 0.1, life: rnd(0.3, 0.6), max: 0.6, r: rnd(0.8, 1.6), c: Math.random() < 0.5 ? 0xffd070 : 0xff7a2a, kind: 0, drag: 1 });
      if (Math.random() < 0.12 * k) this.add({ x, y, vx: vx * 0.15 + rnd(-20, 20), vy: vy * 0.15 + rnd(-20, 20), life: rnd(0.25, 0.4), max: 0.4, r: rnd(5, 9), c: 0xffffff, kind: 6, drag: 2 });
    }
    else if (fx === 8) {   // ガウス: 通り道に電磁の輪と青白い残像
      if (Math.random() < 0.5 * k) { const a = Math.atan2(vy, vx); this.add({ x, y, vx: 0, vy: 0, life: 0.18, max: 0.18, r: 1, c: col, kind: 2, a: a + Math.PI, len: Math.min(60, Math.hypot(vx, vy) * 0.03) }); }
      if (Math.random() < 0.18 * k) this.ring(x, y, 2, 12, 0.22, col, 1.5);
    }
    else if (fx === 10) { if (Math.random() < 0.5 * k) this.add({ x, y, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.6, max: 0.6, r: rnd(2.5, 4.5), c: 0x6a6460, kind: 1, drag: 1 }); if (Math.random() < 0.15 * k) this.add({ x, y, vx: 0, vy: 0, life: 0.08, max: 0.08, r: 3, c: 0xff4040, kind: 0 }); }   // 煙と、点滅する赤い光
    else if (fx === 11) { if (Math.random() < 0.6 * k) this.add({ x, y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.2, max: 0.2, r: rnd(1, 2), c: 0xffb060, kind: 0, drag: 2 }); }
    else if (fx === 12) {   // ナパーム: 燃えながら飛び、火の雫が垂れる
      if (Math.random() < 0.7 * k) this.add({ x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: -vx * 0.1 + rnd(-30, 30), vy: -vy * 0.1 + rnd(-30, 30), life: rnd(0.2, 0.45), max: 0.45, r: rnd(4, 7), c: 0xffffff, kind: 6, drag: 2 });
      if (Math.random() < 0.25 * k) this.add({ x, y, vx: rnd(-15, 15), vy: rnd(-15, 15), life: rnd(0.6, 1), max: 1, r: rnd(5, 8), c: 0x2a2220, kind: 5, drag: 1 });
    }
    else if (fx === 13) {   // 重力弾: まわりの光の粒が渦を巻いて吸い込まれていく
      if (Math.random() < 0.8 * k) { const aa = Math.random() * Math.PI * 2, d = rnd(18, 40); this.add({ x: x + Math.cos(aa) * d, y: y + Math.sin(aa) * d, vx: vx, vy: vy, life: 0.25, max: 0.25, r: rnd(1, 2), c: Math.random() < 0.3 ? 0xffffff : col, kind: 7, cx: x, cy: y }); }
    }
    else if (fx === 14 || fx === 15) { if (Math.random() < 0.3 * k) this.add({ x, y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.15, max: 0.15, r: 1.2, c: col, kind: 0 }); }
  }
  /** 当たった所（hit=何かに当たった / false=届いて消えた） */
  impact(fx: number, x: number, y: number, a: number, col: number, hit: boolean, heavy = false) {
    const L = this.L;
    switch (fx) {
      case 1: {   // 火炎: 当たると燃え広がり、消える時は煙になる
        if (hit) { for (let i = 0; i < 3 * L + 1; i++) this.add({ x, y, vx: rnd(-90, 90), vy: rnd(-90, 90), life: rnd(0.2, 0.45), max: 0.45, r: rnd(4, 8), c: 0xffffff, kind: 6, drag: 3 }); for (let i = 0; i < 3 * L; i++) this.add({ x, y, vx: rnd(-140, 140), vy: rnd(-140, 140), life: rnd(0.3, 0.6), max: 0.6, r: rnd(1, 1.8), c: 0xffd070, kind: 0, drag: 2 }); }
        else if (Math.random() < 0.5 * L) this.add({ x, y, vx: Math.cos(a) * 40 + rnd(-20, 20), vy: Math.sin(a) * 40 + rnd(-20, 20), life: rnd(0.6, 1.1), max: 1.1, r: rnd(7, 12), c: 0x2a2424, kind: 5, drag: 1.5 });
        break;
      }
      case 8: {   // ガウス: 青い衝撃波と、はじける火花
        this.ring(x, y, 4, hit ? 46 : 22, 0.3, col, hit ? 3.5 : 2); if (hit) this.ring(x, y, 2, 24, 0.18, 0xffffff, 2);
        for (let i = 0; i < (hit ? 14 : 5) * L; i++) { const aa = (hit ? Math.random() * Math.PI * 2 : a + Math.PI + rnd(-1, 1)), sp = rnd(160, 520); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.1, 0.28), max: 0.28, r: 1, c: i % 3 ? col : 0xffffff, kind: 2, a: aa, len: rnd(6, 14) }); }
        if (hit) this.ws('zap', x, y); break;
      }
      case 9: if (hit) { for (let i = 0; i < 3 * L; i++) { const aa = a + Math.PI + rnd(-1.2, 1.2); this.add({ x, y, vx: Math.cos(aa) * rnd(120, 300), vy: Math.sin(aa) * rnd(120, 300), life: rnd(0.06, 0.16), max: 0.16, r: 1, c: i % 2 ? 0xffd890 : 0xffffff, kind: 2, a: aa, len: 6 }); } this.ring(x, y, 2, 10, 0.1, 0xffd890, 1.4); } break;
      case 10: {   // クラスターの親弾: ポンと割れる（中身はサーバーから破片が届く）
        this.ring(x, y, 4, 34, 0.25, 0xffc080, 2.5);
        for (let i = 0; i < 4; i++) this.add({ x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: rnd(-30, 30), vy: rnd(-30, 30), life: rnd(0.6, 1), max: 1, r: rnd(7, 11), c: 0x5a5450, kind: 1, drag: 1.5 });
        break;
      }
      case 11: break;   // 破片の爆発はサーバーの爆発で出る
      case 12: {   // ナパーム: べしゃっと飛び散る炎（炎の海は場の演出で）
        for (let i = 0; i < 12 * L + 3; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(60, 260); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.25, 0.6), max: 0.6, r: rnd(4, 9), c: 0xffffff, kind: 6, drag: 3.5 }); }
        this.ring(x, y, 6, 60, 0.3, 0xff9040, 3);
        break;
      }
      case 13: break;   // 重力の渦は場の演出で
      case 14: case 15: if (hit) { this.ring(x, y, 2, 12, 0.14, col, 1.6); for (let i = 0; i < 3 * L; i++) { const aa = a + Math.PI + rnd(-1, 1); this.add({ x, y, vx: Math.cos(aa) * 180, vy: Math.sin(aa) * 180, life: 0.12, max: 0.12, r: 1, c: col, kind: 2, a: aa, len: 6 }); } } break;
      case 2: {   // プラズマの炸裂: 紫の大きな光・2重の輪・飛び散る粒・残る光
        this.ring(x, y, 6, 70, 0.42, col, 4); this.ring(x, y, 4, 44, 0.3, 0xffffff, 2.4);
        for (let i = 0; i < 22 * L; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(80, 340); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.3, 0.7), max: 0.7, r: rnd(1.5, 3.5), c: Math.random() < 0.3 ? 0xffffff : col, kind: 0, drag: 3 }); }
        for (let i = 0; i < 3; i++) this.add({ x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: 0, vy: 0, life: 0.5, max: 0.5, r: rnd(14, 22), c: col, kind: 0, drag: 0 });
        this.ws('plasmaHit', x, y); break;
      }
      case 4: {   // 電撃: 当たった所から四方へ稲妻
        if (!hit) break;
        for (let i = 0; i < 3 + 2 * L; i++) { const aa = Math.random() * Math.PI * 2, d = rnd(18, 46); this.bolt(x, y, x + Math.cos(aa) * d, y + Math.sin(aa) * d, i % 2 ? col : 0xffffff, 1.6, 0.14, 4, 6); }
        this.ring(x, y, 2, 24, 0.2, col, 2); break;
      }
      case 5: if (hit) { this.ring(x, y, 2, 14, 0.14, col, 1.8); for (let i = 0; i < 3 * L; i++) { const aa = a + Math.PI + rnd(-0.9, 0.9); this.add({ x, y, vx: Math.cos(aa) * 200, vy: Math.sin(aa) * 200, life: 0.12, max: 0.12, r: 1, c: col, kind: 2, a: aa, len: 7 }); } } break;
      case 6: {   // フラックの炸裂: 火の玉・黒煙・飛び散る破片の線・衝撃波
        this.ring(x, y, 8, 110, 0.4, 0xffb050, 3.5);
        for (let i = 0; i < 4; i++) this.add({ x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.35, max: 0.35, r: rnd(14, 24), c: i ? 0xff9a30 : 0xfff0c0, kind: 0, drag: 1 });
        for (let i = 0; i < 6 * L + 2; i++) this.add({ x: x + rnd(-20, 20), y: y + rnd(-20, 20), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.8, 1.4), max: 1.4, r: rnd(8, 16), c: 0x2e2a28, kind: 1, drag: 1.2 });
        for (let i = 0; i < 16 * L + 4; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(250, 600); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.15, 0.35), max: 0.35, r: 1, c: 0xffd890, kind: 2, a: aa, len: rnd(8, 16), drag: 2 }); }
        this.ws('flakBurst', x, y); break;
      }
      case 7: if (hit) for (let i = 0; i < 4 * L; i++) { const aa = a + Math.PI + rnd(-1, 1); this.add({ x, y, vx: Math.cos(aa) * rnd(100, 260), vy: Math.sin(aa) * rnd(100, 260), life: 0.15, max: 0.15, r: 1, c: 0xffe0a0, kind: 2, a: aa, len: 6 }); } break;
      default: if (hit) {   // ふつうの弾: 火花と小さな輪（重い弾は大きく）
        this.ring(x, y, 2, heavy ? 30 : 14, heavy ? 0.25 : 0.14, col, heavy ? 2.6 : 1.6);
        for (let i = 0; i < (heavy ? 9 : 4) * L; i++) { const aa = a + Math.PI + rnd(-1.1, 1.1); this.add({ x, y, vx: Math.cos(aa) * rnd(120, 320), vy: Math.sin(aa) * rnd(120, 320), life: rnd(0.08, 0.2), max: 0.2, r: 1, c: i % 3 ? col : 0xffffff, kind: 2, a: aa, len: rnd(4, 9), drag: 4 }); }
      }
    }
  }
  // ======================= 2026-12-19 追加の演出 =======================
  /** 照射ビーム: 毎フレーム呼ぶ（呼ばれなくなると0.12秒で消える）。key = 誰のどの枠か */
  beam(key: string, x: number, y: number, a: number, len: number, hit: boolean, col: number, sound = true) {
    const b = this.beams.get(key);
    const until = performance.now() + 150;
    if (b) Object.assign(b, { x, y, a, len, hit, c: col, until }); else this.beams.set(key, { x, y, a, len, hit, c: col, until, w: 0.4, t: 0 });
    if (sound) { const n = performance.now(); if (n - (this.beamSnd.get(key) ?? 0) > 110) { this.beamSnd.set(key, n); this.ws('beam', key.startsWith('me') ? undefined : x, key.startsWith('me') ? undefined : y); } }
  }
  /** 残る場（0 炎の海 1 重力の渦） */
  zone(x: number, y: number, r: number, t: number, z: 0 | 1) {
    if (this.zones.length > 24) this.zones.shift();
    this.zones.push({ x, y, r, t, max: t, z, spin: Math.random() * 6 });
    if (z === 0) { this.ws('fireZone', x, y); for (let i = 0; i < 18 * this.L + 4; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(80, r * 2.6); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.3, 0.7), max: 0.7, r: rnd(6, 12), c: 0xffffff, kind: 6, drag: 4 }); } this.ring(x, y, 10, r, 0.4, 0xff9040, 4); }
    else { this.ring(x, y, r * 1.3, 6, 0.5, 0xb070ff, 3); this.ring(x, y, r, 4, 0.4, 0xffffff, 1.5); }
  }
  /** 重力の渦が弾けた */
  zoneEnd(x: number, y: number, r: number, mineNear: boolean) {
    this.ring(x, y, 6, r * 1.3, 0.5, 0xc090ff, 5); this.ring(x, y, 4, r * 0.8, 0.35, 0xffffff, 3);
    for (let i = 0; i < 30 * this.L + 6; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(200, 700); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.2, 0.5), max: 0.5, r: 1, c: Math.random() < 0.4 ? 0xffffff : 0xb070ff, kind: 2, a: aa, len: rnd(10, 24), drag: 2 }); }
    for (let i = 0; i < 6; i++) this.add({ x: x + rnd(-20, 20), y: y + rnd(-20, 20), vx: rnd(-30, 30), vy: rnd(-30, 30), life: 0.4, max: 0.4, r: rnd(16, 28), c: i ? 0x9050ff : 0xffffff, kind: 0, drag: 1 });
    if (mineNear && this.shake) this.scene.cameras.main.shake(260, 0.008);
    this.ws('gravEnd', x, y);
  }
  /** ノヴァブラスト: 機体を中心に、全方位へ広がる衝撃波 */
  nova(x: number, y: number, r: number, mine: boolean) {
    this.ring(x, y, 20, r, 0.5, 0x9fe4ff, 12); this.ring(x, y, 10, r * 0.85, 0.38, 0xffffff, 5); g0(this, x, y, r); this.ring(x, y, 30, r * 1.15, 0.6, 0x4fb3ff, 2);
    for (let i = 0; i < 40 * this.L + 8; i++) { const aa = (i / (40 * this.L + 8)) * Math.PI * 2 + rnd(-0.05, 0.05), sp = rnd(r * 1.6, r * 2.6); this.add({ x: x + Math.cos(aa) * 20, y: y + Math.sin(aa) * 20, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.25, 0.4), max: 0.4, r: 1, c: i % 3 ? 0xbfeaff : 0xffffff, kind: 2, a: aa, len: rnd(14, 30), drag: 3 }); }
    this.add({ x, y, vx: 0, vy: 0, life: 0.25, max: 0.25, r: r * 0.5, c: 0x9fe4ff, kind: 0 });
    if (mine && this.shake) this.scene.cameras.main.shake(220, 0.009);
    this.ws('nova', mine ? undefined : x, mine ? undefined : y);
  }
  /** デフレクター: 弾を跳ね返した所に六角の光と火花 */
  deflect(x: number, y: number, a: number) {
    this.ring(x, y, 3, 20, 0.2, 0xfff0a0, 2.5);
    for (let i = 0; i < 8 * this.L + 2; i++) { const aa = a + rnd(-0.7, 0.7), sp = rnd(160, 420); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.1, 0.25), max: 0.25, r: 1, c: i % 2 ? 0xfff0a0 : 0xffffff, kind: 2, a: aa, len: rnd(6, 12) }); }
    this.add({ x, y, vx: 0, vy: 0, life: 0.18, max: 0.18, r: 4, c: 0xffffff, kind: 4 });
    this.ws('deflect', x, y);
  }
  /** カウンター装甲の爆発 */
  react(x: number, y: number, r: number) {
    this.ring(x, y, 6, r, 0.35, 0xffa040, 4); this.ring(x, y, 4, r * 0.6, 0.25, 0xffffff, 2);
    for (let i = 0; i < 18 * this.L + 4; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(200, 600); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.15, 0.35), max: 0.35, r: 1, c: i % 3 ? 0xffc070 : 0xffffff, kind: 2, a: aa, len: rnd(8, 16), drag: 2 }); }
    for (let i = 0; i < 6; i++) this.add({ x, y, vx: rnd(-60, 60), vy: rnd(-60, 60), life: rnd(0.6, 1), max: 1, r: rnd(8, 14), c: 0x3a3430, kind: 5, drag: 1.5 });
    this.ws('react', x, y);
  }
  /** 会心: 黄色い光の十字と「会心」の文字 */
  crit(x: number, y: number) {
    this.add({ x, y, vx: 0, vy: 0, life: 0.3, max: 0.3, r: 9, c: 0xffe14a, kind: 4 }); this.ring(x, y, 4, 30, 0.25, 0xffe14a, 2.5);
    const t = this.scene.add.text(x, y - 10, '会心!', { fontSize: '20px', fontStyle: 'bold', color: '#ffe14a', stroke: '#5a2a00', strokeThickness: 4 }).setOrigin(0.5).setDepth(9);
    this.scene.tweens.add({ targets: t, y: y - 46, alpha: 0, scale: 1.25, duration: 650, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
    this.ws('crit', x, y);
  }
  /** 体当たり（スパイク装甲・ラムブースター） */
  ram(x: number, y: number, a: number) {
    this.ring(x, y, 4, 34, 0.22, 0xff8050, 3);
    for (let i = 0; i < 12 * this.L + 3; i++) { const aa = a + rnd(-1, 1), sp = rnd(180, 480); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.1, 0.3), max: 0.3, r: 1, c: i % 2 ? 0xffc070 : 0xffffff, kind: 2, a: aa, len: rnd(6, 12) }); }
    this.ws('ram', x, y);
  }
  /** 迎撃ドローンのレーザー（細い線と、撃ち落とした弾の火花） */
  intercept(x: number, y: number, x2: number, y2: number) {
    this.bolt(x, y, x2, y2, 0x7fffe0, 1.4, 0.1, 2, 0);
    this.ring(x2, y2, 2, 12, 0.15, 0x7fffe0, 1.5);
    for (let i = 0; i < 5; i++) { const aa = Math.random() * Math.PI * 2; this.add({ x: x2, y: y2, vx: Math.cos(aa) * 160, vy: Math.sin(aa) * 160, life: 0.14, max: 0.14, r: 1, c: 0xbfffee, kind: 2, a: aa, len: 5 }); }
    this.ws('drone', x, y);
  }
  /** ドレイン: 緑の光の粒が相手から自分へ流れ込む（tx,ty = 自分） */
  drain(x: number, y: number, tx: number, ty: number) {
    for (let i = 0; i < 6 * this.L + 2; i++) this.add({ x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: rnd(-60, 60), vy: rnd(-60, 60), life: rnd(0.4, 0.6), max: 0.6, r: rnd(1.4, 2.4), c: Math.random() < 0.3 ? 0xffffff : 0x5be37d, kind: 7, cx: tx, cy: ty });
  }
  update(dt: number) {
    const g = this.g, gs = this.gs; g.clear(); gs.clear();
    const L = this.L, now = performance.now() / 1000;
    // 残る場（下に敷くので先に描く）
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t -= dt; if (z.t <= 0) { this.zones.splice(i, 1); continue; }
      const k = z.t / z.max, fade = Math.min(1, z.t / 0.4, (z.max - z.t) / 0.15);
      if (z.z === 0) {   // 炎の海: 赤く光る地面・ゆらめく炎・立ちのぼる煙・ふちの火
        g.fillStyle(0xff4a10, 0.12 * fade); g.fillCircle(z.x, z.y, z.r); g.fillStyle(0xffa040, 0.1 * fade); g.fillCircle(z.x, z.y, z.r * 0.6);
        for (let n = 0; n < Math.ceil((z.r / 22) * L * dt * 60); n++) {
          const aa = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * z.r;
          this.add({ x: z.x + Math.cos(aa) * d, y: z.y + Math.sin(aa) * d, vx: rnd(-14, 14), vy: rnd(-40, -10), life: rnd(0.3, 0.7), max: 0.7, r: rnd(5, 11) * (0.6 + 0.4 * k), c: 0xffffff, kind: 6, drag: 1 });
        }
        if (Math.random() < 0.35 * L * dt * 60) { const aa = Math.random() * Math.PI * 2, d = Math.random() * z.r; this.add({ x: z.x + Math.cos(aa) * d, y: z.y + Math.sin(aa) * d, vx: rnd(-10, 10), vy: rnd(-30, -10), life: rnd(1, 1.6), max: 1.6, r: rnd(10, 18), c: 0x2a2020, kind: 5, drag: 0.6 }); }
        g.lineStyle(2, 0xffb050, 0.35 * fade); g.strokeCircle(z.x, z.y, z.r * (0.97 + 0.03 * Math.sin(now * 9 + z.spin)));
      } else {   // 重力の渦: 黒い核・紫の降着円盤（回る弧）・内へ縮む光の輪・吸い込まれる粒
        z.spin += dt * 3.2;
        gs.fillStyle(0x05000c, 0.75 * fade); gs.fillCircle(z.x, z.y, 18 + 6 * Math.sin(now * 7));
        g.fillStyle(0x7030ff, 0.14 * fade); g.fillCircle(z.x, z.y, z.r * 0.45);
        for (let a = 0; a < 3; a++) {
          const r = z.r * (0.35 + a * 0.2), st = z.spin * (1 + a * 0.4) + a * 2.1;
          g.lineStyle(3 - a * 0.6, a ? 0xb070ff : 0xffffff, (0.6 - a * 0.15) * fade); g.beginPath(); g.arc(z.x, z.y, r, st, st + 2.2); g.strokePath();
          g.beginPath(); g.arc(z.x, z.y, r, st + Math.PI, st + Math.PI + 1.6); g.strokePath();
        }
        const ph = (now * 1.6 + z.spin) % 1; g.lineStyle(1.5, 0xc090ff, 0.5 * ph * fade); g.strokeCircle(z.x, z.y, z.r * (1 - ph * 0.85));
        g.lineStyle(1, 0xb070ff, 0.25 * fade); g.strokeCircle(z.x, z.y, z.r);
        for (let n = 0; n < Math.ceil(3 * L * dt * 60); n++) { const aa = Math.random() * Math.PI * 2, d = z.r * rnd(0.7, 1.05); this.add({ x: z.x + Math.cos(aa) * d, y: z.y + Math.sin(aa) * d, vx: -Math.sin(aa) * 120, vy: Math.cos(aa) * 120, life: rnd(0.35, 0.6), max: 0.6, r: rnd(1, 2.2), c: Math.random() < 0.25 ? 0xffffff : 0xb070ff, kind: 7, cx: z.x, cy: z.y }); }
      }
    }
    for (let i = this.pts.length - 1; i >= 0; i--) {
      const p = this.pts[i]; p.life -= dt; if (p.life <= 0) { this.pts[i] = this.pts[this.pts.length - 1]; this.pts.pop(); continue; }
      const dr = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.life / p.max;
      if (p.kind === 0) { g.fillStyle(p.c, Math.min(1, k * 1.4)); g.fillCircle(p.x, p.y, p.r * (0.4 + 0.6 * k)); }
      else if (p.kind === 1) { gs.fillStyle(p.c, 0.45 * k); gs.fillCircle(p.x, p.y, p.r * (1.6 - 0.6 * k)); }
      else if (p.kind === 2) { const l = p.len ?? 6, a = p.vx || p.vy ? Math.atan2(p.vy, p.vx) : p.a ?? 0; g.lineStyle(1.6, p.c, k); g.lineBetween(p.x, p.y, p.x - Math.cos(a) * l * k, p.y - Math.sin(a) * l * k); }
      else if (p.kind === 4) { const r = p.r * (0.5 + 0.5 * k) * (1 + 0.3 * Math.sin(p.life * 40)); g.lineStyle(1.6, p.c, k); g.lineBetween(p.x - r * 2, p.y, p.x + r * 2, p.y); g.lineBetween(p.x, p.y - r * 2, p.x, p.y + r * 2); g.fillStyle(0xffffff, k); g.fillCircle(p.x, p.y, r * 0.4); }
      else if (p.kind === 5) { gs.fillStyle(p.c, 0.6 * Math.min(1, k * 1.6)); gs.fillCircle(p.x, p.y, p.r * (1.8 - 0.8 * k)); }
      else if (p.kind === 6) {   // 炎: 若いほど白く小さく、年をとると赤く大きくなって消える
        const age = 1 - k, col = age < 0.15 ? 0xfff4d0 : age < 0.35 ? 0xffd060 : age < 0.6 ? 0xff8a2a : age < 0.85 ? 0xd8401a : 0x701808;
        g.fillStyle(col, Math.min(1, k * 1.8) * 0.85); g.fillCircle(p.x, p.y, p.r * (0.55 + age * 0.9));
      }
      else if (p.kind === 7) {   // 中心へ吸い込まれる（渦を巻きながら）
        const dx = (p.cx ?? p.x) - p.x, dy = (p.cy ?? p.y) - p.y, d = Math.hypot(dx, dy) || 1, pull = 900 * dt;
        p.x += dx / d * Math.min(d, pull) - dy / d * 60 * dt; p.y += dy / d * Math.min(d, pull) + dx / d * 60 * dt;
        g.fillStyle(p.c, Math.min(1, k * 1.5)); g.fillCircle(p.x, p.y, p.r);
        if (d < 6) p.life = 0;
      }
      else { p.a = (p.a ?? 0) + dt * 18; const ca = Math.cos(p.a) * 3, sa = Math.sin(p.a) * 3; gs.lineStyle(2.4, p.c, Math.min(1, k * 2)); gs.lineBetween(p.x - ca, p.y - sa, p.x + ca, p.y + sa); }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const k = r.t / r.max; if (k >= 1) { this.rings.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - k, 3); g.lineStyle(r.w * (1 - k) + 0.5, r.c, 1 - k); g.strokeCircle(r.x, r.y, r.r0 + (r.r1 - r.r0) * e);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.t += dt; const k = b.t / b.max; if (k >= 1) { this.bolts.splice(i, 1); continue; }
      g.lineStyle(b.w * 3, b.c, 0.25 * (1 - k)); g.beginPath(); b.pts.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokePath();
      g.lineStyle(b.w, 0xffffff, 1 - k); g.beginPath(); b.pts.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokePath();
    }
    // 照射ビーム: 太い外側の光・脈打つ芯・流れる光の粒・根元と当たった所の強い光
    for (const [key, b] of this.beams) {
      const left = b.until - performance.now(); b.t += dt; if (left <= 0) { this.beams.delete(key); continue; }
      b.w = Math.min(1, b.w + dt * 12) * Math.min(1, left / 60);
      const c = Math.cos(b.a), s = Math.sin(b.a), ex = b.x + c * b.len, ey = b.y + s * b.len, fl = 0.85 + 0.15 * Math.sin(b.t * 60) + (Math.random() - 0.5) * 0.12, w = b.w * fl;
      g.lineStyle(20 * w, b.c, 0.12); g.lineBetween(b.x, b.y, ex, ey);
      g.lineStyle(10 * w, b.c, 0.35); g.lineBetween(b.x, b.y, ex, ey);
      g.lineStyle(4 * w, 0xffffff, 0.95); g.lineBetween(b.x, b.y, ex, ey);
      // 光線の上を流れる光
      for (let d = (b.t * 900) % 70; d < b.len; d += 70) { g.fillStyle(0xffffff, 0.7 * w); g.fillCircle(b.x + c * d, b.y + s * d, 2.6 * w); }
      g.fillStyle(b.c, 0.5 * w); g.fillCircle(b.x, b.y, 9 * w); g.fillStyle(0xffffff, 0.9 * w); g.fillCircle(b.x, b.y, 4.5 * w);
      g.fillStyle(b.c, 0.45 * w); g.fillCircle(ex, ey, (b.hit ? 16 : 8) * w); g.fillStyle(0xffffff, 0.9 * w); g.fillCircle(ex, ey, (b.hit ? 6 : 3) * w);
      if (Math.random() < (b.hit ? 0.9 : 0.3) * L * dt * 60) { const aa = b.a + Math.PI + rnd(-1.3, 1.3), sp = rnd(150, 420); this.add({ x: ex, y: ey, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.08, 0.22), max: 0.22, r: 1, c: Math.random() < 0.5 ? 0xffffff : b.c, kind: 2, a: aa, len: rnd(5, 12) }); }
      if (b.hit && Math.random() < 0.25 * L) this.add({ x: ex, y: ey, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.5, max: 0.5, r: rnd(4, 7), c: 0x3a3a44, kind: 1, drag: 1 });
    }
  }
}
