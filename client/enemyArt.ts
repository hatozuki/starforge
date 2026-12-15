// 敵の見た目。shared/enemies.ts の look（形・色）から Phaser のテクスチャを描く。機首は右(+x)向き
import Phaser from 'phaser';
import { ENEMY_TYPES, type EnemyType } from '../shared/enemies';

type G = Phaser.GameObjects.Graphics;
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
const poly = (cx: number, cy: number, n: number, r: (i: number) => number, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return V(cx + Math.cos(a) * r(i), cy + Math.sin(a) * r(i)); });
const shade = (c: number, f: number) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, m = f < 0 ? 0 : 255, k = Math.abs(f); return (Math.round(r + (m - r) * k) << 16) | (Math.round(g + (m - g) * k) << 8) | Math.round(b + (m - b) * k); };

function drawBody(g: G, t: EnemyType, S: number) {
  const L = t.look, c = S / 2, R = t.r, body = L.c, acc = L.a, dark = shade(body, -0.45), light = shade(body, 0.25);
  const outline = () => g.lineStyle(Math.max(2, R * 0.09), acc, 0.95);
  // とげ（周りに三角）
  if (L.spikes && L.shape !== 'star' && L.shape !== 'claw') {
    g.fillStyle(dark);
    for (let i = 0; i < L.spikes; i++) { const a = (i / L.spikes) * Math.PI * 2 + 0.3; g.fillTriangle(c + Math.cos(a) * R * 1.32, c + Math.sin(a) * R * 1.32, c + Math.cos(a + 0.22) * R * 0.85, c + Math.sin(a + 0.22) * R * 0.85, c + Math.cos(a - 0.22) * R * 0.85, c + Math.sin(a - 0.22) * R * 0.85); }
  }
  switch (L.shape) {
    case 'orb': g.fillStyle(body).fillCircle(c, c, R); g.fillStyle(light, 0.5).fillCircle(c - R * 0.3, c - R * 0.3, R * 0.45); outline(); g.strokeCircle(c, c, R); g.fillStyle(acc).fillTriangle(c + R * 1.25, c, c + R * 0.7, c - R * 0.3, c + R * 0.7, c + R * 0.3); break;
    case 'dart': { const p = [V(c + R * 1.25, c), V(c - R * 0.9, c - R * 0.85), V(c - R * 0.45, c), V(c - R * 0.9, c + R * 0.85)]; g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true); g.fillStyle(acc).fillRect(c - R * 0.2, c - R * 0.08, R * 1.2, R * 0.16); break; }
    case 'hex': { const p = poly(c, c, 6, () => R); g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true); g.fillStyle(dark).fillPoints(poly(c, c, 6, () => R * 0.55), true); g.fillStyle(acc).fillRect(c + R * 0.3, c - R * 0.12, R * 0.9, R * 0.24); break; }
    case 'diamond': { const p = [V(c + R * 1.2, c), V(c, c - R * 0.85), V(c - R * 1.0, c), V(c, c + R * 0.85)]; g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true); g.lineStyle(2, light, 0.6).lineBetween(c - R, c, c + R * 1.2, c); break; }
    case 'star': { const n = L.spikes ?? 6, p = poly(c, c, n * 2, i => (i % 2 ? R * 0.55 : R * 1.15)); g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true); break; }
    case 'blob': { const p = poly(c, c, 14, i => R * (0.85 + 0.18 * Math.sin(i * 2.7) + 0.1 * Math.cos(i * 1.3))); g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true); g.fillStyle(light, 0.4).fillCircle(c - R * 0.25, c - R * 0.3, R * 0.3); break; }
    case 'cross': g.fillStyle(dark).fillRect(c - R * 0.3, c - R * 1.05, R * 0.6, R * 2.1).fillRect(c - R * 1.05, c - R * 0.3, R * 2.1, R * 0.6); g.fillStyle(body).fillCircle(c, c, R * 0.68); outline(); g.strokeCircle(c, c, R * 0.68);
      g.fillStyle(acc).fillRect(c, c - R * 0.12, R * 1.25, R * 0.24); break;
    case 'ring': g.lineStyle(R * 0.32, body).strokeCircle(c, c, R * 0.82); outline(); g.strokeCircle(c, c, R * 0.98); g.fillStyle(dark).fillCircle(c, c, R * 0.42); g.lineStyle(2, acc, 0.8).strokeCircle(c, c, R * 0.42);
      if (L.spikes) for (let i = 0; i < L.spikes; i++) { const a = (i / L.spikes) * Math.PI * 2; g.fillStyle(acc).fillCircle(c + Math.cos(a) * R * 0.82, c + Math.sin(a) * R * 0.82, R * 0.12); } break;
    case 'claw': { const n = L.spikes ?? 6; g.lineStyle(Math.max(2, R * 0.16), dark);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4, b = a + 0.5; g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.5, c + Math.sin(a) * R * 0.5); g.lineTo(c + Math.cos(a) * R * 1.1, c + Math.sin(a) * R * 1.1); g.lineTo(c + Math.cos(b) * R * 1.3, c + Math.sin(b) * R * 1.3); g.strokePath(); }
      g.fillStyle(body).fillEllipse(c, c, R * 1.5, R * 1.1); outline(); g.strokeEllipse(c, c, R * 1.5, R * 1.1); g.fillStyle(acc).fillTriangle(c + R * 1.05, c - R * 0.2, c + R * 1.05, c + R * 0.2, c + R * 0.55, c); break; }
    case 'saucer': g.fillStyle(dark).fillEllipse(c, c, R * 2.2, R * 1.3); g.fillStyle(body).fillEllipse(c, c, R * 1.9, R * 1.05); outline(); g.strokeEllipse(c, c, R * 2.2, R * 1.3);
      g.fillStyle(light, 0.7).fillCircle(c, c, R * 0.38); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.fillStyle(acc).fillCircle(c + Math.cos(a) * R * 0.78, c + Math.sin(a) * R * 0.46, R * 0.08); } break;
    case 'worm': for (let i = 4; i >= 0; i--) { const x = c - R * 0.55 * i + R * 0.4, rr = R * (0.62 - i * 0.07); g.fillStyle(i % 2 ? dark : body).fillCircle(x, c + Math.sin(i * 1.2) * R * 0.18, rr); g.lineStyle(2, acc, 0.6).strokeCircle(x, c + Math.sin(i * 1.2) * R * 0.18, rr); }
      g.fillStyle(acc).fillTriangle(c + R * 1.35, c - R * 0.35, c + R * 0.9, c - R * 0.05, c + R * 0.95, c - R * 0.45).fillTriangle(c + R * 1.35, c + R * 0.35, c + R * 0.9, c + R * 0.05, c + R * 0.95, c + R * 0.45); break;
    case 'shard': { const n = L.spikes ?? 5, p = poly(c, c, n + 3, i => R * (i % 2 ? 0.7 : 1.15) * (0.9 + 0.15 * Math.sin(i * 3.1)), 0); g.fillStyle(body).fillPoints(p, true); outline(); g.strokePoints(p, true);
      g.fillStyle(acc).fillTriangle(c + R * 1.3, c, c + R * 0.5, c - R * 0.25, c + R * 0.5, c + R * 0.25); break; }
  }
  if (L.eye) { g.fillStyle(acc, 0.35).fillCircle(c + R * 0.15, c, R * 0.36); g.fillStyle(acc).fillCircle(c + R * 0.15, c, R * 0.22); g.fillStyle(0xffffff).fillCircle(c + R * 0.22, c - R * 0.06, R * 0.07); }
}
/** すべての敵の絵を作る（テクスチャ名 en_<id>） */
export function makeEnemyTextures(scene: Phaser.Scene) {
  for (const t of ENEMY_TYPES) {
    const S = Math.ceil(t.r * 3.4), g = scene.make.graphics({}, false);
    drawBody(g, t, S); g.generateTexture(`en_${t.id}`, S, S); g.destroy();
  }
}
/** 図鑑などで使う絵（data URL） */
export function enemyIcon(scene: Phaser.Scene, id: string) { return scene.textures.getBase64(`en_${id}`); }
