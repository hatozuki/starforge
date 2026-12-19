/**
 * ワープドライブの見た目
 * - ためている間: 機体の周りに溜まっていく輪、狙った所（PCはマウスの位置・スマホはブーストを引っぱった先。なければ機首の向き）の行き先（照準の輪と機体の影）と、そこまでのルート（点線）
 * - ワープした瞬間: 出た所が吸い込まれるように光り、ルートに光の筋、着いた所がはじける
 */
import Phaser from 'phaser';
import { warpAim, warpDest, type Rect } from '../shared/physics';
import { sfx } from './audio';

const charging = new Map<number, { end: number; total: number; d: number; aim?: { dx: number; dy: number } }>();
/** 誰かがためはじめた・やめた（t=0） */
export function warpCharge(id: number, t: number, d = 1500) { if (t > 0) charging.set(id, { end: performance.now() + t * 1000, total: t, d }); else charging.delete(id); }
export const warpDone = (id: number) => charging.delete(id);
/** ほかの人の狙い（機体から）が動いた */
export function warpTarget(id: number, dx: number, dy: number) { const c = charging.get(id); if (c) c.aim = { dx, dy }; }
/** だれかがためているか（いなければ描かない） */
export const warpActive = () => charging.size > 0;

interface Ship { id: number; x: number; y: number; a: number; mine: boolean; /** 狙い（機体から）。なければ機首の向き */ aim?: { dx: number; dy: number } | null }
/** 毎フレーム描く。ships = 画面にいる機体、left = 自分の残り秒（サーバーの値） */
export function drawWarp(g: Phaser.GameObjects.Graphics, ships: Ship[], myDist: number, env: { w: number; h: number; walls: Rect[]; rocks?: { x: number; y: number; r: number }[] }, myLeft: number | undefined, myId: number) {
  g.clear();
  const now = performance.now();
  if (myLeft && myLeft > 0) { const c = charging.get(myId); if (!c || Math.abs((c.end - now) / 1000 - myLeft) > 0.25) charging.set(myId, { end: now + myLeft * 1000, total: c?.total ?? Math.max(myLeft, 2), d: myDist }); }
  else if (!myLeft && charging.has(myId) && charging.get(myId)!.end < now + 50) charging.delete(myId);
  for (const s of ships) {
    const c = charging.get(s.id); if (!c) continue;
    const left = Math.max(0, (c.end - now) / 1000), k = 1 - left / c.total;
    if (left <= 0 && now - c.end > 600) { charging.delete(s.id); continue; }
    const aim = s.mine ? s.aim : c.aim, wa = warpAim(s.a, s.mine ? myDist : c.d, aim?.dx, aim?.dy);
    const d = warpDest(s.x, s.y, wa.a, wa.d, env), col = s.mine ? 0x9fd8ff : 0xff9adf, pulse = 0.5 + 0.5 * Math.sin(now / 70);
    // ルート: 流れる点線（行き先へ向かって動く）
    const len = Math.hypot(d.x - s.x, d.y - s.y), ux = (d.x - s.x) / (len || 1), uy = (d.y - s.y) / (len || 1), seg = 26, off = (now / 12) % seg;
    g.lineStyle(3, col, 0.35 + 0.4 * k);
    for (let t = off; t < len - 30; t += seg) g.lineBetween(s.x + ux * t, s.y + uy * t, s.x + ux * Math.min(len, t + 13), s.y + uy * Math.min(len, t + 13));
    // 行き先: 照準の輪（ためるほど絞られる）と十字、機体の影
    const R = 70 - 40 * k;
    g.lineStyle(3, col, 0.6 + 0.4 * pulse).strokeCircle(d.x, d.y, R);
    g.lineStyle(2, col, 0.8);
    for (let q = 0; q < 4; q++) { const an = q * Math.PI / 2 + now / 600; g.lineBetween(d.x + Math.cos(an) * (R + 6), d.y + Math.sin(an) * (R + 6), d.x + Math.cos(an) * (R + 18), d.y + Math.sin(an) * (R + 18)); }
    g.fillStyle(col, 0.18 + 0.25 * k).fillCircle(d.x, d.y, 22);
    const tri = (cx: number, cy: number, a: number, r: number) => g.fillTriangle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a + 2.5) * r * 0.8, cy + Math.sin(a + 2.5) * r * 0.8, cx + Math.cos(a - 2.5) * r * 0.8, cy + Math.sin(a - 2.5) * r * 0.8);
    g.fillStyle(col, 0.35 + 0.3 * k); tri(d.x, d.y, s.a, 22);
    // 機体の周り: 溜まっていく輪
    g.lineStyle(5, 0x203048, 0.6).strokeCircle(s.x, s.y, 46);
    g.lineStyle(5, col, 0.95); g.beginPath(); g.arc(s.x, s.y, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k, false); g.strokePath();
    g.lineStyle(2, col, 0.3 + 0.5 * pulse * k).strokeCircle(s.x, s.y, 54 + 8 * pulse);
  }
}

/** ワープした瞬間の演出 */
export function warpJump(scene: Phaser.Scene, x: number, y: number, x2: number, y2: number, mine: boolean) {
  const add = Phaser.BlendModes.ADD, col = mine ? 0x9fd8ff : 0xff9adf;
  // 光の筋
  const g = scene.add.graphics().setDepth(9).setBlendMode(add), o = { a: 1, w: 18 };
  scene.tweens.add({ targets: o, a: 0, w: 2, duration: 380, ease: 'Cubic.easeOut', onUpdate: () => { g.clear(); g.lineStyle(o.w, col, o.a * 0.55).lineBetween(x, y, x2, y2); g.lineStyle(o.w * 0.35, 0xffffff, o.a).lineBetween(x, y, x2, y2); }, onComplete: () => g.destroy() });
  // 出た所: 吸い込まれる輪
  const r1 = scene.add.circle(x, y, 70).setStrokeStyle(4, col, 1).setDepth(9).setBlendMode(add);
  scene.tweens.add({ targets: r1, radius: 4, alpha: 0, duration: 300, onComplete: () => r1.destroy() });
  // 着いた所: 閃光と広がる輪
  const fl = scene.add.image(x2, y2, 'glow').setBlendMode(add).setTint(col).setScale(1.4).setDepth(9);
  scene.tweens.add({ targets: fl, scale: 0.2, alpha: 0, duration: 420, onComplete: () => fl.destroy() });
  const r2 = scene.add.circle(x2, y2, 10).setStrokeStyle(5, col, 1).setDepth(9).setBlendMode(add);
  scene.tweens.add({ targets: r2, radius: 110, alpha: 0, duration: 450, ease: 'Cubic.easeOut', onComplete: () => r2.destroy() });
  sfx('warp', { x: x2, y: y2, rate: 1.6, vol: 0.8 });
}
