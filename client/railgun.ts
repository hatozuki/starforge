/**
 * レールガンの見た目と音
 *  - ため（きゅいーーん）: 砲口に光が集まり、稲妻が走り、輪が縮んでいく
 *  - 発射（じゅどーーん）: 一瞬で届く極太の光線。らせん状の光がほどけながら消え、砲口と着弾点で衝撃波。自分が撃つと画面が揺れる
 */
import Phaser from 'phaser';
import { railCharge, railFire } from './audio';

type Pos = { x: number; y: number; a: number } | null;
type Charge = { t: number; dur: number; at: () => Pos; col: number; stop: () => void; seed: number };
type Beam = { x: number; y: number; a: number; len: number; t: number; col: number; seed: number };
const ADD = Phaser.BlendModes.ADD;

export class Rail {
  private charges = new Map<string, Charge>();
  private beams: Beam[] = [];
  private g: Phaser.GameObjects.Graphics;
  private core: Phaser.GameObjects.Image[] = [];
  /** 画面を揺らすか・粒の多さ（設定） */
  shake = true; level = 3;
  constructor(private scene: Phaser.Scene, private sparks?: Phaser.GameObjects.Particles.ParticleEmitter) {
    this.g = scene.add.graphics().setDepth(6).setBlendMode(ADD);
  }
  /** ため始め。at は砲口の位置（毎フレーム呼ぶ。機体が消えたら null） */
  charge(key: string, dur: number, at: () => Pos, col: number) {
    this.cancel(key);
    const p = at(); if (!p) return;
    this.charges.set(key, { t: 0, dur, at, col, seed: Math.random() * 100, stop: railCharge(dur, p.x, p.y) });
  }
  cancel(key: string) { const c = this.charges.get(key); if (c) { c.stop(); this.charges.delete(key); } }
  /** 発射。blocked で壁や岩に当たる所まで光線を伸ばす */
  fire(x: number, y: number, a: number, len: number, col: number, mine: boolean, blocked?: (x: number, y: number) => boolean) {
    let L = len;
    if (blocked) for (let d = 30; d < len; d += 18) if (blocked(x + Math.cos(a) * d, y + Math.sin(a) * d)) { L = d; break; }
    this.beams.push({ x, y, a, len: L, t: 0, col, seed: Math.random() * 100 });
    railFire(mine ? undefined : x, mine ? undefined : y, mine ? 1 : 0.85);
    const s = this.scene, ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
    // 砲口: 大きな光と、2重の衝撃波
    const fl = s.add.image(x, y, 'glow').setBlendMode(ADD).setTint(0xffffff).setScale(1.9).setDepth(9);
    s.tweens.add({ targets: fl, scale: 0.3, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => fl.destroy() });
    for (const [d, sc, dl] of [[420, 1.5, 0], [620, 2.4, 70]] as const) {
      const rg = s.add.image(x, y, 'ring').setBlendMode(ADD).setTint(col).setScale(0.15).setAlpha(0.95).setDepth(9);
      s.tweens.add({ targets: rg, scale: sc, alpha: 0, duration: d, delay: dl, ease: 'Cubic.easeOut', onComplete: () => rg.destroy() });
    }
    // 着弾点: 光と衝撃波
    const ef = s.add.image(ex, ey, 'glow').setBlendMode(ADD).setTint(col).setScale(1.4).setDepth(9);
    s.tweens.add({ targets: ef, scale: 2.8, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => ef.destroy() });
    const er = s.add.image(ex, ey, 'ring').setBlendMode(ADD).setTint(0xffffff).setScale(0.2).setDepth(9);
    s.tweens.add({ targets: er, scale: 1.6, alpha: 0, duration: 460, ease: 'Cubic.easeOut', onComplete: () => er.destroy() });
    // 火花: 砲口から後ろへ（反動）、光線にそって、着弾点で
    if (this.sparks && this.level > 0) {
      const n = [0, 4, 8, 14][this.level];
      this.sparks.explode(n, x - Math.cos(a) * 10, y - Math.sin(a) * 10);
      for (let d = 60; d < L; d += 120 - this.level * 20) this.sparks.emitParticleAt(x + Math.cos(a) * d, y + Math.sin(a) * d, 1);
      this.sparks.explode(n + 4, ex, ey);
    }
    if (mine && this.shake) { s.cameras.main.shake(220, 0.011); }
  }
  update(dt: number) {
    const g = this.g, now = performance.now() / 1000; g.clear();
    // ---- ため ----
    for (const [key, c] of this.charges) {
      c.t += dt; const p = c.at();
      if (!p || c.t > c.dur + 0.08) { if (!p) c.stop(); this.charges.delete(key); continue; }
      const k = Math.min(1, c.t / c.dur), fl = 0.8 + 0.2 * Math.sin(now * 60 + c.seed);
      // 集まってくる光の粒（外から砲口へ）
      for (let i = 0; i < 14; i++) {
        const ph = ((now * (1.6 + k * 2.6) + i / 14 + c.seed) % 1), r = (1 - ph) * (70 - 30 * k) + 4, aa = i * 2.39996 + c.seed;
        const px = p.x + Math.cos(aa) * r, py = p.y + Math.sin(aa) * r;
        g.lineStyle(2, c.col, 0.25 + 0.6 * ph).lineBetween(px, py, px + (p.x - px) * 0.25, py + (p.y - py) * 0.25);
      }
      // 縮んでいく輪
      const rr = 46 * (1 - ((c.t * 2.6) % 1)) + 6; g.lineStyle(2, c.col, 0.25 + 0.5 * k).strokeCircle(p.x, p.y, rr);
      // 稲妻
      for (let j = 0; j < 2 + Math.round(k * 3); j++) {
        const aa = Math.random() * Math.PI * 2, R = 14 + Math.random() * (16 + 24 * k);
        g.lineStyle(1.5, 0xffffff, 0.5 + 0.5 * k).beginPath(); g.moveTo(p.x, p.y);
        for (let s = 1; s <= 4; s++) { const f = s / 4, jit = (Math.random() - 0.5) * 9; g.lineTo(p.x + Math.cos(aa) * R * f - Math.sin(aa) * jit, p.y + Math.sin(aa) * R * f + Math.cos(aa) * jit); }
        g.strokePath();
      }
      // 光の玉（ふくらんで白くなる）
      g.fillStyle(c.col, 0.35 * fl).fillCircle(p.x, p.y, 6 + 16 * k);
      g.fillStyle(0xffffff, (0.5 + 0.5 * k) * fl).fillCircle(p.x, p.y, 2 + 7 * k);
      // 撃つ向きに細い照準線（ため終わり直前）
      if (k > 0.5) g.lineStyle(1, c.col, (k - 0.5) * 0.7).lineBetween(p.x, p.y, p.x + Math.cos(p.a) * 520, p.y + Math.sin(p.a) * 520);
    }
    // ---- 光線 ----
    for (let n = this.beams.length - 1; n >= 0; n--) {
      const b = this.beams[n]; b.t += dt; const D = 0.55, k = b.t / D;
      if (k >= 1) { this.beams.splice(n, 1); continue; }
      const ca = Math.cos(b.a), sa = Math.sin(b.a), ex = b.x + ca * b.len, ey = b.y + sa * b.len;
      const w = Math.pow(1 - k, 1.6), flick = 0.85 + 0.15 * Math.sin(now * 90 + b.seed);
      // 外側のにじみ → 色の帯 → 白い芯（はじめは極太、すぐ細くなって消える）
      g.lineStyle(46 * w * flick + 4, b.col, 0.16 * (1 - k)).lineBetween(b.x, b.y, ex, ey);
      g.lineStyle(20 * w * flick + 2, b.col, 0.55 * (1 - k)).lineBetween(b.x, b.y, ex, ey);
      if (k < 0.55) g.lineStyle(8 * w + 1, 0xffffff, 1 - k / 0.55).lineBetween(b.x, b.y, ex, ey);
      // らせん状の光（ほどけて広がりながら消える）
      const amp = 7 + 34 * Math.pow(k, 0.7), al = 0.85 * (1 - k);
      for (const side of [0, Math.PI]) {
        g.lineStyle(2.5 * (1 - k) + 0.8, side ? 0xffffff : b.col, al).beginPath();
        for (let d = 0; d <= b.len; d += 12) {
          const off = Math.sin(d / 26 + side + b.seed - b.t * 6) * amp * Math.min(1, d / 60);
          const px = b.x + ca * d - sa * off, py = b.y + sa * d + ca * off;
          d === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
        }
        g.strokePath();
      }
      // 光線のまわりに漂う光のかけら
      if (k < 0.7) for (let i = 0; i < 10; i++) {
        const d = ((i * 0.6180339 + b.seed) % 1) * b.len, o = (((i * 0.37 + b.seed * 3) % 1) - 0.5) * (20 + 70 * k);
        g.fillStyle(b.col, 0.6 * (1 - k)).fillCircle(b.x + ca * d - sa * o, b.y + sa * d + ca * o, 2.2 * (1 - k) + 0.6);
      }
    }
  }
  destroy() { for (const c of this.charges.values()) c.stop(); this.charges.clear(); this.g.destroy(); this.core.forEach(i => i.destroy()); }
}
