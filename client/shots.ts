/**
 * 武器ごとの弾の見た目（火炎放射器は炎、プラズマは光の玉、レールガンは細長い光線 など）
 * fx は shared/defs.ts の bulletFx。k = 弾の一生のうち今どこか（0=出た瞬間 1=消える）
 */
import Phaser from 'phaser';

/** 画面側で寿命が分からない他人の弾のための目安（秒） */
export const FX_LIFE: Record<number, number> = { 1: 0.3, 4: 0.32, 5: 0.28, 7: 0.42 };
const TEX: Record<number, 'glow' | 'laser'> = { 1: 'glow', 2: 'glow', 3: 'laser', 4: 'glow', 5: 'laser', 6: 'glow', 7: 'laser' };
/** 弾の絵の名前（laser は呼ぶ側の色つきレーザー） */
export const shotTex = (fx: number, laser: string) => (TEX[fx] === 'glow' ? 'glow' : laser);
const lerpC = (a: number, b: number, t: number) => {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t), g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t), bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};
/** 毎フレーム、見た目を整える。戻り値は位置のずれ（炎のゆらぎ） */
export function styleShot(img: Phaser.GameObjects.Image, fx: number, k: number, seed: number, ang: number): [number, number] {
  const now = performance.now();
  switch (fx) {
    case 1: {   // 火炎: 出た所は白っぽく小さく、広がりながら橙→赤になって消える
      const kk = Math.min(1, Math.max(0, k)), wob = Math.sin(now / 40 + seed * 9) * (6 + 22 * kk);
      img.setScale((0.22 + 0.95 * kk) * (0.85 + 0.3 * Math.sin(seed * 31 + now / 55)))
        .setTint(kk < 0.35 ? lerpC(0xfff6c8, 0xffb03a, kk / 0.35) : lerpC(0xffb03a, 0xd8301a, (kk - 0.35) / 0.65))
        .setAlpha(Math.max(0, 1 - kk * kk * 0.95)).setRotation(seed * 6 + now / 300);
      return [-Math.sin(ang) * wob, Math.cos(ang) * wob];
    }
    case 2: img.setScale(0.62 + 0.08 * Math.sin(now / 60 + seed * 7)).setTint(0xc79bff); return [0, 0];   // プラズマ: 大きな光の玉
    case 3: img.setScale(3.2, 0.55).setTint(0xd6fbff); return [0, 0];                                  // レールガン: 細長い光線
    case 4: img.setScale(0.22 + Math.random() * 0.12).setTint(0x9fe4ff).setAlpha(0.6 + Math.random() * 0.4); return [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6];   // 電撃
    case 5: img.setScale(1.9, 0.45).setTint(0x7dffd8); return [0, 0];                                  // パルスビーム
    case 6: img.setScale(0.3 + 0.05 * Math.sin(now / 50 + seed)).setTint(0xffb24a); return [0, 0];       // フラック弾
    case 7: img.setScale(0.5, 0.55).setTint(0xffe3a8); return [0, 0];                                   // 散弾
  }
  return [0, 0];
}
