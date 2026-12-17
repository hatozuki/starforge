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
/** 機体の形。base = 標準の機体の絵を塗り替える。それ以外は形から描く */
export type Hull = 'base' | 'dart' | 'delta' | 'twin' | 'xwing' | 'manta' | 'hornet' | 'gunship' | 'crescent' | 'trident'
  | 'needle' | 'phoenix' | 'shard' | 'ring' | 'star' | 'arrow' | 'stealth' | 'royal' | 'prism';
/** ゲーム中に動くエフェクト */
export type SkinFx = 'none' | 'thruster' | 'glow' | 'pulse' | 'sparks' | 'afterimage' | 'flames' | 'stardust' | 'shine' | 'cloak' | 'aura' | 'holo' | 'cosmic';
export const FX_JA: Record<SkinFx, string> = {
  none: '', thruster: '専用カラーの航跡', glow: '機体の発光', pulse: '光の波紋', sparks: '電撃がほとばしる', afterimage: '残像',
  flames: '不死鳥の炎', stardust: '星屑の航跡', shine: '鏡面のきらめき', cloak: '光学迷彩のゆらぎ', aura: '黄金のオーラ', holo: '七色に変わる機体と残像',
  cosmic: '星雲をまとう・銀河の渦',
};
/**
 * レア度（5段階）。上のランクほどできることが増える（Valorant・Brawl Stars のように、ランクで中身がはっきり違う）
 *  コモン      : 色違い
 *  レア        : 専用の機体の形＋専用カラーの航跡
 *  エピック    : ＋常に出るエフェクト
 *  レジェンダリー: ＋専用の曳光弾（弾の色）＋撃墜エフェクト＋出撃（ワープイン）エフェクト
 *  ミシック    : ＋戦闘中に進化（撃墜で3段階）＋プレイヤー撃墜を全員に知らせる専用アナウンス
 */
export const TIER_JA = ['コモン', 'レア', 'エピック', 'レジェンダリー', 'ミシック'] as const;
export const TIER_COLOR = ['#9aa7b8', '#4fb3ff', '#c77dff', '#ffb547', '#ff5d8a'] as const;
export const TIER_PERKS: string[][] = [
  ['色違いの機体'],
  ['専用の機体の形', '専用カラーの航跡'],
  ['専用の機体の形', '専用カラーの航跡', '常に動くエフェクト'],
  ['専用の機体の形', '常に動くエフェクト', '専用の曳光弾（弾の色）', '撃墜エフェクト', '出撃ワープエフェクト'],
  ['専用の機体の形', '常に動くエフェクト', '専用の曳光弾（弾の色）', '撃墜エフェクト', '出撃ワープエフェクト', '戦闘中に進化（撃墜で3段階）', '撃墜アナウンス（全員に流れる）'],
];
/** ミシックの進化: 出撃してからの撃墜数（敵もプレイヤーも）で段階が上がる。撃墜されると1に戻る */
export const EVOLVE_AT = [0, 3, 8] as const;
export const stageOf = (streak: number) => (streak >= EVOLVE_AT[2] ? 3 : streak >= EVOLVE_AT[1] ? 2 : 1);
/** 輝く個体（CS2 の柄のように、同じスキンでもまれに特別な個体が出る） */
export const SHINY_RATE = 0.04;
export interface Series { id: Pattern; name: string; tier: number; src: 'level' | 'drop' | 'ach'; hull: Hull; fx: SkinFx; desc: string }
/** 20のシリーズ。並び（番号）はスキンの id に使うので変えない */
export const SERIES: Series[] = [
  { id: 'plain', name: '標準塗装', tier: 0, src: 'level', hull: 'base', fx: 'none', desc: '配備されたばかりの標準機。好きな色で飛び立とう' },
  { id: 'stripe', name: 'レーシングストライプ', tier: 0, src: 'level', hull: 'base', fx: 'none', desc: '2本のラインが走る、スピード自慢の塗装' },
  { id: 'camo', name: 'デルタ・ストライカー', tier: 1, src: 'drop', hull: 'delta', fx: 'thruster', desc: '大きな三角翼の攻撃機。迷彩で宙域に溶け込む' },
  { id: 'digi', name: 'クロスウィング', tier: 1, src: 'drop', hull: 'xwing', fx: 'thruster', desc: 'X字の4枚翼と翼端エンジン。伝説の戦闘機の系譜' },
  { id: 'carbon', name: 'ヘビーガンシップ', tier: 1, src: 'drop', hull: 'gunship', fx: 'thruster', desc: '両脇に大砲を抱えたカーボン装甲の重戦闘機' },
  { id: 'hex', name: 'クレセントブレード', tier: 2, src: 'drop', hull: 'crescent', fx: 'glow', desc: '三日月の刃のような翼が、ヘックス装甲ごと淡く光る' },
  { id: 'checker', name: 'ツインブーム', tier: 1, src: 'drop', hull: 'twin', fx: 'thruster', desc: '2本の胴体を翼でつないだ、チェッカー柄のレーサー' },
  { id: 'chevron', name: 'インターセプター', tier: 1, src: 'drop', hull: 'dart', fx: 'thruster', desc: '細い胴と後退翼。迎撃のために生まれた速い機体' },
  { id: 'tiger', name: 'ホーネット', tier: 2, src: 'drop', hull: 'hornet', fx: 'afterimage', desc: '虎縞の蜂型機。速すぎて残像が見える' },
  { id: 'splat', name: 'ニードル', tier: 1, src: 'drop', hull: 'needle', fx: 'thruster', desc: 'とても細長い槍の形。塗料の飛び散った前衛的な塗装' },
  { id: 'fade', name: 'マンタレイ', tier: 2, src: 'drop', hull: 'manta', fx: 'pulse', desc: 'エイのような曲線の機体から、光の波紋が広がる' },
  { id: 'circuit', name: 'トライデント', tier: 2, src: 'drop', hull: 'trident', fx: 'pulse', desc: '3本の槍と光る回路。演算コアの鼓動が波紋になる' },
  { id: 'flame', name: 'フェニックス', tier: 3, src: 'drop', hull: 'phoenix', fx: 'flames', desc: '羽根の翼から炎が舞う不死鳥。撃墜すると炎の爆発' },
  { id: 'bolt', name: 'ボルトシャード', tier: 3, src: 'drop', hull: 'shard', fx: 'sparks', desc: '結晶の機体に電撃が走る。弾も稲妻の色に' },
  { id: 'nebula', name: 'ネビュラリング', tier: 4, src: 'drop', hull: 'ring', fx: 'cosmic', desc: '星雲を閉じこめた輪。撃墜するほど銀河の渦が大きくなる' },
  { id: 'stars', name: 'スターダスト', tier: 2, src: 'ach', hull: 'star', fx: 'stardust', desc: '手裏剣のような4つの星。通った後に星屑が残る' },
  { id: 'chrome', name: '鏡面クローム', tier: 3, src: 'ach', hull: 'arrow', fx: 'shine', desc: '磨きあげた鏡面の矢じり。きらめきが機体を走る' },
  { id: 'stealth', name: 'ファントム', tier: 3, src: 'ach', hull: 'stealth', fx: 'cloak', desc: '全翼のステルス機。光学迷彩で姿がゆらぐ' },
  { id: 'gold', name: 'ロイヤルゴールド', tier: 4, src: 'ach', hull: 'royal', fx: 'aura', desc: '王の紋章を抱く黄金の機体。撃墜するほどオーラが輝く' },
  { id: 'holo', name: 'ホロプリズム', tier: 4, src: 'ach', hull: 'prism', fx: 'holo', desc: '光を分ける六角の結晶。七色に変わり、進化すると虹の残像' },
];
export const seriesOf = (id: number) => SERIES[Math.floor(id / 10)];
/**
 * 10の配色（2色づかい）。h/s/l = 主な色、h2/s2/l2 = 翼などの2つ目の色、a = 差し色（線・航跡・弾）、g = 光の色
 * 名前は配色ごとに付ける（同じ機体でも別物に見えるように）
 */
export const COLORWAYS = [
  { name: '紅蓮', h: 355, s: 80, l: 46, h2: 220, s2: 12, l2: 18, a: '#ffd36a', g: '#ff5a3a' },
  { name: '蒼穹', h: 212, s: 82, l: 50, h2: 40, s2: 20, l2: 88, a: '#9fe6ff', g: '#4fb3ff' },
  { name: '翠嵐', h: 150, s: 70, l: 40, h2: 70, s2: 60, l2: 55, a: '#e6ff9f', g: '#5bffa0' },
  { name: '琥珀', h: 36, s: 92, l: 52, h2: 18, s2: 30, l2: 20, a: '#fff3c0', g: '#ffb547' },
  { name: '紫電', h: 272, s: 72, l: 50, h2: 190, s2: 90, l2: 55, a: '#7ff8ff', g: '#c77dff' },
  { name: '桜花', h: 335, s: 76, l: 74, h2: 0, s2: 0, l2: 96, a: '#ff4d8a', g: '#ff9fd0' },
  { name: '氷河', h: 190, s: 60, l: 78, h2: 215, s2: 70, l2: 30, a: '#ffffff', g: '#9ff0ff' },
  { name: '夕焼', h: 18, s: 92, l: 55, h2: 280, s2: 60, l2: 30, a: '#ffe08a', g: '#ff7a3a' },
  { name: '漆黒', h: 225, s: 14, l: 14, h2: 355, s2: 85, l2: 48, a: '#ff4d6a', g: '#ff2d55' },
  { name: '白銀', h: 210, s: 12, l: 86, h2: 45, s2: 85, l2: 55, a: '#ffd36a', g: '#ffffff' },
] as const;
export interface SkinDef { id: number; name: string; series: Pattern; seriesName: string; color: number; tier: number; src: Series['src']; fx: SkinFx }
/** 全200種（柄20 × 色10）。id = 柄の番号×10 + 色の番号 */
export const SKINS: SkinDef[] = SERIES.flatMap((s, si) => COLORWAYS.map((c, ci) => ({
  id: si * 10 + ci, name: `${s.name}「${c.name}」`, series: s.id, seriesName: s.name, color: ci, tier: s.tier, src: s.src, fx: s.fx,
})));
export const skinDef = (id: number) => (id >= 0 && id < SKINS.length ? SKINS[id] : undefined);
/** レベル報酬のスキン（Lv5, 10, 15 … で順番に1つずつ） */
export const LEVEL_SKINS = SKINS.filter(s => s.src === 'level').map(s => s.id);
export const levelSkinAt = (lv: number) => (lv % LV_SKIN_EVERY === 0 ? LEVEL_SKINS[lv / LV_SKIN_EVERY - 1] : undefined);
/** 敵・宝箱から出るスキン。珍しい柄ほど出にくい */
export const DROP_SKINS = SKINS.filter(s => s.src === 'drop');
export function rollDropSkin(rnd: () => number): number {
  const w = DROP_SKINS.map(s => [1, 0.6, 0.28, 0.1, 0.035][s.tier]), t = w.reduce((a, b) => a + b, 0);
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
  return `敵・ボス・宝箱からまれにドロップ（${['よく出る', 'ふつう', '少ない', 'まれ', 'とてもまれ'][s.tier]}）`;
}

/** 曳光弾（弾の色）が付くか・撃墜エフェクトや出撃エフェクトが付くか */
export const hasTracer = (id: number | undefined) => id !== undefined && id >= 0 && (skinDef(id)?.tier ?? 0) >= 3;
export const isMythic = (id: number | undefined) => id !== undefined && id >= 0 && (skinDef(id)?.tier ?? 0) >= 4;
