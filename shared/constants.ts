// サーバーとクライアントで共有する定数。値を変えたら両方に効く。
export const PROTOCOL_VERSION = 5;
export const WORLD_SIZE = 200_000;      // 宇宙の一辺
export const SECTOR = 5_000;            // セクター（ゾーン管理・敵の起動単位）
export const GRID = 1_000;              // 近くの物の検索用の細かい格子
export const AOI = 1_600;               // この半径の中の物だけを送る
export const TICK_HZ = 30;              // サーバーの計算回数/秒
export const SNAP_EVERY = 2;            // 何tickごとに画面へ送るか（30/2 = 15回/秒）
export const DT = 1 / TICK_HZ;
export const MAX_PLAYERS = 40;

/** 地図のピン（ゼルダの伝説 BotW のように色ごとに1本ずつ・着くと消える）とスタンプ（種類を選んで100個まで） */
export const PIN_COLORS = ['#ff5d5d', '#ffcf3f', '#4fb3ff', '#5be37d', '#c77dff'] as const;
export const PIN_JA = ['赤', '黄', '青', '緑', '紫'] as const;
export const STAMPS = [['★', 'お気に入り'], ['◆', '資源'], ['☠', '危険'], ['♥', '回復・休憩'], ['⚔', '強い敵'], ['▣', '宝箱'], ['!', '注意'], ['?', '気になる'], ['⚑', '目印']] as const;
export const MAX_STAMPS = 100;
/** p = 色ごとのピン [x, y]（なければ null）、s = スタンプ [種類, x, y] */
export interface Marks { p: ([number, number] | null)[]; s: [number, number, number][] }
export const SHIP = { radius: 18, energy: 200, energyRegen: 18, accel: 5, drag: 2.2 };
export const BULLET_RADIUS = 4;
export const INTERACT_RADIUS = 260;       // ダンジョン入口・出口・宝箱に触れる距離
export const COMBAT_FLAG_SEC = 15;      // PvP後に倉庫・取引が使えない時間
export const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'pink', 'cyan', 'orange'] as const;
