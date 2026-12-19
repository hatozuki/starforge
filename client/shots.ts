/**
 * 武器ごとの弾の見た目（火炎放射器は炎、プラズマは光の玉、レールガンは細長い光線 など）
 * fx は shared/defs.ts の bulletFx。k = 弾の一生のうち今どこか（0=出た瞬間 1=消える）
 */
import Phaser from 'phaser';
import { hasTracer } from '../shared/progress';
import { ensureTracer, skinAccent, skinGlow } from './skins';

/** 画面側で寿命が分からない他人の弾のための目安（秒） */
export const FX_LIFE: Record<number, number> = { 1: 0.46, 4: 0.32, 5: 0.28, 7: 0.42, 9: 0.7, 10: 0.42, 11: 0.42, 12: 0.75, 13: 0.85, 14: 0.7, 15: 0.9 };
const TEX: Record<number, 'glow' | 'laser' | 'estar'> = { 1: 'glow', 2: 'glow', 3: 'laser', 4: 'glow', 5: 'laser', 6: 'glow', 7: 'laser',
  8: 'laser', 9: 'laser', 10: 'glow', 11: 'glow', 12: 'glow', 13: 'glow', 14: 'laser', 15: 'estar',
  // 敵の弾（21〜28）
  21: 'laser', 22: 'glow', 23: 'glow', 24: 'glow', 25: 'estar', 26: 'laser', 27: 'glow', 28: 'glow' };
/** 星形の弾の絵（4つの光のとげ） */
function ensureStar(scene: Phaser.Scene) {
  if (scene.textures.exists('estar')) return;
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d')!;
  const q = g.createRadialGradient(24, 24, 0, 24, 24, 22); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.7)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 6 : 23; g.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r); } g.closePath(); g.fill();
  scene.textures.addCanvas('estar', c);
}
/** スキンの弾の色（レジェンダリー以上のスキンだけ。g=光の色 a=差し色） */
export type ShotSkin = { g: number; a: number } | undefined;
/**
 * 弾の見た目を決める（自分の弾も他人の弾も同じ決まり）
 *  - 形は武器で決まる（炎・光の玉・細長い光線など）。ふつうの武器はレーザー
 *  - 色: レジェンダリー以上のスキンはどの武器でもスキンの色。それ以外は ふつうのレーザー＝機体カラー、特殊な武器＝武器の色
 *  - 光線の形の武器は白い光線の絵に色を付ける（機体カラーの絵に武器の色を重ねて濁らないように）
 */
export function shotLook(scene: Phaser.Scene, fx: number, skin: number | undefined, laser: string): { tex: string; tint?: number; sk: ShotSkin } {
  const sk: ShotSkin = skin !== undefined && hasTracer(skin % 1000) ? { g: skinGlow(skin), a: skinAccent(skin) } : undefined;
  if (!fx) return sk ? { tex: ensureTracer(scene), tint: sk.g, sk } : { tex: laser, sk };
  if (TEX[fx] === 'estar') { ensureStar(scene); return { tex: 'estar', sk: undefined }; }
  return { tex: TEX[fx] === 'glow' ? 'glow' : ensureTracer(scene), sk: fx >= 20 ? undefined : sk };
}
const lerpC = (a: number, b: number, t: number) => {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t), g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t), bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};
/** 毎フレーム、見た目を整える。戻り値は位置のずれ（炎のゆらぎ） */
export function styleShot(img: Phaser.GameObjects.Image, fx: number, k: number, seed: number, ang: number, sk?: ShotSkin): [number, number] {
  const now = performance.now();
  switch (fx) {
    case 1: {   // 火炎: 出た所は青白く細く、広がりながら黄→橙→赤になり、最後は暗くゆらいで消える（射程が長くなったので大きく広げる）
      const kk = Math.min(1, Math.max(0, k)), wob = Math.sin(now / 38 + seed * 9) * (4 + 30 * kk) + Math.sin(now / 17 + seed * 23) * 6 * kk;
      const base = kk < 0.1 ? lerpC(0xbfe0ff, 0xfff6c8, kk / 0.1) : kk < 0.35 ? lerpC(0xfff6c8, 0xffb03a, (kk - 0.1) / 0.25) : kk < 0.75 ? lerpC(0xffb03a, 0xd8301a, (kk - 0.35) / 0.4) : lerpC(0xd8301a, 0x5a1408, (kk - 0.75) / 0.25);
      img.setScale((0.18 + 1.45 * Math.pow(kk, 0.8)) * (0.85 + 0.3 * Math.sin(seed * 31 + now / 55)), (0.16 + 1.25 * Math.pow(kk, 0.8)) * (0.85 + 0.3 * Math.cos(seed * 17 + now / 47)))
        .setTint(sk ? (kk < 0.35 ? lerpC(0xffffff, sk.g, kk / 0.35) : lerpC(sk.g, sk.a, (kk - 0.35) / 0.65)) : base)   // スキンの炎はスキンの色
        .setAlpha(Math.max(0, (kk < 0.08 ? 0.6 + kk * 5 : 1) * (1 - kk * kk * 0.92))).setRotation(seed * 6 + now / 260);
      return [-Math.sin(ang) * wob, Math.cos(ang) * wob];
    }
    // ---- 2026-12-19 追加の武器の弾 ----
    case 8: { const p = 0.5 + 0.5 * Math.sin(now / 30 + seed * 5); img.setScale(2.2 + 1.4 * Math.min(1, k * 1.6), 0.5 + 0.12 * p).setTint(sk ? lerpC(sk.g, 0xffffff, 0.4) : lerpC(0x8fd8ff, 0xffffff, p * 0.6)); return [0, 0]; }   // ガウス: 速くなるほど長く伸びる
    case 9: img.setScale(1.1, 0.42).setTint(sk?.g ?? 0xffd27a); return [0, 0];                                     // バルカン: 曳光弾
    case 10: { const p = Math.floor(now / 90 + seed * 9) % 2; img.setScale(0.42).setTint(p ? 0xff5a3a : 0xffc080); return [0, 0]; }   // クラスター: 点滅する親弾
    case 11: img.setScale(0.26 + Math.random() * 0.06).setTint(Math.random() < 0.5 ? 0xffb060 : 0xfff0c0); return [0, 0];   // クラスターの破片
    case 12: { const kk = Math.min(1, Math.max(0, k)); img.setScale(0.55 + 0.1 * Math.sin(now / 35 + seed * 7)).setTint(lerpC(0xfff0b0, 0xff5a1a, kk)).setRotation(now / 80); return [0, 0]; }   // ナパーム: 燃える塊
    case 13: { const p = 0.5 + 0.5 * Math.sin(now / 45 + seed * 3); img.setScale(0.5 + 0.12 * p).setTint(lerpC(0x5a20c0, 0xe0c0ff, p)); return [0, 0]; }   // 重力弾: 脈打つ紫の玉
    case 14: img.setScale(1.0, 0.36).setTint(sk?.g ?? 0x7fffe0); return [0, 0];                                     // オプションの光弾
    case 15: img.setScale(0.5).setTint(0xfff0a0).setRotation(now / 60 + seed * 6); return [0, 0];                   // 跳ね返された弾
    case 2: img.setScale(0.62 + 0.08 * Math.sin(now / 60 + seed * 7)).setTint(sk?.g ?? 0xc79bff); return [0, 0];   // プラズマ: 大きな光の玉
    case 3: img.setScale(3.2, 0.55).setTint(sk ? lerpC(sk.g, 0xffffff, 0.35) : 0xd6fbff); return [0, 0];                                  // レールガン: 細長い光線
    case 4: img.setScale(0.22 + Math.random() * 0.12).setTint(sk?.g ?? 0x9fe4ff).setAlpha(0.6 + Math.random() * 0.4); return [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6];   // 電撃
    case 5: img.setScale(1.9, 0.45).setTint(sk?.g ?? 0x7dffd8); return [0, 0];                                  // パルスビーム
    case 6: img.setScale(0.3 + 0.05 * Math.sin(now / 50 + seed)).setTint(sk?.g ?? 0xffb24a); return [0, 0];       // フラック弾
    case 7: img.setScale(0.5, 0.55).setTint(sk ? lerpC(sk.g, 0xffffff, 0.3) : 0xffe3a8); return [0, 0];                                   // 散弾
    // ---- 敵の弾（どれも赤〜暖色系で、自分たちの弾と見分けやすく） ----
    case 21: img.setScale(1.7, 0.5).setTint(0xff4a6a); return [0, 0];                                                   // 針（狙撃・未来位置撃ち）
    case 22: img.setScale(0.5 + 0.06 * Math.sin(now / 90 + seed * 7)).setTint(0xff5ad0); return [0, 0];               // 大玉
    case 23: img.setScale(0.4 + 0.05 * Math.sin(now / 70 + seed * 9), 0.36).setTint(0x9dff4a).setRotation(ang + Math.sin(now / 120 + seed) * 0.4); return [0, 0];   // 酸
    case 24: img.setScale(0.36 + Math.random() * 0.08).setTint(Math.random() < 0.5 ? 0xff7a1f : 0xffb030); return [0, 0];       // 火の玉
    case 25: img.setScale(0.55).setTint(0xffd36a).setRotation(now / 160 + seed * 6); return [0, 0];                    // 星
    case 26: img.setScale(1.3, 0.42).setTint(0xff3050); return [0, 0];                                                 // レーザー片
    case 27: img.setScale(0.38).setTint(0xd08aff); return [0, 0];                                                       // 曲がる弾
    case 28: { const p = 0.5 + 0.5 * Math.sin(now / 55 + seed * 5); img.setScale(0.5 + 0.12 * p).setTint(lerpC(0xffe14a, 0xff3a2a, p)); return [0, 0]; }   // 破裂弾（点滅）
  }
  return [0, 0];
}
