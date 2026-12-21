// 星図（全体マップ）。ドラッグで移動、ホイール・ピンチ・ボタンで拡大縮小、タップで場所の情報 → 目的地にする。
// 拠点・発見したダンジョン（種類ごとの形）・自分の保管箱・目的地までの線と距離を描く。
import { WORLD_SIZE } from '../shared/constants';
import { DUNGEON_LOOT } from '../shared/loot';
import { dungeonDropsEl } from './codex';
import { DUNGEONS, DUNGEON_LABEL, DUNGEON_LV_MAX, DUNGEON_LV_STEP, dungeonLvAt, FACILITIES, FAC_COLOR, FAC_DESC, FAC_LABEL, STATIONS, type DungeonKind } from '../shared/world';
import { shipStats } from '../shared/defs';
import { S, clearedLeftMin, clearedText, el, lostLeft, minSec } from './state';
import { PIN_COLORS, STAMPS, MAX_STAMPS } from '../shared/constants';
import { addStamp, drawPin, drawStamp, marks, pinName, removePin, removeStamp, setPin, stampName } from './marks';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
/** 機体カラーの色 */
export const COLOR_HEX: Record<string, string> = { red: '#ff5d5d', blue: '#4fb3ff', green: '#5be37d', yellow: '#ffcf3f', purple: '#c77dff', pink: '#ff8fd0', cyan: '#3fe0d0', orange: '#ff9a3c' };
export const KIND_COLOR: Record<string, string> = { planet: '#5f9fff', station: '#b8c4d4', military: '#ff6b5b', mining: '#e0b060', research: '#b38cff', derelict: '#8a909a' };
/** 画面に出す座標（ゲーム内の値の1/100。宇宙は 0〜2000） */
export const coord = (x: number, y: number) => `${Math.round(x / 100)}, ${Math.round(y / 100)}`;

type Me = { x: number; y: number; a: number };
let getMe: () => Me = () => ({ x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, a: 0 });
/** 画面に映っている範囲: 中心(cx,cy) と 1ピクセルあたりのワールド距離の逆数 sc。tgt はなめらかに近づける目標 */
const cam = { cx: WORLD_SIZE / 2, cy: WORLD_SIZE / 2, sc: 0, tcx: 0, tcy: 0, tsc: 0 };
let raf = 0, follow = true, listOpen = true;
type Sel = { x: number; y: number; title: string; sub: string; color: string; kind: string; extra?: string; /** ダンジョンのレベル */ lv?: number; /** 自分のマーク（ピン・スタンプ）を選んだ時 */ mk?: { t: 'p' | 's'; i: number } } | null;
let sel: Sel = null;
const filters = { station: true, dungeon: true, cleared: true, box: true, players: true, marks: true, lv: true };
let toAppFn: (x: number, y: number) => { x: number; y: number } = (x, y) => ({ x, y });

export const mapOpen = () => !$('#mapView').classList.contains('hide');
/** me = 自分の位置を返す関数（開いている間ずっと最新を描く）。toApp = 画面の座標→アプリの座標（スマホを回しているとき） */
export function openMap(me: () => Me, toApp?: (x: number, y: number) => { x: number; y: number }) {
  getMe = me; if (toApp) toAppFn = toApp;
  $('#mapView').classList.remove('hide');
  const m = getMe(), { w, h } = size();
  if (!cam.sc) { cam.sc = cam.tsc = Math.min(w, h) / 40_000; }
  cam.cx = cam.tcx = m.x; cam.cy = cam.tcy = m.y; follow = true; sel = null;
  listOpen = !document.body.classList.contains('phone');
  $('#mapView').classList.toggle('nolist', !listOpen);
  loop();
}
export function closeMap() { $('#mapView').classList.add('hide'); cancelAnimationFrame(raf); raf = 0; }
export function drawMap() { if (mapOpen()) { renderList(); } }

const cv = () => $('#mapCanvas') as HTMLCanvasElement;
const size = () => ({ w: cv().clientWidth || 600, h: cv().clientHeight || 400 });
const minSc = () => { const { w, h } = size(); return Math.min(w, h) / (WORLD_SIZE * 1.1); };
const maxSc = () => { const { w, h } = size(); return Math.min(w, h) / 3000; };
const W2S = (x: number, y: number) => { const { w, h } = size(); return [w / 2 + (x - cam.cx) * cam.sc, h / 2 + (y - cam.cy) * cam.sc]; };
const S2W = (px: number, py: number) => { const { w, h } = size(); return [cam.cx + (px - w / 2) / cam.sc, cam.cy + (py - h / 2) / cam.sc]; };
function clampTarget() {
  cam.tsc = Math.max(minSc(), Math.min(maxSc(), cam.tsc));
  cam.tcx = Math.max(0, Math.min(WORLD_SIZE, cam.tcx)); cam.tcy = Math.max(0, Math.min(WORLD_SIZE, cam.tcy));
}
/** 画面上の点(px,py)を動かさずに拡大縮小 */
function zoomAt(f: number, px?: number, py?: number) {
  const { w, h } = size(); px ??= w / 2; py ??= h / 2;
  const [wx, wy] = [cam.tcx + (px - w / 2) / cam.tsc, cam.tcy + (py - h / 2) / cam.tsc];
  cam.tsc *= f; clampTarget();
  cam.tcx = wx - (px - w / 2) / cam.tsc; cam.tcy = wy - (py - h / 2) / cam.tsc; clampTarget();
}
function flyTo(x: number, y: number, sc?: number) { follow = false; cam.tcx = x; cam.tcy = y; if (sc) cam.tsc = sc; clampTarget(); }

function loop() {
  cancelAnimationFrame(raf);
  const step = () => {
    if (!mapOpen()) return;
    const m = getMe();
    if (follow) { cam.tcx = m.x; cam.tcy = m.y; }
    const k = 0.22;
    cam.cx += (cam.tcx - cam.cx) * k; cam.cy += (cam.tcy - cam.cy) * k; cam.sc *= Math.pow(cam.tsc / cam.sc, k);
    paint(m);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  renderList();
}

/* ---------- 描画 ---------- */
const stars = Array.from({ length: 260 }, (_, i) => { const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); }; return { x: r(1), y: r(2), s: r(3), d: 0.2 + r(4) * 0.8 }; });
/** ダンジョンの種類ごとの形（ミニマップでも同じ形を使う） */
export function shape(g: CanvasRenderingContext2D, kind: DungeonKind, x: number, y: number, r: number) {
  g.beginPath();
  if (kind === 'planet') g.arc(x, y, r, 0, Math.PI * 2);
  else if (kind === 'station') g.rect(x - r, y - r, r * 2, r * 2);
  else if (kind === 'military') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.1, y + r * 0.9); g.lineTo(x - r * 1.1, y + r * 0.9); g.closePath(); }
  else if (kind === 'mining') { g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 1.1, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r * 1.1, y); g.closePath(); }
  else if (kind === 'research') for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; i ? g.lineTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1) : g.moveTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); }
  else { g.moveTo(x - r, y - r * 0.35); g.lineTo(x - r * 0.35, y - r * 0.35); g.lineTo(x - r * 0.35, y - r); g.lineTo(x + r * 0.35, y - r); g.lineTo(x + r * 0.35, y - r * 0.35); g.lineTo(x + r, y - r * 0.35); g.lineTo(x + r, y + r * 0.35); g.lineTo(x + r * 0.35, y + r * 0.35); g.lineTo(x + r * 0.35, y + r); g.lineTo(x - r * 0.35, y + r); g.lineTo(x - r * 0.35, y + r * 0.35); g.lineTo(x - r, y + r * 0.35); }
  g.closePath();
}
function paint(m: Me) {
  const c = cv(), { w, h } = size(), dpr = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 背景: 宇宙の色と星（拡大で少しずれて奥行きが出る）
  const bg = g.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, Math.max(w, h)); bg.addColorStop(0, '#0b1430'); bg.addColorStop(1, '#03060e');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (const s of stars) { const px = ((s.x * w * 1.5 - cam.cx * cam.sc * 0.02 * s.d) % w + w) % w, py = ((s.y * h * 1.5 - cam.cy * cam.sc * 0.02 * s.d) % h + h) % h; g.fillStyle = `rgba(200,220,255,${0.15 + s.s * 0.5})`; g.fillRect(px, py, s.s < 0.9 ? 1 : 2, s.s < 0.9 ? 1 : 2); }
  const zoom = cam.sc / minSc();
  // 区画の格子と座標（拡大すると細かく）
  const step = zoom > 12 ? 2_000 : zoom > 4 ? 10_000 : 20_000;
  const [x0, y0] = S2W(0, 0), [x1, y1] = S2W(w, h);
  g.lineWidth = 1; g.font = '10px sans-serif'; g.fillStyle = 'rgba(160,185,225,.45)';
  for (let v = Math.max(0, Math.floor(x0 / step) * step); v <= Math.min(WORLD_SIZE, x1); v += step) { const [px] = W2S(v, 0); g.strokeStyle = v % 20_000 ? 'rgba(140,170,220,.06)' : 'rgba(140,170,220,.14)'; g.beginPath(); g.moveTo(px, 0); g.lineTo(px, h); g.stroke(); g.textAlign = 'left'; g.fillText(String(v / 100), px + 3, 12); }
  for (let v = Math.max(0, Math.floor(y0 / step) * step); v <= Math.min(WORLD_SIZE, y1); v += step) { const [, py] = W2S(0, v); g.strokeStyle = v % 20_000 ? 'rgba(140,170,220,.06)' : 'rgba(140,170,220,.14)'; g.beginPath(); g.moveTo(0, py); g.lineTo(w, py); g.stroke(); g.textAlign = 'left'; g.fillText(String(v / 100), 3, py - 3); }
  const [bx, by] = W2S(0, 0); g.strokeStyle = 'rgba(255,93,93,.55)'; g.lineWidth = 2; g.setLineDash([8, 6]); g.strokeRect(bx, by, WORLD_SIZE * cam.sc, WORLD_SIZE * cam.sc); g.setLineDash([]);
  // ダンジョンのレベルの目安: 拠点から遠いほど高い。色（緑→黄→赤）と、拠点の北側に「LvN」の札
  if (filters.lv) {
    const cell = 22, col = (L: number) => `hsla(${Math.round(140 - 140 * (L - 1) / (DUNGEON_LV_MAX - 1))},85%,52%,.12)`;
    for (let sy = 0; sy < h; sy += cell) for (let sx = 0; sx < w; sx += cell) {
      const [wx, wy] = S2W(sx + cell / 2, sy + cell / 2); if (wx < 0 || wy < 0 || wx > WORLD_SIZE || wy > WORLD_SIZE) continue;
      g.fillStyle = col(dungeonLvAt(wx, wy)); g.fillRect(sx, sy, cell, cell);
    }
    // レベルの境目の線（いちばん近い拠点がその拠点の所だけ）
    g.lineWidth = 1; g.setLineDash([4, 5]);
    for (const s of STATIONS) for (let L = 1; L < DUNGEON_LV_MAX; L++) {
      const R = DUNGEON_LV_STEP * L, N = 180; let on = false;
      g.strokeStyle = `hsla(${Math.round(140 - 140 * L / (DUNGEON_LV_MAX - 1))},85%,62%,.35)`; g.beginPath();
      for (let i = 0; i <= N; i++) {
        const an = i / N * Math.PI * 2, wx = s.x + Math.cos(an) * R, wy = s.y + Math.sin(an) * R;
        const mine = wx >= 0 && wy >= 0 && wx <= WORLD_SIZE && wy <= WORLD_SIZE && STATIONS.every(o => o === s || Math.hypot(o.x - wx, o.y - wy) >= R - 1);
        const [px, py] = W2S(wx, wy);
        if (mine) { if (on) g.lineTo(px, py); else g.moveTo(px, py); } on = mine;
      }
      g.stroke();
    }
    g.setLineDash([]);
    g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)';
    for (const s of STATIONS) for (let L = 2; L <= DUNGEON_LV_MAX; L++) {
      const wy = s.y - DUNGEON_LV_STEP * (L - 1) - DUNGEON_LV_STEP / 2; if (wy < 0 || dungeonLvAt(s.x, wy) !== L) continue;
      const [px, py] = W2S(s.x, wy); if (px < -40 || py < -20 || px > w + 40 || py > h + 20) continue;
      if (DUNGEON_LV_STEP * cam.sc < 16) continue;   // 縮小しすぎて帯が細い時は札を出さない
      const t = `Lv${L}`; g.strokeText(t, px, py + 4); g.fillStyle = `hsl(${Math.round(140 - 140 * (L - 1) / (DUNGEON_LV_MAX - 1))},85%,68%)`; g.fillText(t, px, py + 4);
    }
    g.textAlign = 'left';
  }
  // 拠点（セーフティエリア）
  if (filters.station) for (const s of STATIONS) {
    const [x, y] = W2S(s.x, s.y), rr = Math.max(6, s.safeR * cam.sc);
    const gl = g.createRadialGradient(x, y, 0, x, y, rr); gl.addColorStop(0, 'rgba(91,227,125,.35)'); gl.addColorStop(1, 'rgba(91,227,125,.04)');
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.strokeStyle = 'rgba(91,227,125,.6)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#5be37d'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = '#0a1a10'; g.lineWidth = 2; g.stroke();
    g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; const nm = s.name.split(' ').pop() ?? s.name; g.strokeText(nm, x, y - 11); g.fillStyle = '#bff5cf'; g.fillText(nm, x, y - 11);
  }
  // セーフティエリアの施設（近づいて拡大すると見える）。どこで何ができるか
  if (filters.station) for (const f of FACILITIES) {
    const [x, y] = W2S(f.x, f.y); if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue;
    const rr = f.r * cam.sc, col = '#' + FAC_COLOR[f.kind].toString(16).padStart(6, '0');
    if (rr < 2.5) continue;
    g.fillStyle = col + '33'; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(4, rr), 0, 7); g.fill(); g.stroke();
    if (rr > 5) {
      const lb = FAC_LABEL[f.kind]; g.font = `bold ${rr > 16 ? 12 : 10}px sans-serif`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)';
      g.strokeText(lb, x, y + Math.max(4, rr) + 13); g.fillStyle = col; g.fillText(lb, x, y + Math.max(4, rr) + 13);
    }
  }
  // ダンジョン（種類ごとの形と色。入った所は白い輪、攻略した所は金の✓）
  if (filters.dungeon) for (const d of DUNGEONS) {
    const f = S.found.get(d.id); if (!f || (!filters.cleared && f.c)) continue;
    const [x, y] = W2S(d.x, d.y); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    const rr = Math.min(11, 3.5 + zoom * 0.35);
    shape(g, d.kind, x, y, rr); g.fillStyle = KIND_COLOR[d.kind]; g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.stroke();
    if (f.e) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, rr + 4, 0, 7); g.stroke(); }
    if (f.c) { g.fillStyle = '#ffd36a'; g.font = `bold ${Math.round(rr + 5)}px sans-serif`; g.textAlign = 'left'; g.fillText('✓', x + rr + 2, y + 4); }
    { const lm = clearedLeftMin(d.id);   // だれかが攻略してリセット待ち
      if (lm) { const t = zoom > 3 ? `攻略済み あと${lm}分` : `${lm}分`; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(t, x, y - rr - 6); g.fillStyle = '#ffd36a'; g.fillText(t, x, y - rr - 6); } }
    if (zoom > 6) { g.font = '11px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; const t = `Lv${d.level}`; g.strokeText(t, x, y + rr + 13); g.fillStyle = '#e6eef8'; g.fillText(t, x, y + rr + 13); }
  }
  // 自分の保管箱（自分にしか見えない）
  if (filters.box) for (const [, bx2, by2, , left] of S.prof.boxes ?? []) {
    const [x, y] = W2S(bx2, by2), z = 6;
    g.fillStyle = left >= 0 ? '#ff5d5d' : '#ffb547'; g.fillRect(x - z, y - z, z * 2, z * 2); g.strokeStyle = '#1a1206'; g.lineWidth = 2; g.strokeRect(x - z, y - z, z * 2, z * 2);
    g.fillStyle = '#1a1206'; g.fillRect(x - z, y - 1, z * 2, 2);
  }
  // ロストボックス（撃墜されて落とした戦利品）: 赤い箱と、消えるまでの時間
  { const L = S.you?.lost, left = lostLeft();
    if (L && left !== null) {
      const [x, y] = W2S(L[0], L[1]), z = 7, p = 0.6 + 0.4 * Math.sin(performance.now() / 180);
      g.save(); g.globalAlpha = p; g.strokeStyle = '#ff5d5d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 14 + 4 * (1 - p), 0, 7); g.stroke(); g.restore();
      g.fillStyle = '#ff5d5d'; g.fillRect(x - z, y - z, z * 2, z * 2); g.strokeStyle = '#2a0808'; g.lineWidth = 2; g.strokeRect(x - z, y - z, z * 2, z * 2);
      g.beginPath(); g.moveTo(x - z, y - z); g.lineTo(x + z, y + z); g.moveTo(x + z, y - z); g.lineTo(x - z, y + z); g.stroke();
      const t = `ロストボックス ${left < 0 ? '（リセットまで）' : minSec(left)}`;
      g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(t, x, y - 18); g.fillStyle = '#ffb3b3'; g.fillText(t, x, y - 18);
    } }
  // ほかのプレイヤー（1分ごとの位置。古いほど薄い線でたどれる）
  if (filters.players) for (const [acc, name, color, hist] of S.pings) {
    if (acc === S.myAcc || acc === S.top?.acc || S.coop?.m.some(c => c.acc === acc) || !hist.length) continue;   // 1位は王冠・協力者は今の位置だけ出す
    const col = COLOR_HEX[color] ?? '#7fd4ff', ageNow = hist[0][3] + Math.floor((Date.now() - S.pingsAt) / 60_000);
    g.strokeStyle = col; g.lineWidth = 1.5;
    for (let i = hist.length - 1; i > 0; i--) {
      const [ax, ay] = W2S(hist[i][0], hist[i][1]), [bx3, by3] = W2S(hist[i - 1][0], hist[i - 1][1]);
      g.globalAlpha = 0.6 * (1 - hist[i][3] / 62); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx3, by3); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(ax, ay, 1.8, 0, 7); g.fill();
    }
    g.globalAlpha = Math.max(0.35, 1 - ageNow / 30);
    const [x, y] = W2S(hist[0][0], hist[0][1]);
    g.fillStyle = col; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.lineTo(x - 6, y); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
    g.font = 'bold 11px sans-serif'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)';
    const t = `${name}　${ageNow <= 0 ? 'たった今' : ageNow + '分前'}${hist[0][2] === 'dungeon' ? '（ダンジョン内）' : ''}`;
    g.strokeText(t, x + 9, y + 4); g.fillStyle = '#e6eef8'; g.fillText(t, x + 9, y + 4); g.globalAlpha = 1;
  }
  // 協力者（いつでも今の位置が見える。絞り込みに関係なく出す）
  for (const c of S.coop?.m ?? []) {
    if (c.place !== 'arena' && (c.x || c.y)) {
      const [x, y] = W2S(c.x, c.y), t = performance.now() / 260, col = '#7dffb0';
      g.strokeStyle = `rgba(125,255,176,${0.45 + 0.4 * Math.sin(t)})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 12 + 4 * Math.sin(t), 0, 7); g.stroke();
      g.globalAlpha = c.on ? 1 : 0.55; g.fillStyle = col; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 7, y); g.lineTo(x, y + 8); g.lineTo(x - 7, y); g.closePath(); g.fill(); g.strokeStyle = '#06210f'; g.lineWidth = 1.5; g.stroke();
      const lb = `🤝 ${c.name}${c.place === 'dungeon' ? '（ダンジョンの中）' : c.place === 'down' ? '（撃墜中）' : c.on ? '' : '（ログアウト中・最後の位置）'}`;
      g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(lb, x, y - 18); g.fillStyle = col; g.fillText(lb, x, y - 18); g.globalAlpha = 1;
      const m2 = getMe(), [ax, ay] = W2S(m2.x, m2.y);   // 自分から協力者への細い線
      g.strokeStyle = 'rgba(125,255,176,.35)'; g.lineWidth = 1; g.setLineDash([3, 5]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
    } }
  // ランキング1位（いつでも今の位置が見える）
  if (S.top && S.top.acc !== S.myAcc) {
    const [x, y] = W2S(S.top.x, S.top.y), t = performance.now() / 300;
    g.strokeStyle = `rgba(255,211,106,${0.5 + 0.4 * Math.sin(t)})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 13 + 4 * Math.sin(t), 0, 7); g.stroke();
    g.fillStyle = '#ffd36a'; g.beginPath(); g.moveTo(x - 9, y + 4); g.lineTo(x - 9, y - 5); g.lineTo(x - 4.5, y - 1); g.lineTo(x, y - 8); g.lineTo(x + 4.5, y - 1); g.lineTo(x + 9, y - 5); g.lineTo(x + 9, y + 4); g.closePath(); g.fill();
    g.strokeStyle = '#3a2600'; g.lineWidth = 1.5; g.stroke();
    const lb = `👑 1位 ${S.top.name}（${S.top.rating}pt）${S.top.place === 'dungeon' ? ' ダンジョン内' : ''}`;
    g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(lb, x, y - 20); g.fillStyle = '#ffd36a'; g.fillText(lb, x, y - 20);
  }
  // 目的地: ピンと、自分からの点線・距離・かかる時間
  const [mx, my] = W2S(m.x, m.y);
  if (S.waypoint) {
    const [x, y] = W2S(S.waypoint.x, S.waypoint.y), dist = Math.hypot(S.waypoint.x - m.x, S.waypoint.y - m.y);
    g.strokeStyle = 'rgba(255,181,71,.8)'; g.lineWidth = 2; g.setLineDash([6, 6]); g.lineDashOffset = -performance.now() / 60; g.beginPath(); g.moveTo(mx, my); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
    const t = performance.now() / 400; g.strokeStyle = `rgba(255,181,71,${0.4 + 0.3 * Math.sin(t)})`; g.beginPath(); g.arc(x, y, 12 + 3 * Math.sin(t), 0, 7); g.stroke();
    g.fillStyle = '#ffb547'; g.beginPath(); g.moveTo(x, y); g.arc(x, y - 16, 8, Math.PI * 0.75, Math.PI * 2.25); g.closePath(); g.fill(); g.fillStyle = '#201300'; g.beginPath(); g.arc(x, y - 16, 3, 0, 7); g.fill();
    const sp = shipStats(S.prof.equip, S.prof.lv).speed, sec = dist / sp;
    const label = `${S.waypoint.label}　${Math.round(dist / 100)}（約${sec < 90 ? Math.round(sec) + '秒' : Math.round(sec / 60) + '分'}）`;
    g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(label, x, y - 30); g.fillStyle = '#ffd9a0'; g.fillText(label, x, y - 30);
  }
  // 自分のマーク: スタンプ（丸に記号）とピン（しずく形）
  if (filters.marks) {
    const sr = Math.max(7, Math.min(12, 5 + zoom * 0.4));
    marks.s.forEach(([k, sx, sy]) => { const [x, y] = W2S(sx, sy); if (x > -20 && y > -20 && x < w + 20 && y < h + 20) drawStamp(g, x, y, k, sr); });
    marks.p.forEach((pp, i) => { if (!pp) return; const [x, y] = W2S(pp[0], pp[1]); drawPin(g, x, y, PIN_COLORS[i]); });
  }
  // 自分（向きの分かる矢印）
  g.save(); g.translate(mx, my); g.rotate(m.a);
  g.fillStyle = 'rgba(79,179,255,.25)'; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#4fb3ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  // 選んだ場所の印
  if (sel) { const [x, y] = W2S(sel.x, sel.y); g.strokeStyle = '#fff'; g.lineWidth = 2; const r = 14, q = 5; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x + sx * r, y + sy * (r - q)); g.lineTo(x + sx * r, y + sy * r); g.lineTo(x + sx * (r - q), y + sy * r); g.stroke(); } }
  $('#mapCoord').textContent = `現在地 ${coord(m.x, m.y)}　表示 ×${zoom.toFixed(1)}`;
  $('#mapFollow').classList.toggle('on', follow);
}

/* ---------- 情報カード ---------- */
function showCard(s: Sel) {
  sel = s; const card = $('#mapCard'); card.textContent = '';
  if (!s) { card.classList.add('hide'); return; }
  const m = getMe(), dist = Math.hypot(s.x - m.x, s.y - m.y), sp = shipStats(S.prof.equip, S.prof.lv).speed, sec = dist / sp;
  card.append(...[el('div', { class: 'mc-h' }, el('i', { class: 'mc-dot', style: `background:${s.color}` }), el('b', {}, s.title), el('button', { class: 'mc-x', 'aria-label': '閉じる', onclick: () => showCard(null) }, '×')),
    el('p', { class: 'mc-sub' }, s.sub), s.extra ? el('p', { class: 'mc-sub' }, s.extra) : null,
    s.lv && s.kind in DUNGEON_LOOT ? dungeonDropsEl(s.kind as DungeonKind, s.lv, closeMap) : null,
    el('p', { class: 'mc-sub' }, `座標 ${coord(s.x, s.y)}　距離 ${Math.round(dist / 100)}　約${sec < 90 ? Math.round(sec) + '秒' : Math.round(sec / 60) + '分'}`),
    el('div', { class: 'mc-btns' },
      el('button', { class: 'pri', onclick: () => { setWaypoint(s.x, s.y, s.title); showCard(null); } }, S.waypoint && Math.hypot(S.waypoint.x - s.x, S.waypoint.y - s.y) < 1 ? '目的地に設定中' : '目的地にする'),
      el('button', { onclick: () => flyTo(s.x, s.y, Math.max(cam.tsc, minSc() * 8)) }, 'ここを拡大')),
    s.mk ? el('div', { class: 'mc-btns' }, el('button', { class: 'danger', onclick: () => { if (s.mk!.t === 'p') removePin(s.mk!.i); else removeStamp(s.mk!.i); showCard(null); renderList(); } }, 'このマークを消す'))
      : markPalette(s.x, s.y)].filter(Boolean) as Node[]);
  card.classList.remove('hide');
}
/** ゼルダのように、この場所にピン（色ごとに1本）かスタンプ（100個まで）を付ける */
function markPalette(x: number, y: number) {
  const done = () => { showCard(null); renderList(); };
  return el('div', { class: 'mc-marks' },
    el('small', {}, 'ピンを立てる（各色1本・着くと消える）'),
    el('div', { class: 'mc-pins' }, ...PIN_COLORS.map((c, i) => el('button', { class: 'mpin', title: pinName(i), style: `--pc:${c}`, onclick: () => { setPin(i, x, y); done(); } }, marks.p[i] ? '↻' : ''))),
    el('small', {}, `スタンプを押す（${marks.s.length}/${MAX_STAMPS}）`),
    el('div', { class: 'mc-stamps' }, ...STAMPS.map((st, k) => el('button', { title: stampName(k), onclick: () => { if (!addStamp(k, x, y)) { alert(`スタンプは${MAX_STAMPS}個までです。いらない物を消してください`); return; } done(); } }, st[0]))));
}
/** 画面の点に一番近い物（拠点・ダンジョン・保管箱）。なければその地点 */
function pickAt(px: number, py: number): Sel {
  const [x, y] = S2W(px, py); let best: Sel = null, bd = (22 / cam.sc) ** 2;
  // 自分のマークがいちばん優先（すぐ消せるように）
  if (filters.marks) {
    let mb: Sel = null, md = (18 / cam.sc) ** 2;
    marks.p.forEach((pp, i) => { if (!pp) return; const q = (pp[0] - x) ** 2 + (pp[1] - 20 / cam.sc - y) ** 2; if (q < md) { md = q; mb = { x: pp[0], y: pp[1], title: pinName(i), sub: 'あなたが立てたピン。その場所に着くと消えます', color: PIN_COLORS[i], kind: 'mark', mk: { t: 'p', i } }; } });
    marks.s.forEach(([k, sx, sy], i) => { const q = (sx - x) ** 2 + (sy - y) ** 2; if (q < md) { md = q; mb = { x: sx, y: sy, title: `スタンプ ${stampName(k)}`, sub: 'あなたが押したスタンプ', color: '#ffd36a', kind: 'mark', mk: { t: 's', i } }; } });
    if (mb) return mb;
  }
  if (filters.station) for (const s of STATIONS) { const q = (s.x - x) ** 2 + (s.y - y) ** 2; if (q < bd) { bd = q; best = { x: s.x, y: s.y, title: s.name, sub: 'セーフティエリア。ドック・倉庫・アウトフィッター・ファブリケーター・トレーディングポスト・コロシアムがある', color: '#5be37d', kind: 'station' }; } }
  if (filters.box) for (const [id, bx, by, n, left] of S.prof.boxes ?? []) { const q = (bx - x) ** 2 + (by - y) ** 2; if (q < bd) { bd = q; best = { x: bx, y: by, title: `保管箱 #${id}`, sub: `自分の保管箱（${n}/15マス）。ほかの人には残骸に見える`, extra: left >= 0 ? `⚠ 攻撃されて偽装が解けた。あと${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}でだれでも開けられる` : undefined, color: left >= 0 ? '#ff5d5d' : '#ffb547', kind: 'box' }; } }
  if (filters.dungeon) for (const d of DUNGEONS) { const f = S.found.get(d.id); if (!f || (!filters.cleared && f.c)) continue; const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; best = { x: d.x, y: d.y, title: `${DUNGEON_LABEL[d.kind]} Lv${d.level}`, sub: (clearedText(d.id) ? `✓ ${clearedText(d.id)}。` : '') + (f.c ? `自分の攻略 ${f.c}回` : f.e ? '入ったことがある' : '発見済み（まだ入っていない）'), color: KIND_COLOR[d.kind], kind: d.kind, lv: d.level }; } }
  if (filters.station) for (const f of FACILITIES) { const q = (f.x - x) ** 2 + (f.y - y) ** 2; if (q < Math.max(bd, (f.r * 1.1) ** 2) && f.r * cam.sc > 2.5) { bd = q; best = { x: f.x, y: f.y, title: FAC_LABEL[f.kind], sub: `${FAC_DESC[f.kind]}。円の中に入ると使えます`, color: '#' + FAC_COLOR[f.kind].toString(16).padStart(6, '0'), kind: 'point' }; } }
  if (S.top && S.top.acc !== S.myAcc) { const q = (S.top.x - x) ** 2 + (S.top.y - y) ** 2; if (q < bd) { bd = q; best = { x: S.top.x, y: S.top.y, title: `👑 ランキング1位 ${S.top.name}`, sub: `強さ ${S.top.rating}pt。1位の位置はいつでも全員に見えます。倒すと多くのポイントがもらえます`, color: '#ffd36a', kind: 'point' }; } }
  for (const c of S.coop?.m ?? []) if (c.place !== 'arena' && (c.x || c.y)) { const q = (c.x - x) ** 2 + (c.y - y) ** 2; if (q < bd) { bd = q; best = { x: c.x, y: c.y, title: `🤝 協力中 ${c.name}`, sub: c.on ? `いまの位置（${c.place === 'dungeon' ? 'ダンジョンの中' : c.place === 'safe' ? 'セーフティエリア' : c.place === 'down' ? '撃墜中' : 'ハザードエリア'}）` : 'ログアウト中（最後の位置）', color: '#7dffb0', kind: 'point' }; } }
  if (filters.players) for (const [acc, name, color, hist] of S.pings) {
    if (acc === S.myAcc || S.coop?.m.some(c => c.acc === acc) || !hist.length) continue;
    const [px2, py2, place, age] = hist[0], q = (px2 - x) ** 2 + (py2 - y) ** 2;
    if (q < bd) { bd = q; best = { x: px2, y: py2, title: name, sub: `${age <= 0 ? 'たった今' : age + '分前'}の位置${place === 'dungeon' ? '（ダンジョンの中）' : place === 'safe' ? '（セーフティエリア）' : '（ハザードエリア）'}。位置は1分ごとに更新`, color: COLOR_HEX[color] ?? '#7fd4ff', kind: 'point' }; }
  }
  if (best) return best;
  if (x < 0 || y < 0 || x > WORLD_SIZE || y > WORLD_SIZE) return null;
  return { x, y, title: `地点 ${coord(x, y)}`, sub: 'なにもない宇宙。目的地にできます', color: '#ffb547', kind: 'point' };
}

/* ---------- 一覧 ---------- */
let listKind = 'all';
function renderList() {
  const box = $('#mapList'); if (!box) return; box.textContent = '';
  const m = getMe();
  const found = DUNGEONS.filter(d => S.found.has(d.id) && (listKind === 'all' || d.kind === listKind)).map(d => ({ d, dist: Math.hypot(d.x - m.x, d.y - m.y) })).sort((a, b) => a.dist - b.dist);
  const kinds = el('div', { class: 'mlkinds' }, el('button', { class: listKind === 'all' ? 'on' : '', onclick: () => { listKind = 'all'; renderList(); } }, 'すべて'),
    ...(Object.keys(DUNGEON_LABEL) as DungeonKind[]).map(k => el('button', { class: listKind === k ? 'on' : '', onclick: () => { listKind = k; renderList(); } }, el('i', { class: 'dotk', style: `background:${KIND_COLOR[k]}` }), DUNGEON_LABEL[k])));
  box.append(el('p', { class: 'note' }, `発見 ${S.found.size} / ${DUNGEONS.length}か所`), kinds);
  const item = (title: string, sub: string, color: string, x: number, y: number, s: Sel) => el('button', { class: 'item', onclick: () => { flyTo(x, y, Math.max(cam.tsc, minSc() * 6)); showCard(s); } },
    el('span', {}, el('i', { class: 'dotk', style: `background:${color}` }), title), el('small', {}, sub));
  { const L = S.you?.lost, left = lostLeft();
    if (L && left !== null) box.append(item(`ロストボックス　${left < 0 ? 'ダンジョンのリセットまで' : `あと ${minSec(left)}`}`, `${coord(L[0], L[1])}　${Math.round(Math.hypot(L[0] - m.x, L[1] - m.y) / 100)}`, '#ff5d5d', L[0], L[1], { x: L[0], y: L[1], title: 'ロストボックス', sub: '撃墜された時に落とした戦利品。時間が来ると消えます', color: '#ff5d5d', kind: 'point' } as Sel)); }
  marks.p.forEach((pp, i) => { if (pp) box.append(item(pinName(i), `${coord(pp[0], pp[1])}　${Math.round(Math.hypot(pp[0] - m.x, pp[1] - m.y) / 100)}`, PIN_COLORS[i], pp[0], pp[1], { x: pp[0], y: pp[1], title: pinName(i), sub: 'あなたが立てたピン', color: PIN_COLORS[i], kind: 'mark', mk: { t: 'p', i } })); });
  if (marks.s.length) box.append(el('p', { class: 'note' }, `スタンプ ${marks.s.length}/${MAX_STAMPS}　（地図で押すと消せます）`));
  for (const [id, bx, by, n, left] of S.prof.boxes ?? []) box.append(item(`保管箱 #${id}（${n}/15）${left >= 0 ? ' ⚠' : ''}`, `${coord(bx, by)}　${Math.round(Math.hypot(bx - m.x, by - m.y) / 100)}`, left >= 0 ? '#ff5d5d' : '#ffb547', bx, by, pickAtWorld(bx, by)));
  for (const s of STATIONS) box.append(item(s.name, `${coord(s.x, s.y)}　${Math.round(Math.hypot(s.x - m.x, s.y - m.y) / 100)}`, '#5be37d', s.x, s.y, pickAtWorld(s.x, s.y)));
  if (!found.length) box.append(el('p', { class: 'note' }, 'まだ発見したダンジョンはありません。ハザードエリアを飛ぶと、近くのダンジョンが記録されます。'));
  for (const { d, dist } of found.slice(0, 80)) {
    const f = S.found.get(d.id)!;
    box.append(item(`${DUNGEON_LABEL[d.kind]} Lv${d.level}${f.e ? ' ●' : ''}${f.c ? ' ✓' : ''}${clearedLeftMin(d.id) ? `　攻略済み・あと${clearedLeftMin(d.id)}分` : ''}`, `${coord(d.x, d.y)}　${Math.round(dist / 100)}`, KIND_COLOR[d.kind], d.x, d.y, pickAtWorld(d.x, d.y)));
  }
}
function pickAtWorld(x: number, y: number) { const [px, py] = W2S(x, y); const save = { ...cam }; const r = pickAt(px, py); Object.assign(cam, save); return r ?? { x, y, title: coord(x, y), sub: '', color: '#fff', kind: 'point' }; }

export function setWaypoint(x: number, y: number, label: string) {
  S.waypoint = { x, y, label };
  try { localStorage.setItem('sf_wp', JSON.stringify(S.waypoint)); } catch { /* 保存できなくても続ける */ }
}

/* ---------- 操作: ドラッグで移動、ホイール・ピンチで拡大、タップで選ぶ、ダブルタップで拡大 ---------- */
export function setupMap() {
  try { const w = JSON.parse(localStorage.getItem('sf_wp') || 'null'); if (w && Number.isFinite(w.x)) S.waypoint = w; } catch { /* 無視 */ }
  const c = cv();
  const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
    // 星図が画面に出ている四角（指の位置と同じ測り方）と、星図の中の大きさの比で直す。
    // 「PC版の画面で表示」の縮め方や、スマホを回している時も、ブラウザの違いに関係なく合う
    const r = c.getBoundingClientRect(), a = toAppFn(r.left, r.top), b = toAppFn(r.right, r.bottom), p = toAppFn(e.clientX, e.clientY);
    const L = Math.min(a.x, b.x), T = Math.min(a.y, b.y), RW = Math.abs(b.x - a.x) || 1, RH = Math.abs(b.y - a.y) || 1;
    return { x: (p.x - L) * (c.clientWidth || RW) / RW, y: (p.y - T) * (c.clientHeight || RH) / RH };
  };
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0, pinch = 0, lastTap = 0;
  if (location.hostname === 'localhost') (window as any).__map = { cam: () => ({ ...cam }), local: (x: number, y: number) => local({ clientX: x, clientY: y } as MouseEvent) };   // 確認用
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } };
  c.onpointermove = e => {
    const prev = pts.get(e.pointerId); if (!prev) return;
    const p = local(e); pts.set(e.pointerId, p);
    if (pts.size === 1) {
      const dx = p.x - prev.x, dy = p.y - prev.y; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { follow = false; cam.tcx -= dx / cam.tsc; cam.tcy -= dy / cam.tsc; cam.cx -= dx / cam.sc; cam.cy -= dy / cam.sc; clampTarget(); }
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); moved += 99;
      if (pinch) { zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); cam.sc = cam.tsc; cam.cx = cam.tcx; cam.cy = cam.tcy; } pinch = d;
    }
  };
  const up = (e: PointerEvent) => {
    const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    if (!p || moved > 6 || pts.size) return;
    const now = performance.now();
    if (now - lastTap < 300) { follow = false; zoomAt(2, p.x, p.y); lastTap = 0; return; }        // ダブルタップで拡大
    lastTap = now; showCard(pickAt(p.x, p.y));
  };
  c.onpointerup = up; c.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
  c.onwheel = e => { e.preventDefault(); const p = local(e); follow = false; zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y); };
  $('#mapZoomIn').onclick = () => zoomAt(1.6);
  $('#mapZoomOut').onclick = () => zoomAt(1 / 1.6);
  $('#mapAll').onclick = () => { follow = false; cam.tcx = cam.tcy = WORLD_SIZE / 2; cam.tsc = minSc(); };
  $('#mapFollow').onclick = () => { follow = true; cam.tsc = Math.max(cam.tsc, minSc() * 6); };
  $('#mapListBtn').onclick = () => { listOpen = !listOpen; $('#mapView').classList.toggle('nolist', !listOpen); };
  $('#mapClose').onclick = closeMap;
  $('#wpClear').onclick = () => { S.waypoint = null; try { localStorage.removeItem('sf_wp'); } catch { /* 無視 */ } };
  for (const k of Object.keys(filters) as (keyof typeof filters)[]) {
    const b = document.querySelector(`[data-mf="${k}"]`) as HTMLElement | null; if (!b) continue;
    b.classList.toggle('on', filters[k]); b.onclick = () => { filters[k] = !filters[k]; b.classList.toggle('on', filters[k]); if (sel && !filters[k]) showCard(null); };
  }
}
