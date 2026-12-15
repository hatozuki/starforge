// サーバーとクライアントで共有する定数。値を変えたら両方に効く。
export const PROTOCOL_VERSION = 4;
export const WORLD_SIZE = 200_000;      // 宇宙の一辺
export const SECTOR = 5_000;            // セクター（ゾーン管理・敵の起動単位）
export const GRID = 1_000;              // 近くの物の検索用の細かい格子
export const AOI = 1_600;               // この半径の中の物だけを送る
export const TICK_HZ = 30;              // サーバーの計算回数/秒
export const SNAP_EVERY = 2;            // 何tickごとに画面へ送るか（30/2 = 15回/秒）
export const DT = 1 / TICK_HZ;
export const MAX_PLAYERS = 40;

export const SHIP = { radius: 18, energy: 100, energyRegen: 18, accel: 5, drag: 2.2 };
export const BULLET_RADIUS = 4;
export const INTERACT_RADIUS = 260;       // ダンジョン入口・出口・宝箱に触れる距離
export const COMBAT_FLAG_SEC = 15;      // PvP後に倉庫・取引が使えない時間
export const DOCK_RADIUS = 450;         // 拠点のこの距離に入ると積荷を自動で入庫
export const HULLS = ['arrow', 'heavy', 'twin', 'seeker'] as const;
export const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'pink', 'cyan', 'orange'] as const;
export type Hull = typeof HULLS[number];
export type ShipColor = typeof COLORS[number];
