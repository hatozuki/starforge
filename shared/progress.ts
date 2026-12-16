/**
 * プレイヤーの成長: レベル（上限なし）・レア度の安全レベル・スキン・実績。
 * サーバーと画面の両方で同じ表を使う。
 */

// ---------------- レベル ----------------
/** そのレベルから次のレベルまでに必要な経験値。上がるほど長くなる（上限なし） */
export const xpToNext = (lv: number) => Math.round(50 * Math.pow(lv, 1.5) + 50);
/** 合計の経験値からレベルと、今のレベル内の経験値を出す */
export function levelOf(totalXp: number) {
  let lv = 1, xp = Math.max(0, Math.floor(totalXp));
  while (xp >= xpToNext(lv) && lv < 100000) { xp -= xpToNext(lv); lv++; }
  return { lv, xp, next: xpToNext(lv) };
}
/** レベルのおまけ（ほんの少しだけ）: 基礎体力 +0.3/Lv（切り捨て）、燃料のもち +0.3%/Lv */
export const lvHp = (lv: number) => Math.floor((lv - 1) * 0.3);
export const lvFuel = (lv: number) => 1 + (lv - 1) * 0.003;
/** レベルが上がった時にもらえるクレジット */
export const lvCredits = (lv: number) => 20 + lv * 10;
/** このレベルの倍数ごとに、レベル報酬のスキンを1つもらえる */
export const LV_SKIN_EVERY = 5;

/** 経験値の量 */
export const XP = {
  enemy: (hp: number, lvl: number, boss: boolean) => Math.round((4 + hp / 12 + lvl * 2) * (boss ? 8 : 1)),
  player: 40,
  clear: (lvl: number) => 120 + lvl * 35,
  craft: 3,
};

// ---------------- レア度の安全レベル ----------------
/**
 * そのレア度の装備を「安全に」扱えるレベル。これに届いていない装備は、
 * 撃墜されると（装備中でもメモリーバンクの中でも）その場に落としてしまう。
 */
export const RARITY_LV = [1, 5, 15, 30, 50] as const;
export const safeFor = (rarity: number | undefined, lv: number) => rarity === undefined || lv >= RARITY_LV[rarity];

// ---------------- スキン ----------------
/** スキンの模様（描き方は画面側の skins.ts） */
export type Pattern = 'plain' | 'stripe' | 'camo' | 'digi' | 'carbon' | 'hex' | 'tiger' | 'flame' | 'bolt' | 'nebula'
  | 'stars' | 'circuit' | 'checker' | 'chevron' | 'splat' | 'fade' | 'chrome' | 'gold' | 'stealth' | 'holo';
export interface Series { id: Pattern; name: string; tier: number; src: 'level' | 'drop' | 'ach'; }
/** 20の柄。tier は珍しさ（0=よく出る 〜 4=とても珍しい） */
export const SERIES: Series[] = [
  { id: 'plain', name: '標準塗装', tier: 0, src: 'level' },
  { id: 'stripe', name: 'レーシングストライプ', tier: 0, src: 'level' },
  { id: 'camo', name: '迷彩', tier: 0, src: 'drop' },
  { id: 'digi', name: 'デジタル迷彩', tier: 1, src: 'drop' },
  { id: 'carbon', name: 'カーボン', tier: 1, src: 'drop' },
  { id: 'hex', name: 'ヘックス装甲', tier: 1, src: 'drop' },
  { id: 'checker', name: 'チェッカー', tier: 0, src: 'drop' },
  { id: 'chevron', name: 'シェブロン', tier: 0, src: 'drop' },
  { id: 'tiger', name: 'タイガー', tier: 2, src: 'drop' },
  { id: 'splat', name: 'スプラッター', tier: 1, src: 'drop' },
  { id: 'fade', name: 'グラデーション', tier: 2, src: 'drop' },
  { id: 'circuit', name: 'サーキット', tier: 2, src: 'drop' },
  { id: 'flame', name: 'フレイム', tier: 3, src: 'drop' },
  { id: 'bolt', name: 'ライトニング', tier: 3, src: 'drop' },
  { id: 'nebula', name: 'ネビュラ', tier: 4, src: 'drop' },
  { id: 'stars', name: 'スターダスト', tier: 2, src: 'ach' },
  { id: 'chrome', name: '鏡面クローム', tier: 3, src: 'ach' },
  { id: 'stealth', name: 'ステルス', tier: 3, src: 'ach' },
  { id: 'gold', name: 'ゴールドライン', tier: 4, src: 'ach' },
  { id: 'holo', name: 'ホログラム', tier: 4, src: 'ach' },
];
/** 10の色。h = 色相、s/l = 鮮やかさ・明るさ、a = 差し色 */
export const COLORWAYS = [
  { name: 'クリムゾン', h: 355, s: 78, l: 48, a: '#ffd36a' },
  { name: 'コバルト', h: 215, s: 80, l: 50, a: '#9fe6ff' },
  { name: 'エメラルド', h: 150, s: 70, l: 42, a: '#e6ff9f' },
  { name: 'アンバー', h: 35, s: 90, l: 52, a: '#3a1a00' },
  { name: 'バイオレット', h: 275, s: 70, l: 52, a: '#ff9ff0' },
  { name: 'サクラ', h: 335, s: 75, l: 72, a: '#ffffff' },
  { name: 'アクア', h: 182, s: 80, l: 48, a: '#0a2a3a' },
  { name: 'サンセット', h: 18, s: 92, l: 55, a: '#6a1aff' },
  { name: 'オニキス', h: 220, s: 12, l: 16, a: '#ff4d6a' },
  { name: 'パール', h: 40, s: 25, l: 90, a: '#4fb3ff' },
] as const;
export interface SkinDef { id: number; name: string; series: Pattern; seriesName: string; color: number; tier: number; src: Series['src']; }
/** 全200種（柄20 × 色10）。id = 柄の番号×10 + 色の番号 */
export const SKINS: SkinDef[] = SERIES.flatMap((s, si) => COLORWAYS.map((c, ci) => ({
  id: si * 10 + ci, name: `${s.name}・${c.name}`, series: s.id, seriesName: s.name, color: ci, tier: s.tier, src: s.src,
})));
export const skinDef = (id: number) => (id >= 0 && id < SKINS.length ? SKINS[id] : undefined);
/** レベル報酬のスキン（Lv5, 10, 15 … で順番に1つずつ） */
export const LEVEL_SKINS = SKINS.filter(s => s.src === 'level').map(s => s.id);
export const levelSkinAt = (lv: number) => (lv % LV_SKIN_EVERY === 0 ? LEVEL_SKINS[lv / LV_SKIN_EVERY - 1] : undefined);
/** 敵・宝箱から出るスキン。珍しい柄ほど出にくい */
export const DROP_SKINS = SKINS.filter(s => s.src === 'drop');
export function rollDropSkin(rnd: () => number): number {
  const w = DROP_SKINS.map(s => [1, 0.55, 0.28, 0.12, 0.04][s.tier]), t = w.reduce((a, b) => a + b, 0);
  let x = rnd() * t; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return DROP_SKINS[i].id; }
  return DROP_SKINS[0].id;
}
/** スキンが落ちる確率: 敵・ボス・宝箱 */
export const SKIN_DROP = { enemy: 0.004, boss: 0.2, chest: 0.05 };
export const isSkinItem = (def: string) => def.startsWith('skin_');
export const skinItem = (id: number) => `skin_${id}`;
export const skinOfItem = (def: string) => Number(def.slice(5));

// ---------------- 実績 ----------------
/** 実績で数えるもの */
export type StatKey = 'kills' | 'pvp' | 'clears' | 'bosses' | 'crafts' | 'chests' | 'drops' | 'sold' | 'epic' | 'legend' | 'top1' | 'top10' | 'skins' | 'lv'
  | 'clear_planet' | 'clear_mining' | 'clear_station' | 'clear_military' | 'clear_research' | 'clear_derelict';
export interface Achievement { id: string; name: string; desc: string; stat: StatKey; need: number; skin: number; }
const ACH_RAW: [string, string, StatKey, number][] = [
  ['初撃墜', '敵を1体倒す', 'kills', 1], ['ハンター', '敵を50体倒す', 'kills', 50], ['エース', '敵を300体倒す', 'kills', 300],
  ['掃討者', '敵を1000体倒す', 'kills', 1000], ['殲滅者', '敵を3000体倒す', 'kills', 3000], ['伝説の撃墜王', '敵を10000体倒す', 'kills', 10000],
  ['初めての決闘', 'ハザードでプレイヤーを1人倒す', 'pvp', 1], ['賞金稼ぎ', 'プレイヤーを10人倒す', 'pvp', 10], ['無法者', 'プレイヤーを50人倒す', 'pvp', 50],
  ['宇宙の脅威', 'プレイヤーを150人倒す', 'pvp', 150], ['恐怖の象徴', 'プレイヤーを500人倒す', 'pvp', 500],
  ['探検家', 'ダンジョンを1回攻略', 'clears', 1], ['攻略班', 'ダンジョンを10回攻略', 'clears', 10], ['攻略の鬼', 'ダンジョンを50回攻略', 'clears', 50], ['踏破者', 'ダンジョンを150回攻略', 'clears', 150],
  ['惑星の覇者', '惑星ダンジョンを5回攻略', 'clear_planet', 5], ['採掘王', '採掘基地を5回攻略', 'clear_mining', 5], ['ステーション奪還', 'ステーションを5回攻略', 'clear_station', 5],
  ['軍事施設制圧', '軍事施設を5回攻略', 'clear_military', 5], ['研究所の秘密', '研究所を5回攻略', 'clear_research', 5], ['廃船の亡霊', '廃船を5回攻略', 'clear_derelict', 5],
  ['巨獣狩り', 'ボスを1体倒す', 'bosses', 1], ['ガーディアン討伐隊', 'ボスを20体倒す', 'bosses', 20], ['ボスキラー', 'ボスを80体倒す', 'bosses', 80],
  ['見習い技師', '1回製作する', 'crafts', 1], ['技師', '50回製作する', 'crafts', 50], ['熟練技師', '200回製作する', 'crafts', 200], ['工房の主', '600回製作する', 'crafts', 600],
  ['宝探し', '宝箱を1つ開ける', 'chests', 1], ['トレジャーハンター', '宝箱を30個開ける', 'chests', 30], ['財宝の目利き', '宝箱を150個開ける', 'chests', 150],
  ['回収屋', 'ドロップ品を20回開ける', 'drops', 20], ['スカベンジャー', 'ドロップ品を200回開ける', 'drops', 200], ['宇宙のハイエナ', 'ドロップ品を1000回開ける', 'drops', 1000],
  ['商人', '売却で合計5,000クレジット稼ぐ', 'sold', 5000], ['豪商', '売却で合計50,000クレジット稼ぐ', 'sold', 50000], ['銀河の富豪', '売却で合計300,000クレジット稼ぐ', 'sold', 300000],
  ['紫の輝き', 'エピックの部品を手に入れる', 'epic', 1], ['黄金の伝説', 'レジェンダリーの部品を手に入れる', 'legend', 1],
  ['頂点', '週間ランキングで1位になる', 'top1', 1], ['上位入賞', '週間ランキングで上位10%に入る', 'top10', 1],
  ['コレクター', 'スキンを10種類集める', 'skins', 10], ['蒐集家', 'スキンを40種類集める', 'skins', 40], ['博物館', 'スキンを100種類集める', 'skins', 100],
  ['一人前', 'レベル10になる', 'lv', 10], ['ベテラン', 'レベル20になる', 'lv', 20], ['エリート', 'レベル30になる', 'lv', 30],
  ['達人', 'レベル50になる', 'lv', 50], ['英雄', 'レベル75になる', 'lv', 75], ['生ける伝説', 'レベル100になる', 'lv', 100],
];
const ACH_SKINS = SKINS.filter(s => s.src === 'ach').sort((a, b) => a.tier - b.tier || a.id - b.id).map(s => s.id);
/** 実績50個。1つ達成するごとに専用スキンが1つもらえる（難しい実績ほど珍しい柄） */
export const ACHIEVEMENTS: Achievement[] = ACH_RAW
  .map(([name, desc, stat, need]) => ({ name, desc, stat, need }))
  .map((a, i, all) => ({ ...a, rank: [...all].sort((x, y) => x.need / maxOf(x.stat) - y.need / maxOf(y.stat))
    .indexOf(a) }))
  .map(a => ({ id: `${a.stat}_${a.need}`, name: a.name, desc: a.desc, stat: a.stat, need: a.need, skin: ACH_SKINS[a.rank] }));
function maxOf(stat: StatKey) { return Math.max(...ACH_RAW.filter(r => r[2] === stat).map(r => r[3])); }
/** スキンの手に入れ方（画面の説明用） */
export function skinHow(id: number): string {
  const s = skinDef(id); if (!s) return '';
  if (s.src === 'level') return `レベル${(LEVEL_SKINS.indexOf(id) + 1) * LV_SKIN_EVERY}の報酬`;
  if (s.src === 'ach') { const a = ACHIEVEMENTS.find(x => x.skin === id); return a ? `実績「${a.name}」（${a.desc}）` : '実績'; }
  return `敵・宝箱からまれにドロップ（${['よく出る', 'ふつう', '少ない', 'まれ', 'とてもまれ'][s.tier]}）`;
}
