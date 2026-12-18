/**
 * フレアの演出: 機体の後ろから、明るい火の玉を「ばばばば」と連続で左右にばらまく。
 * 1つ1つが白く光る芯・橙のにじみ・煙の尾を引いて広がり、ちらつきながら燃え尽きる（戦闘機の欺瞞フレア）
 */
import Phaser from 'phaser';
import { settings } from './settings';
import { sfx } from './audio';

interface Fl { core: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; t: number; life: number; smokeT: number; seed: number }
interface Puff { img: Phaser.GameObjects.Image; t: number; life: number; s0: number; s1: number; a0: number; vx: number; vy: number }

/** where: 撃った機体の今の位置と向き（動きながらでも機体の後ろから出す）。消えていれば最後の位置から */
export function flareBurst(scene: Phaser.Scene, x: number, y: number, a: number, where?: () => { x: number; y: number; a: number } | null) {
  const q = settings.gfx.particles;                       // 1〜3（軽さの設定）
  const total = q >= 3 ? 20 : q === 2 ? 14 : 8, span = 620;   // 0.6秒ほどで全部出す
  const add = Phaser.BlendModes.ADD, flares: Fl[] = [], puffs: Puff[] = [];
  let made = 0, elapsed = 0, px = x, py = y, pa = a;
  const puff = (x: number, y: number, s0: number, s1: number, life: number, a0: number, tint: number, blend = false, vx = 0, vy = 0) => {
    const img = scene.add.image(x, y, 'glow').setTint(tint).setScale(s0).setAlpha(a0).setDepth(7); if (blend) img.setBlendMode(add);
    puffs.push({ img, t: 0, life, s0, s1, a0, vx, vy });
  };
  const emit = () => {
    const p = where?.(); if (p) { px = p.x; py = p.y; pa = p.a; }
    const side = made % 2 ? 1 : -1, back = pa + Math.PI;
    const ex = px + Math.cos(back) * 22 + Math.cos(pa + Math.PI / 2) * side * 9, ey = py + Math.sin(back) * 22 + Math.sin(pa + Math.PI / 2) * side * 9;
    // 後ろから左右へ、外向きに少しずつ角度を変えて（扇形に広がる）
    const k = made / Math.max(1, total - 1), ang = back + side * (0.35 + k * 0.9 + Math.random() * 0.25), sp = 360 + Math.random() * 220;
    const core = scene.add.image(ex, ey, 'glow').setBlendMode(add).setScale(0.16).setDepth(9);
    const halo = scene.add.image(ex, ey, 'glow').setBlendMode(add).setTint(0xff9a2a).setScale(0.55).setDepth(8);
    flares.push({ core, halo, x: ex, y: ey, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t: 0, life: 1.3 + Math.random() * 0.7, smokeT: 0, seed: Math.random() * 10 });
    puff(ex, ey, 0.5, 0.05, 0.12, 1, 0xfff2c0, true);                     // 撃ち出した瞬間の閃光
    if (made % 3 === 0) sfx('flare', { x: ex, y: ey, vol: 0.55, rate: 1.1 + Math.random() * 0.3 });   // ぱぱぱっと鳴る
    made++;
  };
  const step = (_t: number, dms: number) => {
    const dt = Math.min(0.05, dms / 1000); elapsed += dms;
    while (made < total && elapsed >= (made * span) / total) emit();
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i]; f.t += dt;
      const drag = Math.pow(0.18, dt); f.vx *= drag; f.vy *= drag;     // すぐ減速して、その場で燃える
      f.x += f.vx * dt; f.y += f.vy * dt;
      const left = f.life - f.t, fade = Math.min(1, left / 0.45), flick = 0.65 + 0.35 * Math.sin(f.t * 38 + f.seed) * Math.sin(f.t * 23 + f.seed * 2);
      f.core.setPosition(f.x, f.y).setAlpha(fade * (0.8 + 0.2 * flick)).setScale(0.12 + 0.06 * flick);
      f.halo.setPosition(f.x, f.y).setAlpha(fade * 0.85 * flick).setScale((0.42 + 0.25 * flick) * (0.6 + 0.4 * fade)).setTint(f.t < 0.25 ? 0xffd27a : 0xff8a24);
      f.smokeT -= dt;
      if (f.smokeT <= 0 && left > 0.2) {                                // 煙と火の粉の尾
        f.smokeT = q >= 2 ? 0.035 : 0.07;
        puff(f.x, f.y, 0.16, 0.6, 0.9 + Math.random() * 0.4, 0.22 * fade, 0x9a9aa6, false, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
        if (q >= 2) puff(f.x, f.y, 0.12, 0.02, 0.3, 0.8 * fade, 0xffb24a, true, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60);
      }
      if (left <= 0) { f.core.destroy(); f.halo.destroy(); flares.splice(i, 1); }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt; const k = p.t / p.life;
      if (k >= 1) { p.img.destroy(); puffs.splice(i, 1); continue; }
      p.img.x += p.vx * dt; p.img.y += p.vy * dt;
      p.img.setScale(p.s0 + (p.s1 - p.s0) * k).setAlpha(p.a0 * (1 - k));
    }
    if (made >= total && !flares.length && !puffs.length) scene.events.off('update', step);
  };
  scene.events.on('update', step);
  scene.events.once('shutdown', () => { scene.events.off('update', step); for (const f of flares) { f.core.destroy(); f.halo.destroy(); } for (const p of puffs) p.img.destroy(); });
}
