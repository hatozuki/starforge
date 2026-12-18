// 敵NPCの種類。ダンジョンの種類ごとに顔ぶれ・攻撃方法・編成が違う。数値と見た目はこのファイルだけで調整できる。
import type { DungeonKind } from './world';

/** 攻撃のしかた（シューティングゲームの定番の弾幕を参考に）
 *  aim=狙い撃ち lead=未来位置を狙う spread=扇状 burst=連射 ring=全方向 spiral=回転しながら全方向
 *  missile=追尾ミサイル mine=地雷を置く ram=体当たり（近づくとダメージ） beam=細かい弾をまっすぐ連射
 *  curve=曲がりながら挟みこむ弾 accel=ゆっくり出て加速する弾 flower=左右に曲がる弾の花 snipe=予告線のあと高速の1発
 *  sweep=なぎ払う弾の帯 nova=速さの違う輪を重ねる scatter=ばらまき wall=すき間のある弾の壁 bomb=時間で破裂する弾
 *  summon=手下を呼ぶ dash=予告のあと突進 */
export type AttackKind = 'aim' | 'lead' | 'spread' | 'burst' | 'ring' | 'spiral' | 'missile' | 'mine' | 'ram' | 'beam'
  | 'curve' | 'accel' | 'flower' | 'snipe' | 'sweep' | 'nova' | 'scatter' | 'wall' | 'bomb' | 'summon' | 'dash';
/**
 * fx = 弾の見た目（画面の shots.ts。0=ふつうの赤い弾 21=針 22=大玉 23=酸 24=火の玉 25=星 26=レーザー片 27=曲がる弾 28=破裂弾）
 * w = 曲がる速さ（rad/秒） ac = 加速（1秒ごとに速さが何倍ずつ増えるか） spawn/max = 呼ぶ手下と同時の上限
 */
export type Attack = { kind: AttackKind; cd: number; dmg: number; n?: number; arc?: number; speed?: number; fx?: number; w?: number; ac?: number; spawn?: string; max?: number };
/** 動き方: orbit=周りを回る kite=距離を取る charge=突っ込む turret=動かない swarm=群れで寄る blink=瞬間移動
 *  strafe=すれ違いざまに撃って通り過ぎる flank=相手の背中・横へ回りこむ */
export type Move = 'orbit' | 'kite' | 'charge' | 'turret' | 'swarm' | 'blink' | 'strafe' | 'flank';
/** 特技: heal=味方を直す shield=近くの味方の被ダメージ半減 */
export type Support = 'heal' | 'shield';
/** 見た目（画面で毎回同じ絵を描く）。shape=胴の形 c=色 a=差し色 anim=動き（spin=回る pulse=脈打つ wobble=ゆれる） */
export interface Look {
  shape: 'orb' | 'dart' | 'hex' | 'diamond' | 'star' | 'blob' | 'cross' | 'ring' | 'claw' | 'saucer' | 'worm' | 'shard'
    | 'manta' | 'pod' | 'tri' | 'gear' | 'jet' | 'carrier' | 'crate' | 'crystal' | 'skull' | 'squid' | 'beetle' | 'spider';
  c: number; a: number; spikes?: number; eye?: boolean; anim?: 'spin' | 'pulse' | 'wobble';
}
export interface EnemyType {
  id: string; name: string; r: number; hp: number; speed: number; range: number; keep: number; move: Move;
  attacks: Attack[]; support?: Support; boss?: boolean; look: Look; loot: 'ore' | 'scrap' | 'tech' | 'ammo' | 'bio';
  /** ボス: 体力が半分を切ると加わる技（本気モード）と速さの倍率 */ phase2?: Attack[]; rage?: number;
  /** 図鑑のひとこと */ note?: string;
}

const T = (t: EnemyType) => t;
export const ENEMY_TYPES: EnemyType[] = [
  // ======== ここから元からいる敵（並び＝番号は変えない）。攻撃と見た目を強化 ========
  // ---------- 惑星（原生生物） ----------
  T({ id: 'skitter', name: 'スキッター', r: 16, hp: 18, speed: 300, range: 700, keep: 0, move: 'swarm', attacks: [{ kind: 'ram', cd: 0.8, dmg: 4 }], look: { shape: 'claw', c: 0x6a8a3a, a: 0xd8ff7a, spikes: 6, anim: 'wobble' }, loot: 'bio', note: '群れで飛びかかってくる小さな虫' }),
  T({ id: 'spitter', name: 'スピッター', r: 22, hp: 32, speed: 150, range: 850, keep: 520, move: 'kite', attacks: [{ kind: 'spread', cd: 1.6, dmg: 4, n: 3, arc: 0.22, speed: 420, fx: 23 }, { kind: 'curve', cd: 4.2, dmg: 3, n: 2, arc: 0.7, speed: 360, w: 1.3, fx: 23 }], look: { shape: 'blob', c: 0x7a5a2a, a: 0xffc04a, eye: true, anim: 'pulse' }, loot: 'bio', note: '酸を吐く。曲がる酸で挟みこんでくる' }),
  T({ id: 'carapace', name: '甲殻獣', r: 30, hp: 110, speed: 110, range: 700, keep: 0, move: 'charge', attacks: [{ kind: 'ram', cd: 1.2, dmg: 10 }, { kind: 'ring', cd: 4, dmg: 3, n: 10, speed: 300, fx: 23 }, { kind: 'dash', cd: 5.5, dmg: 12 }], look: { shape: 'beetle', c: 0x4a5a3a, a: 0xb0e060, spikes: 8 }, loot: 'ore', note: '固い殻。予告のあと一気に突進してくる' }),
  T({ id: 'spore', name: '胞子嚢', r: 24, hp: 40, speed: 0, range: 600, keep: 0, move: 'turret', attacks: [{ kind: 'flower', cd: 1.1, dmg: 3, n: 8, speed: 220, w: 0.9, fx: 25 }], look: { shape: 'star', c: 0x6a3a6a, a: 0xff8ae0, spikes: 9, eye: true, anim: 'pulse' }, loot: 'bio', note: '動かないが、花のように広がる胞子をまく' }),
  T({ id: 'maw', name: '大顎ワーム', r: 56, hp: 650, speed: 140, range: 1200, keep: 300, move: 'charge', boss: true, rage: 1.3,
    attacks: [{ kind: 'ram', cd: 1, dmg: 16 }, { kind: 'spread', cd: 1.4, dmg: 6, n: 7, arc: 0.12, speed: 460, fx: 23 }, { kind: 'ring', cd: 3.2, dmg: 5, n: 20, speed: 340, fx: 23 }],
    phase2: [{ kind: 'summon', cd: 7, dmg: 0, spawn: 'skitter', n: 3, max: 6 }, { kind: 'curve', cd: 2.4, dmg: 5, n: 6, arc: 0.5, speed: 380, w: 1.1, fx: 23 }, { kind: 'dash', cd: 4.5, dmg: 20 }],
    look: { shape: 'worm', c: 0x7a3a2a, a: 0xffd07a, spikes: 12, eye: true, anim: 'wobble' }, loot: 'bio', note: '本気になると幼虫を呼び、酸で挟みこみながら突進する' }),
  // ---------- 宇宙ステーション（警備システム） ----------
  T({ id: 'sentry', name: '警備ドローン', r: 20, hp: 34, speed: 230, range: 780, keep: 320, move: 'orbit', attacks: [{ kind: 'lead', cd: 1.0, dmg: 4, speed: 520, fx: 21 }], look: { shape: 'orb', c: 0x3a4a6a, a: 0x7fd4ff, eye: true }, loot: 'scrap', note: '動きを読んで撃ってくる' }),
  T({ id: 'turret', name: '防衛砲台', r: 26, hp: 80, speed: 0, range: 950, keep: 0, move: 'turret', attacks: [{ kind: 'burst', cd: 2.2, dmg: 5, n: 4, speed: 640 }, { kind: 'snipe', cd: 6, dmg: 10, speed: 1300, fx: 21 }], look: { shape: 'cross', c: 0x4a4f5a, a: 0xffb547 }, loot: 'scrap', note: '赤い予告線が出たら、すぐ横へよけよう' }),
  T({ id: 'mender', name: '修理ドローン', r: 18, hp: 30, speed: 200, range: 700, keep: 600, move: 'kite', attacks: [{ kind: 'aim', cd: 2.4, dmg: 3, speed: 480 }], support: 'heal', look: { shape: 'ring', c: 0x2a5a4a, a: 0x5be37d, anim: 'spin' }, loot: 'tech', note: '近くの敵を直す。先に倒そう' }),
  T({ id: 'warden', name: 'ウォーデン', r: 30, hp: 140, speed: 120, range: 700, keep: 260, move: 'orbit', attacks: [{ kind: 'spread', cd: 1.5, dmg: 4, n: 5, arc: 0.14, speed: 440 }, { kind: 'wall', cd: 5, dmg: 4, n: 9, speed: 300, fx: 22 }], look: { shape: 'hex', c: 0x2a3a5a, a: 0x9fb8ff }, loot: 'scrap', note: 'すき間のある弾の壁を押し出してくる' }),
  T({ id: 'overseer', name: '管理AIコア', r: 58, hp: 620, speed: 70, range: 1300, keep: 500, move: 'orbit', boss: true, rage: 1.25,
    attacks: [{ kind: 'beam', cd: 2.8, dmg: 4, n: 10, speed: 760, fx: 26 }, { kind: 'spiral', cd: 0.22, dmg: 4, n: 3, speed: 330 }, { kind: 'lead', cd: 0.9, dmg: 7, speed: 620, fx: 21 }],
    phase2: [{ kind: 'sweep', cd: 4, dmg: 4, n: 16, arc: 1.6, speed: 700, fx: 26 }, { kind: 'flower', cd: 2.6, dmg: 4, n: 12, speed: 240, w: 0.8, fx: 25 }, { kind: 'summon', cd: 9, dmg: 0, spawn: 'sentry', n: 2, max: 4 }],
    look: { shape: 'ring', c: 0x1a2a4a, a: 0x7fd4ff, spikes: 6, eye: true, anim: 'spin' }, loot: 'tech', note: '本気になるとレーザーでなぎ払い、警備ドローンを呼ぶ' }),
  // ---------- 軍事施設（艦隊） ----------
  T({ id: 'striker', name: '突撃機', r: 18, hp: 30, speed: 290, range: 800, keep: 240, move: 'strafe', attacks: [{ kind: 'burst', cd: 1.5, dmg: 4, n: 3, speed: 600 }], look: { shape: 'jet', c: 0x5a2a2a, a: 0xff6b5b }, loot: 'ammo', note: 'すれ違いざまに連射して通り過ぎる' }),
  T({ id: 'gunboat', name: 'ミサイル艇', r: 26, hp: 70, speed: 140, range: 1100, keep: 700, move: 'kite', attacks: [{ kind: 'missile', cd: 3.4, dmg: 10, speed: 340 }, { kind: 'scatter', cd: 4, dmg: 3, n: 8, arc: 0.6, speed: 420 }], look: { shape: 'diamond', c: 0x4a3a2a, a: 0xffb547 }, loot: 'ammo', note: '離れた所からミサイル。近づくとばらまき弾' }),
  T({ id: 'layer', name: '機雷敷設艇', r: 22, hp: 50, speed: 200, range: 900, keep: 400, move: 'orbit', attacks: [{ kind: 'mine', cd: 2.4, dmg: 18 }, { kind: 'aim', cd: 1.8, dmg: 3, speed: 500 }], look: { shape: 'saucer', c: 0x3a3a3a, a: 0xff5d5d, anim: 'spin' }, loot: 'ammo', note: '通った後に地雷を置いていく' }),
  T({ id: 'bulwark', name: '重装機', r: 32, hp: 170, speed: 110, range: 700, keep: 260, move: 'charge', attacks: [{ kind: 'spread', cd: 1.6, dmg: 4, n: 5, arc: 0.14, speed: 430 }, { kind: 'nova', cd: 5, dmg: 3, n: 10, speed: 260, fx: 22 }], look: { shape: 'hex', c: 0x4a2a2a, a: 0xd05a4a, spikes: 6 }, loot: 'scrap', note: '重なった輪の弾を放つ' }),
  T({ id: 'dread', name: '戦艦ドレッド', r: 60, hp: 720, speed: 80, range: 1400, keep: 600, move: 'kite', boss: true, rage: 1.3,
    attacks: [{ kind: 'missile', cd: 2.2, dmg: 14, n: 2, speed: 380 }, { kind: 'spread', cd: 1.2, dmg: 6, n: 5, arc: 0.1, speed: 520 }, { kind: 'mine', cd: 4, dmg: 22 }, { kind: 'ring', cd: 3.5, dmg: 5, n: 18, speed: 360 }],
    phase2: [{ kind: 'wall', cd: 3.6, dmg: 6, n: 13, speed: 320, fx: 22 }, { kind: 'summon', cd: 8, dmg: 0, spawn: 'striker', n: 2, max: 5 }, { kind: 'bomb', cd: 3, dmg: 6, n: 12, speed: 260, fx: 28 }],
    look: { shape: 'carrier', c: 0x3a2020, a: 0xff6b5b, spikes: 4 }, loot: 'ammo', note: '本気になると艦載機を出し、弾の壁と破裂弾で追いつめる' }),
  // ---------- 採掘施設（暴走した機械） ----------
  T({ id: 'drill', name: '掘削ドリル', r: 22, hp: 60, speed: 260, range: 650, keep: 0, move: 'charge', attacks: [{ kind: 'ram', cd: 0.7, dmg: 8 }, { kind: 'dash', cd: 4.5, dmg: 10 }], look: { shape: 'shard', c: 0x6a5a2a, a: 0xffd36a, spikes: 5, anim: 'spin' }, loot: 'ore', note: '回転しながら突っ込んでくる' }),
  T({ id: 'hauler', name: '鉱石運搬機', r: 34, hp: 200, speed: 80, range: 600, keep: 300, move: 'orbit', attacks: [{ kind: 'ring', cd: 3, dmg: 3, n: 8, speed: 280 }, { kind: 'accel', cd: 4.5, dmg: 4, n: 10, speed: 360, ac: 1.6, fx: 22 }], look: { shape: 'crate', c: 0x5a4a3a, a: 0xc99a4a }, loot: 'ore', note: 'ゆっくり出てから加速する鉱石をばらまく' }),
  T({ id: 'cutter', name: 'レーザー削岩機', r: 24, hp: 55, speed: 140, range: 900, keep: 560, move: 'kite', attacks: [{ kind: 'sweep', cd: 3.2, dmg: 3, n: 10, arc: 1.0, speed: 820, fx: 26 }], look: { shape: 'cross', c: 0x5a4a2a, a: 0xff9a3c, anim: 'spin' }, loot: 'ore', note: 'レーザーで扇形になぎ払う' }),
  T({ id: 'excavator', name: '大型掘削機', r: 62, hp: 760, speed: 90, range: 1200, keep: 280, move: 'charge', boss: true, rage: 1.35,
    attacks: [{ kind: 'ram', cd: 0.9, dmg: 18 }, { kind: 'beam', cd: 2.4, dmg: 5, n: 12, speed: 800, fx: 26 }, { kind: 'ring', cd: 2.6, dmg: 4, n: 16, speed: 320 }],
    phase2: [{ kind: 'dash', cd: 3.6, dmg: 22 }, { kind: 'scatter', cd: 2.2, dmg: 4, n: 14, arc: 1.2, speed: 460, fx: 24 }, { kind: 'bomb', cd: 4, dmg: 6, n: 10, speed: 280, fx: 28 }],
    look: { shape: 'gear', c: 0x5a4a20, a: 0xffd36a, spikes: 8, eye: true, anim: 'spin' }, loot: 'ore', note: '本気になると突進を繰り返し、岩を撒きちらす' }),
  // ---------- 研究施設（実験体） ----------
  T({ id: 'phase', name: '位相実験体', r: 20, hp: 38, speed: 200, range: 800, keep: 380, move: 'blink', attacks: [{ kind: 'curve', cd: 1.8, dmg: 3, n: 4, arc: 0.5, speed: 420, w: 1.2, fx: 27 }], look: { shape: 'diamond', c: 0x3a2a5a, a: 0xc77dff, eye: true, anim: 'pulse' }, loot: 'tech', note: '瞬間移動して、曲がる弾で挟みこむ' }),
  T({ id: 'lancer', name: '粒子砲台', r: 22, hp: 45, speed: 100, range: 1300, keep: 950, move: 'kite', attacks: [{ kind: 'snipe', cd: 3.2, dmg: 10, speed: 1400, fx: 21 }], look: { shape: 'tri', c: 0x2a2340, a: 0xe8d0ff }, loot: 'tech', note: '遠くから狙撃。予告線から外れよう' }),
  T({ id: 'aegis', name: 'シールド発生機', r: 26, hp: 90, speed: 90, range: 600, keep: 500, move: 'kite', attacks: [{ kind: 'ring', cd: 3.5, dmg: 2, n: 6, speed: 260 }], support: 'shield', look: { shape: 'ring', c: 0x2a3a5a, a: 0x7fd4ff, spikes: 4, anim: 'spin' }, loot: 'tech', note: '近くの敵の被ダメージを半分にする' }),
  T({ id: 'prototype', name: '試作兵器 X-9', r: 54, hp: 600, speed: 130, range: 1300, keep: 450, move: 'blink', boss: true, rage: 1.3,
    attacks: [{ kind: 'spiral', cd: 0.18, dmg: 4, n: 4, speed: 360, fx: 25 }, { kind: 'lead', cd: 1.1, dmg: 10, speed: 900, fx: 21 }, { kind: 'missile', cd: 3.5, dmg: 12, n: 3, speed: 380 }],
    phase2: [{ kind: 'flower', cd: 1.8, dmg: 4, n: 14, speed: 230, w: 1.0, fx: 25 }, { kind: 'snipe', cd: 2.8, dmg: 14, speed: 1500, fx: 21 }, { kind: 'nova', cd: 4.4, dmg: 4, n: 16, speed: 260, fx: 22 }],
    look: { shape: 'crystal', c: 0x2a1a4a, a: 0xc77dff, spikes: 7, eye: true, anim: 'pulse' }, loot: 'tech', note: '本気になると花の弾幕と狙撃を重ねてくる' }),
  // ---------- 廃棄施設（亡霊と寄生体） ----------
  T({ id: 'rustbot', name: '錆びたドローン', r: 18, hp: 26, speed: 210, range: 700, keep: 280, move: 'orbit', attacks: [{ kind: 'aim', cd: 1.2, dmg: 4, speed: 460 }], look: { shape: 'orb', c: 0x5a4a3a, a: 0xb08a5a }, loot: 'scrap', note: '古いけれどしつこい' }),
  T({ id: 'leech', name: '寄生体', r: 14, hp: 14, speed: 330, range: 650, keep: 0, move: 'swarm', attacks: [{ kind: 'ram', cd: 0.6, dmg: 3 }], look: { shape: 'claw', c: 0x3a4a3a, a: 0x9fe8b4, spikes: 4, anim: 'wobble' }, loot: 'bio', note: '群れで吸いついてくる' }),
  T({ id: 'wraith', name: '亡霊艦', r: 26, hp: 60, speed: 160, range: 1150, keep: 800, move: 'blink', attacks: [{ kind: 'snipe', cd: 3, dmg: 9, speed: 1200, fx: 21 }], look: { shape: 'skull', c: 0x2a3038, a: 0x9fb8d0, eye: true }, loot: 'scrap', note: '消えては現れ、狙撃してくる' }),
  T({ id: 'hulk', name: '廃棄艦の亡霊', r: 60, hp: 640, speed: 75, range: 1300, keep: 450, move: 'orbit', boss: true, rage: 1.3,
    attacks: [{ kind: 'ring', cd: 2.2, dmg: 5, n: 22, speed: 320 }, { kind: 'burst', cd: 1.6, dmg: 6, n: 5, speed: 620 }, { kind: 'mine', cd: 3.5, dmg: 20 }],
    phase2: [{ kind: 'summon', cd: 7, dmg: 0, spawn: 'leech', n: 4, max: 8 }, { kind: 'sweep', cd: 3.8, dmg: 5, n: 14, arc: 1.4, speed: 640, fx: 26 }, { kind: 'accel', cd: 3, dmg: 5, n: 18, speed: 300, ac: 1.5, fx: 22 }],
    look: { shape: 'hex', c: 0x2a2a30, a: 0x9fb8d0, spikes: 10, eye: true }, loot: 'scrap', note: '本気になると寄生体を放ち、加速する弾を撒く' }),
  // ======== ここから新しい敵（番号は後ろに足す） ========
  // 惑星
  T({ id: 'hive', name: '巣母', r: 34, hp: 170, speed: 50, range: 800, keep: 400, move: 'kite', attacks: [{ kind: 'summon', cd: 6, dmg: 0, spawn: 'skitter', n: 2, max: 4 }, { kind: 'bomb', cd: 3.6, dmg: 4, n: 8, speed: 220, fx: 23 }], look: { shape: 'pod', c: 0x5a3a2a, a: 0xffd07a, eye: true, anim: 'pulse' }, loot: 'bio', note: '幼虫を産み、はじける卵を投げる。先に倒そう' }),
  T({ id: 'acidray', name: '酸エイ', r: 26, hp: 70, speed: 240, range: 850, keep: 380, move: 'flank', attacks: [{ kind: 'curve', cd: 2.2, dmg: 4, n: 4, arc: 0.6, speed: 400, w: 1.3, fx: 23 }], look: { shape: 'manta', c: 0x2a5a4a, a: 0x9fffb0, anim: 'wobble' }, loot: 'bio', note: '背後に回りこみ、曲がる酸を吐く' }),
  T({ id: 'thorn', name: 'トゲ種子', r: 20, hp: 46, speed: 120, range: 750, keep: 500, move: 'kite', attacks: [{ kind: 'bomb', cd: 2.8, dmg: 3, n: 10, speed: 230, fx: 25 }], look: { shape: 'star', c: 0x4a6a2a, a: 0xe0ff8a, spikes: 12, anim: 'spin' }, loot: 'bio', note: '種を飛ばし、はじけてトゲが飛び散る' }),
  // ステーション
  T({ id: 'sweeper', name: '掃射ボット', r: 24, hp: 80, speed: 150, range: 900, keep: 450, move: 'orbit', attacks: [{ kind: 'sweep', cd: 3, dmg: 3, n: 12, arc: 1.2, speed: 760, fx: 26 }], look: { shape: 'tri', c: 0x2a3a5a, a: 0xff5d8a, anim: 'spin' }, loot: 'tech', note: 'レーザーの帯で扇形をなぎ払う' }),
  T({ id: 'bastion', name: '要塞リング', r: 32, hp: 200, speed: 0, range: 850, keep: 0, move: 'turret', attacks: [{ kind: 'flower', cd: 1.6, dmg: 3, n: 12, speed: 220, w: 0.7, fx: 25 }, { kind: 'nova', cd: 6, dmg: 3, n: 14, speed: 240, fx: 22 }], look: { shape: 'gear', c: 0x2a3a4a, a: 0x7fd4ff, spikes: 10, anim: 'spin' }, loot: 'scrap', note: '動かない要塞。花と輪の弾幕を張る' }),
  // 軍事
  T({ id: 'ace', name: 'エース機', r: 20, hp: 70, speed: 330, range: 1000, keep: 300, move: 'strafe', attacks: [{ kind: 'burst', cd: 1.2, dmg: 4, n: 4, speed: 680 }, { kind: 'snipe', cd: 5, dmg: 10, speed: 1400, fx: 21 }], look: { shape: 'jet', c: 0x3a3a5a, a: 0xffd36a }, loot: 'ammo', note: '高速で飛び回る腕利き。すれ違いざまの連射と狙撃' }),
  T({ id: 'carrier', name: '小型空母', r: 40, hp: 260, speed: 70, range: 1100, keep: 750, move: 'kite', attacks: [{ kind: 'summon', cd: 7, dmg: 0, spawn: 'striker', n: 2, max: 4 }, { kind: 'missile', cd: 4, dmg: 10, n: 2, speed: 340 }], look: { shape: 'carrier', c: 0x3a3030, a: 0xffb547 }, loot: 'ammo', note: '突撃機を発進させる。ミサイルも撃つ' }),
  T({ id: 'mortar', name: '砲撃艇', r: 28, hp: 120, speed: 110, range: 1100, keep: 650, move: 'kite', attacks: [{ kind: 'wall', cd: 4, dmg: 4, n: 11, speed: 300, fx: 22 }, { kind: 'bomb', cd: 3.4, dmg: 5, n: 10, speed: 260, fx: 28 }], look: { shape: 'beetle', c: 0x4a3a2a, a: 0xff8a3a }, loot: 'ammo', note: '弾の壁と破裂弾。壁のすき間を探そう' }),
  // 採掘
  T({ id: 'saw', name: '回転ノコ', r: 24, hp: 75, speed: 220, range: 700, keep: 0, move: 'charge', attacks: [{ kind: 'ram', cd: 0.6, dmg: 9 }, { kind: 'dash', cd: 3.8, dmg: 12 }], look: { shape: 'gear', c: 0x5a5a5a, a: 0xffd36a, spikes: 12, anim: 'spin' }, loot: 'ore', note: '予告のあと一直線に突進する' }),
  T({ id: 'blaster', name: '発破機', r: 28, hp: 110, speed: 100, range: 850, keep: 450, move: 'orbit', attacks: [{ kind: 'bomb', cd: 3, dmg: 5, n: 10, speed: 260, fx: 28 }, { kind: 'scatter', cd: 3.6, dmg: 3, n: 10, arc: 0.8, speed: 440, fx: 24 }], look: { shape: 'crate', c: 0x6a3a2a, a: 0xff5a1f }, loot: 'ore', note: '発破と火の粉をばらまく' }),
  T({ id: 'magnet', name: '磁力機', r: 26, hp: 90, speed: 130, range: 900, keep: 500, move: 'flank', attacks: [{ kind: 'accel', cd: 3, dmg: 4, n: 7, arc: 0.9, speed: 280, ac: 1.8, fx: 22 }], look: { shape: 'pod', c: 0x3a3a5a, a: 0xff5d5d, anim: 'pulse' }, loot: 'ore', note: '最初はゆっくり、だんだん速くなる鉄球' }),
  // 研究
  T({ id: 'mirror', name: 'ミラー実験体', r: 24, hp: 80, speed: 180, range: 850, keep: 420, move: 'blink', attacks: [{ kind: 'flower', cd: 2, dmg: 3, n: 10, speed: 240, w: 1.1, fx: 27 }], look: { shape: 'crystal', c: 0x2a3a5a, a: 0x9ff0ff, anim: 'pulse' }, loot: 'tech', note: '瞬間移動して花の弾幕を咲かせる' }),
  T({ id: 'seeker', name: '追跡体', r: 22, hp: 60, speed: 260, range: 900, keep: 320, move: 'flank', attacks: [{ kind: 'curve', cd: 1.6, dmg: 4, n: 2, arc: 0.9, speed: 460, w: 1.6, fx: 27 }, { kind: 'aim', cd: 1.4, dmg: 3, speed: 520 }], look: { shape: 'squid', c: 0x3a2a4a, a: 0xff9adf, eye: true, anim: 'wobble' }, loot: 'tech', note: '背後へ回りこむ。左右から曲がる弾' }),
  T({ id: 'core', name: '暴走コア', r: 30, hp: 150, speed: 60, range: 900, keep: 400, move: 'orbit', attacks: [{ kind: 'nova', cd: 3.6, dmg: 3, n: 12, speed: 240, fx: 22 }, { kind: 'accel', cd: 4.4, dmg: 4, n: 12, speed: 200, ac: 2, fx: 25 }], look: { shape: 'orb', c: 0x4a2a5a, a: 0xffd36a, spikes: 8, eye: true, anim: 'pulse' }, loot: 'tech', note: '輪と加速弾を交互に放つ' }),
  // 廃棄
  T({ id: 'specter', name: 'スペクター', r: 22, hp: 55, speed: 200, range: 1000, keep: 600, move: 'blink', attacks: [{ kind: 'snipe', cd: 2.6, dmg: 8, speed: 1300, fx: 21 }, { kind: 'scatter', cd: 4, dmg: 2, n: 6, arc: 0.5, speed: 400 }], look: { shape: 'skull', c: 0x2a2a38, a: 0xc8a0ff, eye: true, anim: 'pulse' }, loot: 'scrap', note: '消えては現れ、狙撃してくる亡霊' }),
  T({ id: 'swarmer', name: '群体', r: 16, hp: 20, speed: 300, range: 700, keep: 120, move: 'swarm', attacks: [{ kind: 'scatter', cd: 2, dmg: 2, n: 4, arc: 0.6, speed: 420 }], look: { shape: 'spider', c: 0x3a3a2a, a: 0xd0ff8a, anim: 'wobble' }, loot: 'bio', note: '群れで寄ってきて弾をばらまく' }),
  T({ id: 'reaper', name: 'リーパー', r: 30, hp: 160, speed: 160, range: 900, keep: 300, move: 'flank', attacks: [{ kind: 'dash', cd: 4, dmg: 14 }, { kind: 'sweep', cd: 3.6, dmg: 4, n: 12, arc: 1.3, speed: 680, fx: 26 }], look: { shape: 'spider', c: 0x2a2030, a: 0xff4d6a, spikes: 6, eye: true }, loot: 'scrap', note: '鎌のようになぎ払い、突進してくる' }),
];
export const ENEMY_INDEX = new Map(ENEMY_TYPES.map((t, i) => [t.id, i]));

/**
 * ダンジョンの種類ごとの顔ぶれ。squads = 一緒に置く組み合わせ（いくつかから選ぶ）
 * hi = Lv4 以上で混ざる強い小隊、top = Lv7 以上で混ざるさらに強い小隊
 */
export const ROSTER: Record<DungeonKind, { squads: string[][]; hi: string[][]; top: string[][]; boss: string }> = {
  planet: { boss: 'maw', squads: [['skitter', 'skitter', 'skitter', 'skitter'], ['spitter', 'spitter'], ['carapace', 'skitter', 'skitter'], ['spore', 'spitter'], ['spore', 'spore', 'skitter']],
    hi: [['acidray', 'skitter', 'skitter'], ['thorn', 'spitter'], ['hive', 'spore']], top: [['hive', 'acidray', 'acidray'], ['carapace', 'thorn', 'thorn'], ['hive', 'carapace', 'skitter', 'skitter']] },
  station: { boss: 'overseer', squads: [['sentry', 'sentry', 'sentry'], ['turret', 'turret'], ['warden', 'mender'], ['sentry', 'sentry', 'mender'], ['turret', 'sentry', 'sentry']],
    hi: [['sweeper', 'sentry'], ['bastion', 'mender'], ['warden', 'sweeper']], top: [['bastion', 'sweeper', 'mender'], ['warden', 'warden', 'mender'], ['sweeper', 'sweeper', 'sentry', 'sentry']] },
  military: { boss: 'dread', squads: [['striker', 'striker', 'striker'], ['gunboat', 'striker', 'striker'], ['layer', 'striker'], ['bulwark', 'gunboat'], ['bulwark', 'striker', 'layer']],
    hi: [['ace', 'striker', 'striker'], ['mortar', 'gunboat'], ['carrier', 'striker']], top: [['ace', 'ace', 'gunboat'], ['carrier', 'mortar', 'bulwark'], ['ace', 'bulwark', 'layer', 'striker']] },
  mining: { boss: 'excavator', squads: [['drill', 'drill', 'drill'], ['hauler', 'drill'], ['cutter', 'cutter'], ['hauler', 'cutter', 'drill'], ['drill', 'drill', 'cutter']],
    hi: [['saw', 'drill', 'drill'], ['blaster', 'cutter'], ['magnet', 'hauler']], top: [['saw', 'saw', 'blaster'], ['magnet', 'magnet', 'cutter'], ['blaster', 'hauler', 'saw', 'drill']] },
  research: { boss: 'prototype', squads: [['phase', 'phase', 'phase'], ['lancer', 'phase'], ['aegis', 'phase', 'phase'], ['aegis', 'lancer', 'lancer'], ['phase', 'lancer']],
    hi: [['mirror', 'phase'], ['seeker', 'seeker', 'lancer'], ['core', 'aegis']], top: [['core', 'mirror', 'aegis'], ['seeker', 'seeker', 'mirror', 'lancer'], ['core', 'core', 'phase']] },
  derelict: { boss: 'hulk', squads: [['rustbot', 'rustbot', 'rustbot'], ['leech', 'leech', 'leech', 'leech', 'leech'], ['wraith', 'rustbot'], ['wraith', 'leech', 'leech', 'leech'], ['rustbot', 'rustbot', 'leech', 'leech']],
    hi: [['specter', 'rustbot', 'rustbot'], ['swarmer', 'swarmer', 'swarmer', 'leech'], ['reaper', 'leech', 'leech']], top: [['reaper', 'specter', 'wraith'], ['swarmer', 'swarmer', 'swarmer', 'swarmer', 'reaper'], ['specter', 'specter', 'rustbot', 'rustbot']] },
};
/** そのレベルで出る小隊の候補 */
export const squadsFor = (k: DungeonKind, lvl: number) => [...ROSTER[k].squads, ...(lvl >= 4 ? ROSTER[k].hi : []), ...(lvl >= 7 ? ROSTER[k].top : [])];
/** その種類のダンジョンに出る敵（ボス以外）すべて */
export const rosterAll = (k: DungeonKind) => [...new Set([...ROSTER[k].squads, ...ROSTER[k].hi, ...ROSTER[k].top].flat())];
/** 宇宙（ハザード）をうろつく敵 */
export const SPACE_ROSTER = ['rustbot', 'sentry', 'striker', 'leech', 'phase', 'skitter', 'ace', 'seeker', 'acidray'];
/** 装備のレアリティによる強さ（0コモン〜4レジェンダリー） */
export const GEAR = { hp: (r: number) => 1 + r * 0.22, dmg: (r: number) => 1 + r * 0.16, cd: (r: number) => 1 - r * 0.07 };
/** レベルによる強さ */
/** レベルによる強さ: 体力・攻撃力・攻撃の間隔（高いほど速く撃つ）・弾の速さ・動きの速さ */
export const LEVEL = { hp: (l: number) => 1 + (l - 1) * 0.3, dmg: (l: number) => 0.75 + (l - 1) * 0.14, cd: (l: number) => 1 / (1 + (l - 1) * 0.045), shot: (l: number) => 1 + (l - 1) * 0.025, move: (l: number) => 1 + (l - 1) * 0.02 };
/** 攻撃の種類の名前（図鑑） */
export const ATTACK_JA: Record<AttackKind, string> = {
  aim: '狙い撃ち', lead: '未来位置撃ち', spread: '扇状弾', burst: '連射', ring: '全方位弾', spiral: '回転弾幕', missile: '追尾ミサイル', mine: '機雷', ram: '体当たり', beam: '直線ビーム',
  curve: '曲がる挟み撃ち', accel: '加速弾', flower: '花の弾幕', snipe: '予告狙撃', sweep: 'なぎ払いレーザー', nova: '多重リング', scatter: 'ばらまき', wall: '弾の壁', bomb: '破裂弾', summon: '手下を呼ぶ', dash: '予告突進',
};
export const MOVE_JA: Record<Move, string> = { orbit: '周りを回る', kite: '距離を取る', charge: '突っ込む', turret: '動かない', swarm: '群れで寄る', blink: '瞬間移動', strafe: 'すれ違いざまに撃つ', flank: '背後へ回りこむ' };
