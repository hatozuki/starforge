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
  | 'stars' | 'circuit' | 'checker' | 'chevron' | 'splat' | 'fade' | 'chrome' | 'gold' | 'stealth' | 'holo'
  | 'twotone' | 'wave' | 'grid' | 'scale' | 'crystal' | 'void' | 'tribal' | 'magma' | 'aurora' | 'sakura';
/** 機体の形。base = 標準の機体の絵を塗り替える。それ以外は形から描く */
export type Hull = 'base' | 'dart' | 'delta' | 'twin' | 'xwing' | 'manta' | 'hornet' | 'gunship' | 'crescent' | 'trident'
  | 'needle' | 'phoenix' | 'shard' | 'ring' | 'star' | 'arrow' | 'stealth' | 'royal' | 'prism'
  | 'swallow' | 'lancer' | 'dragon' | 'crystalwing' | 'eclipse' | 'saber' | 'scarab' | 'leviathan' | 'seraph';
/** ゲーム中に動くエフェクト */
export type SkinFx = 'none' | 'thruster' | 'glow' | 'pulse' | 'sparks' | 'afterimage' | 'flames' | 'stardust' | 'shine' | 'cloak' | 'aura' | 'holo' | 'cosmic'
  | 'ion' | 'embers' | 'shards' | 'eclipse' | 'magma' | 'aurora' | 'halo';
export const FX_JA: Record<SkinFx, string> = {
  none: '', thruster: '専用カラーの航跡', glow: '機体の発光', pulse: '光の波紋', sparks: '電撃がほとばしる', afterimage: '残像',
  flames: '不死鳥の炎', stardust: '星屑の航跡', shine: '鏡面のきらめき', cloak: '光学迷彩のゆらぎ', aura: '黄金のオーラ', holo: '七色に変わる機体と残像',
  cosmic: '星雲をまとう・銀河の渦',
  ion: 'イオンの輪', embers: '竜の火の粉', shards: '舞い散る結晶片', eclipse: '黒い太陽のコロナ', magma: 'したたる溶岩', aurora: 'オーロラの帯', halo: '光の翼と花びら',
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
export interface Series { id: Pattern; name: string; tier: number; src: 'level' | 'drop' | 'ach' | 'shop'; hull: Hull; fx: SkinFx; desc: string }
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
  // ---- 追加の10シリーズ（id 200〜299）。レベル報酬・実績・ショップ ----
  { id: 'twotone', name: 'ツートン塗装', tier: 0, src: 'level', hull: 'base', fx: 'none', desc: '前と後ろで色を塗り分けた、編隊飛行で映える塗装' },
  { id: 'wave', name: 'スワロー', tier: 1, src: 'level', hull: 'swallow', fx: 'thruster', desc: '燕のように二股に分かれた尾翼。波の模様で風を切る' },
  { id: 'grid', name: 'ランサー', tier: 2, src: 'level', hull: 'lancer', fx: 'ion', desc: '長い槍の機首を持つ突撃機。イオンの輪を次々に放つ' },
  { id: 'scale', name: 'ドラグーン', tier: 2, src: 'ach', hull: 'dragon', fx: 'embers', desc: '鱗の装甲と竜の翼。翼の先から火の粉がこぼれる' },
  { id: 'crystal', name: 'クリスタルウィング', tier: 3, src: 'ach', hull: 'crystalwing', fx: 'shards', desc: '透き通った結晶の翼。飛ぶたびに結晶片が舞い散る' },
  { id: 'void', name: 'イクリプス', tier: 4, src: 'ach', hull: 'eclipse', fx: 'eclipse', desc: '日食の輪のような機体。撃墜するほど黒い太陽のコロナが燃え広がる' },
  { id: 'tribal', name: 'セイバー', tier: 1, src: 'shop', hull: 'saber', fx: 'thruster', desc: '片刃の剣のように反った翼。部族の紋様を刻んだ格闘機' },
  { id: 'magma', name: 'スカラベ', tier: 2, src: 'shop', hull: 'scarab', fx: 'magma', desc: '甲虫の殻のような丸い装甲。ひび割れから溶岩がしたたる' },
  { id: 'aurora', name: 'リヴァイアサン', tier: 3, src: 'shop', hull: 'leviathan', fx: 'aurora', desc: '海竜のようにうねる長い胴体。通った後にオーロラの帯がたなびく' },
  { id: 'sakura', name: 'セラフ', tier: 4, src: 'shop', hull: 'seraph', fx: 'halo', desc: '六枚の光の翼を持つ天使の機体。撃墜するほど翼が増え、花びらが舞う' },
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
/** 全300種（柄30 × 色10）。id = 柄の番号×10 + 色の番号 */
export const SKINS: SkinDef[] = SERIES.flatMap((s, si) => COLORWAYS.map((c, ci) => ({
  id: si * 10 + ci, name: `${s.name}「${c.name}」`, series: s.id, seriesName: s.name, color: ci, tier: s.tier, src: s.src, fx: s.fx,
})));
export const skinDef = (id: number) => (id >= 0 && id < SKINS.length ? SKINS[id] : undefined);
/** レベル報酬のスキン（Lv5, 10, 15 … で順番に1つずつ） */
export const LEVEL_SKINS = SKINS.filter(s => s.src === 'level' && s.id < 200).map(s => s.id);
/** 追加のレベル報酬スキン（30種）。Lv3 から Lv96 までの間に順番に（5の倍数の報酬とは別に） */
export const LEVEL_SKINS2 = SKINS.filter(s => s.src === 'level' && s.id >= 200).map(s => s.id);
export const levelOfSkin2 = (i: number) => 3 + Math.floor((i * 93) / 29);
/** そのレベルでもらえるスキン（0〜2個） */
export function levelSkinsAt(lv: number): number[] {
  const out: number[] = [];
  if (lv % LV_SKIN_EVERY === 0 && LEVEL_SKINS[lv / LV_SKIN_EVERY - 1] !== undefined) out.push(LEVEL_SKINS[lv / LV_SKIN_EVERY - 1]);
  LEVEL_SKINS2.forEach((id, i) => { if (levelOfSkin2(i) === lv) out.push(id); });
  return out;
}
export const levelSkinAt = (lv: number) => levelSkinsAt(lv)[0];
/** スキンをもらえるレベル（レベル報酬でなければ undefined） */
export function skinLevel(id: number) {
  const a = LEVEL_SKINS.indexOf(id); if (a >= 0) return (a + 1) * LV_SKIN_EVERY;
  const b = LEVEL_SKINS2.indexOf(id); return b >= 0 ? levelOfSkin2(b) : undefined;
}
/** ショップ（トレーディングポスト）で買えるスキンの値段。レア度で決まる */
export const SKIN_PRICE = [0, 2500, 7000, 18000, 45000] as const;
export const SHOP_SKINS = SKINS.filter(s => s.src === 'shop').map(s => s.id);
export const skinPrice = (id: number) => { const s = skinDef(id); return s && s.src === 'shop' ? SKIN_PRICE[s.tier] : 0; };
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
export type StatKey = 'kills' | 'pvp' | 'clears' | 'bosses' | 'crafts' | 'chests' | 'drops' | 'sold' | 'epic' | 'legend' | 'top1' | 'top10' | 'skins' | 'lv' | 'pets'
  | 'clear_planet' | 'clear_mining' | 'clear_station' | 'clear_military' | 'clear_research' | 'clear_derelict';
export interface Achievement { id: string; name: string; desc: string; stat: StatKey; need: number; skin: number; /** ペットももらえる実績 */ pet?: number; /** ペットのアクセサリーももらえる実績 */ acc?: number }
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
/** 追加の実績30個（追加のスキン30種と対応） */
const ACH_RAW2: [string, string, StatKey, number][] = [
  ['掃除屋', '敵を150体倒す', 'kills', 150], ['撃墜王の卵', '敵を600体倒す', 'kills', 600], ['銀河の守護者', '敵を6000体倒す', 'kills', 6000],
  ['決闘者', 'プレイヤーを25人倒す', 'pvp', 25], ['ハザードの王', 'プレイヤーを300人倒す', 'pvp', 300],
  ['常連', 'ダンジョンを25回攻略', 'clears', 25], ['攻略マスター', 'ダンジョンを100回攻略', 'clears', 100], ['踏破の伝説', 'ダンジョンを300回攻略', 'clears', 300],
  ['惑星開拓者', '惑星ダンジョンを20回攻略', 'clear_planet', 20], ['鉱山の主', '採掘基地を20回攻略', 'clear_mining', 20], ['ステーションの守り手', 'ステーションを20回攻略', 'clear_station', 20],
  ['軍事の覇者', '軍事施設を20回攻略', 'clear_military', 20], ['禁断の研究者', '研究所を20回攻略', 'clear_research', 20], ['亡霊払い', '廃船を20回攻略', 'clear_derelict', 20],
  ['ボスハンター', 'ボスを40体倒す', 'bosses', 40], ['巨獣の天敵', 'ボスを150体倒す', 'bosses', 150],
  ['職人', '100回製作する', 'crafts', 100], ['工房の伝説', '1200回製作する', 'crafts', 1200],
  ['宝の山', '宝箱を75個開ける', 'chests', 75], ['伝説の宝探し', '宝箱を300個開ける', 'chests', 300], ['拾い物名人', 'ドロップ品を500回開ける', 'drops', 500],
  ['大富豪', '売却で合計1,000,000クレジット稼ぐ', 'sold', 1000000],
  ['スキン愛好家', 'スキンを70種類集める', 'skins', 70], ['スキンマスター', 'スキンを150種類集める', 'skins', 150], ['全機体制覇', 'スキンを250種類集める', 'skins', 250],
  ['ペット好き', 'ペットを5匹集める', 'pets', 5], ['ペット仲間', 'ペットを20匹集める', 'pets', 20], ['ペット博士', 'ペットを50匹集める', 'pets', 50],
  ['熟練パイロット', 'レベル40になる', 'lv', 40], ['伝説の先へ', 'レベル150になる', 'lv', 150],
];
/** 難しさの順位（同じ数えるものの中での比）を付けて、順にスキンを割り当てる */
function ranked(raw: [string, string, StatKey, number][], skins: number[]): Achievement[] {
  const maxOf = (stat: StatKey) => Math.max(...raw.filter(r => r[2] === stat).map(r => r[3]));
  return raw.map(([name, desc, stat, need]) => ({ name, desc, stat, need }))
    .map((a, i, all) => ({ ...a, rank: [...all].sort((x, y) => x.need / maxOf(x.stat) - y.need / maxOf(y.stat)).indexOf(a) }))
    .map(a => ({ id: `${a.stat}_${a.need}`, name: a.name, desc: a.desc, stat: a.stat, need: a.need, skin: skins[a.rank] }));
}
const ACH_SKINS = SKINS.filter(s => s.src === 'ach' && s.id < 200).sort((a, b) => a.tier - b.tier || a.id - b.id).map(s => s.id);
const ACH_SKINS2 = SKINS.filter(s => s.src === 'ach' && s.id >= 200).sort((a, b) => a.tier - b.tier || a.id - b.id).map(s => s.id);
/** 実績80個。1つ達成するごとに専用スキンが1つもらえる（難しい実績ほど珍しい柄）。30個はペットももらえる */
export const ACHIEVEMENTS: Achievement[] = [...ranked(ACH_RAW, ACH_SKINS), ...ranked(ACH_RAW2, ACH_SKINS2)];
/** スキンの手に入れ方（画面の説明用） */
export function skinHow(id: number): string {
  const s = skinDef(id); if (!s) return '';
  if (s.src === 'level') return `レベル${skinLevel(id)}の報酬（すでにそのレベルなら自動でもらえます）`;
  if (s.src === 'shop') return `トレーディングポストの「スキン・ペット」で ${skinPrice(id).toLocaleString()} クレジット（日替わりの品ぞろえに並んだ日だけ）`;
  if (s.src === 'ach') { const a = ACHIEVEMENTS.find(x => x.skin === id); return a ? `実績「${a.name}」（${a.desc}）` : '実績'; }
  return `敵・ボス・宝箱からまれにドロップ（${['よく出る', 'ふつう', '少ない', 'まれ', 'とてもまれ'][s.tier]}）`;
}

/** 曳光弾（弾の色）が付くか・撃墜エフェクトや出撃エフェクトが付くか */
export const hasTracer = (id: number | undefined) => id !== undefined && id >= 0 && (skinDef(id)?.tier ?? 0) >= 3;
export const isMythic = (id: number | undefined) => id !== undefined && id >= 0 && (skinDef(id)?.tier ?? 0) >= 4;

// ---------------- ペット ----------------
/**
 * 機体についてくるペット（150種 = 形30 × 色違い5）。攻略・戦闘には何の効果もない見た目だけのもの。
 * 色違いの番号がそのままレア度（0コモン〜4ミシック）。レア度が高いほど動きやエフェクトが増える。
 * 手に入れ方: レベル報酬50・実績30・ショップ70
 */
export type PetShape = 'quad' | 'eye' | 'ufo' | 'probe' | 'wing' | 'slime' | 'grey' | 'squid' | 'cyclops' | 'jelly'
  | 'cube' | 'tv' | 'heli' | 'mech' | 'orbbot' | 'star' | 'comet' | 'koi' | 'owl' | 'dragon'
  | 'airship' | 'gearbot' | 'turtle' | 'manta' | 'beetle' | 'sprite' | 'crab' | 'whale' | 'tank' | 'moth'
  | 'core' | 'cleaner' | 'peeper' | 'axolotl' | 'fox' | 'cat' | 'robodog' | 'balloon' | 'zeppelin' | 'sailship'
  | 'rocket' | 'satellite' | 'amoeba' | 'tardigrade' | 'spore' | 'eel' | 'nautilus' | 'bat' | 'snail' | 'golem'
  | 'wisp' | 'mushroom' | 'octo' | 'horned' | 'hamster' | 'bee' | 'monitor' | 'drill' | 'holo' | 'penguin';
/** 性格: ほかのペットと会った時のふるまいが変わる */
export type PetTrait = 'friendly' | 'playful' | 'brave' | 'grumpy' | 'shy' | 'curious' | 'lazy';
export const TRAIT_JA: Record<PetTrait, string> = { friendly: 'なかよし', playful: 'やんちゃ', brave: '勇敢', grumpy: 'おこりんぼ', shy: 'はずかしがり', curious: '好奇心旺盛', lazy: 'のんびり' };
export const TRAIT_DESC: Record<PetTrait, string> = {
  friendly: 'ほかのペットとすぐ仲良くなって、くっついてくるくる回る', playful: 'ほかのペットを見つけると追いかけっこを始める',
  brave: 'ほかのペットに勝負を挑む。たいてい勝つ', grumpy: 'すぐ怒ってけんかになる。負けると泣いて逃げる',
  shy: 'ほかのペットが来ると、機体の後ろに隠れてのぞく', curious: 'ほかのペットの周りをぐるぐる回って調べる', lazy: 'ほかのペットがいてもあまり気にせず、よく昼寝する',
};
/** 動き方: follow=後ろをついてくる orbit=周りを回る hover=斜め後ろに浮かぶ bob=はねる zip=すばやく飛び回る drift=ゆったり漂う */
export type PetMotion = 'follow' | 'orbit' | 'hover' | 'bob' | 'zip' | 'drift';
export interface PetKind { id: PetShape; name: string; cat: 'ドローン' | '宇宙人' | 'ロボット' | '宇宙生物' | '飛行船'; motion: PetMotion; hue: number; desc: string; trait: PetTrait }
export const PET_KINDS: PetKind[] = [
  { id: 'quad', name: 'クアッドドローン', cat: 'ドローン', motion: 'hover', hue: 200, desc: '4つのプロペラで機体の斜め後ろにぴたりと浮かぶ', trait: 'curious' },
  { id: 'eye', name: 'アイボール', cat: 'ドローン', motion: 'orbit', hue: 0, desc: '大きな目玉のついた監視ドローン。きょろきょろと周りを回る', trait: 'curious' },
  { id: 'ufo', name: 'ミニUFO', cat: '宇宙人', motion: 'zip', hue: 120, desc: '小さな空飛ぶ円盤。ジグザグにすばやく飛び回る', trait: 'playful' },
  { id: 'probe', name: '探査プローブ', cat: 'ドローン', motion: 'orbit', hue: 45, desc: '太陽電池の翼を広げた探査機。ゆっくり周りを回って観測する', trait: 'shy' },
  { id: 'wing', name: 'ウィングビット', cat: 'ドローン', motion: 'follow', hue: 30, desc: '自機の軌跡をなぞってついてくる、小さな随伴機', trait: 'brave' },
  { id: 'slime', name: 'スペーススライム', cat: '宇宙人', motion: 'bob', hue: 150, desc: 'ぷるぷる弾む宇宙のスライム。何でも食べるらしい', trait: 'friendly' },
  { id: 'grey', name: 'リトルグレイ', cat: '宇宙人', motion: 'hover', hue: 100, desc: '大きな頭と黒い目の小さな宇宙人。宇宙服がちょっと大きい', trait: 'shy' },
  { id: 'squid', name: 'コズミックイカ', cat: '宇宙人', motion: 'follow', hue: 300, desc: '星の海を泳ぐイカ。足をなびかせてついてくる', trait: 'playful' },
  { id: 'cyclops', name: 'ひとつ目くん', cat: '宇宙人', motion: 'bob', hue: 270, desc: 'ひとつ目の毛玉の宇宙人。まばたきが多い', trait: 'grumpy' },
  { id: 'jelly', name: 'ソラクラゲ', cat: '宇宙生物', motion: 'drift', hue: 190, desc: '宇宙をただようクラゲ。ほのかに光りながらゆったりついてくる', trait: 'lazy' },
  { id: 'cube', name: 'キューブボット', cat: 'ロボット', motion: 'orbit', hue: 220, desc: '箱型の小さなロボット。回りながら顔の画面で表情を変える', trait: 'curious' },
  { id: 'tv', name: 'モニターボット', cat: 'ロボット', motion: 'hover', hue: 160, desc: '古いテレビの顔をしたロボット。画面に映る顔がかわいい', trait: 'friendly' },
  { id: 'heli', name: 'プロペラボット', cat: 'ロボット', motion: 'hover', hue: 15, desc: '頭のプロペラで飛ぶ丸いロボット', trait: 'playful' },
  { id: 'mech', name: 'ミニメカ', cat: 'ロボット', motion: 'follow', hue: 210, desc: '手のひらサイズの人型メカ。背中のブースターでついてくる', trait: 'brave' },
  { id: 'orbbot', name: 'まるボット', cat: 'ロボット', motion: 'bob', hue: 50, desc: 'まんまるの体にアンテナが1本。うれしいと跳ねる', trait: 'friendly' },
  { id: 'star', name: 'ほしのこ', cat: '宇宙生物', motion: 'orbit', hue: 55, desc: '星のかけらから生まれた子。くるくる回ってきらきら光る', trait: 'friendly' },
  { id: 'comet', name: 'コメットテイル', cat: '宇宙生物', motion: 'zip', hue: 195, desc: '小さな彗星。長い尾を引いて飛び回る', trait: 'playful' },
  { id: 'koi', name: '宇宙鯉', cat: '宇宙生物', motion: 'follow', hue: 10, desc: '天の川を泳いできた鯉。ひれをなびかせて泳ぐ', trait: 'lazy' },
  { id: 'owl', name: 'スターフクロウ', cat: '宇宙生物', motion: 'hover', hue: 35, desc: '星を見張るフクロウ。羽ばたいて斜め後ろを飛ぶ', trait: 'grumpy' },
  { id: 'dragon', name: 'ちびドラゴン', cat: '宇宙生物', motion: 'follow', hue: 0, desc: '小さな竜の子ども。ときどき小さな火をふく', trait: 'brave' },
  // ---- 追加の10種（id 100〜149） ----
  { id: 'airship', name: 'ミニ飛行船', cat: '飛行船', motion: 'drift', hue: 30, desc: '気球とゴンドラの小さな飛行船。プロペラを回してのんびり航行する', trait: 'lazy' },
  { id: 'gearbot', name: 'ぜんまいロボ', cat: 'ロボット', motion: 'follow', hue: 40, desc: '背中のぜんまいで動く機械仕掛けのロボット。歯車がカチカチ回る', trait: 'brave' },
  { id: 'turtle', name: '星甲ガメ', cat: '宇宙生物', motion: 'drift', hue: 150, desc: '背中の甲羅に結晶が生えた宇宙のカメ。ゆっくり泳ぐ', trait: 'lazy' },
  { id: 'manta', name: '星海マンタ', cat: '宇宙生物', motion: 'follow', hue: 220, desc: '光る模様のマンタ。大きなひれで星の海を舞う', trait: 'friendly' },
  { id: 'beetle', name: '鉱石コガネ', cat: '宇宙生物', motion: 'bob', hue: 45, desc: '背中に鉱石を背負った甲虫。小惑星をかじって生きている', trait: 'grumpy' },
  { id: 'sprite', name: '星雲の精', cat: '宇宙生物', motion: 'zip', hue: 280, desc: '星雲のガスから生まれた小さな精。光の尾を引いて飛び回る', trait: 'shy' },
  { id: 'crab', name: 'アステロイドガニ', cat: '宇宙生物', motion: 'bob', hue: 10, desc: '岩の甲羅のカニ。大きなはさみを振り回す', trait: 'grumpy' },
  { id: 'whale', name: 'ちびソラクジラ', cat: '宇宙生物', motion: 'drift', hue: 205, desc: '宇宙を泳ぐ小さなクジラ。ときどき光の潮をふく', trait: 'friendly' },
  { id: 'tank', name: 'ホバー戦車', cat: 'ロボット', motion: 'follow', hue: 100, desc: '浮いて走る小さな戦車ロボ。砲塔をくるくる回す', trait: 'brave' },
  { id: 'moth', name: '光虫ガ', cat: '宇宙生物', motion: 'zip', hue: 50, desc: '光る鱗粉をまく蛾。明るいものに寄っていく', trait: 'curious' },
  // ---- 追加の30種（id 150〜299） ----
  { id: 'core', name: 'コアシェル', cat: 'ドローン', motion: 'hover', hue: 190, desc: '浮かぶ装甲片が光るコアを包む小型AI。話しかけるように光る', trait: 'curious' },
  { id: 'cleaner', name: 'お掃除ディスク', cat: 'ロボット', motion: 'follow', hue: 0, desc: '円盤型の清掃ロボ。宇宙ゴミを吸いこみながらついてくる', trait: 'friendly' },
  { id: 'peeper', name: 'ギョロメ魚', cat: '宇宙生物', motion: 'zip', hue: 30, desc: '体の半分が目の小さな魚。何でもじっと見つめる', trait: 'curious' },
  { id: 'axolotl', name: 'ソラウーパー', cat: '宇宙生物', motion: 'follow', hue: 330, desc: 'えらのふさふさした宇宙のウーパールーパー。いつもにこにこ', trait: 'lazy' },
  { id: 'fox', name: '星狐', cat: '宇宙生物', motion: 'follow', hue: 25, desc: '星雲の尾を持つ狐。尾の先から星屑がこぼれる', trait: 'playful' },
  { id: 'cat', name: 'ヘルメットねこ', cat: '宇宙生物', motion: 'hover', hue: 35, desc: '宇宙服のヘルメットをかぶった猫。気まぐれでマイペース', trait: 'grumpy' },
  { id: 'robodog', name: 'ロボわん', cat: 'ロボット', motion: 'follow', hue: 210, desc: '耳がアンテナのロボット犬。しっぽを振ってついてくる', trait: 'brave' },
  { id: 'balloon', name: '熱気球ポッド', cat: '飛行船', motion: 'drift', hue: 15, desc: 'バーナーの火でふわふわ浮く小さな気球', trait: 'lazy' },
  { id: 'zeppelin', name: '鋼鉄ツェッペリン', cat: '飛行船', motion: 'drift', hue: 210, desc: '装甲板で覆われた硬式飛行船。小さな砲塔つき', trait: 'brave' },
  { id: 'sailship', name: '星帆船', cat: '飛行船', motion: 'follow', hue: 35, desc: '光の帆に星の風を受けて進む帆船', trait: 'curious' },
  { id: 'rocket', name: 'ちびロケット', cat: '飛行船', motion: 'zip', hue: 0, desc: 'まるい窓のついた昔ながらのロケット。元気に飛び回る', trait: 'playful' },
  { id: 'satellite', name: 'スプートニク', cat: 'ドローン', motion: 'orbit', hue: 45, desc: 'アンテナを4本伸ばした丸い人工衛星。ピッ、ピッと信号を送る', trait: 'shy' },
  { id: 'amoeba', name: 'ぷよアメーバ', cat: '宇宙生物', motion: 'bob', hue: 120, desc: '透き通った体の中に核が浮かぶ単細胞生物', trait: 'friendly' },
  { id: 'tardigrade', name: 'ソラクマムシ', cat: '宇宙生物', motion: 'bob', hue: 20, desc: '真空でも平気なクマムシ。むちむちの足でもがく', trait: 'brave' },
  { id: 'spore', name: '胞子ふわり', cat: '宇宙生物', motion: 'drift', hue: 80, desc: '異星の森から飛んできた胞子。ふわふわ漂う', trait: 'shy' },
  { id: 'eel', name: 'イナズマウナギ', cat: '宇宙生物', motion: 'follow', hue: 55, desc: '体に電気をためたウナギ。怒るとビリビリ光る', trait: 'grumpy' },
  { id: 'nautilus', name: '星オウムガイ', cat: '宇宙生物', motion: 'drift', hue: 25, desc: 'うずまきの殻を持つ古代の生き物。殻の中で光が回る', trait: 'lazy' },
  { id: 'bat', name: '星影コウモリ', cat: '宇宙生物', motion: 'zip', hue: 270, desc: '暗い宙域に住むコウモリ。大きな耳で電波を聞く', trait: 'shy' },
  { id: 'snail', name: '隕石カタツムリ', cat: '宇宙生物', motion: 'bob', hue: 30, desc: '隕石の殻を背負ったカタツムリ。光る跡を残す', trait: 'lazy' },
  { id: 'golem', name: 'ちびゴーレム', cat: '宇宙生物', motion: 'follow', hue: 200, desc: '小惑星のかけらが集まって動き出した岩の子', trait: 'brave' },
  { id: 'wisp', name: 'ひのたま', cat: '宇宙生物', motion: 'zip', hue: 20, desc: '恒星の炎から生まれた、ゆらめく火の精', trait: 'playful' },
  { id: 'mushroom', name: 'キノコ星人', cat: '宇宙人', motion: 'bob', hue: 275, desc: '光るかさを持つキノコの宇宙人。胞子でごあいさつ', trait: 'friendly' },
  { id: 'octo', name: 'タコ星人', cat: '宇宙人', motion: 'hover', hue: 330, desc: '吸盤の足で器用に機械をいじる、ゴーグルのタコ宇宙人', trait: 'playful' },
  { id: 'horned', name: 'ツノ星人', cat: '宇宙人', motion: 'hover', hue: 160, desc: '頭に2本のツノがある宇宙人。ツノの先が光る', trait: 'grumpy' },
  { id: 'hamster', name: 'ボールハムスター', cat: '宇宙生物', motion: 'follow', hue: 35, desc: '透明なボールに入って転がるハムスター', trait: 'playful' },
  { id: 'bee', name: 'メカバチ', cat: 'ドローン', motion: 'zip', hue: 48, desc: '花粉の代わりにエネルギーを集める蜂型ドローン', trait: 'brave' },
  { id: 'monitor', name: 'ガイドスフィア', cat: 'ドローン', motion: 'orbit', hue: 200, desc: 'ひとつ目の案内球。ぶつぶつ独り言を言いながら回る', trait: 'curious' },
  { id: 'drill', name: 'ドリルモグラ', cat: 'ロボット', motion: 'follow', hue: 30, desc: '鼻先のドリルで小惑星を掘るモグラ型ロボット', trait: 'grumpy' },
  { id: 'holo', name: 'ホロちゃん', cat: 'ロボット', motion: 'hover', hue: 180, desc: 'ホログラムでできた小さなAI。ときどき映像が乱れる', trait: 'shy' },
  { id: 'penguin', name: 'ソラペンギン', cat: '宇宙生物', motion: 'bob', hue: 210, desc: '宇宙服を着たペンギン。よちよちついてくる', trait: 'friendly' },
];
/** 色違い5つ（番号＝レア度）。h = 色相（-1 は形ごとの基本の色） */
export const PET_VARIANTS = [
  { name: 'スタンダード', h: -1, s: 45, l: 55 },
  { name: 'アクア', h: 186, s: 75, l: 55 },
  { name: 'ネオン', h: 305, s: 95, l: 62 },
  { name: 'サンフレア', h: 38, s: 95, l: 56 },
  { name: 'ギャラクシー', h: 252, s: 80, l: 52 },
] as const;
export interface PetDef { id: number; kind: PetShape; name: string; kindName: string; v: number; tier: number; src: 'level' | 'ach' | 'shop'; motion: PetMotion; hue: number; s: number; l: number; trait: PetTrait }
/** id = 形の番号×5 + 色違いの番号 */
export const PETS: PetDef[] = PET_KINDS.flatMap((k, ki) => PET_VARIANTS.map((v, vi) => ({
  id: ki * 5 + vi, kind: k.id, name: `${k.name}「${v.name}」`, kindName: k.name, v: vi, tier: vi,
  // 元の20種: コモン=レベル、レア=ショップ、エピック=レベル(偶数の形)と実績(奇数の形)、レジェンダリー=実績、ミシック=ショップ
  // 追加の10種: コモンとエピック=レベル、それ以外=ショップ。さらに追加の30種: コモン=レベル、それ以外=ショップ
  src: (ki >= 30 ? (vi === 0 ? 'level' : 'shop') : ki >= 20 ? (vi === 0 || vi === 2 ? 'level' : 'shop') : vi === 0 ? 'level' : vi === 1 ? 'shop' : vi === 2 ? (ki % 2 ? 'ach' : 'level') : vi === 3 ? 'ach' : 'shop') as PetDef['src'],
  motion: k.motion, hue: v.h < 0 ? k.hue : v.h, s: v.s, l: v.l, trait: k.trait,
})));
export const petDef = (id: number) => (id >= 0 && id < PETS.length ? PETS[id] : undefined);
export const PET_TIER_PERKS: string[] = ['ついてくる', '＋光る目・ランプの点滅', '＋小さな光の粒', '＋光のオーラと光の航跡', '＋七色にきらめく星の航跡'];
/** レベル報酬のペット（30匹）。Lv2 から Lv99 の間に順番に */
export const LEVEL_PETS = PETS.filter(p => p.src === 'level' && p.id < 100).sort((a, b) => a.tier - b.tier || a.id - b.id).map(p => p.id);
export const levelOfPet = (i: number) => 2 + Math.floor((i * 97) / 29);
/** 追加のレベル報酬のペット（20匹）。Lv4 から Lv98 の間に */
export const LEVEL_PETS2 = PETS.filter(p => p.src === 'level' && p.id >= 100 && p.id < 150).sort((a, b) => a.tier - b.tier || a.id - b.id).map(p => p.id);
export const levelOfPet2 = (i: number) => 4 + Math.floor((i * 94) / 19) + (i % 2);
/** さらに追加のレベル報酬のペット（30匹）。Lv3 から Lv97 の間に */
export const LEVEL_PETS3 = PETS.filter(p => p.src === 'level' && p.id >= 150).map(p => p.id);
export const levelOfPet3 = (i: number) => 3 + Math.floor((i * 94) / 29);
export const levelPetsAt = (lv: number) => [...LEVEL_PETS.filter((_, i) => levelOfPet(i) === lv), ...LEVEL_PETS2.filter((_, i) => levelOfPet2(i) === lv), ...LEVEL_PETS3.filter((_, i) => levelOfPet3(i) === lv)];
/** 実績でもらえるペット（30匹）: 80個の実績を難しさ順に並べ、30個に割り当てる（簡単な方にエピック、難しい方にレジェンダリー） */
{
  const pets = PETS.filter(p => p.src === 'ach').sort((a, b) => a.tier - b.tier || a.id - b.id).map(p => p.id);
  const score = (a: Achievement) => { const same = ACHIEVEMENTS.filter(x => x.stat === a.stat); return (same.filter(x => x.need <= a.need).length) / same.length + a.need / Math.max(...same.map(x => x.need)); };
  const order = [...ACHIEVEMENTS].sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id));
  for (let k = 0; k < pets.length; k++) order[Math.round((k * (order.length - 1)) / (pets.length - 1))].pet = pets[k];
}
/** ショップの値段 */
export const PET_PRICE = [0, 1500, 4000, 12000, 30000] as const;
export const SHOP_PETS = PETS.filter(p => p.src === 'shop').map(p => p.id);
export const petPrice = (id: number) => { const p = petDef(id); return p && p.src === 'shop' ? PET_PRICE[p.tier] : 0; };
export function petLevel(id: number) { const i = LEVEL_PETS.indexOf(id); if (i >= 0) return levelOfPet(i); const j = LEVEL_PETS2.indexOf(id); if (j >= 0) return levelOfPet2(j); const k = LEVEL_PETS3.indexOf(id); return k >= 0 ? levelOfPet3(k) : undefined; }
/** ペットの手に入れ方（画面の説明用） */
export function petHow(id: number): string {
  const p = petDef(id); if (!p) return '';
  if (p.src === 'level') return `レベル${petLevel(id)}の報酬（すでにそのレベルなら自動でもらえます）`;
  if (p.src === 'ach') { const a = ACHIEVEMENTS.find(x => x.pet === id); return a ? `実績「${a.name}」（${a.desc}）` : '実績'; }
  return `トレーディングポストの「スキン・ペット」で ${petPrice(id).toLocaleString()} クレジット（日替わりの品ぞろえに並んだ日だけ）`;
}

// ---------------- ペットのアクセサリー ----------------
/**
 * ペットに付けるアクセサリー（見た目だけ）。50のデザイン×4色＝200種（後半の25デザインは、剣やステッキなど持たせる物が中心）。
 * id = デザインの番号×4 + 色の番号。色の番号がそのままレア度（0コモン〜3レジェンダリー）。
 * 手に入れ方: コモン=レベル報酬50・レア/エピック=ショップ100・レジェンダリー=実績50
 */
export type AccSpot = '頭' | '顔' | '首' | '背中' | 'そば' | '持ち物';
export interface AccBase { id: string; name: string; spot: AccSpot; hue: number; desc: string; /** 形の仲間（絵の描き方） */ fam?: string; p?: string }
export const ACC_BASES: AccBase[] = [
  { id: 'ribbon', name: 'リボン', spot: '頭', hue: 340, desc: 'ちょうちょ結びの大きなリボン' },
  { id: 'crown', name: '王冠', spot: '頭', hue: 45, desc: '宝石をはめた小さな王冠' },
  { id: 'tophat', name: 'シルクハット', spot: '頭', hue: 230, desc: '帯のついた紳士の帽子' },
  { id: 'wizard', name: '魔法使いの帽子', spot: '頭', hue: 270, desc: '星の模様のとんがり帽子' },
  { id: 'cap', name: 'キャップ', spot: '頭', hue: 210, desc: 'つばのある野球帽' },
  { id: 'beanie', name: 'ニット帽', spot: '頭', hue: 10, desc: 'ぽんぽん付きのあったか帽子' },
  { id: 'catears', name: 'ネコ耳', spot: '頭', hue: 20, desc: 'ネコの耳のカチューシャ' },
  { id: 'flower', name: '花かざり', spot: '頭', hue: 320, desc: '5枚の花びらの髪かざり' },
  { id: 'halo', name: '天使の輪', spot: '頭', hue: 50, desc: '頭の上に浮かぶ光の輪' },
  { id: 'horns', name: '小悪魔の角', spot: '頭', hue: 0, desc: '2本の小さな角' },
  { id: 'bowtie', name: '蝶ネクタイ', spot: '首', hue: 0, desc: 'きちんとした蝶ネクタイ' },
  { id: 'scarf', name: 'マフラー', spot: '首', hue: 200, desc: 'しま模様の長いマフラー' },
  { id: 'necklace', name: '真珠のネックレス', spot: '首', hue: 300, desc: 'まんまるの真珠をつないだ首かざり' },
  { id: 'bell', name: '鈴の首輪', spot: '首', hue: 50, desc: 'ちりんと鳴る鈴の首輪' },
  { id: 'roundglasses', name: '丸めがね', spot: '顔', hue: 30, desc: 'まるいレンズのめがね' },
  { id: 'sunglasses', name: 'サングラス', spot: '顔', hue: 200, desc: 'かっこいい黒いサングラス' },
  { id: 'monocle', name: '片めがね', spot: '顔', hue: 45, desc: '鎖のついた片めがね' },
  { id: 'goggles', name: 'パイロットゴーグル', spot: '顔', hue: 25, desc: 'ベルトのついた飛行用ゴーグル' },
  { id: 'heartant', name: 'ハートのアンテナ', spot: '頭', hue: 340, desc: 'ハートがゆれるカチューシャ' },
  { id: 'propcap', name: 'プロペラ帽', spot: '頭', hue: 120, desc: 'てっぺんでプロペラが回る帽子' },
  { id: 'angelwings', name: '天使の羽', spot: '背中', hue: 200, desc: 'ふわふわの白い羽' },
  { id: 'batwings', name: 'こうもりの羽', spot: '背中', hue: 280, desc: 'とがった小さな羽' },
  { id: 'balloon', name: '風船', spot: 'そば', hue: 0, desc: 'ひもでつないだハートの風船' },
  { id: 'starpin', name: '星のピン', spot: '頭', hue: 50, desc: 'きらきら光る星のピン' },
  { id: 'headphones', name: 'ヘッドホン', spot: '頭', hue: 190, desc: '大きなヘッドホン' },
  // ---- 追加の25デザイン（持たせる物が中心。id 100〜199） ----
  { id: 'wand', name: '魔法のステッキ', spot: '持ち物', hue: 320, desc: '先に星がついた魔法少女のステッキ' },
  { id: 'sword', name: '勇者の剣', spot: '持ち物', hue: 210, desc: 'つばに宝石をはめた片手剣' },
  { id: 'saber', name: 'ビームサーベル', spot: '持ち物', hue: 190, desc: '光の刃が伸びる剣' },
  { id: 'shield', name: '紋章の盾', spot: '持ち物', hue: 220, desc: '星の紋章が入った丸い盾' },
  { id: 'trident', name: '三叉の槍', spot: '持ち物', hue: 180, desc: '海の王の三つまたの槍' },
  { id: 'hammer', name: 'ピコピコハンマー', spot: '持ち物', hue: 0, desc: 'たたくとピコッと鳴るおもちゃのハンマー' },
  { id: 'raygun', name: '光線銃', spot: '持ち物', hue: 120, desc: 'レトロな宇宙の光線銃' },
  { id: 'bow', name: '星の弓', spot: '持ち物', hue: 40, desc: '星の矢をつがえた弓' },
  { id: 'scythe', name: '月の鎌', spot: '持ち物', hue: 260, desc: '三日月の刃の大きな鎌' },
  { id: 'staff', name: '賢者の杖', spot: '持ち物', hue: 30, desc: '先に宝玉が浮かぶ木の杖' },
  { id: 'bouquet', name: '花束', spot: '持ち物', hue: 340, desc: 'リボンで束ねた小さな花束' },
  { id: 'lollipop', name: 'ぺろぺろキャンディ', spot: '持ち物', hue: 330, desc: 'うずまきの大きなキャンディ' },
  { id: 'icecream', name: 'アイスクリーム', spot: '持ち物', hue: 20, desc: '2段重ねのアイス' },
  { id: 'umbrella', name: '傘', spot: '持ち物', hue: 200, desc: 'ふちにフリルのついた傘' },
  { id: 'lantern', name: 'ランタン', spot: '持ち物', hue: 40, desc: 'あたたかい光のランタン' },
  { id: 'spellbook', name: '魔導書', spot: '持ち物', hue: 270, desc: '光る紋様の分厚い本' },
  { id: 'flag', name: '旗', spot: '持ち物', hue: 0, desc: '星のマークの小さな旗' },
  { id: 'guitar', name: 'ギター', spot: '持ち物', hue: 20, desc: '小さなアコースティックギター' },
  { id: 'mic', name: 'マイク', spot: '持ち物', hue: 300, desc: 'キラキラのスタンドマイク' },
  { id: 'teacup', name: 'ティーカップ', spot: '持ち物', hue: 190, desc: '湯気の立つティーカップ' },
  { id: 'gift', name: 'プレゼント', spot: '持ち物', hue: 350, desc: 'リボンをかけたプレゼントの箱' },
  { id: 'wrench', name: 'スパナ', spot: '持ち物', hue: 210, desc: '整備士の大きなスパナ' },
  { id: 'magnifier', name: '虫めがね', spot: '持ち物', hue: 35, desc: '探偵の虫めがね' },
  { id: 'piratehat', name: '海賊帽', spot: '頭', hue: 0, desc: 'ドクロのマークの三角帽' },
  { id: 'hachimaki', name: 'はちまき', spot: '頭', hue: 0, desc: '気合いの入ったはちまき' },
  // ---- さらに追加の175デザイン（id 200〜899）: ステッキ・剣・槍・斧・銃・杖・盾・食べ物・飲み物・楽器・おもちゃ・道具・花・小物・帽子・めがね・首かざり・羽・浮かぶ物 ----
  { id: 'f_wand_heart', name: 'ハートのステッキ', spot: '持ち物', hue: 340, desc: 'ハートのステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'heart' },
  { id: 'f_wand_moon', name: '三日月のステッキ', spot: '持ち物', hue: 50, desc: '三日月のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'moon' },
  { id: 'f_wand_crystal', name: '水晶のステッキ', spot: '持ち物', hue: 190, desc: '水晶のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'crystal' },
  { id: 'f_wand_orb', name: '宝玉のステッキ', spot: '持ち物', hue: 280, desc: '宝玉のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'orb' },
  { id: 'f_wand_flower', name: 'お花のステッキ', spot: '持ち物', hue: 320, desc: 'お花のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'flower' },
  { id: 'f_wand_snow', name: '雪の結晶のステッキ', spot: '持ち物', hue: 200, desc: '雪の結晶のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'snow' },
  { id: 'f_wand_bell', name: '鈴のステッキ', spot: '持ち物', hue: 45, desc: '鈴のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'bell' },
  { id: 'f_wand_sun', name: 'お日さまのステッキ', spot: '持ち物', hue: 30, desc: 'お日さまのステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'sun' },
  { id: 'f_wand_ribbon', name: 'リボンのステッキ', spot: '持ち物', hue: 340, desc: 'リボンのステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'ribbon' },
  { id: 'f_wand_clover', name: 'クローバーのステッキ', spot: '持ち物', hue: 120, desc: 'クローバーのステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'clover' },
  { id: 'f_wand_diamond', name: 'ダイヤのステッキ', spot: '持ち物', hue: 190, desc: 'ダイヤのステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'diamond' },
  { id: 'f_wand_rainbow', name: '虹のステッキ', spot: '持ち物', hue: 0, desc: '虹のステッキ。先に飾りのついたステッキ', fam: 'wand', p: 'rainbow' },
  { id: 'f_sword_dagger', name: '短剣', spot: '持ち物', hue: 210, desc: '短剣。ペットにも持てる小さな剣', fam: 'sword', p: 'dagger' },
  { id: 'f_sword_broad', name: '大剣', spot: '持ち物', hue: 210, desc: '大剣。ペットにも持てる小さな剣', fam: 'sword', p: 'broad' },
  { id: 'f_sword_curved', name: '曲刀', spot: '持ち物', hue: 40, desc: '曲刀。ペットにも持てる小さな剣', fam: 'sword', p: 'curved' },
  { id: 'f_sword_rapier', name: 'レイピア', spot: '持ち物', hue: 220, desc: 'レイピア。ペットにも持てる小さな剣', fam: 'sword', p: 'rapier' },
  { id: 'f_sword_katana', name: '刀', spot: '持ち物', hue: 0, desc: '刀。ペットにも持てる小さな剣', fam: 'sword', p: 'katana' },
  { id: 'f_sword_jagged', name: 'ギザギザの剣', spot: '持ち物', hue: 270, desc: 'ギザギザの剣。ペットにも持てる小さな剣', fam: 'sword', p: 'jagged' },
  { id: 'f_sword_flame', name: '炎の剣', spot: '持ち物', hue: 15, desc: '炎の剣。ペットにも持てる小さな剣', fam: 'sword', p: 'flame' },
  { id: 'f_sword_ice', name: '氷の剣', spot: '持ち物', hue: 195, desc: '氷の剣。ペットにも持てる小さな剣', fam: 'sword', p: 'ice' },
  { id: 'f_sword_wood', name: '木刀', spot: '持ち物', hue: 30, desc: '木刀。ペットにも持てる小さな剣', fam: 'sword', p: 'wood' },
  { id: 'f_sword_crystal', name: '水晶の剣', spot: '持ち物', hue: 300, desc: '水晶の剣。ペットにも持てる小さな剣', fam: 'sword', p: 'crystal' },
  { id: 'f_sword_twin', name: '双剣', spot: '持ち物', hue: 180, desc: '双剣。ペットにも持てる小さな剣', fam: 'sword', p: 'twin' },
  { id: 'f_sword_star', name: '星の剣', spot: '持ち物', hue: 50, desc: '星の剣。ペットにも持てる小さな剣', fam: 'sword', p: 'star' },
  { id: 'f_pole_spear', name: '槍', spot: '持ち物', hue: 210, desc: '槍。長い柄の武器', fam: 'pole', p: 'spear' },
  { id: 'f_pole_naginata', name: '薙刀', spot: '持ち物', hue: 0, desc: '薙刀。長い柄の武器', fam: 'pole', p: 'naginata' },
  { id: 'f_pole_halberd', name: 'ハルバード', spot: '持ち物', hue: 220, desc: 'ハルバード。長い柄の武器', fam: 'pole', p: 'halberd' },
  { id: 'f_pole_starspear', name: '星の槍', spot: '持ち物', hue: 50, desc: '星の槍。長い柄の武器', fam: 'pole', p: 'starspear' },
  { id: 'f_pole_bolt', name: '稲妻の槍', spot: '持ち物', hue: 55, desc: '稲妻の槍。長い柄の武器', fam: 'pole', p: 'bolt' },
  { id: 'f_pole_fork', name: '大きなフォーク', spot: '持ち物', hue: 200, desc: '大きなフォーク。長い柄の武器', fam: 'pole', p: 'fork' },
  { id: 'f_axe_hand', name: '手斧', spot: '持ち物', hue: 20, desc: '手斧。力自慢の道具', fam: 'axe', p: 'hand' },
  { id: 'f_axe_battle', name: '両刃の斧', spot: '持ち物', hue: 210, desc: '両刃の斧。力自慢の道具', fam: 'axe', p: 'battle' },
  { id: 'f_axe_war', name: '戦鎚', spot: '持ち物', hue: 220, desc: '戦鎚。力自慢の道具', fam: 'axe', p: 'war' },
  { id: 'f_axe_pick', name: 'つるはし', spot: '持ち物', hue: 30, desc: 'つるはし。力自慢の道具', fam: 'axe', p: 'pick' },
  { id: 'f_axe_shovel', name: 'スコップ', spot: '持ち物', hue: 120, desc: 'スコップ。力自慢の道具', fam: 'axe', p: 'shovel' },
  { id: 'f_gun_blaster', name: 'ブラスター', spot: '持ち物', hue: 200, desc: 'ブラスター。宇宙の射撃武器（見た目だけ）', fam: 'gun', p: 'blaster' },
  { id: 'f_gun_rifle', name: 'レーザーライフル', spot: '持ち物', hue: 170, desc: 'レーザーライフル。宇宙の射撃武器（見た目だけ）', fam: 'gun', p: 'rifle' },
  { id: 'f_gun_water', name: '水鉄砲', spot: '持ち物', hue: 190, desc: '水鉄砲。宇宙の射撃武器（見た目だけ）', fam: 'gun', p: 'water' },
  { id: 'f_gun_bubble', name: 'シャボン玉銃', spot: '持ち物', hue: 300, desc: 'シャボン玉銃。宇宙の射撃武器（見た目だけ）', fam: 'gun', p: 'bubble' },
  { id: 'f_gun_cannon', name: 'ハンドキャノン', spot: '持ち物', hue: 30, desc: 'ハンドキャノン。宇宙の射撃武器（見た目だけ）', fam: 'gun', p: 'cannon' },
  { id: 'f_staff_moon', name: '月の杖', spot: '持ち物', hue: 240, desc: '月の杖。不思議な力の宿る杖', fam: 'staff', p: 'moon' },
  { id: 'f_staff_sun', name: '太陽の杖', spot: '持ち物', hue: 35, desc: '太陽の杖。不思議な力の宿る杖', fam: 'staff', p: 'sun' },
  { id: 'f_staff_thunder', name: '雷の杖', spot: '持ち物', hue: 55, desc: '雷の杖。不思議な力の宿る杖', fam: 'staff', p: 'thunder' },
  { id: 'f_staff_snow', name: '雪の杖', spot: '持ち物', hue: 195, desc: '雪の杖。不思議な力の宿る杖', fam: 'staff', p: 'snow' },
  { id: 'f_staff_branch', name: '木の枝', spot: '持ち物', hue: 100, desc: '木の枝。不思議な力の宿る杖', fam: 'staff', p: 'branch' },
  { id: 'f_staff_crystal', name: '水晶の杖', spot: '持ち物', hue: 290, desc: '水晶の杖。不思議な力の宿る杖', fam: 'staff', p: 'crystal' },
  { id: 'f_shield_round', name: '丸い盾', spot: '持ち物', hue: 30, desc: '丸い盾。身を守る盾', fam: 'shield', p: 'round' },
  { id: 'f_shield_kite', name: 'カイトシールド', spot: '持ち物', hue: 210, desc: 'カイトシールド。身を守る盾', fam: 'shield', p: 'kite' },
  { id: 'f_shield_heart', name: 'ハートの盾', spot: '持ち物', hue: 340, desc: 'ハートの盾。身を守る盾', fam: 'shield', p: 'heart' },
  { id: 'f_shield_turtle', name: '亀甲の盾', spot: '持ち物', hue: 120, desc: '亀甲の盾。身を守る盾', fam: 'shield', p: 'turtle' },
  { id: 'f_food_donut', name: 'ドーナツ', spot: '持ち物', hue: 330, desc: 'ドーナツ。おいしそうな食べ物', fam: 'food', p: 'donut' },
  { id: 'f_food_cookie', name: 'クッキー', spot: '持ち物', hue: 35, desc: 'クッキー。おいしそうな食べ物', fam: 'food', p: 'cookie' },
  { id: 'f_food_onigiri', name: 'おにぎり', spot: '持ち物', hue: 0, desc: 'おにぎり。おいしそうな食べ物', fam: 'food', p: 'onigiri' },
  { id: 'f_food_apple', name: 'リンゴ', spot: '持ち物', hue: 0, desc: 'リンゴ。おいしそうな食べ物', fam: 'food', p: 'apple' },
  { id: 'f_food_strawberry', name: 'いちご', spot: '持ち物', hue: 350, desc: 'いちご。おいしそうな食べ物', fam: 'food', p: 'strawberry' },
  { id: 'f_food_banana', name: 'バナナ', spot: '持ち物', hue: 50, desc: 'バナナ。おいしそうな食べ物', fam: 'food', p: 'banana' },
  { id: 'f_food_cake', name: 'ショートケーキ', spot: '持ち物', hue: 340, desc: 'ショートケーキ。おいしそうな食べ物', fam: 'food', p: 'cake' },
  { id: 'f_food_pudding', name: 'プリン', spot: '持ち物', hue: 40, desc: 'プリン。おいしそうな食べ物', fam: 'food', p: 'pudding' },
  { id: 'f_food_taiyaki', name: 'たいやき', spot: '持ち物', hue: 30, desc: 'たいやき。おいしそうな食べ物', fam: 'food', p: 'taiyaki' },
  { id: 'f_food_dango', name: 'おだんご', spot: '持ち物', hue: 330, desc: 'おだんご。おいしそうな食べ物', fam: 'food', p: 'dango' },
  { id: 'f_food_burger', name: 'ハンバーガー', spot: '持ち物', hue: 30, desc: 'ハンバーガー。おいしそうな食べ物', fam: 'food', p: 'burger' },
  { id: 'f_food_pizza', name: 'ピザ', spot: '持ち物', hue: 40, desc: 'ピザ。おいしそうな食べ物', fam: 'food', p: 'pizza' },
  { id: 'f_food_carrot', name: 'にんじん', spot: '持ち物', hue: 25, desc: 'にんじん。おいしそうな食べ物', fam: 'food', p: 'carrot' },
  { id: 'f_food_meat', name: '骨つき肉', spot: '持ち物', hue: 15, desc: '骨つき肉。おいしそうな食べ物', fam: 'food', p: 'meat' },
  { id: 'f_food_bread', name: 'パン', spot: '持ち物', hue: 35, desc: 'パン。おいしそうな食べ物', fam: 'food', p: 'bread' },
  { id: 'f_food_icepop', name: 'アイスキャンディ', spot: '持ち物', hue: 190, desc: 'アイスキャンディ。おいしそうな食べ物', fam: 'food', p: 'icepop' },
  { id: 'f_food_popcorn', name: 'ポップコーン', spot: '持ち物', hue: 0, desc: 'ポップコーン。おいしそうな食べ物', fam: 'food', p: 'popcorn' },
  { id: 'f_drink_juice', name: 'ジュース', spot: '持ち物', hue: 30, desc: 'ジュース。ひと休みの飲み物', fam: 'drink', p: 'juice' },
  { id: 'f_drink_milk', name: 'ミルク', spot: '持ち物', hue: 210, desc: 'ミルク。ひと休みの飲み物', fam: 'drink', p: 'milk' },
  { id: 'f_drink_coffee', name: 'コーヒー', spot: '持ち物', hue: 25, desc: 'コーヒー。ひと休みの飲み物', fam: 'drink', p: 'coffee' },
  { id: 'f_drink_ramune', name: 'ラムネ', spot: '持ち物', hue: 190, desc: 'ラムネ。ひと休みの飲み物', fam: 'drink', p: 'ramune' },
  { id: 'f_drink_tapioca', name: 'タピオカ', spot: '持ち物', hue: 30, desc: 'タピオカ。ひと休みの飲み物', fam: 'drink', p: 'tapioca' },
  { id: 'f_instr_tambourine', name: 'タンバリン', spot: '持ち物', hue: 40, desc: 'タンバリン。楽しい楽器', fam: 'instr', p: 'tambourine' },
  { id: 'f_instr_trumpet', name: 'トランペット', spot: '持ち物', hue: 45, desc: 'トランペット。楽しい楽器', fam: 'instr', p: 'trumpet' },
  { id: 'f_instr_violin', name: 'バイオリン', spot: '持ち物', hue: 20, desc: 'バイオリン。楽しい楽器', fam: 'instr', p: 'violin' },
  { id: 'f_instr_drum', name: 'たいこ', spot: '持ち物', hue: 0, desc: 'たいこ。楽しい楽器', fam: 'instr', p: 'drum' },
  { id: 'f_instr_harp', name: 'ハープ', spot: '持ち物', hue: 45, desc: 'ハープ。楽しい楽器', fam: 'instr', p: 'harp' },
  { id: 'f_instr_handbell', name: 'ハンドベル', spot: '持ち物', hue: 45, desc: 'ハンドベル。楽しい楽器', fam: 'instr', p: 'handbell' },
  { id: 'f_instr_maracas', name: 'マラカス', spot: '持ち物', hue: 10, desc: 'マラカス。楽しい楽器', fam: 'instr', p: 'maracas' },
  { id: 'f_instr_flute', name: '笛', spot: '持ち物', hue: 200, desc: '笛。楽しい楽器', fam: 'instr', p: 'flute' },
  { id: 'f_toy_teddy', name: 'くまのぬいぐるみ', spot: '持ち物', hue: 30, desc: 'くまのぬいぐるみ。遊び道具', fam: 'toy', p: 'teddy' },
  { id: 'f_toy_ball', name: 'ボール', spot: '持ち物', hue: 0, desc: 'ボール。遊び道具', fam: 'toy', p: 'ball' },
  { id: 'f_toy_yoyo', name: 'ヨーヨー', spot: '持ち物', hue: 200, desc: 'ヨーヨー。遊び道具', fam: 'toy', p: 'yoyo' },
  { id: 'f_toy_pinwheel', name: 'かざぐるま', spot: '持ち物', hue: 330, desc: 'かざぐるま。遊び道具', fam: 'toy', p: 'pinwheel' },
  { id: 'f_toy_kendama', name: 'けん玉', spot: '持ち物', hue: 0, desc: 'けん玉。遊び道具', fam: 'toy', p: 'kendama' },
  { id: 'f_toy_plane', name: '紙飛行機', spot: '持ち物', hue: 210, desc: '紙飛行機。遊び道具', fam: 'toy', p: 'plane' },
  { id: 'f_toy_cube', name: 'パズルキューブ', spot: '持ち物', hue: 120, desc: 'パズルキューブ。遊び道具', fam: 'toy', p: 'cube' },
  { id: 'f_toy_rocket', name: 'おもちゃのロケット', spot: '持ち物', hue: 0, desc: 'おもちゃのロケット。遊び道具', fam: 'toy', p: 'rocket' },
  { id: 'f_tool_rod', name: '釣りざお', spot: '持ち物', hue: 30, desc: '釣りざお。くらしの道具', fam: 'tool', p: 'rod' },
  { id: 'f_tool_broom', name: 'ほうき', spot: '持ち物', hue: 35, desc: 'ほうき。くらしの道具', fam: 'tool', p: 'broom' },
  { id: 'f_tool_can', name: 'じょうろ', spot: '持ち物', hue: 190, desc: 'じょうろ。くらしの道具', fam: 'tool', p: 'can' },
  { id: 'f_tool_net', name: '虫とり網', spot: '持ち物', hue: 120, desc: '虫とり網。くらしの道具', fam: 'tool', p: 'net' },
  { id: 'f_tool_brush', name: '絵筆', spot: '持ち物', hue: 300, desc: '絵筆。くらしの道具', fam: 'tool', p: 'brush' },
  { id: 'f_tool_scissors', name: 'はさみ', spot: '持ち物', hue: 200, desc: 'はさみ。くらしの道具', fam: 'tool', p: 'scissors' },
  { id: 'f_tool_key', name: '鍵', spot: '持ち物', hue: 45, desc: '鍵。くらしの道具', fam: 'tool', p: 'key' },
  { id: 'f_tool_pan', name: 'フライパン', spot: '持ち物', hue: 0, desc: 'フライパン。くらしの道具', fam: 'tool', p: 'pan' },
  { id: 'f_flower_rose', name: 'バラ', spot: '持ち物', hue: 350, desc: 'バラ。一輪の花', fam: 'flower', p: 'rose' },
  { id: 'f_flower_sunflower', name: 'ひまわり', spot: '持ち物', hue: 50, desc: 'ひまわり。一輪の花', fam: 'flower', p: 'sunflower' },
  { id: 'f_flower_tulip', name: 'チューリップ', spot: '持ち物', hue: 330, desc: 'チューリップ。一輪の花', fam: 'flower', p: 'tulip' },
  { id: 'f_flower_sakura', name: 'さくらの枝', spot: '持ち物', hue: 340, desc: 'さくらの枝。一輪の花', fam: 'flower', p: 'sakura' },
  { id: 'f_flower_fourleaf', name: '四つ葉', spot: '持ち物', hue: 120, desc: '四つ葉。一輪の花', fam: 'flower', p: 'fourleaf' },
  { id: 'f_flower_lotus', name: 'はすの花', spot: '持ち物', hue: 320, desc: 'はすの花。一輪の花', fam: 'flower', p: 'lotus' },
  { id: 'f_misc_letter', name: '手紙', spot: '持ち物', hue: 30, desc: '手紙。持っているとちょっとうれしい物', fam: 'misc', p: 'letter' },
  { id: 'f_misc_map', name: '宝の地図', spot: '持ち物', hue: 35, desc: '宝の地図。持っているとちょっとうれしい物', fam: 'misc', p: 'map' },
  { id: 'f_misc_telescope', name: '望遠鏡', spot: '持ち物', hue: 30, desc: '望遠鏡。持っているとちょっとうれしい物', fam: 'misc', p: 'telescope' },
  { id: 'f_misc_camera', name: 'カメラ', spot: '持ち物', hue: 210, desc: 'カメラ。持っているとちょっとうれしい物', fam: 'misc', p: 'camera' },
  { id: 'f_misc_globe', name: '地球儀', spot: '持ち物', hue: 200, desc: '地球儀。持っているとちょっとうれしい物', fam: 'misc', p: 'globe' },
  { id: 'f_misc_hourglass', name: '砂時計', spot: '持ち物', hue: 35, desc: '砂時計。持っているとちょっとうれしい物', fam: 'misc', p: 'hourglass' },
  { id: 'f_misc_trophy', name: 'トロフィー', spot: '持ち物', hue: 45, desc: 'トロフィー。持っているとちょっとうれしい物', fam: 'misc', p: 'trophy' },
  { id: 'f_misc_medal', name: 'メダル', spot: '持ち物', hue: 45, desc: 'メダル。持っているとちょっとうれしい物', fam: 'misc', p: 'medal' },
  { id: 'f_misc_chest', name: '宝箱', spot: '持ち物', hue: 30, desc: '宝箱。持っているとちょっとうれしい物', fam: 'misc', p: 'chest' },
  { id: 'f_misc_candle', name: 'ろうそく', spot: '持ち物', hue: 40, desc: 'ろうそく。持っているとちょっとうれしい物', fam: 'misc', p: 'candle' },
  { id: 'f_misc_crystalball', name: '水晶玉', spot: '持ち物', hue: 270, desc: '水晶玉。持っているとちょっとうれしい物', fam: 'misc', p: 'crystalball' },
  { id: 'f_misc_fan', name: '扇子', spot: '持ち物', hue: 350, desc: '扇子。持っているとちょっとうれしい物', fam: 'misc', p: 'fan' },
  { id: 'f_misc_kite', name: '凧', spot: '持ち物', hue: 0, desc: '凧。持っているとちょっとうれしい物', fam: 'misc', p: 'kite' },
  { id: 'f_gem_brooch', name: 'ハートのブローチ', spot: '首', hue: 340, desc: 'ハートのブローチ。胸元のアクセサリー', fam: 'gem', p: 'brooch' },
  { id: 'f_gem_badge', name: '星のバッジ', spot: '首', hue: 50, desc: '星のバッジ。胸元のアクセサリー', fam: 'gem', p: 'badge' },
  { id: 'f_gem_moonpend', name: '月のペンダント', spot: '首', hue: 220, desc: '月のペンダント。胸元のアクセサリー', fam: 'gem', p: 'moonpend' },
  { id: 'f_gem_ruby', name: 'ルビーのペンダント', spot: '首', hue: 350, desc: 'ルビーのペンダント。胸元のアクセサリー', fam: 'gem', p: 'ruby' },
  { id: 'f_gem_emerald', name: 'エメラルドのペンダント', spot: '首', hue: 140, desc: 'エメラルドのペンダント。胸元のアクセサリー', fam: 'gem', p: 'emerald' },
  { id: 'f_gem_sapphire', name: 'サファイアのペンダント', spot: '首', hue: 220, desc: 'サファイアのペンダント。胸元のアクセサリー', fam: 'gem', p: 'sapphire' },
  { id: 'f_gem_locket', name: 'ロケットペンダント', spot: '首', hue: 45, desc: 'ロケットペンダント。胸元のアクセサリー', fam: 'gem', p: 'locket' },
  { id: 'f_hat_beret', name: 'ベレー帽', spot: '頭', hue: 350, desc: 'ベレー帽。頭にのせる飾り', fam: 'hat', p: 'beret' },
  { id: 'f_hat_straw', name: '麦わら帽子', spot: '頭', hue: 45, desc: '麦わら帽子。頭にのせる飾り', fam: 'hat', p: 'straw' },
  { id: 'f_hat_cowboy', name: 'カウボーイハット', spot: '頭', hue: 25, desc: 'カウボーイハット。頭にのせる飾り', fam: 'hat', p: 'cowboy' },
  { id: 'f_hat_tiara', name: 'ティアラ', spot: '頭', hue: 290, desc: 'ティアラ。頭にのせる飾り', fam: 'hat', p: 'tiara' },
  { id: 'f_hat_santa', name: 'サンタ帽', spot: '頭', hue: 0, desc: 'サンタ帽。頭にのせる飾り', fam: 'hat', p: 'santa' },
  { id: 'f_hat_party', name: 'パーティー帽', spot: '頭', hue: 300, desc: 'パーティー帽。頭にのせる飾り', fam: 'hat', p: 'party' },
  { id: 'f_hat_school', name: '学生帽', spot: '頭', hue: 220, desc: '学生帽。頭にのせる飾り', fam: 'hat', p: 'school' },
  { id: 'f_hat_dome', name: 'ガラスのヘルメット', spot: '頭', hue: 200, desc: 'ガラスのヘルメット。頭にのせる飾り', fam: 'hat', p: 'dome' },
  { id: 'f_hat_headlamp', name: 'ヘッドライト', spot: '頭', hue: 45, desc: 'ヘッドライト。頭にのせる飾り', fam: 'hat', p: 'headlamp' },
  { id: 'f_hat_bandana', name: 'バンダナ', spot: '頭', hue: 0, desc: 'バンダナ。頭にのせる飾り', fam: 'hat', p: 'bandana' },
  { id: 'f_hat_bunny', name: 'うさ耳', spot: '頭', hue: 340, desc: 'うさ耳。頭にのせる飾り', fam: 'hat', p: 'bunny' },
  { id: 'f_hat_dog', name: '犬耳', spot: '頭', hue: 30, desc: '犬耳。頭にのせる飾り', fam: 'hat', p: 'dog' },
  { id: 'f_hat_bear', name: 'くま耳', spot: '頭', hue: 25, desc: 'くま耳。頭にのせる飾り', fam: 'hat', p: 'bear' },
  { id: 'f_hat_leaf', name: '頭の葉っぱ', spot: '頭', hue: 110, desc: '頭の葉っぱ。頭にのせる飾り', fam: 'hat', p: 'leaf' },
  { id: 'f_hat_flowercrown', name: '花かんむり', spot: '頭', hue: 320, desc: '花かんむり。頭にのせる飾り', fam: 'hat', p: 'flowercrown' },
  { id: 'f_hat_kabuto', name: '兜', spot: '頭', hue: 45, desc: '兜。頭にのせる飾り', fam: 'hat', p: 'kabuto' },
  { id: 'f_hat_chef', name: 'コック帽', spot: '頭', hue: 0, desc: 'コック帽。頭にのせる飾り', fam: 'hat', p: 'chef' },
  { id: 'f_hat_grad', name: '角帽', spot: '頭', hue: 230, desc: '角帽。頭にのせる飾り', fam: 'hat', p: 'grad' },
  { id: 'f_hat_sprout', name: 'ふたばの芽', spot: '頭', hue: 110, desc: 'ふたばの芽。頭にのせる飾り', fam: 'hat', p: 'sprout' },
  { id: 'f_hat_cone', name: '三角コーン', spot: '頭', hue: 25, desc: '三角コーン。頭にのせる飾り', fam: 'hat', p: 'cone' },
  { id: 'f_face_heartglass', name: 'ハートのめがね', spot: '顔', hue: 340, desc: 'ハートのめがね。顔のおしゃれ', fam: 'face', p: 'heartglass' },
  { id: 'f_face_starglass', name: '星のめがね', spot: '顔', hue: 50, desc: '星のめがね。顔のおしゃれ', fam: 'face', p: 'starglass' },
  { id: 'f_face_3d', name: '3Dめがね', spot: '顔', hue: 0, desc: '3Dめがね。顔のおしゃれ', fam: 'face', p: '3d' },
  { id: 'f_face_nose', name: '鼻めがね', spot: '顔', hue: 30, desc: '鼻めがね。顔のおしゃれ', fam: 'face', p: 'nose' },
  { id: 'f_face_patch', name: '眼帯', spot: '顔', hue: 0, desc: '眼帯。顔のおしゃれ', fam: 'face', p: 'patch' },
  { id: 'f_face_mask', name: 'マスク', spot: '顔', hue: 200, desc: 'マスク。顔のおしゃれ', fam: 'face', p: 'mask' },
  { id: 'f_face_mustache', name: 'ちょびひげ', spot: '顔', hue: 25, desc: 'ちょびひげ。顔のおしゃれ', fam: 'face', p: 'mustache' },
  { id: 'f_face_vr', name: 'VRゴーグル', spot: '顔', hue: 210, desc: 'VRゴーグル。顔のおしゃれ', fam: 'face', p: 'vr' },
  { id: 'f_face_sticker', name: 'ほっぺのシール', spot: '顔', hue: 340, desc: 'ほっぺのシール。顔のおしゃれ', fam: 'face', p: 'sticker' },
  { id: 'f_neck_tie', name: 'ネクタイ', spot: '首', hue: 220, desc: 'ネクタイ。首まわりの飾り', fam: 'neck', p: 'tie' },
  { id: 'f_neck_bandana', name: '首のバンダナ', spot: '首', hue: 0, desc: '首のバンダナ。首まわりの飾り', fam: 'neck', p: 'bandana' },
  { id: 'f_neck_spike', name: 'トゲの首輪', spot: '首', hue: 0, desc: 'トゲの首輪。首まわりの飾り', fam: 'neck', p: 'spike' },
  { id: 'f_neck_shell', name: '貝殻のネックレス', spot: '首', hue: 190, desc: '貝殻のネックレス。首まわりの飾り', fam: 'neck', p: 'shell' },
  { id: 'f_neck_lei', name: '花のレイ', spot: '首', hue: 320, desc: '花のレイ。首まわりの飾り', fam: 'neck', p: 'lei' },
  { id: 'f_neck_bib', name: 'よだれかけ', spot: '首', hue: 190, desc: 'よだれかけ。首まわりの飾り', fam: 'neck', p: 'bib' },
  { id: 'f_neck_fluffy', name: 'ふわふわのえり', spot: '首', hue: 30, desc: 'ふわふわのえり。首まわりの飾り', fam: 'neck', p: 'fluffy' },
  { id: 'f_back_jetpack', name: 'ジェットパック', spot: '背中', hue: 210, desc: 'ジェットパック。背中の飾り', fam: 'back', p: 'jetpack' },
  { id: 'f_back_cape', name: 'マント', spot: '背中', hue: 0, desc: 'マント。背中の飾り', fam: 'back', p: 'cape' },
  { id: 'f_back_butterfly', name: 'ちょうちょの羽', spot: '背中', hue: 300, desc: 'ちょうちょの羽。背中の飾り', fam: 'back', p: 'butterfly' },
  { id: 'f_back_fairy', name: '妖精の羽', spot: '背中', hue: 180, desc: '妖精の羽。背中の飾り', fam: 'back', p: 'fairy' },
  { id: 'f_back_dragon', name: 'ドラゴンの翼', spot: '背中', hue: 0, desc: 'ドラゴンの翼。背中の飾り', fam: 'back', p: 'dragon' },
  { id: 'f_back_mech', name: 'メカの翼', spot: '背中', hue: 200, desc: 'メカの翼。背中の飾り', fam: 'back', p: 'mech' },
  { id: 'f_back_randoseru', name: 'ランドセル', spot: '背中', hue: 0, desc: 'ランドセル。背中の飾り', fam: 'back', p: 'randoseru' },
  { id: 'f_back_shell', name: '巻き貝の殻', spot: '背中', hue: 30, desc: '巻き貝の殻。背中の飾り', fam: 'back', p: 'shell' },
  { id: 'f_side_planet', name: '小さな惑星', spot: 'そば', hue: 30, desc: '小さな惑星。ペットのそばに浮かぶ物', fam: 'side', p: 'planet' },
  { id: 'f_side_drone', name: 'おとものドローン', spot: 'そば', hue: 200, desc: 'おとものドローン。ペットのそばに浮かぶ物', fam: 'side', p: 'drone' },
  { id: 'f_side_notes', name: '浮かぶ音符', spot: 'そば', hue: 300, desc: '浮かぶ音符。ペットのそばに浮かぶ物', fam: 'side', p: 'notes' },
  { id: 'f_side_cloud', name: 'ふわふわ雲', spot: 'そば', hue: 200, desc: 'ふわふわ雲。ペットのそばに浮かぶ物', fam: 'side', p: 'cloud' },
  { id: 'f_side_rainbow', name: '小さな虹', spot: 'そば', hue: 0, desc: '小さな虹。ペットのそばに浮かぶ物', fam: 'side', p: 'rainbow' },
  { id: 'f_side_snowman', name: '雪だるま', spot: 'そば', hue: 200, desc: '雪だるま。ペットのそばに浮かぶ物', fam: 'side', p: 'snowman' },
  { id: 'f_side_ghost', name: 'おばけ', spot: 'そば', hue: 260, desc: 'おばけ。ペットのそばに浮かぶ物', fam: 'side', p: 'ghost' },
  { id: 'f_side_stardust', name: '星くず', spot: 'そば', hue: 50, desc: '星くず。ペットのそばに浮かぶ物', fam: 'side', p: 'stardust' },
  { id: 'f_side_moon', name: '三日月', spot: 'そば', hue: 50, desc: '三日月。ペットのそばに浮かぶ物', fam: 'side', p: 'moon' },
];
/** アクセサリーの系統（一覧をカテゴリーごとに見るため） */
export type AccCat = '帽子・頭' | '顔' | '首・胸' | '背中' | 'そばに浮かぶ' | '武器' | 'ステッキ・杖' | '食べ物・飲み物' | '楽器・おもちゃ' | '道具・小物' | '花';
export const ACC_CATS: AccCat[] = ['帽子・頭', '顔', '首・胸', '背中', 'そばに浮かぶ', '武器', 'ステッキ・杖', '食べ物・飲み物', '楽器・おもちゃ', '道具・小物', '花'];
const CAT_OF_FAM: Record<string, AccCat> = { wand: 'ステッキ・杖', staff: 'ステッキ・杖', sword: '武器', pole: '武器', axe: '武器', gun: '武器', shield: '武器', food: '食べ物・飲み物', drink: '食べ物・飲み物', instr: '楽器・おもちゃ', toy: '楽器・おもちゃ', tool: '道具・小物', misc: '道具・小物', flower: '花', gem: '首・胸', hat: '帽子・頭', face: '顔', neck: '首・胸', back: '背中', side: 'そばに浮かぶ' };
const CAT_OF_BASE: Record<string, AccCat> = { wand: 'ステッキ・杖', staff: 'ステッキ・杖', sword: '武器', saber: '武器', shield: '武器', trident: '武器', hammer: '武器', raygun: '武器', bow: '武器', scythe: '武器', bouquet: '花', lollipop: '食べ物・飲み物', icecream: '食べ物・飲み物', teacup: '食べ物・飲み物', guitar: '楽器・おもちゃ', mic: '楽器・おもちゃ', balloon: 'そばに浮かぶ' };
function accCatOf(b: { id: string; spot: string; fam?: string }): AccCat {
  if (b.fam) return CAT_OF_FAM[b.fam];
  if (CAT_OF_BASE[b.id]) return CAT_OF_BASE[b.id];
  return b.spot === '頭' ? '帽子・頭' : b.spot === '顔' ? '顔' : b.spot === '首' ? '首・胸' : b.spot === '背中' ? '背中' : b.spot === 'そば' ? 'そばに浮かぶ' : '道具・小物';
}
export const ACC_VARIANTS = [
  { name: 'ベーシック', h: -1, s: 70, l: 55 },
  { name: 'ミント', h: 160, s: 70, l: 58 },
  { name: 'ラベンダー', h: 270, s: 75, l: 64 },
  { name: 'ゴールド', h: 44, s: 95, l: 58 },
] as const;
export interface AccDef { id: number; /** 系統（一覧の分け方） */ cat: AccCat; fam?: string; p?: string; base: string; name: string; baseName: string; spot: AccSpot; v: number; tier: number; src: 'level' | 'ach' | 'shop'; hue: number; s: number; l: number; desc: string }
export const ACCS: AccDef[] = ACC_BASES.flatMap((b, bi) => ACC_VARIANTS.map((v, vi) => ({
  id: bi * 4 + vi, cat: accCatOf(b), fam: b.fam, p: b.p, base: b.id, name: `${b.name}「${v.name}」`, baseName: b.name, spot: b.spot, v: vi, tier: vi,
  // 後から足した175デザインのレジェンダリーはショップ
  src: (vi === 0 ? 'level' : vi === 3 && bi < 50 ? 'ach' : 'shop') as AccDef['src'], hue: v.h < 0 ? b.hue : v.h, s: v.s, l: v.l, desc: b.desc,
})));
export const accDef = (id: number) => (Number.isInteger(id) && id >= 0 && id < ACCS.length ? ACCS[id] : undefined);
/** レベル報酬のアクセサリー（はじめの25個は Lv2〜98、追加の25個は Lv3〜99） */
export const LEVEL_ACCS = ACCS.filter(a => a.src === 'level' && a.id < 100).map(a => a.id);
export const LEVEL_ACCS2 = ACCS.filter(a => a.src === 'level' && a.id >= 100 && a.id < 200).map(a => a.id);
/** さらに追加の175個（Lv2〜100 に、1レベルに1〜2個） */
export const LEVEL_ACCS3 = ACCS.filter(a => a.src === 'level' && a.id >= 200).map(a => a.id);
export const levelOfAcc3 = (i: number) => 2 + Math.floor((i * 98) / Math.max(1, LEVEL_ACCS3.length - 1));
export const levelOfAcc = (i: number) => 2 + Math.floor((i * 96) / 24);
export const levelOfAcc2 = (i: number) => 3 + Math.floor((i * 96) / 24);
export const accLevel = (id: number) => { const i = LEVEL_ACCS.indexOf(id); if (i >= 0) return levelOfAcc(i); const j = LEVEL_ACCS2.indexOf(id); if (j >= 0) return levelOfAcc2(j); const k = LEVEL_ACCS3.indexOf(id); return k >= 0 ? levelOfAcc3(k) : undefined; };
export const levelAccsAt = (lv: number) => [...LEVEL_ACCS.filter((_, i) => levelOfAcc(i) === lv), ...LEVEL_ACCS2.filter((_, i) => levelOfAcc2(i) === lv), ...LEVEL_ACCS3.filter((_, i) => levelOfAcc3(i) === lv)];
export const ACC_PRICE = [0, 900, 2800, 7000] as const;
export const SHOP_ACCS = ACCS.filter(a => a.src === 'shop').map(a => a.id);
export const accPrice = (id: number) => { const a = accDef(id); return a && a.src === 'shop' ? ACC_PRICE[a.tier] : 0; };
/** 実績でもらえるアクセサリー（25個）: 80個の実績に、簡単な方からまんべんなく割り当てる */
{
  const order = [...ACHIEVEMENTS].sort((a, b) => a.need / Math.max(...ACHIEVEMENTS.filter(x => x.stat === a.stat).map(x => x.need)) - b.need / Math.max(...ACHIEVEMENTS.filter(x => x.stat === b.stat).map(x => x.need)) || a.id.localeCompare(b.id));
  const accs = ACCS.filter(a => a.src === 'ach' && a.id < 100).map(a => a.id);
  for (let k = 0; k < accs.length; k++) order[1 + Math.round((k * (order.length - 2)) / (accs.length - 1))].acc = accs[k];
  // 追加の25個は、まだアクセサリーのない実績に、簡単な方からまんべんなく
  const accs2 = ACCS.filter(a => a.src === 'ach' && a.id >= 100).map(a => a.id), free = order.filter(a => a.acc === undefined);
  for (let k = 0; k < accs2.length; k++) free[Math.round((k * (free.length - 1)) / (accs2.length - 1))].acc = accs2[k];
}
export function accHow(id: number): string {
  const a = accDef(id); if (!a) return '';
  if (a.src === 'level') return `レベル${accLevel(id)}の報酬（すでにそのレベルなら自動でもらえます）`;
  if (a.src === 'ach') { const x = ACHIEVEMENTS.find(q => q.acc === id); return x ? `実績「${x.name}」（${x.desc}）` : '実績'; }
  return `トレーディングポストの「スキン・ペット」で ${accPrice(id).toLocaleString()} クレジット（日替わりの品ぞろえに並んだ日だけ）`;
}
/**
 * ペットに付けたアクセサリー1つ: [アクセサリー, x, y, 大きさ×100, 回転(度), 印]
 * x,y はペットの絵（128×128、真ん中が0）の中の位置。印: 1=左右反転 2=ペットの後ろ
 */
export type Deco = [number, number, number, number, number, number];
export const DECO_MAX = 5;
/** 受け取った飾りを、決まりの範囲に直す（おかしな値は捨てる） */
export function cleanDeco(raw: unknown, owned?: Set<number>): Deco[] {
  if (!Array.isArray(raw)) return [];
  const out: Deco[] = [];
  for (const r of raw.slice(0, 16)) {
    if (out.length >= DECO_MAX) break;
    if (!Array.isArray(r)) continue;
    const id = Math.floor(Number(r[0])); if (!accDef(id) || (owned && !owned.has(id))) continue;
    const n = (v: unknown, lo: number, hi: number, d: number) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
    out.push([id, n(r[1], -90, 90, 0), n(r[2], -90, 90, -40), n(r[3], 30, 220, 100), n(r[4], -180, 180, 0), n(r[5], 0, 3, 0)]);
  }
  return out;
}
/** 通信用の短い文字列から飾りに戻す（"id,x,y,s,r,f;..."） */
export const decoFromStr = (t: string): Deco[] => cleanDeco(String(t || '').split(';').filter(Boolean).map(x => x.split(',').map(Number)));
/** アクセサリーを初めて付ける時の置き場所（場所の種類ごと） */
export const ACC_SPOT_POS: Record<AccSpot, [number, number]> = { '頭': [0, -42], '顔': [0, -8], '首': [0, 22], '背中': [-6, 0], 'そば': [44, -30], '持ち物': [38, 14] };

// ---------------- ペットの好感度とエモート ----------------
/**
 * 好感度: 連れて歩いた時間などで、ペットごと（同じ形でも色＝レア度がちがえば別々）にたまる。
 * レア度が高いペットほど少しだけたまりやすい（気難しいけど、なつくと早い）。
 * 好感度のレベル（♥1〜10）が上がると、そのペットと使えるエモートが増える
 */
/** ♥レベル（1〜30）に必要な好感度。♥10 でおよそ9時間、♥30 でおよそ80時間（コモンを連れて遊んだ場合） */
export const AFF_LV: readonly number[] = Array.from({ length: 30 }, (_, i) => Math.round(8 * Math.pow(i, 1.9)));
export const AFF_MAX = AFF_LV.length;
export const affLevel = (pts: number) => { let lv = 1; for (let i = 1; i < AFF_LV.length; i++) if (pts >= AFF_LV[i]) lv = i + 1; return lv; };
export const affNext = (pts: number) => { const lv = affLevel(pts); return lv >= AFF_LV.length ? null : AFF_LV[lv]; };
/** 1分連れて歩くと増える好感度（レア度で少し差がつく） */
export const affPerMin = (tier: number) => 1 + 0.15 * tier;
/** ダンジョンを一緒に攻略すると増える好感度 */
export const AFF_CLEAR = 6;
export interface PetEmote { id: number; name: string; icon: string; src: 'aff' | 'level' | 'shop'; /** aff: 好感度のレベル / level: プレイヤーのレベル / shop: 値段 */ need: number; desc: string }
const EMO_RAW: [string, string, PetEmote['src'], number, string][] = [
  ['なでなで', '🤚', 'aff', 1, 'ペットが寄ってきて、なでてもらう'], ['ごあいさつ', '👋', 'aff', 1, '手（ひれ・羽）をふってあいさつ'],
  ['ぴょんぴょん', '🐇', 'aff', 2, 'うれしくて跳ねる'], ['くるりん', '🌀', 'aff', 3, 'その場でくるりと回る'],
  ['すりすり', '💞', 'aff', 4, '機体にすり寄って甘える'], ['ダンス', '💃', 'aff', 5, '音に合わせて踊る'],
  ['宙返り', '🤸', 'aff', 7, 'かっこよく宙返り'], ['ぐるぐる', '🔄', 'aff', 9, '機体の周りをぐるぐる回る'],
  ['ハイタッチ', '✋', 'aff', 11, '機体とハイタッチ！ 火花が散る'], ['びっくり', '❗', 'aff', 13, 'びっくりして飛び上がる'],
  ['いっしょにお昼寝', '💤', 'aff', 15, 'そばで一緒に眠る'], ['きらきら', '✨', 'aff', 17, '星の光をまとってきらめく'],
  ['なかよしループ', '💫', 'aff', 19, 'ハートを出しながら大きく1周'], ['ころころ', '🎲', 'aff', 21, 'ころころ転がって遊ぶ'],
  ['ハートシャワー', '💗', 'aff', 23, 'ハートをいっぱい降らせる'], ['星のワルツ', '🌟', 'aff', 25, '星くずの中でワルツを踊る'],
  ['ないしょ話', '🤫', 'aff', 28, '機体に寄って、こっそり何かをささやく'], ['だいすき', '💖', 'aff', 30, 'いちばんの気持ち。ハートと星があふれる'],
  ['花火', '🎆', 'level', 8, '小さな花火を打ち上げる'], ['紙吹雪', '🎊', 'level', 18, '紙吹雪をまいてお祝い'],
  ['拍手', '👏', 'level', 28, 'ぴょんぴょん跳ねて拍手'], ['敬礼', '🫡', 'level', 38, 'きりっと敬礼する'],
  ['投げキッス', '😘', 'level', 52, 'ハートを投げる'], ['勝利のポーズ', '🏆', 'level', 70, '宙返りして花火でお祝い'],
  ['うたう', '🎵', 'shop', 1500, '楽しそうに歌う'], ['泣きまね', '😢', 'shop', 1500, 'しくしく泣いたふり'],
  ['ぷんぷん', '💢', 'shop', 1500, 'ぷんぷん怒る'], ['はてな', '❓', 'shop', 1500, '首をかしげる'],
  ['てれてれ', '☺️', 'shop', 3000, 'のぞき見して照れる'], ['パーティー', '🥳', 'shop', 6000, '紙吹雪の中で大はしゃぎ'],
];
export const PET_EMOTES: PetEmote[] = EMO_RAW.map(([name, icon, src, need, desc], id) => ({ id, name, icon, src, need, desc }));
export const emoteDef = (id: number) => (Number.isInteger(id) && id >= 0 && id < PET_EMOTES.length ? PET_EMOTES[id] : undefined);
export const levelEmotesAt = (lv: number) => PET_EMOTES.filter(e => e.src === 'level' && e.need === lv).map(e => e.id);
/** そのペットとエモートが使えるか（owned = 持っているレベル報酬・ショップのエモート） */
export function canEmote(id: number, affPts: number, owned: Set<number> | number[]) {
  const e = emoteDef(id); if (!e) return false;
  if (e.src === 'aff') return affLevel(affPts) >= e.need;
  return (owned instanceof Set ? owned : new Set(owned)).has(id);
}

// ---------------- 日替わりのスキン・ペット ----------------
/** 日本時間の0時で入れ替わる日の番号（defs.ts の shopDay と同じ） */
const cosDay = (now = Date.now()) => Math.floor((now + 9 * 3600_000) / 86400_000);
/** 今日トレーディングポストで売っているスキン6種・ペット6匹（日ごとにランダム。ミシックは少し出にくい） */
export function dailyCos(day = cosDay()): { skins: number[]; pets: number[]; accs: number[] } {
  let s = (day * 2246822519) >>> 0;
  const next = () => { s = (s * 1103515245 + 12345) >>> 0; return s; };
  const pick = (pool: number[], tierOf: (id: number) => number, n: number) => {
    const left = [...pool], out: number[] = [];
    while (out.length < n && left.length) {
      const w = left.map(id => [1, 1, 0.9, 0.7, 0.45][tierOf(id)] ?? 1), tot = w.reduce((a, b) => a + b, 0); let x = (next() % 100000) / 100000 * tot, i = 0;
      for (; i < left.length - 1; i++) { x -= w[i]; if (x <= 0) break; }
      out.push(left.splice(i, 1)[0]);
    }
    return out.sort((a, b) => tierOf(a) - tierOf(b) || a - b);
  };
  const out = { skins: pick(SHOP_SKINS, id => skinDef(id)?.tier ?? 0, DAILY_COS_N), pets: pick(SHOP_PETS, id => petDef(id)?.tier ?? 0, DAILY_COS_N) };
  return { ...out, accs: pick(SHOP_ACCS, id => accDef(id)?.tier ?? 0, DAILY_ACC_N) };   // アクセサリーは後から足したので、前の品ぞろえを変えないよう最後に選ぶ
}
export const COS_DAY = cosDay;
/** 日替わりで並ぶ数（スキン・ペットそれぞれ） */
export const DAILY_COS_N = 6;
/** 日替わりで並ぶアクセサリーの数（種類が多いので多め） */
export const DAILY_ACC_N = 12;
