/**
 * 週間ランキング（ハザードエリアとダンジョンでの対人戦）
 * - 強さ = レーティング（はじめは1000）。倒すと相手から点をもらい、倒されると点を失う
 * - 強い相手（上位）を倒すほど多くもらえ、上位が下位に倒されると多く失う（イロレーティング）
 * - 毎週 月曜0時（日本時間）にリセット。最終順位に応じて報酬を配る
 */
export const RATING_START = 1000;
const K = 40;
/** 倒した側が得る点（= 倒された側が失う点）。差が大きいほど番狂わせの点が大きい */
export function ratingGain(killer: number, victim: number) {
  const expect = 1 / (1 + Math.pow(10, (victim - killer) / 400));
  return Math.max(2, Math.round(K * (1 - expect)));
}
const JST = 9 * 3600_000, DAY = 86400_000;
/** その時刻が入る週の名前（月曜日の日付 YYYY-MM-DD、日本時間） */
export function weekKey(t = Date.now()) {
  const d = new Date(t + JST); const dow = (d.getUTCDay() + 6) % 7;   // 月曜=0
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dow * DAY);
  return mon.toISOString().slice(0, 10);
}
/** その週が終わる時刻（次の月曜0時 日本時間） */
export function weekEnd(t = Date.now()) { return Date.parse(weekKey(t) + 'T00:00:00Z') - JST + 7 * DAY; }

export interface Reward { label: string; credits: number; items: Record<string, number>; part?: number; /** もらえる部品の数 */ parts?: number; /** 経験値 */ xp: number; /** スキン（この格以上のドロップ柄から、持っていないものを1つ） */ skinTier?: number }
/** 順位の段（人数に対する割合で決める）。part = もらえる部品のレアリティ（0コモン〜4レジェンダリー） */
export const TIERS: (Reward & { top: number })[] = [
  { top: 0, label: '1位', credits: 5000, xp: 3000, items: { core_chip: 5, quantum_proc: 1, shield_emitter: 1, titan_plate: 3, repair_kit_l: 3, shield_cell: 3, ammo_torpedo: 10 }, part: 4, parts: 2, skinTier: 3 },
  { top: 0.1, label: '上位10%', credits: 3000, xp: 1800, items: { core_chip: 3, shield_emitter: 1, titan_plate: 2, repair_kit_l: 2, shield_cell: 2, ammo_torpedo: 6 }, part: 3, skinTier: 2 },
  { top: 0.3, label: '上位30%', credits: 1500, xp: 900, items: { core_chip: 1, circuit: 4, power_cell: 1, repair_kit: 4, energy_cell: 3 }, part: 2 },
  { top: 0.6, label: '上位60%', credits: 700, xp: 450, items: { alloy: 5, circuit: 2, repair_kit: 3, fuel_can: 2 }, part: 1 },
  { top: 1, label: 'それ以外（参加賞）', credits: 200, xp: 150, items: { alloy: 2, repair_kit: 2, fuel_can: 1 } },
];
/**
 * 参加人数で報酬の大きさを変える（2人しかいない週に2人とも最強の部品をもらえないように）
 * mul = 量の倍率、maxPart = もらえる部品の最高レアリティ
 */
export function scaleFor(n: number) {
  if (n >= 20) return { mul: 1, maxPart: 4 };
  if (n >= 10) return { mul: 0.8, maxPart: 3 };
  if (n >= 6) return { mul: 0.6, maxPart: 2 };
  if (n >= 3) return { mul: 0.4, maxPart: 1 };
  return { mul: 0.2, maxPart: 0 };
}
export const RARITY_JA_MAX = (r: number) => ['コモン', 'アンコモン', 'レア', 'エピック', 'レジェンダリー'][r];
/** 段の番号（0=1位 … 4=参加賞） */
export function tierOf(rank: number, n: number) {
  if (rank === 1) return 0;
  for (let i = 1; i < TIERS.length; i++) if (rank <= Math.ceil(n * TIERS[i].top)) return i;
  return TIERS.length - 1;
}
/** rank位（参加者 n 人）の報酬 */
export function rewardFor(rank: number, n: number): Reward {
  const T = TIERS[tierOf(rank, n)], S = scaleFor(n), items: Record<string, number> = {};
  for (const [d, q] of Object.entries(T.items)) items[d] = Math.max(1, Math.round(q * S.mul));
  return { label: T.label, credits: Math.round((T.credits * S.mul) / 10) * 10, items, part: T.part === undefined ? undefined : Math.min(T.part, S.maxPart),
    parts: T.part === undefined ? undefined : S.mul >= 1 ? T.parts ?? 1 : 1, xp: Math.round((T.xp * S.mul) / 10) * 10,
    skinTier: T.skinTier !== undefined && S.maxPart >= 2 ? Math.min(T.skinTier, S.maxPart) : undefined };   // スキンは参加者6人以上の週だけ
}
/** 報酬をもらえる条件: その週にハザードかダンジョンで1回でも対人戦をした（倒した・倒された・ダメージを与えた） */
export const participated = (s: { kills: number; deaths: number; dmg: number }) => s.kills > 0 || s.deaths > 0 || s.dmg > 0;
/** 報酬の中の特別な行: 経験値（倉庫には入らない） */
export const REWARD_XP = '_xp';
