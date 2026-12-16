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

export interface Reward { from: number; to: number; label: string; credits: number; items: Record<string, number>; part?: number }
/** 順位ごとの報酬。part = その順位でもらえる部品のレアリティ（0コモン〜4レジェンダリー） */
export const REWARDS: Reward[] = [
  { from: 1, to: 1, label: '1位', credits: 5000, items: { core_chip: 5, alloy: 20, circuit: 10 }, part: 4 },
  { from: 2, to: 3, label: '2〜3位', credits: 3000, items: { core_chip: 3, alloy: 12, circuit: 6 }, part: 3 },
  { from: 4, to: 10, label: '4〜10位', credits: 1500, items: { core_chip: 1, alloy: 8, circuit: 4 }, part: 2 },
  { from: 11, to: 30, label: '11〜30位', credits: 700, items: { alloy: 5, circuit: 2 }, part: 1 },
  { from: 31, to: 1e9, label: '31位〜（参加賞）', credits: 200, items: { alloy: 2 } },
];
export const rewardFor = (rank: number) => REWARDS.find(r => rank >= r.from && rank <= r.to)!;
/** 報酬をもらえる条件: その週にハザードかダンジョンで1回でも対人戦をした（倒した・倒された・ダメージを与えた） */
export const participated = (s: { kills: number; deaths: number; dmg: number }) => s.kills > 0 || s.deaths > 0 || s.dmg > 0;
