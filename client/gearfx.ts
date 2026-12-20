/**
 * 機体に付いている装備の見た目（自分もほかの人も同じ決まりで描く）
 *  - エンジンの噴射（look 1 プラズマ・2 核融合・3 ソーラーセイル・4 反物質・5 ドリフト・6 オーバーチャージ）
 *  - ブースターの演出（look 1 ツインダッシュ・2 ラム・3 シールド・4 クルーズ・5 フェイズ・6 ロケット）
 *  - オービタルブレード・オプション・迎撃ドローン・スパイク装甲・オーバーシールドの泡
 *  - アドレナリン・オーバードライブ（ピンチ）・フェイズダッシュの無敵 のオーラ
 * gear は shared/defs.ts の gearOf（0〜2bit エンジン・3〜5bit ブースター・6bit〜 装備の印）。
 * flags は実体のビット（64 シールドあり・128 アドレナリン・256 フェイズの無敵・512 ピンチ）
 */
import Phaser from 'phaser';
import { GEAR } from '../shared/defs';
import { GDRONE_R, bladeAng, gdroneAng, optionPos } from '../shared/physics';
import type { WeaponFx } from './weaponfx';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** リッパーディスクの絵（回るノコギリ刃） */
export function ensureSaw(scene: Phaser.Scene) {
  if (scene.textures.exists('sawdisc')) return;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  g.translate(32, 32); g.beginPath();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 22 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); const q = g.createRadialGradient(-6, -6, 2, 0, 0, 30); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, '#c9d3dc'); q.addColorStop(1, '#5a6270'); g.fillStyle = q; g.fill();
  g.lineWidth = 2; g.strokeStyle = '#1a2230'; g.stroke();
  g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fillStyle = '#ff7a3a'; g.fill(); g.lineWidth = 2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, 15, i * 2.1, i * 2.1 + 0.9); g.stroke(); }
  scene.textures.addCanvas('sawdisc', c);
}
/** エンジンごとの噴射の色（炎の絵に重ねる色） */
export const ENGINE_TINT: Record<number, number> = { 1: 0xc77dff, 2: 0x9fd8ff, 3: 0xffd36a, 4: 0xff4ad8, 5: 0x5be37d, 6: 0xfff07a };
export interface ShipLook { id: number; x: number; y: number; a: number; gear: number; flags: number; moving: boolean; boost: boolean; alpha: number; tex?: string; vx?: number; vy?: number }

export class GearFx {
  private g: Phaser.GameObjects.Graphics;    // 光（加算）
  private gs: Phaser.GameObjects.Graphics;   // 刃・ドローンの本体（ふつうの重ね方）
  private tick = new Map<number, number>();  // 噴射の粒を出す間隔（機体ごと）
  private hitT = new Map<number, number>();  // シールドが受け止めた時刻（光らせる）
  private ghosts: { img: Phaser.GameObjects.Image; t: number; max: number }[] = [];
  constructor(private scene: Phaser.Scene, private w: WeaponFx) {
    this.gs = scene.add.graphics().setDepth(4.6);
    this.g = scene.add.graphics().setDepth(4.7).setBlendMode(Phaser.BlendModes.ADD);
  }
  /** 毎フレームの最初に呼ぶ（前のフレームの絵を消す） */
  begin(dt: number) {
    this.g.clear(); this.gs.clear();
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const gh = this.ghosts[i]; gh.t += dt; const k = gh.t / gh.max;
      if (k >= 1) { gh.img.destroy(); this.ghosts.splice(i, 1); continue; }
      gh.img.setAlpha(0.55 * (1 - k));
    }
  }
  /** 機体1つぶん */
  draw(s: ShipLook, dt: number) {
    const { x, y, a, gear, flags } = s, now = performance.now() / 1000, L = this.w.quality, g = this.g, gs = this.gs;
    if (s.alpha < 0.3) return;
    const c = Math.cos(a), sn = Math.sin(a), rx = x - c * 24, ry = y - sn * 24;   // 噴射口
    const eng = gear & 7, bst = (gear >> 3) & 7;
    // ---- エンジンの噴射 ----
    if (s.moving && eng && L) {
      let t = Math.max(-0.1, (this.tick.get(s.id) ?? 0) - dt);
      const back = (sp: number) => ({ vx: -c * sp + rnd(-25, 25), vy: -sn * sp + rnd(-25, 25) });
      // 1秒に約40×L個。フレームが遅い端末でも同じ量になるよう、経った時間ぶんまとめて出す
      for (let n = 0; t <= 0 && n < 8; n++) {
        t += 1 / (40 * L);
        switch (eng) {
          case 1: {   // プラズマ: 紫の玉が流れ、ときどき輪が広がる
            const v = back(rnd(120, 220)); this.w.spark(rx, ry, v.vx, v.vy, rnd(0.25, 0.45), rnd(2, 3.4), Math.random() < 0.3 ? 0xffffff : 0xc77dff, 0, 2);
            if (Math.random() < 0.12) this.w.pulse(rx - c * 8, ry - sn * 8, 3, 14, 0.3, 0xc77dff, 1.5);
            break;
          }
          case 2: {   // 核融合: 青白い長い芯（毎フレーム描く）と細かい火花
            const v = back(rnd(300, 520)); this.w.spark(rx, ry, v.vx, v.vy, rnd(0.08, 0.18), 1, 0xdff6ff, 2, 0, rnd(6, 12));
            break;
          }
          case 3: {   // ソーラーセイル: 金色のきらめきがゆっくり舞う
            const v = back(rnd(30, 90)); if (Math.random() < 0.5) this.w.spark(rx + rnd(-10, 10), ry + rnd(-10, 10), v.vx, v.vy, rnd(0.5, 0.9), rnd(1.6, 2.6), 0xffe08a, 4, 1);
            break;
          }
          case 4: {   // 反物質: 赤紫の芯と黒い歪み、はじける小さな稲妻
            const v = back(rnd(160, 300)); this.w.spark(rx, ry, v.vx, v.vy, rnd(0.2, 0.35), rnd(2, 3.5), Math.random() < 0.25 ? 0xffffff : 0xff4ad8, 0, 2.5);
            if (Math.random() < 0.3) this.w.spark(rx - c * 14, ry - sn * 14, v.vx * 0.3, v.vy * 0.3, rnd(0.5, 0.8), rnd(5, 8), 0x14001a, 5, 1.5);
            if (Math.random() < 0.06) { const aa = a + Math.PI + rnd(-0.8, 0.8); this.w.arc(rx, ry, rx + Math.cos(aa) * 22, ry + Math.sin(aa) * 22, 0xff4ad8, 1.2, 0.07, 4, 5); }
            break;
          }
          case 5: {   // ドリフト: 緑の2本のらせん
            const ph = now * 14, side = Math.sin(ph) * 8;
            for (const k of [-1, 1]) this.w.spark(rx - sn * side * k, ry + c * side * k, -c * 150, -sn * 150, rnd(0.25, 0.4), rnd(1.6, 2.4), 0x5be37d, 0, 1.5);
            break;
          }
          case 6: {   // オーバーチャージ: 黄色い電気が飛び、火花が散る
            const v = back(rnd(140, 260)); this.w.spark(rx, ry, v.vx, v.vy, rnd(0.12, 0.25), 1, 0xfff07a, 2, 1, rnd(4, 8));
            if (Math.random() < 0.12) { const aa = a + Math.PI + rnd(-0.9, 0.9); this.w.arc(rx, ry, rx + Math.cos(aa) * rnd(16, 30), ry + Math.sin(aa) * rnd(16, 30), 0xfff07a, 1.3, 0.08, 4, 6); }
            break;
          }
        }
      }
      this.tick.set(s.id, t);
      if (eng === 2) {   // 核融合: 芯とショックダイヤモンド（衝撃波の菱形が並ぶ）
        const len = (s.boost ? 70 : 46) * (0.9 + 0.1 * Math.sin(now * 40));
        g.lineStyle(5, 0x9fd8ff, 0.35).lineBetween(rx, ry, rx - c * len, ry - sn * len);
        g.lineStyle(2, 0xffffff, 0.85).lineBetween(rx, ry, rx - c * len * 0.8, ry - sn * len * 0.8);
        for (let i = 1; i <= 3; i++) { const d = i * len / 4, px = rx - c * d, py = ry - sn * d, r = 4.5 - i; g.fillStyle(0xffffff, 0.7 - i * 0.15).fillCircle(px, py, r); }
      }
      if (eng === 3) {   // ソーラーセイル: 機体の横に広がる光の帆
        const sp = 0.55 + 0.1 * Math.sin(now * 3 + s.id);
        for (const k of [-1, 1]) {
          const bx = x - c * 6, by = y - sn * 6, tx = bx - sn * k * 40 - c * 18, ty = by + c * k * 40 - sn * 18;
          g.fillStyle(0xffd36a, 0.1 * sp).fillTriangle(bx, by, tx, ty, bx - c * 30, by - sn * 30);
          g.lineStyle(1, 0xffe08a, 0.4 * sp).lineBetween(bx, by, tx, ty).lineBetween(tx, ty, bx - c * 30, by - sn * 30);
        }
      }
    }
    // ---- ブースト中の演出 ----
    if (s.boost) {
      if (bst === 2) {   // ラム: 機首の前に赤い衝撃波の弓
        const nx = x + c * 26, ny = y + sn * 26;
        for (let i = 0; i < 3; i++) { const r = 18 + i * 7 + Math.sin(now * 30 + i) * 2; g.lineStyle(3 - i * 0.7, i ? 0xff8050 : 0xffffff, 0.7 - i * 0.18); g.beginPath(); g.arc(nx - c * i * 6, ny - sn * i * 6, r, a - 1.1, a + 1.1); g.strokePath(); }
        if (Math.random() < 0.6 * L) { const aa = a + Math.PI + rnd(-0.9, 0.9) * 0.6 + (Math.random() < 0.5 ? 1.2 : -1.2); this.w.spark(nx, ny, Math.cos(aa) * 260, Math.sin(aa) * 260, 0.18, 1, 0xffc070, 2, 1, 8); }
      } else if (bst === 3) {   // シールド: 青い泡
        const r = 34 + Math.sin(now * 8) * 1.5;
        g.fillStyle(0x4fb3ff, 0.08).fillCircle(x, y, r); g.lineStyle(2, 0x9fdcff, 0.6).strokeCircle(x, y, r);
        g.lineStyle(1, 0xffffff, 0.35); g.beginPath(); g.arc(x, y, r - 4, now * 2, now * 2 + 1.2); g.strokePath();
      } else if (bst === 4) {   // クルーズ: 白い速度の線が後ろへ流れる
        if (Math.random() < 0.9 * L) { const off = rnd(-40, 40), d = rnd(30, 80); this.w.spark(x + c * d - sn * off, y + sn * d + c * off, -c * 900, -sn * 900, 0.12, 1, 0xffffff, 2, 0, rnd(30, 60)); }
        g.lineStyle(3, 0xcfe8ff, 0.4).lineBetween(rx, ry, rx - c * 90, ry - sn * 90);
      } else if (bst === 6) {   // ロケット: 大きな炎と黒い煙
        if (Math.random() < 0.8 * L) { const aa = a + Math.PI + rnd(-0.25, 0.25), sp = rnd(220, 420); this.w.spark(rx, ry, Math.cos(aa) * sp, Math.sin(aa) * sp, rnd(0.2, 0.4), rnd(4, 7), 0xffffff, 6, 2.5); }
        if (Math.random() < 0.3 * L) this.w.spark(rx - c * 30, ry - sn * 30, -c * 60 + rnd(-20, 20), -sn * 60 + rnd(-20, 20), rnd(0.7, 1.1), rnd(7, 11), 0x2a2424, 5, 1.4);
      }
    }
    // ---- スパイク装甲: 機体の周りのとげ ----
    if (gear & GEAR.spikes) {
      for (let i = 0; i < 8; i++) {
        const aa = a + (i / 8) * Math.PI * 2 + Math.PI / 8, r0 = 20, r1 = 31, w = 0.16;
        const p0x = x + Math.cos(aa - w) * r0, p0y = y + Math.sin(aa - w) * r0, p1x = x + Math.cos(aa + w) * r0, p1y = y + Math.sin(aa + w) * r0, tx = x + Math.cos(aa) * r1, ty = y + Math.sin(aa) * r1;
        gs.fillStyle(0x8a96a6, 0.95).fillTriangle(p0x, p0y, p1x, p1y, tx, ty);
        g.fillStyle(0xffffff, 0.6).fillCircle(tx, ty, 1.2);
      }
    }
    // ---- オービタルブレード: 3枚の三日月形の刃と、残像 ----
    if (gear & GEAR.orbit) {
      const R = 66;
      for (let k = 0; k < 3; k++) {
        for (let tr = 4; tr >= 0; tr--) {
          const aa = bladeAng(now - tr * 0.018, k), bx = x + Math.cos(aa) * R, by = y + Math.sin(aa) * R, al = tr ? 0.16 * (1 - tr / 5) : 1;
          const d = aa + Math.PI / 2;   // 進む向き
          if (tr) { g.fillStyle(0x9fe4ff, al).fillCircle(bx, by, 7); continue; }
          // 刃: 進む向きに反った三日月
          const pts = [[12, 0], [4, -5], [-10, -3], [-2, 0], [-10, 3], [4, 5]].map(([px, py]) => new Phaser.Math.Vector2(bx + Math.cos(d) * px - Math.sin(d) * py, by + Math.sin(d) * px + Math.cos(d) * py));
          gs.fillStyle(0xdfe8f2, 1).fillPoints(pts, true); gs.lineStyle(1.2, 0x1a2230, 1).strokePoints(pts, true);
          g.fillStyle(0x9fe4ff, 0.5).fillCircle(bx, by, 6);
        }
      }
      g.lineStyle(1, 0x9fe4ff, 0.12).strokeCircle(x, y, R);
    }
    // ---- オプション: 両横の光る子機（回る輪つき） ----
    if (gear & GEAR.options) {
      for (const [ox, oy] of optionPos(x, y, a)) {
        const p = 0.5 + 0.5 * Math.sin(now * 6 + ox);
        g.fillStyle(0x7fffe0, 0.25).fillCircle(ox, oy, 12 + p * 2); g.fillStyle(0xffffff, 0.95).fillCircle(ox, oy, 4.5);
        gs.fillStyle(0xff7a3a, 1).fillCircle(ox, oy, 7.5); gs.fillStyle(0xffd0a0, 1).fillCircle(ox - 2, oy - 2, 3);
        g.lineStyle(1.5, 0x7fffe0, 0.7); g.beginPath(); g.arc(ox, oy, 11, now * 5, now * 5 + 1.6); g.strokePath(); g.beginPath(); g.arc(ox, oy, 11, now * 5 + Math.PI, now * 5 + Math.PI + 1.6); g.strokePath();
      }
    }
    // ---- 迎撃ドローン: 回る小さな三角形 ----
    if (gear & GEAR.gdrone) {
      const aa = gdroneAng(now), dx = x + Math.cos(aa) * GDRONE_R, dy = y + Math.sin(aa) * GDRONE_R, d = aa + Math.PI / 2;
      const pts = [[8, 0], [-6, -5], [-3, 0], [-6, 5]].map(([px, py]) => new Phaser.Math.Vector2(dx + Math.cos(d) * px - Math.sin(d) * py, dy + Math.sin(d) * px + Math.cos(d) * py));
      gs.fillStyle(0xcfd8e4, 1).fillPoints(pts, true); gs.lineStyle(1, 0x1a2230, 1).strokePoints(pts, true);
      g.fillStyle(0x7fffe0, 0.8).fillCircle(dx, dy, 2.2); g.lineStyle(1, 0x7fffe0, 0.12).strokeCircle(x, y, GDRONE_R);
    }
    // ---- オーバーシールドの泡（受け止めると光る） ----
    if (gear & GEAR.osh && flags & 64) {
      const ht = now - (this.hitT.get(s.id) ?? -9), hk = Math.max(0, 1 - ht / 0.3), r = 38;
      g.fillStyle(0x7fd4ff, 0.09 + 0.2 * hk).fillCircle(x, y, r); g.fillStyle(0x7fd4ff, 0.06).fillCircle(x, y, r * 0.8);
      g.lineStyle(2 + 2 * hk, 0x9fe8ff, 0.5 + 0.4 * hk).strokeCircle(x, y, r);
      for (let i = 0; i < 6; i++) { const aa = now * 0.6 + (i / 6) * Math.PI * 2; g.lineStyle(1, 0xffffff, 0.12 + 0.3 * hk); g.beginPath(); g.arc(x, y, r, aa, aa + 0.5); g.strokePath(); }
    }
    // ---- オーラ: アドレナリン（赤い脈）・ピンチ（燃える）・フェイズの無敵（シアンの輪郭） ----
    if (flags & 128) {
      const p = 0.5 + 0.5 * Math.sin(now * 12);
      g.lineStyle(2, 0xff5050, 0.35 + 0.3 * p).strokeCircle(x, y, 30 + p * 3);
      if (s.moving && Math.random() < 0.7 * L) { const off = rnd(-14, 14); this.w.spark(x - sn * off, y + c * off, -c * 400, -sn * 400, 0.14, 1, 0xff7070, 2, 0, rnd(14, 26)); }
    }
    if (flags & 512) {
      if (Math.random() < 0.8 * L) { const aa = Math.random() * Math.PI * 2, d = rnd(10, 24); this.w.spark(x + Math.cos(aa) * d, y + Math.sin(aa) * d, rnd(-20, 20) - c * 40, rnd(-20, 20) - sn * 40, rnd(0.25, 0.45), rnd(3, 6), 0xffffff, 6, 1.5); }
      g.fillStyle(0xff3010, 0.1 + 0.05 * Math.sin(now * 20)).fillCircle(x, y, 32);
    }
    if (flags & 256) { const p = Math.floor(now * 30) % 2; g.lineStyle(2, p ? 0x7fffff : 0xffffff, 0.8).strokeCircle(x, y, 26); }
  }
  /** オーバーシールドが受け止めた・割れた */
  shieldHit(id: number, x: number, y: number, broke: boolean) {
    this.hitT.set(id, performance.now() / 1000);
    if (!broke) { this.w.ws('osh', x, y); return; }
    this.w.pulse(x, y, 30, 70, 0.4, 0x9fe8ff, 3);
    for (let i = 0; i < 20 * this.w.quality + 4; i++) { const aa = Math.random() * Math.PI * 2, sp = rnd(120, 360); this.w.spark(x + Math.cos(aa) * 36, y + Math.sin(aa) * 36, Math.cos(aa) * sp, Math.sin(aa) * sp, rnd(0.3, 0.6), 1, i % 2 ? 0x9fe8ff : 0xffffff, 2, 1.5, rnd(6, 12)); }
    this.w.ws('oshBreak', x, y);
  }
  /** 位相シールド: 攻撃をずらしてかわした（シアンのゆらぎと残像） */
  phase(x: number, y: number, tex: string | undefined, a: number) {
    for (let i = 0; i < 3; i++) this.w.pulse(x + rnd(-6, 6), y + rnd(-6, 6), 10, 40 + i * 8, 0.3 + i * 0.05, i ? 0x7fffff : 0xffffff, 2);
    if (tex) for (const off of [-8, 8]) this.ghost(tex, x + off, y, a, 0x7fffff, 0.35);
    this.w.ws('phase', x, y);
  }
  /** ダッシュ・ロケットの加速（ブースターの見た目 t）。他人も自分も */
  dash(x: number, y: number, a: number, t: number, tex: string | undefined, mine: boolean) {
    const c = Math.cos(a), s = Math.sin(a), L = this.w.quality;
    if (t === 5) {   // フェイズ: 残像を何枚も
      for (let i = 0; i < 5; i++) if (tex) this.ghost(tex, x + c * i * 42, y + s * i * 42, a, i % 2 ? 0x7fffff : 0xbfffff, 0.22 + i * 0.07);   // ダッシュする道すじに残像を並べる
      this.w.pulse(x, y, 8, 36, 0.25, 0x7fffff, 2);
      this.w.ws('phase', mine ? undefined : x, mine ? undefined : y);
    } else if (t === 6) {   // ロケット: 火の玉が弾け、煙が残る
      this.w.pulse(x - c * 20, y - s * 20, 6, 50, 0.35, 0xffa040, 4);
      for (let i = 0; i < 16 * L + 4; i++) { const aa = a + Math.PI + rnd(-0.7, 0.7), sp = rnd(120, 420); this.w.spark(x - c * 20, y - s * 20, Math.cos(aa) * sp, Math.sin(aa) * sp, rnd(0.25, 0.5), rnd(5, 9), 0xffffff, 6, 3); }
      for (let i = 0; i < 6; i++) this.w.spark(x - c * 30, y - s * 30, rnd(-40, 40), rnd(-40, 40), rnd(0.8, 1.3), rnd(10, 16), 0x2a2424, 5, 1.2);
      if (mine) this.scene.cameras.main.shake(120, 0.004);
      this.w.ws('rocket', mine ? undefined : x, mine ? undefined : y);
    } else {   // ツインダッシュ・ブリンク: 2本の飛行機雲と小さな衝撃波
      for (const k of [-1, 1]) for (let i = 0; i < 6; i++) this.w.spark(x - s * k * 12 - c * i * 10, y + c * k * 12 - s * i * 10, -c * 80, -s * 80, rnd(0.3, 0.5), rnd(2, 3), t === 1 ? 0x9fdcff : 0xc77dff, 0, 2);
      this.w.pulse(x, y, 6, 30, 0.2, t === 1 ? 0x9fdcff : 0xc77dff, 2);
      this.w.ws('dash', mine ? undefined : x, mine ? undefined : y);
    }
  }
  /** アドレナリン: 心臓の鼓動のような赤い輪 */
  adrenaline(x: number, y: number) {
    this.w.pulse(x, y, 20, 70, 0.35, 0xff5050, 4); setTimeout(() => this.w.pulse(x, y, 20, 60, 0.3, 0xff8080, 3), 110);
    this.w.ws('adren', x, y);
  }
  private ghost(tex: string, x: number, y: number, a: number, tint: number, max: number) {
    if (this.ghosts.length > 30) return;
    const img = this.scene.add.image(x, y, tex).setScale(0.5).setRotation(a).setTint(tint).setAlpha(0.55).setDepth(4.2).setBlendMode(Phaser.BlendModes.ADD);
    this.ghosts.push({ img, t: 0, max });
  }
}

/** バリア系の弧（種類ごとに色・形を変える）。c = 向きの角度 */
export function drawBarrierArc(g: Phaser.GameObjects.Graphics, c: number, look: number, r = 40) {
  const col = [0, 0x7fd4ff, 0x5a8cff, 0xffd36a, 0x7fffb0, 0xd08cff, 0x9fe0ff][look] ?? 0x7fd4ff, w = look === 2 ? 0.8 : 0.65;
  g.lineStyle(12, col, 0.1).beginPath().arc(0, 0, r, c - w, c + w).strokePath();
  g.lineStyle(look === 2 ? 5 : 3, col, 0.8).beginPath().arc(0, 0, r, c - w, c + w).strokePath();
  if (look === 2) g.lineStyle(2, col, 0.55).beginPath().arc(0, 0, r - 7, c - w * 0.85, c + w * 0.85).strokePath();   // 重バリア: 二重
  if (look === 3) for (let k = -2; k <= 2; k++) { const t = c + k * w / 2.5; g.lineStyle(2, 0xfff2c0, 0.8).lineBetween(Math.cos(t) * r, Math.sin(t) * r, Math.cos(t) * (r + 6), Math.sin(t) * (r + 6)); }   // 反射: 外向きのとげ
  if (look === 4) for (let k = -2; k <= 2; k++) { const t = c + k * w / 2.5; g.fillStyle(0xd0ffe4, 0.85).fillCircle(Math.cos(t) * (r - 5), Math.sin(t) * (r - 5), 1.8); }   // 吸収: 内側の粒
  if (look === 5) { g.lineStyle(2, col, 0.6).beginPath().arc(0, 0, r + 6, c - w * 0.7, c + w * 0.7).strokePath(); }   // デフレクター: 外にもう一枚
}
