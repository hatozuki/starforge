import { SHIP } from './constants';
import type { ShipStats } from './defs';

export interface ShipState { x: number; y: number; vx: number; vy: number; a: number; en: number; bst: number; fuel: number; /** ブーストを押していたか（ブリンクは押した瞬間だけ） */ bp?: number; /** ブーストを使い切って、満タンに戻るまで使えない(1) */ lk?: number; }
/** ブリンクドライブで1回飛び出すのに使うエネルギー */
export const DASH_COST = 40;
/** ロケットブースターの押した瞬間の加速に使うエネルギー */
export const KICK_COST = 18;
/** オプション（子機）の位置: 機体の左右の少し後ろ */
export function optionPos(x: number, y: number, a: number): [number, number][] {
  const c = Math.cos(a), s = Math.sin(a);
  return [-1, 1].map(k => [x - c * 16 - s * k * 36, y - s * 16 + c * k * 36] as [number, number]);
}
/** 周りを回る刃（3枚）の角度。t = 秒 */
export const ORBIT_SPIN = 4.2, bladeAng = (t: number, k: number) => t * ORBIT_SPIN + (k * Math.PI * 2) / 3;
/** 迎撃ドローンの角度と半径 */
export const GDRONE_R = 46, gdroneAng = (t: number) => t * 2.6;
/** アドレナリン回路で速くなる倍率 */
export const ADREN_MUL = 1.3;
/** ワープドライブ: 使うエネルギー・使ったあと次に使えるまでの秒 */
export const WARP_COST = 60, WARP_CD = 3;
/** ブーストを使い切らずに止めた時の回復の速さ（使い切った時は1倍） */
export const EN_REGEN_SAVE = 1.5;
/** ワープの一番近い距離（カーソルが機体の真上でも少しは飛ぶ） */
export const WARP_MIN = 120;
/** ワープの向きと距離: 狙い（wx, wy）があればその方向へ、その距離（最大 max）。なければ機首の向きへ最大まで */
export function warpAim(a: number, max: number, wx?: number, wy?: number) {
  if (wx === undefined || wy === undefined || !Number.isFinite(wx) || !Number.isFinite(wy) || wx * wx + wy * wy < 1) return { a, d: max };
  return { a: Math.atan2(wy, wx), d: Math.max(Math.min(WARP_MIN, max), Math.min(max, Math.hypot(wx, wy))) };
}
/** ワープの行き先: 向き a へ dist だけ。ダンジョンの壁・世界の端は越えられない。小惑星は飛び越えるが、中には着かない（サーバーと画面で同じ） */
export function warpDest(x: number, y: number, a: number, dist: number, env: { w: number; h: number; walls: Rect[]; rocks?: { x: number; y: number; r: number }[] }, R = SHIP.radius) {
  const cx = Math.cos(a), cy = Math.sin(a), step = 20;
  let far = 0;
  for (let d = step; d <= dist; d += step) {
    const px = x + cx * d, py = y + cy * d;
    if (px < R || py < R || px > env.w - R || py > env.h - R || inWall(env.walls, px, py, R)) break;
    far = d;
  }
  const inRock = (px: number, py: number) => !!env.rocks?.some(o => (px - o.x) ** 2 + (py - o.y) ** 2 < (o.r + R) ** 2);
  while (far > 0 && inRock(x + cx * far, y + cy * far)) far -= step;   // 小惑星の中なら手前へ
  return { x: x + cx * far, y: y + cy * far };
}
/** w = 押している武器ボタン（1つ目=1, 2つ目=2, 3つ目=4） */
/** a = 機首を向ける方向（移動の向き＋少しのオートエイム）、t = 手動照準砲で狙う方向（マウス・右スティック） */
export interface Input { s: number; mx: number; my: number; a: number; w: number; b: 0 | 1; t?: number; /** ワープの狙い（機体からの距離。マウスの位置・スマホはブーストを引っぱった先） */ wx?: number; wy?: number; }
export interface Rect { x: number; y: number; w: number; h: number; }
/** 移動計算に必要な周りの情報。サーバーと画面で同じものを渡せば、同じ結果になる。 */
export interface MoveEnv { w: number; h: number; walls: Rect[]; st: ShipStats; burnFuel: boolean; stunned: boolean; /** 船が通れない丸（小惑星） */ rocks?: { x: number; y: number; r: number }[]; }

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export const inWall = (walls: Rect[], x: number, y: number, pad = 0) => walls.some(o => x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad);

export function collide(s: { x: number; y: number; vx: number; vy: number }, env: { w: number; h: number; walls: Rect[] }, R = SHIP.radius) {
  if (s.x < R) { s.x = R; s.vx = Math.max(0, s.vx); } if (s.x > env.w - R) { s.x = env.w - R; s.vx = Math.min(0, s.vx); }
  if (s.y < R) { s.y = R; s.vy = Math.max(0, s.vy); } if (s.y > env.h - R) { s.y = env.h - R; s.vy = Math.min(0, s.vy); }
  for (const o of env.walls) {
    const cx = clamp(s.x, o.x, o.x + o.w), cy = clamp(s.y, o.y, o.y + o.h), dx = s.x - cx, dy = s.y - cy, d = Math.hypot(dx, dy);
    if (d >= R) continue;
    if (d === 0) {
      const l = s.x - o.x, r = o.x + o.w - s.x, t = s.y - o.y, b = o.y + o.h - s.y, m = Math.min(l, r, t, b);
      if (m === l) s.x = o.x - R; else if (m === r) s.x = o.x + o.w + R; else if (m === t) s.y = o.y - R; else s.y = o.y + o.h + R;
      continue;
    }
    const nx = dx / d, ny = dy / d; s.x = cx + nx * R; s.y = cy + ny * R;
    const vn = s.vx * nx + s.vy * ny; if (vn < 0) { s.vx -= vn * nx; s.vy -= vn * ny; }
  }
}

/** 1ステップ分の移動。サーバーと画面（自機の先読み）が同じ関数を使う。 */
/** 戻り値: ブーストを押した瞬間のダッシュ・加速（ブリンク・ツインダッシュ・フェイズダッシュ・ロケット）をしたか */
export function stepShip(s: ShipState, i: Input, dt: number, env: MoveEnv): boolean {
  let mx = clamp(i.mx, -1, 1), my = clamp(i.my, -1, 1);
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const moving = len > 0.05;
  const dash = env.st.dash ?? 0;
  const boosting = !dash && !env.st.warp && !!i.b && s.en > 0 && !s.lk && moving && !env.stunned && s.fuel > 0;
  s.en = clamp(s.en + (boosting ? -env.st.drain : SHIP.energyRegen * (env.st.enRegen ?? 1) * (s.lk ? 1 : EN_REGEN_SAVE)) * dt, 0, SHIP.energy);   // 使い切らずに止めた時は1.5倍の速さで回復
  // 使い切ったら、満タンに戻るまでブーストできない（オーバーヒート）
  if (boosting && s.en <= 0) s.lk = 1;
  if (s.lk && s.en >= SHIP.energy) s.lk = 0;
  s.bst = boosting ? 1 : 0;
  // ブリンクドライブ: 押した瞬間だけ、進んでいる方向へ一気に飛び出す（あとは普通に減速する）
  let dashed = false;
  const kick = env.st.kick ?? 0;
  if (dash || kick) {
    const press = !!i.b && !s.bp; s.bp = i.b ? 1 : 0;
    const cost = dash ? env.st.dashCost ?? DASH_COST : KICK_COST;
    if (press && moving && !env.stunned && s.fuel > 0 && !s.lk && s.en >= cost) {
      const l = Math.max(len, 1e-6), v = dash || Math.max(kick, Math.hypot(s.vx, s.vy));
      s.vx = (mx / l) * v; s.vy = (my / l) * v; s.en -= cost; s.bst = 1; dashed = true;
      if (s.en < Math.min(cost, 1)) s.lk = 1;
    }
  }
  if (env.burnFuel && moving) s.fuel = clamp(s.fuel - (boosting ? 0.64 : 0.16) * dt / (env.st.fuelEff ?? 1), 0, 100);   // 移動で約10分・ブーストで約2分半もつ
  const max = (boosting ? env.st.boostSpeed : env.st.speed) * (s.fuel > 0 ? 1 : 0.5);
  const k = dashed ? 0 : Math.min(1, (moving ? SHIP.accel : SHIP.drag) * (env.st.accel ?? 1) * dt);
  s.vx += (mx * max - s.vx) * k;
  s.vy += (my * max - s.vy) * k;
  s.x += s.vx * dt; s.y += s.vy * dt;
  collide(s, env);
  if (env.rocks) for (const o of env.rocks) {
    const dx = s.x - o.x, dy = s.y - o.y, d = Math.hypot(dx, dy), R = o.r * 0.85 + SHIP.radius;
    if (d >= R || d === 0) continue;
    const nx = dx / d, ny = dy / d; s.x = o.x + nx * R; s.y = o.y + ny * R;
    const vn = s.vx * nx + s.vy * ny; if (vn < 0) { s.vx -= vn * nx; s.vy -= vn * ny; }
  }
  // 機首は操作した方向へ、機体ごとの旋回速度で向く
  if (Number.isFinite(i.a)) { const d = angDiff(i.a, s.a), m = env.st.turn * dt; s.a += clamp(d, -m, m); }
  return dashed;
}
