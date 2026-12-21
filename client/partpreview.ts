/**
 * 図鑑の部品プレビュー: 小さな画面で、その部品を付けた機体が実際に動く様子を見せる。
 * ゲームと同じ演出（weaponfx.ts・gearfx.ts・shots.ts）を使うので、見た目はゲームの中とそろう。
 *  - 攻撃: 右の的へ撃ち続ける（ビーム・曲がるレーザー・ノコギリ・衝撃波・炎の海・重力の渦 など）
 *  - 防御: 右の敵機が撃ってきて、部品が受け止める・跳ね返す・撃ち落とす
 *  - カスタム: 子機・回る刃・吸収・会心・オーラなど
 *  - エンジン・ブースター: 機体が飛び、背景の星が流れる。噴射・ブースト・ダッシュの演出
 * 1つのゲーム（Phaser）を使い回し、図鑑を閉じたら止める
 */
import Phaser from 'phaser';
import { BARRIER_LOOK, GEAR, gearOf, ITEMS, bulletFx, type Equip, type PartStats, type Slot } from '../shared/defs';
import { COLORS } from '../shared/constants';
import { WeaponFx, wpnCol } from './weaponfx';
import { ENGINE_TINT, GearFx, drawBarrierArc, ensureSaw } from './gearfx';
import { shotLook, styleShot } from './shots';

const W = 400, H = 220, Z = 0.62;   // 画面の大きさと拡大率（ゲームより少し引いて見せる）
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Shot = { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; life: number; max: number; fx: number; seed: number; ac?: number; age: number;
  frag?: number; zone?: PartStats['zone']; aoe?: number; enemy?: boolean; back?: boolean; home?: number; disc?: boolean; missile?: boolean; pierce?: number };

class Preview extends Phaser.Scene {
  wfx!: WeaponFx; gfx!: GearFx;
  id = ''; color = 'blue';
  private ship!: Phaser.GameObjects.Image; private flame!: Phaser.GameObjects.Image;
  private bar!: Phaser.GameObjects.Graphics; private foe!: Phaser.GameObjects.Graphics; private foeA = 1; private foeHp = 1; private foeFlash = 0; private foeX = 170; private foeY = 0; private foeVx = 0;
  private stars: { x: number; y: number; z: number; img: Phaser.GameObjects.Image }[] = [];
  private shots: Shot[] = []; private zones: { x: number; y: number; t: number; z: 0 | 1; r: number; dps: number }[] = [];
  private t = 0; private cd = 0; private spin = 0; private phaseT = 0; private oshHits = 0; private boostT = 0; private dashT = 0; private nfire = 0;
  private items: Phaser.GameObjects.Image[] = []; private nums: Phaser.GameObjects.Text[] = [];
  ready = false;
  constructor() { super('preview'); }
  preload() {
    for (const c of COLORS) { this.load.image(`frame_${c}`, `assets/ships/frame_${c}_128.png`); this.load.image(`laser_${c}`, `assets/fx/laser_${c}.png`); }
    this.load.image('missile', 'assets/fx/missile.png'); this.load.image('flame', 'assets/fx/flame_normal.png'); this.load.image('flameB', 'assets/fx/flame_boost.png');
  }
  create() {
    { const r = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer; if (r.gl) { const gl = r.gl; r.blendModes[Phaser.BlendModes.ADD].func = [gl.ONE, gl.ONE, gl.ZERO, gl.ONE]; } }
    // 光の玉（ゲームの fx.ts と同じ作り）
    if (!this.textures.exists('glow')) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 31); for (let k = 0; k <= 12; k++) { const t = k / 12; q.addColorStop(t, `rgba(255,255,255,${(Math.exp(-4.5 * t * t) - Math.exp(-4.5)) / (1 - Math.exp(-4.5))})`); } g.fillStyle = q; g.fillRect(0, 0, 64, 64); this.textures.addCanvas('glow', c); }
    ensureSaw(this);
    const cam = this.cameras.main; cam.setZoom(Z); cam.centerOn(0, 0); cam.setBackgroundColor('#070b18');
    for (let i = 0; i < 70; i++) { const z = rnd(0.3, 1); this.stars.push({ x: rnd(-W, W), y: rnd(-H, H), z, img: this.add.image(0, 0, 'glow').setScale(0.03 + z * 0.05).setAlpha(0.3 + z * 0.6).setDepth(0) }); }
    this.wfx = new WeaponFx(this); this.wfx.silent = true; this.wfx.shake = false;
    this.gfx = new GearFx(this, this.wfx);
    this.flame = this.add.image(0, 0, 'flame').setDepth(3.9).setBlendMode(Phaser.BlendModes.ADD).setOrigin(1, 0.5).setScale(0.5);
    this.ship = this.add.image(0, 0, `frame_${this.color}`).setDepth(4).setScale(0.5);
    this.foe = this.add.graphics().setDepth(4);   // 的（敵機）: 毎フレーム描く
    this.bar = this.add.graphics().setDepth(4.5);   // バリア系の弧（機首の前）
    this.ready = true; scene = this; this.color = pending.color; this.setPart(pending.id);
    if (location.hostname === 'localhost') (window as any).__pv = this;   // 確認用
  }
  /** 見せる部品を変える（最初からやり直し） */
  setPart(id: string) {
    this.id = id; if (!this.ready) return;
    for (const s of this.shots) s.img.destroy(); this.shots = []; this.zones = [];
    for (const o of [...this.items, ...this.nums]) o.destroy(); this.items = []; this.nums = [];
    this.t = 0; this.cd = 0.3; this.spin = 0; this.phaseT = 0; this.oshHits = 0; this.boostT = 0; this.dashT = 0; this.nfire = 0;
    this.foeHp = 1; this.foeX = this.kind() === 'nova' || this.st().orbit || this.st().ram ? 95 : 170; this.foeY = 0; this.foeVx = 0;
    this.ship.setTexture(`frame_${this.color}`);
  }
  private it() { return ITEMS[this.id]; }
  private st(): PartStats { return this.it()?.stats ?? {}; }
  private kind() { return this.st().kind; }
  private equip(): Equip { const p = this.it()?.part; const slot: Slot = p === 'atk' ? 'atkC' : p === 'def' ? 'defC' : p === 'cus' ? 'cusL' : p === 'engine' ? 'engine' : p === 'booster' ? 'booster' : 'chip1' as Slot; return { [slot]: this.id } as Equip; }
  private num(x: number, y: number, v: number, crit = false) {
    if (this.nums.length > 14) this.nums.shift()?.destroy();
    const t = this.add.text(x + rnd(-10, 10), y - 30, String(Math.round(v)), { fontSize: crit ? '30px' : '22px', fontStyle: 'bold', color: crit ? '#ffe14a' : '#ffffff', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(9);
    this.nums.push(t); this.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 700, onComplete: () => { t.destroy(); this.nums = this.nums.filter(n => n !== t); } });
  }
  /** 的に当たった */
  private hitFoe(dmg: number, x: number, y: number) {
    const st = this.st(), crit = !!st.crit && Math.random() < 0.35;
    if (crit) this.wfx.crit(x, y);
    this.num(x, y, dmg * (crit ? 2 : 1), crit); this.foeFlash = 0.12; this.foeHp -= dmg * 0.004;
    if (st.leech) this.wfx.drain(x, y, -200, 0);
    if (this.foeHp <= 0) {   // 倒れた: 爆発して少しあとに戻ってくる
      this.foeHp = 1; this.wfx.pulse(this.foeX, this.foeY, 10, 70, 0.4, 0xffa040, 5); this.wfx.react(this.foeX, this.foeY, 60);
      if (st.adren) { this.gfx.adrenaline(-200, 0); this.boostT = 2.5; }
      this.foeA = 0; this.time.delayedCall(700, () => { this.foeA = 1; });
    }
  }
  private muzzle() { return { x: -200 + 26, y: 0 }; }
  private fireBullet(st: PartStats, fx: number) {
    const m = this.muzzle(), n = Math.max(1, st.pellets ?? 1);
    for (let k = 0; k < n; k++) {
      const a = (Math.random() - 0.5) * (st.spread ?? 0.04) * 2 + (n > 1 ? (k - (n - 1) / 2) * (st.spread ?? 0.1) / n : 0), sp = st.speed ?? 900;
      const look = shotLook(this, fx, undefined, `laser_${this.color}`), img = this.add.image(m.x, m.y, look.tex).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
      if (look.tint !== undefined) img.setTint(look.tint); if (!fx) img.setScale(0.9);
      const life = st.frag ? Math.min(st.frag, st.life ?? 0.9) : st.life ?? 0.9;
      this.shots.push({ img, x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, fx, seed: Math.random(), ac: st.acc, age: 0, frag: st.frag, zone: st.zone, aoe: st.aoe, pierce: st.pierce });
    }
    this.wfx.muzzle(fx, m.x, m.y, 0, wpnCol(fx), false, (st.dmg ?? 0) >= 20, false);
  }
  update(_t: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000), st = this.st(), it = this.it(), kind = st.kind, part = it?.part;
    this.t += dt; this.gfx.begin(dt);
    // 背景の星: エンジン・ブースターの時は速さに合わせて流れる
    const boosting = part === 'booster' && !st.dash && !st.warp && (this.t % 3) > 1.6, speed = part === 'engine' ? 200 + (st.addSpeed ?? 60) * 2.2 : part === 'booster' ? (boosting ? 260 * (st.boost ?? 1.6) : 260) * (this.boostT > 0 ? 1.3 : 1) : this.boostT > 0 ? 420 : 0;
    for (const s of this.stars) { s.x -= speed * s.z * dt; if (s.x < -W) { s.x += W * 2; s.y = rnd(-H, H); } s.img.setPosition(s.x, s.y).setScale(speed > 300 ? 0.03 + s.z * 0.05 : 0.03 + s.z * 0.05, 0.03 + s.z * 0.05).setScale(speed > 300 ? (0.03 + s.z * 0.05) * (1 + speed / 400) : 0.03 + s.z * 0.05, 0.03 + s.z * 0.05); }
    // 自分の機体（少し揺れる。ドリフトはよく曲がる）
    const sy = Math.sin(this.t * 1.3) * (part === 'engine' && st.turnMul ? 26 : 8), sa = part === 'engine' && st.turnMul ? Math.cos(this.t * 1.3) * 0.35 : 0;
    let sx = -200;
    if (this.dashT > 0) { this.dashT -= dt; sx += Math.sin((1 - this.dashT / 0.4) * Math.PI) * 60; }
    this.bar.clear(); { const it = ITEMS[this.id]; if (it?.stats?.kind === 'barrier') { drawBarrierArc(this.bar, 0, BARRIER_LOOK[this.id] ?? 6); this.bar.setPosition(sx, sy).setRotation(sa); } }
    this.ship.setPosition(sx, sy).setRotation(sa).setAlpha(this.phaseT > 0 ? 0.5 + 0.3 * Math.sin(this.t * 60) : 1);
    const moving = part === 'engine' || part === 'booster' || this.boostT > 0;
    const look = (it?.look ?? 0) & 7;
    this.flame.setVisible(moving).setTexture(boosting || this.boostT > 0 ? 'flameB' : 'flame').setPosition(sx - Math.cos(sa) * 22, sy - Math.sin(sa) * 22).setRotation(sa);
    if (part === 'engine' && look) this.flame.setTint(ENGINE_TINT[look] ?? 0xffffff); else this.flame.clearTint();
    // 付いている装備の見た目（噴射・刃・子機・泡・オーラ）
    const gear = gearOf(this.equip()), od = !!st.overdrive;
    const flags = (gear & GEAR.osh && this.oshHits % 4 !== 3 ? 64 : 0) | (this.boostT > 0 && st.adren ? 128 : 0) | (this.phaseT > 0 ? 256 : 0) | (od ? 512 : 0);
    this.gfx.draw({ id: 1, x: sx, y: sy, a: sa, gear, flags, moving, boost: boosting, alpha: 1, tex: this.ship.texture.key }, dt);
    this.boostT = Math.max(0, this.boostT - dt); this.phaseT = Math.max(0, this.phaseT - dt);
    // 的
    this.foeVx *= Math.pow(0.05, dt); this.foeX += this.foeVx * dt; const home = kind === 'nova' || st.orbit || st.ram ? 95 : 170; this.foeX += (home - this.foeX) * Math.min(1, dt * 1.2);
    this.foeY = Math.sin(this.t * 0.9) * 40; this.foeFlash = Math.max(0, this.foeFlash - dt);
    const showFoe = part === 'atk' || part === 'def' || (part === 'cus' && !!(st.options || st.orbit || st.leech || st.crit || st.adren || st.overdrive || st.autoDmg));
    this.foe.clear().setVisible(showFoe && this.foeA > 0);
    if (showFoe) {   // 六角形の機体・赤い目・HPの棒（当たると白く光って少し大きくなる）
      const fx = this.foeX, fy = this.foeY, r = this.foeFlash > 0 ? 29 : 26, hex = [0, 1, 2, 3, 4, 5].map(i => new Phaser.Math.Vector2(fx + Math.cos(i * Math.PI / 3 + this.t * 0.3) * r, fy + Math.sin(i * Math.PI / 3 + this.t * 0.3) * r));
      this.foe.fillStyle(this.foeFlash > 0 ? 0xa06060 : 0x3a2020).fillPoints(hex, true).lineStyle(3, 0xc85a4a).strokePoints(hex, true);
      this.foe.fillStyle(0xff4040).fillCircle(fx, fy, 7).fillStyle(0xffffff).fillCircle(fx - 2, fy - 2, 2.5);
      this.foe.fillStyle(0x000000, 0.6).fillRect(fx - 26, fy - 42, 52, 6).fillStyle(0x5be37d).fillRect(fx - 26, fy - 42, 52 * Math.max(0, this.foeHp), 6);
    }
    // ---- 部品ごとの動き ----
    this.cd -= dt;
    if (part === 'atk') this.atk(st, kind, dt);
    else if (part === 'def') this.def(st, kind);
    else if (part === 'cus') this.cus(st, dt);
    else if (part === 'booster') this.booster(st, sx, sy);
    this.stepShots(dt);
    // 残る場（炎の海は燃やし続け、重力の渦は最後に弾ける）
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t -= dt;
      if (Math.hypot(this.foeX - z.x, this.foeY - z.y) < z.r && Math.random() < dt * 4) this.hitFoe(z.dps * 0.25, this.foeX, this.foeY);
      if (z.z === 1 && Math.hypot(this.foeX - z.x, this.foeY - z.y) < z.r) this.foeVx += (z.x - this.foeX) * dt * 6;
      if (z.t <= 0) { if (z.z === 1) { this.wfx.zoneEnd(z.x, z.y, z.r, false); this.hitFoe(z.dps * 2, this.foeX, this.foeY); } this.zones.splice(i, 1); }
    }
    this.wfx.update(dt);
  }
  private atk(st: PartStats, kind: PartStats['kind'], dt: number) {
    const fx = bulletFx(this.id), m = this.muzzle();
    if (kind === 'beam') {   // 照射ビーム: 1.6秒照射して0.8秒休む
      if (this.t % 2.4 < 1.6) { const len = this.foeX - 26 - m.x; this.wfx.beam('pv', m.x, m.y, Math.atan2(this.foeY - m.y, this.foeX - m.x), Math.hypot(this.foeX - m.x, this.foeY - m.y) - 24, true, 0x6fe0ff, false); if (this.cd <= 0) { this.cd = st.cd ?? 0.1; this.hitFoe(st.dmg ?? 2.6, this.foeX - 20, this.foeY); } void len; }
      return;
    }
    if (st.spinUp) this.spin = this.t % 4 < 3 ? this.spin + dt : 0;   // ガトリング: 3秒押して1秒離す
    if (this.cd > 0 || (st.spinUp && this.spin === 0)) return;
    const spun = st.spinUp ? Math.min(1, this.spin / st.spinUp) : 0;
    this.cd = Math.max(0.05, st.spinUp ? (st.cd ?? 0.17) + ((st.cdMin ?? 0.05) - (st.cd ?? 0.17)) * spun : (st.cd ?? 0.3)) * (st.cd && st.cd > 2 ? 0.6 : 1);
    this.nfire++;
    if (kind === 'nova') { this.wfx.nova(-200, 0, st.radius ?? 270, false); this.hitFoe(st.dmg ?? 24, this.foeX, this.foeY); this.foeVx = 420; return; }
    if (kind === 'homing' || kind === 'missile') {
      const n = kind === 'homing' ? st.pellets ?? 4 : 1;
      for (let k = 0; k < n; k++) {
        const a = (n > 1 ? (k - (n - 1) / 2) * 0.5 : 0), img = kind === 'homing' ? this.add.image(m.x, m.y, 'glow').setScale(0.34).setTint(0x7fffff).setBlendMode(Phaser.BlendModes.ADD).setDepth(5) : this.add.image(m.x, m.y, 'missile').setScale(0.8).setDepth(5);
        this.shots.push({ img, x: m.x, y: m.y, vx: Math.cos(a) * (st.speed ?? 700), vy: Math.sin(a) * (st.speed ?? 700), life: 1.6, max: 1.6, fx: 0, seed: Math.random(), age: 0, home: kind === 'homing' ? st.turn ?? 7 : 3, missile: kind === 'missile' });
      }
      this.wfx.pulse(m.x, m.y, 3, 16, 0.2, 0x7fffff, 2); return;
    }
    if (kind === 'disc') { const img = this.add.image(m.x, m.y, 'sawdisc').setScale(0.72).setDepth(5); this.shots.push({ img, x: m.x, y: m.y, vx: st.speed ?? 760, vy: 0, life: 1.9, max: 1.9, fx: 0, seed: 0, age: 0, disc: true }); return; }
    if (kind === 'mine') { const img = this.add.image(this.foeX - 40, this.foeY, 'glow').setScale(0.4).setTint(0xff4040).setDepth(5); this.time.delayedCall(700, () => { this.wfx.react(img.x, img.y, 70); this.hitFoe(st.dmg ?? 40, this.foeX, this.foeY); img.destroy(); }); return; }
    if (kind === 'emp') { this.wfx.pulse(-200, 0, 10, st.radius ?? 260, 0.5, 0x7fc8ff, 6); this.wfx.arc(this.foeX - 20, this.foeY - 10, this.foeX + 20, this.foeY + 10, 0x9fe4ff, 2, 0.3, 6, 8); this.hitFoe(st.dmg ?? 5, this.foeX, this.foeY); return; }
    if (kind === 'bullet' || !kind) {
      if (st.charge) { this.wfx.pulse(m.x, m.y, 30, 3, st.charge, 0x9fe4ff, 2); this.time.delayedCall(st.charge * 1000, () => this.fireBullet(st, fx)); return; }   // レールガン: ためてから撃つ
      this.fireBullet(st, fx);
    }
  }
  private stepShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.age += dt; s.life -= dt;
      if (s.ac) { const k = (1 + s.ac * s.age) / (1 + s.ac * (s.age - dt)); s.vx *= k; s.vy *= k; }
      if (s.home && !s.enemy) {   // 曲がって的を追う
        const want = Math.atan2(this.foeY - s.y, this.foeX - s.x), h = Math.atan2(s.vy, s.vx), d = Phaser.Math.Angle.Wrap(want - h), tr = s.home * dt, nh = h + Math.max(-tr, Math.min(tr, d)), sp = Math.hypot(s.vx, s.vy);
        s.vx = Math.cos(nh) * sp; s.vy = Math.sin(nh) * sp;
      }
      if (s.disc) {   // ノコギリ: 減速して戻ってくる
        if (!s.back && s.age > 0.5) s.back = true;
        if (s.back) { const want = Math.atan2(this.ship.y - s.y, this.ship.x - s.x), sp = Math.min(1100, Math.hypot(s.vx, s.vy) + 1600 * dt); s.vx = Math.cos(want) * sp; s.vy = Math.sin(want) * sp; if (Math.hypot(this.ship.x - s.x, this.ship.y - s.y) < 30) s.life = 0; }
        else { s.vx *= Math.max(0, 1 - 1.4 * dt); s.vy *= Math.max(0, 1 - 1.4 * dt); }
        s.img.setRotation(s.img.rotation + dt * 22);
      }
      const px = s.x, py = s.y; s.x += s.vx * dt; s.y += s.vy * dt;
      s.img.setPosition(s.x, s.y);
      if (s.home) { const an = Math.atan2(s.y - py, s.x - px); if (s.missile) { s.img.setRotation(an); this.wfx.spark(s.x - Math.cos(an) * 14, s.y - Math.sin(an) * 14, 0, 0, 0.5, 4, 0x6a6460, 1, 1); } else this.wfx.spark(s.x, s.y, 0, 0, 0.35, 1, 0x7fffff, 2, 0, Math.hypot(s.x - px, s.y - py) + 3, an); }
      else if (!s.disc) { const off = styleShot(s.img, s.fx, 1 - s.life / s.max, s.seed, Math.atan2(s.vy, s.vx)); s.img.setPosition(s.x + off[0], s.y + off[1]); if (s.fx !== 1 && s.fx !== 2 && s.fx !== 10 && s.fx !== 11 && s.fx !== 12 && s.fx !== 13) s.img.setRotation(Math.atan2(s.vy, s.vx)); this.wfx.trail(s.fx, s.x, s.y, s.vx, s.vy, wpnCol(s.fx), dt); }
      // 当たり
      const tx = s.enemy ? this.ship.x : this.foeX, ty = s.enemy ? this.ship.y : this.foeY, hit = Math.hypot(s.x - tx, s.y - ty) < (s.enemy ? 22 : 28);
      if (hit && s.enemy) { this.enemyHit(s); s.img.destroy(); this.shots.splice(i, 1); continue; }
      if (hit && !s.enemy && this.foe.visible && this.foeA > 0) {
        if (s.disc) { if (s.age % 0.3 < dt * 1.5) this.hitFoe(ITEMS[this.id]?.stats?.dmg ?? 13, s.x, s.y); }
        else {
          this.hitFoe(s.fx === 11 ? ITEMS[this.id]?.stats?.fragDmg ?? 9 : s.fx === 14 ? 4 : ITEMS[this.id]?.stats?.dmg ?? 8, s.x, s.y);
          if (s.home && s.missile) this.wfx.react(s.x, s.y, 50);
          if ((s.pierce ?? 0) > 0) s.pierce = (s.pierce ?? 0) - 1; else { this.endShot(s, true); s.img.destroy(); this.shots.splice(i, 1); continue; }
        }
      }
      if (s.life <= 0) { this.endShot(s, false); s.img.destroy(); this.shots.splice(i, 1); }
    }
  }
  /** 弾が消えた: 当たった火花・破裂・炎の海・重力の渦 */
  private endShot(s: Shot, hit: boolean) {
    if (s.home || s.disc) { if (s.home && !s.missile) this.wfx.pulse(s.x, s.y, 2, 14, 0.15, 0x7fffff, 2); return; }
    const st = this.st();
    if (s.frag && !hit) {   // クラスター: 8つの小爆弾
      for (let k = 0; k < (st.fragN ?? 8); k++) {
        const a = (k / (st.fragN ?? 8)) * Math.PI * 2 + rnd(-0.25, 0.25), v = 380 * rnd(0.65, 1.15), look = shotLook(this, 11, undefined, ''), img = this.add.image(s.x, s.y, look.tex).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
        this.shots.push({ img, x: s.x, y: s.y, vx: Math.cos(a) * v + s.vx * 0.25, vy: Math.sin(a) * v + s.vy * 0.25, life: rnd(0.3, 0.42), max: 0.42, fx: 11, seed: Math.random(), age: 0, aoe: st.aoe });
      }
    }
    this.wfx.impact(s.fx, s.x, s.y, Math.atan2(s.vy, s.vx), wpnCol(s.fx), hit, false);
    if (s.aoe && (s.fx === 11 || s.fx === 6 || !s.frag)) { this.wfx.pulse(s.x, s.y, 6, s.aoe, 0.3, 0xffb060, 4); this.wfx.spark(s.x, s.y, 0, 0, 0.25, s.aoe * 0.5, 0xffa040, 0); if (Math.hypot(s.x - this.foeX, s.y - this.foeY) < s.aoe + 26 && !hit) this.hitFoe((st.dmg ?? 8) * 0.8, this.foeX, this.foeY); }
    if (s.zone) { const z = s.zone === 'grav' ? 1 : 0; this.zones.push({ x: s.x, y: s.y, t: st.zoneT ?? 3, z, r: st.zoneR ?? 110, dps: st.zoneDps ?? 12 }); this.wfx.zone(s.x, s.y, st.zoneR ?? 110, st.zoneT ?? 3, z); }
  }
  /** 防御: 右の敵機が撃ってくる */
  private def(st: PartStats, kind: PartStats['kind']) {
    if (this.cd > 0) return;
    this.cd = kind === 'pd' || kind === 'flare' ? 1.2 : st.ram ? 1.6 : 0.55;
    if (st.ram) { this.foeVx = -900; this.time.delayedCall(220, () => { this.wfx.ram(this.ship.x + 26, this.ship.y, 0); this.hitFoe(st.ram ?? 18, this.foeX, this.foeY); this.foeVx = 700; }); return; }
    const missile = kind === 'pd' || kind === 'flare', a = Math.atan2(this.ship.y - this.foeY, this.ship.x - this.foeX), sp = missile ? 520 : 760;
    const img = missile ? this.add.image(this.foeX, this.foeY, 'missile').setScale(0.8).setDepth(5).setRotation(a) : this.add.image(this.foeX, this.foeY, 'glow').setScale(0.3).setTint(0xff5050).setBlendMode(Phaser.BlendModes.ADD).setDepth(5);
    const s: Shot = { img, x: this.foeX - 26, y: this.foeY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 2, max: 2, fx: 0, seed: 0, age: 0, enemy: true, missile };
    this.shots.push(s);
    if (kind === 'gdrone') this.time.delayedCall(280, () => { if (!this.shots.includes(s)) return; this.wfx.intercept(this.ship.x + 30, this.ship.y - 30, s.x, s.y); s.img.destroy(); this.shots = this.shots.filter(q => q !== s); });   // 迎撃ドローンが撃ち落とす
    if (kind === 'pd') this.time.delayedCall(450, () => { if (!this.shots.includes(s)) return; this.wfx.arc(this.ship.x + 20, this.ship.y, s.x, s.y, 0xff7070, 1.5, 0.1, 2, 0); this.wfx.react(s.x, s.y, 40); s.img.destroy(); this.shots = this.shots.filter(q => q !== s); });
    if (kind === 'flare') this.time.delayedCall(350, () => { for (let k = 0; k < 6; k++) this.wfx.spark(this.ship.x - 20, this.ship.y, rnd(-200, -40), rnd(-160, 160), 0.8, 3, 0xffd070, 0, 1.5); if (!this.shots.includes(s)) return; s.vy += 500; s.vx *= -0.3; });
  }
  /** 防御: 自分に弾が届いた */
  private enemyHit(s: Shot) {
    const st = this.st(), kind = st.kind, x = this.ship.x + 18, y = this.ship.y;
    if (kind === 'barrier') {
      if (st.deflect && Math.random() < 0.5) { this.wfx.deflect(x, y, Math.PI); const look = shotLook(this, 15, undefined, ''), img = this.add.image(x, y, look.tex).setDepth(5).setBlendMode(Phaser.BlendModes.ADD); this.shots.push({ img, x, y, vx: 800, vy: (this.foeY - y) * 2, life: 0.6, max: 0.6, fx: 15, seed: 0, age: 0 }); return; }
      this.wfx.pulse(x + 6, y, 18, 30, 0.2, 0x7fd4ff, 3); this.wfx.spark(x + 10, y, 0, 0, 0.2, 14, 0x7fd4ff, 0); this.num(x, y, 10 * (1 - (st.guard ?? 0.5)));
    } else if (kind === 'phase') {
      if (this.phaseT <= 0 && this.nfire++ % 3 === 0) { this.phaseT = 0.5; this.gfx.phase(this.ship.x, this.ship.y, this.ship.texture.key, 0); }
      else { this.wfx.impact(0, x, y, Math.PI, 0xff5050, true); this.num(x, y, 10); }
    } else if (kind === 'osh') { this.oshHits++; this.gfx.shieldHit(1, this.ship.x, this.ship.y, this.oshHits % 4 === 3); }
    else if (st.reactCd) { if (this.nfire++ % 3 === 0) { this.wfx.react(x, y, st.radius ?? 130); this.hitFoe(st.dmg ?? 22, this.foeX, this.foeY); this.num(x, y, 4); } else { this.wfx.impact(9, x, y, Math.PI, 0xffd27a, true); this.num(x, y, 8); } }
    else { this.wfx.impact(9, x, y, Math.PI, 0xffd27a, true); this.num(x, y, 10 * (1 - (st.guard ?? 0))); }
  }
  private cus(st: PartStats, dt: number) {
    const m = this.muzzle();
    if (st.options || st.leech || st.crit || st.adren || st.overdrive) {   // ふつうのレーザーを撃って見せる
      if (this.cd <= 0) {
        this.cd = st.overdrive ? 0.16 : 0.3; this.fireBullet({ speed: 1100, life: 0.7, spread: 0.02, dmg: 8 }, 0);
        if (st.options) for (const k of [-1, 1]) { const look = shotLook(this, 14, undefined, ''), oy = this.ship.y + k * 36, img = this.add.image(m.x - 40, oy, look.tex).setDepth(5).setBlendMode(Phaser.BlendModes.ADD); this.shots.push({ img, x: m.x - 40, y: oy, vx: 1000, vy: (this.foeY - oy) * 1.2, life: 0.7, max: 0.7, fx: 14, seed: 0, age: 0 }); }
      }
    }
    if (st.orbit) { const R = st.radius ?? 66; for (let k = 0; k < 3; k++) { const a = this.t * 4.2 + (k * Math.PI * 2) / 3, bx = this.ship.x + Math.cos(a) * R, by = this.ship.y + Math.sin(a) * R; if (Math.hypot(bx - this.foeX, by - this.foeY) < 40 && this.cd <= 0) { this.cd = 0.45; this.hitFoe(st.orbit, bx, by); this.wfx.impact(0, bx, by, a, 0x9fe4ff, true); } } this.foeX = Math.min(this.foeX, this.ship.x + R + 18); }
    if (st.autoDmg && this.cd <= 0) { this.cd = st.autoCd ?? 0.5; const look = shotLook(this, 0, undefined, `laser_${this.color}`), img = this.add.image(this.ship.x, this.ship.y - 14, look.tex).setDepth(5).setScale(0.6); const a = Math.atan2(this.foeY - this.ship.y + 14, this.foeX - this.ship.x); this.shots.push({ img, x: this.ship.x, y: this.ship.y - 14, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, life: 0.6, max: 0.6, fx: 0, seed: 0, age: 0 }); }
    if (st.regen && Math.random() < dt * 4) this.wfx.spark(this.ship.x + rnd(-20, 20), this.ship.y + rnd(-10, 10), 0, -40, 0.8, 3, 0x5be37d, 4, 0.5);
    if (st.magnet) {   // 落とし物を吸い寄せる
      if (Math.random() < dt * 2 && this.items.length < 8) this.items.push(this.add.image(rnd(0, 200), rnd(-110, 110), 'glow').setScale(0.25).setTint(0xffd36a).setDepth(5));
      for (let i = this.items.length - 1; i >= 0; i--) { const o = this.items[i], dx = this.ship.x - o.x, dy = this.ship.y - o.y, d = Math.hypot(dx, dy); o.x += dx / d * 260 * dt; o.y += dy / d * 260 * dt; if (d < 20) { this.wfx.pulse(this.ship.x, this.ship.y, 4, 20, 0.2, 0xffd36a, 2); o.destroy(); this.items.splice(i, 1); } }
    }
  }
  private booster(st: PartStats, sx: number, sy: number) {
    if (st.dash || st.kick) { if (this.cd <= 0) { this.cd = 1.6; this.dashT = 0.4; this.gfx.dash(sx, sy, 0, this.it()?.look ?? 0, this.ship.texture.key, false); if (st.phase) this.phaseT = st.phase; } return; }
    if (st.warp) {   // ワープ: ためて、離れた所へ跳ぶ
      if (this.cd <= 0) { this.cd = 2.6; this.wfx.pulse(sx, sy, 50, 6, 1.4, 0xb070ff, 3); this.time.delayedCall(1400, () => { this.wfx.pulse(sx, sy, 6, 60, 0.4, 0xb070ff, 4); this.wfx.pulse(sx + 200, sy, 60, 6, 0.4, 0xffffff, 3); this.dashT = 0.4; }); }
    }
  }
}

let game: Phaser.Game | null = null, scene: Preview | null = null;
/** 見せる部品（場面ができる前に決まった時のため、ここに置いておく） */
const pending = { id: '', color: 'blue' };
/** 図鑑の中にプレビューを出す（前のプレビューは移動して使い回す） */
export function mountPreview(parent: HTMLElement, id: string, color: string) {
  pending.id = id; pending.color = color;
  if (!game) game = new Phaser.Game({ type: Phaser.AUTO, parent, width: W, height: H, backgroundColor: '#070b18', scene: [Preview], render: { antialias: true }, input: { keyboard: false, mouse: false, touch: false }, audio: { noAudio: true }, banner: false, fps: { target: 60 } });
  else if (game.canvas.parentElement !== parent) parent.append(game.canvas);
  if (scene) { scene.color = color; scene.setPart(id); }   // 場面ができていなければ、できた時に pending を読む
}
/** 図鑑を閉じた・部品のタブを離れた: 止める（電池を使わない） */
export function sleepPreview() { if (!game) return; game.destroy(true); game = null; scene = null; }   // 閉じたら作り直す（描画用の記憶を手放す。スマホで本編の画質が落ちないように）
