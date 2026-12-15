// 全体マップ: 拠点・発見したダンジョン・自分の位置・目的地。タップで目的地を決める
import { WORLD_SIZE } from '../shared/constants';
import { DUNGEONS, DUNGEON_LABEL, STATIONS } from '../shared/world';
import { S, el } from './state';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
export const KIND_COLOR: Record<string, string> = { planet: '#5f9fff', station: '#b8c4d4', military: '#ff6b5b', mining: '#e0b060', research: '#b38cff', derelict: '#8a909a' };
/** 画面に出す座標（ゲーム内の値の1/100。宇宙は 0〜2000） */
export const coord = (x: number, y: number) => `${Math.round(x / 100)}, ${Math.round(y / 100)}`;

let zoomNear = false;
let me = { x: 0, y: 0 };
export const mapOpen = () => !$('#mapView').classList.contains('hide');
export function openMap(pos: { x: number; y: number }) { me = pos; $('#mapView').classList.remove('hide'); drawMap(); }
export function closeMap() { $('#mapView').classList.add('hide'); }

function view() {
  const cv = $('#mapCanvas') as HTMLCanvasElement, r = cv.getBoundingClientRect();
  const span = zoomNear ? 40_000 : WORLD_SIZE;
  const cx = zoomNear ? me.x : WORLD_SIZE / 2, cy = zoomNear ? me.y : WORLD_SIZE / 2;
  const sc = Math.min(r.width, r.height) / span;
  return { cv, r, sc, ox: r.width / 2 - cx * sc, oy: r.height / 2 - cy * sc };
}
export function drawMap() {
  if (!mapOpen()) return;
  const { cv, r, sc, ox, oy } = view(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
  const P = (x: number, y: number) => [ox + x * sc, oy + y * sc];
  // 宇宙の外枠と格子
  g.strokeStyle = 'rgba(140,170,220,.12)'; g.lineWidth = 1;
  for (let v = 0; v <= WORLD_SIZE; v += 20_000) { const [a, b] = P(v, 0), [c, d] = P(v, WORLD_SIZE); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); const [e, f] = P(0, v), [h, i] = P(WORLD_SIZE, v); g.beginPath(); g.moveTo(e, f); g.lineTo(h, i); g.stroke(); }
  const [bx, by] = P(0, 0); g.strokeStyle = 'rgba(255,93,93,.5)'; g.strokeRect(bx, by, WORLD_SIZE * sc, WORLD_SIZE * sc);
  // 拠点（セーフティエリア）
  for (const s of STATIONS) {
    const [x, y] = P(s.x, s.y);
    g.fillStyle = 'rgba(91,227,125,.18)'; g.beginPath(); g.arc(x, y, Math.max(5, s.safeR * sc), 0, 7); g.fill();
    g.fillStyle = '#5be37d'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    g.fillStyle = '#bff5cf'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText(s.name.split(' ').pop() ?? s.name, x, y - 10);
  }
  // 発見したダンジョン（入った所は輪、攻略した所は✓）
  for (const d of DUNGEONS) {
    const f = S.found.get(d.id); if (!f) continue;
    const [x, y] = P(d.x, d.y), rr = zoomNear ? 6 : 3.5;
    g.fillStyle = KIND_COLOR[d.kind]; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    if (f.e) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, rr + 3, 0, 7); g.stroke(); }
    if (f.c) { g.fillStyle = '#ffd36a'; g.font = `bold ${zoomNear ? 13 : 10}px sans-serif`; g.textAlign = 'left'; g.fillText('✓', x + rr + 2, y + 4); }
    if (zoomNear) { g.fillStyle = '#c9d6ea'; g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillText(`${DUNGEON_LABEL[d.kind]} Lv${d.level}`, x, y + rr + 13); }
  }
  // 自分の保管箱（自分にしか見えない）
  for (const [, bx, by, , left] of S.prof.boxes ?? []) {
    const [x, y] = P(bx, by), z = zoomNear ? 6 : 4;
    g.fillStyle = left >= 0 ? '#ff5d5d' : '#ffb547'; g.fillRect(x - z, y - z, z * 2, z * 2); g.strokeStyle = '#1a1206'; g.lineWidth = 1.5; g.strokeRect(x - z, y - z, z * 2, z * 2);
    if (zoomNear) { g.fillStyle = '#ffd9a0'; g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillText('保管箱', x, y + z + 13); }
  }
  // 目的地と自分
  if (S.waypoint) { const [x, y] = P(S.waypoint.x, S.waypoint.y); g.strokeStyle = '#ffb547'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); }
  const [mx, my] = P(me.x, me.y);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(mx, my, 5, 0, 7); g.fill(); g.strokeStyle = '#4fb3ff'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, 9, 0, 7); g.stroke();
  $('#mapCoord').textContent = `現在地 ${coord(me.x, me.y)}`;
  $('#mapZoom').textContent = zoomNear ? '全体を見る' : '周辺を拡大';
  renderList();
}
function renderList() {
  const box = $('#mapList'); box.textContent = '';
  const found = DUNGEONS.filter(d => S.found.has(d.id)).map(d => ({ d, dist: Math.hypot(d.x - me.x, d.y - me.y) })).sort((a, b) => a.dist - b.dist);
  box.append(el('p', { class: 'note' }, `発見 ${found.length} / ${DUNGEONS.length}か所　●入った　✓攻略した　■自分の保管箱`));
  if (!found.length) box.append(el('p', { class: 'note' }, 'まだ発見したダンジョンはありません。ハザードエリアを飛ぶと、近くのダンジョンが記録されます。'));
  for (const [id, bx, by, n, left] of S.prof.boxes ?? []) box.append(el('button', { class: 'item', onclick: () => setWaypoint(bx, by, `保管箱 #${id}`) },
    el('span', {}, el('i', { class: 'dotk', style: `background:${left >= 0 ? '#ff5d5d' : '#ffb547'};border-radius:2px` }), `保管箱 #${id}（${n}/15マス）${left >= 0 ? `　⚠ 攻撃された あと${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}`),
    el('small', {}, `${coord(bx, by)}　距離${Math.round(Math.hypot(bx - me.x, by - me.y) / 100)}`)));
  for (const s of STATIONS) box.append(el('button', { class: 'item', onclick: () => setWaypoint(s.x, s.y, s.name) }, el('span', {}, `🟢 ${s.name}`), el('small', {}, `${coord(s.x, s.y)}　${Math.round(Math.hypot(s.x - me.x, s.y - me.y) / 100)}`)));
  for (const { d, dist } of found) {
    const f = S.found.get(d.id)!;
    box.append(el('button', { class: 'item', onclick: () => setWaypoint(d.x, d.y, `${DUNGEON_LABEL[d.kind]} Lv${d.level}`) },
      el('span', {}, el('i', { class: 'dotk', style: `background:${KIND_COLOR[d.kind]}` }), `${DUNGEON_LABEL[d.kind]} Lv${d.level}${f.e ? ' ●' : ''}${f.c ? ` ✓${f.c > 1 ? f.c : ''}` : ''}`),
      el('small', {}, `${coord(d.x, d.y)}　距離${Math.round(dist / 100)}`)));
  }
}
export function setWaypoint(x: number, y: number, label: string) {
  S.waypoint = { x, y, label };
  try { localStorage.setItem('sf_wp', JSON.stringify(S.waypoint)); } catch { /* 保存できなくても続ける */ }
  drawMap();
}
export function setupMap() {
  try { const w = JSON.parse(localStorage.getItem('sf_wp') || 'null'); if (w && Number.isFinite(w.x)) S.waypoint = w; } catch { /* 無視 */ }
  const cv = $('#mapCanvas') as HTMLCanvasElement;
  cv.onclick = e => {
    const { r, sc, ox, oy } = view();
    const x = (e.clientX - r.left - ox) / sc, y = (e.clientY - r.top - oy) / sc;
    if (x < 0 || y < 0 || x > WORLD_SIZE || y > WORLD_SIZE) return;
    // 近くに発見済みのダンジョンや拠点があればそこへ吸い付ける
    let best: { x: number; y: number; label: string } | null = null, bd = (14 / sc) ** 2;
    for (const s of STATIONS) { const q = (s.x - x) ** 2 + (s.y - y) ** 2; if (q < bd) { bd = q; best = { x: s.x, y: s.y, label: s.name }; } }
    for (const [id, bx, by] of S.prof.boxes ?? []) { const q = (bx - x) ** 2 + (by - y) ** 2; if (q < bd) { bd = q; best = { x: bx, y: by, label: `保管箱 #${id}` }; } }
    for (const d of DUNGEONS) { if (!S.found.has(d.id)) continue; const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; best = { x: d.x, y: d.y, label: `${DUNGEON_LABEL[d.kind]} Lv${d.level}` }; } }
    best ? setWaypoint(best.x, best.y, best.label) : setWaypoint(x, y, `地点 ${coord(x, y)}`);
  };
  $('#mapZoom').onclick = () => { zoomNear = !zoomNear; drawMap(); };
  $('#mapClose').onclick = closeMap;
  $('#wpClear').onclick = () => { S.waypoint = null; try { localStorage.removeItem('sf_wp'); } catch { /* 無視 */ } drawMap(); };
  addEventListener('resize', () => drawMap());
}
