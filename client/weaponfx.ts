/**
 * 武器ごとの発射・弾道・着弾の演出（レールガン以外）
 *  fx（shared/defs.ts の BULLET_FX）: 0 ふつうの弾 / 1 火炎 / 2 プラズマ / 4 電撃（テスラ・イオン） / 5 パルスビーム / 6 フラック / 7 散弾
 *  - muzzle: 撃った瞬間（砲口の光・衝撃波・薬莢・稲妻など）と音
 *  - trail : 飛んでいる弾の後ろに残る光や煙（毎フレーム）
 *  - impact: 当たった・消えた所（火花・爆発・電撃の散りなど）
 */
import Phaser from 'phaser';
import { wpnSound } from './audio';
import { hasTracer } from '../shared/progress';
import { skinGlow } from './skins';

/** 武器の光の色（レジェンダリー以上のスキンはスキンの色） */
const FX_COL: Record<number, number> = { 0: 0xcfeeff, 1: 0xffa040, 2: 0xc08bff, 4: 0x9fe4ff, 5: 0x7dffd8, 6: 0xffb24a, 7: 0xffe3a8 };
export const wpnCol = (fx: number, skin?: number) => skin !== undefined && skin >= 0 && hasTracer(skin % 1000) ? skinGlow(skin) : FX_COL[fx] ?? 0xcfeeff;

type Pt = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number; kind: 0 | 1 | 2 | 3; a?: number; len?: number; drag?: number };
type Bolt = { pts: number[][]; t: number; max: number; c: number; w: number };
type Ring = { x: number; y: number; t: number; max: number; r0: number; r1: number; c: number; w: number };
const ADD = Phaser.BlendModes.ADD;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class WeaponFx {
  private g: Phaser.GameObjects.Graphics;      // 光（加算）
  private gs: Phaser.GameObjects.Graphics;     // 煙・薬莢（ふつうの重ね方）
  private pts: Pt[] = []; private bolts: Bolt[] = []; private rings: Ring[] = [];
  level = 3; shake = true;
  private sndT = new Map<string, number>();
  constructor(private scene: Phaser.Scene) {
    this.gs = scene.add.graphics().setDepth(5.4);
    this.g = scene.add.graphics().setDepth(6.2).setBlendMode(ADD);
  }
  private get L() { return [0, 0.4, 0.7, 1][this.level] ?? 1; }
  private add(p: Pt) { if (this.pts.length < 900) this.pts.push(p); }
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
      case 1: {   // 火炎: 熱い炎のかたまりと火の粉、黒い煙
        for (let i = 0; i < 3 * L + 1; i++) { const aa = a + rnd(-0.35, 0.35), sp = rnd(120, 320); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.2, 0.45), max: 0.45, r: rnd(1.2, 2.4), c: Math.random() < 0.5 ? 0xffd27a : 0xff8a2a, kind: 0, drag: 2 }); }
        if (Math.random() < 0.35 * L) this.add({ x: x + c * 40, y: y + s * 40, vx: c * 60 + rnd(-20, 20), vy: s * 60 + rnd(-20, 20), life: 0.9, max: 0.9, r: rnd(7, 12), c: 0x2a2020, kind: 1, drag: 1.5 });
        if (sound) this.snd('fl' + mine, 110, () => wpnSound('flame', px, py));
        break;
      }
      case 2: {   // プラズマ: 紫の衝撃波と、砲口に渦を巻く光
        this.ring(x, y, 4, 34, 0.3, col, 3); this.ring(x, y, 2, 18, 0.18, 0xffffff, 2);
        for (let i = 0; i < 10 * L; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(60, 200); this.add({ x, y, vx: Math.cos(aa) * sp + c * 80, vy: Math.sin(aa) * sp + s * 80, life: rnd(0.2, 0.4), max: 0.4, r: rnd(1.5, 3), c: col, kind: 0, drag: 4 }); }
        if (mine && this.shake) this.scene.cameras.main.shake(90, 0.003);
        if (sound) wpnSound('plasma', px, py);
        break;
      }
      case 4: {   // 電撃: 砲口から稲妻が何本も走る
        for (let i = 0; i < 2 + Math.round(2 * L); i++) { const aa = a + rnd(-0.6, 0.6), d = rnd(26, 60); this.bolt(x, y, x + Math.cos(aa) * d, y + Math.sin(aa) * d, i ? col : 0xffffff, i ? 1.5 : 2.4, 0.09, 5, 7); }
        this.ring(x, y, 2, 16, 0.14, col, 2);
        if (sound) this.snd('zp' + mine, 70, () => wpnSound('zap', px, py));
        break;
      }
      case 5: {   // パルスビーム: 砲口に光の輪が連なる
        for (let i = 0; i < 3; i++) this.ring(x + c * i * 12, y + s * i * 12, 2, 9 - i * 2, 0.12 + i * 0.03, col, 1.6);
        if (sound) this.snd('pb' + mine, 60, () => wpnSound('pulse', px, py));
        break;
      }
      case 6: {   // フラック: 重い砲声、煙と大きな光
        this.ring(x, y, 4, 26, 0.22, 0xffc070, 3);
        for (let i = 0; i < 4 * L + 1; i++) this.add({ x, y, vx: c * rnd(30, 90) + rnd(-30, 30), vy: s * rnd(30, 90) + rnd(-30, 30), life: rnd(0.5, 0.9), max: 0.9, r: rnd(5, 9), c: 0x3a3430, kind: 1, drag: 2 });
        this.shell(x, y, a, 0xd8a040);
        if (mine && this.shake) this.scene.cameras.main.shake(80, 0.0035);
        if (sound) wpnSound('flak', px, py);
        break;
      }
      case 7: {   // 散弾: 前に広がる爆炎、煙、薬莢が飛ぶ
        for (let i = 0; i < 14 * L + 2; i++) { const aa = a + rnd(-0.45, 0.45), sp = rnd(160, 520); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.08, 0.22), max: 0.22, r: rnd(1.4, 3), c: Math.random() < 0.4 ? 0xffffff : 0xffc860, kind: 0, drag: 6 }); }
        for (let i = 0; i < 5 * L + 1; i++) { const aa = a + rnd(-0.5, 0.5); this.add({ x: x + Math.cos(aa) * 10, y: y + Math.sin(aa) * 10, vx: Math.cos(aa) * rnd(40, 120), vy: Math.sin(aa) * rnd(40, 120), life: rnd(0.5, 0.9), max: 0.9, r: rnd(5, 10), c: 0x3a3836, kind: 1, drag: 2.5 }); }
        this.ring(x, y, 4, 30, 0.16, 0xffd890, 3);
        this.shell(x, y, a, 0xd03a2a);
        if (mine && this.shake) this.scene.cameras.main.shake(110, 0.005);
        if (sound) wpnSound('shotgun', px, py);
        break;
      }
      default: {   // ふつうの弾: 十字の光と短い火花。重い弾は衝撃波と薬莢も
        for (let i = 0; i < (heavy ? 5 : 2) * L; i++) { const aa = a + rnd(-0.5, 0.5), sp = rnd(140, 360); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.06, 0.16), max: 0.16, r: 1, c: col, kind: 2, a: aa, len: rnd(5, 10) }); }
        if (heavy) { this.ring(x, y, 3, 22, 0.18, col, 2.4); this.shell(x, y, a, 0xc8a050); if (mine && this.shake) this.scene.cameras.main.shake(60, 0.0025); if (sound) wpnSound('cannon', px, py); }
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
    else if (fx === 1) { if (Math.random() < 0.25 * k) this.add({ x, y, vx: rnd(-40, 40), vy: rnd(-40, 40) - 10, life: rnd(0.3, 0.6), max: 0.6, r: rnd(0.8, 1.6), c: 0xffb040, kind: 0, drag: 1 }); }
  }
  /** 当たった所（hit=何かに当たった / false=届いて消えた） */
  impact(fx: number, x: number, y: number, a: number, col: number, hit: boolean, heavy = false) {
    const L = this.L;
    switch (fx) {
      case 1: if (hit) for (let i = 0; i < 4 * L; i++) this.add({ x, y, vx: rnd(-80, 80), vy: rnd(-80, 80), life: rnd(0.2, 0.5), max: 0.5, r: rnd(1.5, 3), c: 0xff9a30, kind: 0, drag: 3 }); break;
      case 2: {   // プラズマの炸裂: 紫の大きな光・2重の輪・飛び散る粒・残る光
        this.ring(x, y, 6, 70, 0.42, col, 4); this.ring(x, y, 4, 44, 0.3, 0xffffff, 2.4);
        for (let i = 0; i < 22 * L; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(80, 340); this.add({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rnd(0.3, 0.7), max: 0.7, r: rnd(1.5, 3.5), c: Math.random() < 0.3 ? 0xffffff : col, kind: 0, drag: 3 }); }
        for (let i = 0; i < 3; i++) this.add({ x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: 0, vy: 0, life: 0.5, max: 0.5, r: rnd(14, 22), c: col, kind: 0, drag: 0 });
        wpnSound('plasmaHit', x, y); break;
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
        wpnSound('flakBurst', x, y); break;
      }
      case 7: if (hit) for (let i = 0; i < 4 * L; i++) { const aa = a + Math.PI + rnd(-1, 1); this.add({ x, y, vx: Math.cos(aa) * rnd(100, 260), vy: Math.sin(aa) * rnd(100, 260), life: 0.15, max: 0.15, r: 1, c: 0xffe0a0, kind: 2, a: aa, len: 6 }); } break;
      default: if (hit) {   // ふつうの弾: 火花と小さな輪（重い弾は大きく）
        this.ring(x, y, 2, heavy ? 30 : 14, heavy ? 0.25 : 0.14, col, heavy ? 2.6 : 1.6);
        for (let i = 0; i < (heavy ? 9 : 4) * L; i++) { const aa = a + Math.PI + rnd(-1.1, 1.1); this.add({ x, y, vx: Math.cos(aa) * rnd(120, 320), vy: Math.sin(aa) * rnd(120, 320), life: rnd(0.08, 0.2), max: 0.2, r: 1, c: i % 3 ? col : 0xffffff, kind: 2, a: aa, len: rnd(4, 9), drag: 4 }); }
      }
    }
  }
  update(dt: number) {
    const g = this.g, gs = this.gs; g.clear(); gs.clear();
    for (let i = this.pts.length - 1; i >= 0; i--) {
      const p = this.pts[i]; p.life -= dt; if (p.life <= 0) { this.pts[i] = this.pts[this.pts.length - 1]; this.pts.pop(); continue; }
      const dr = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.life / p.max;
      if (p.kind === 0) { g.fillStyle(p.c, Math.min(1, k * 1.4)); g.fillCircle(p.x, p.y, p.r * (0.4 + 0.6 * k)); }
      else if (p.kind === 1) { gs.fillStyle(p.c, 0.45 * k); gs.fillCircle(p.x, p.y, p.r * (1.6 - 0.6 * k)); }
      else if (p.kind === 2) { const l = p.len ?? 6, a = Math.atan2(p.vy, p.vx); g.lineStyle(1.6, p.c, k); g.lineBetween(p.x, p.y, p.x - Math.cos(a) * l * k, p.y - Math.sin(a) * l * k); }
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
  }
}
