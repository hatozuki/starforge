import { NG_MSG, isNg } from '../shared/ngwords';
import { fixAcct, fixErr, fixOpen, showFix } from './fixname';
import Phaser from 'phaser';
// 見出し用のSF風フォント（英数字だけ。日本語は端末のフォント）
import '@fontsource/orbitron/latin-500.css'; import '@fontsource/orbitron/latin-700.css'; import '@fontsource/orbitron/latin-900.css';
import '@fontsource/rajdhani/latin-500.css'; import '@fontsource/rajdhani/latin-600.css'; import '@fontsource/rajdhani/latin-700.css';
import { COLORS, DT, PROTOCOL_VERSION, SHIP, SNAP_EVERY, TICK_HZ } from '../shared/constants';
import { ADREN_MUL, WARP_MIN, angDiff, stepShip, warpAim, type Input, type MoveEnv, type ShipState } from '../shared/physics';
import { cloakVis, DUNGEONS, DUNGEON_LABEL, FACILITIES, FAC_COLOR, FAC_DESC, FAC_LABEL, PCELL, STATIONS, propHit, propsInCell, propsNear, safeAt, type FacKind } from '../shared/world';
import { FX_SERVER_ONLY, ITEMS, bulletFx, baseOf, item, itemName, kg, shipStats, weaponGroups, barrierBits, pvpLvMul } from '../shared/defs';
import type { Ent, GameEvent, SSnap, ServerMsg } from '../shared/protocol';
import { appSize, evZoom, RENDER, viewSize } from './viewport';
import { drawPin as _dp, loadMarks, marks, pinName, reachPins } from './marks';
import { PIN_COLORS, STAMPS } from '../shared/constants';
import { $, COLOR_HEX as HEX, S, clearedLeftMin, clearedText, el, lostLeft, minSec } from './state';
import { makePet, type PetInst } from './pets';
import { killFx, makeSkinFx, skinGlow, skinKey, skinKeyShiny, warpFx, type SkinFxInst } from './skins';
import { hasTracer, cleanDeco, decoFromStr, type Deco } from '../shared/progress';
import { COLOR_HEX, KIND_COLOR, shape as dgShape, closeMap, coord, drawMap, mapOpen, openMap, setWaypoint, setupMap } from './map';
import { alertLog, addChatLine, onTyping, addDm, chatOnline, setChatLog, setDmLog, closeMenu, closeSheet, feed, markUnread, menuOpen, openChat, openMenu, renderMenu, renderNews, setupChat } from './ui';
import { icon } from './icons';
import { makeEnemyTextures } from './enemyArt';
import { flareBurst } from './flare';
import { FX_LIFE, shotLook, styleShot, type ShotSkin } from './shots';
import { drawWarp, warpActive, warpCharge, warpDone, warpJump, warpTarget } from './warp';
import { closeCodex, codexOpen, openCodex, setEnemyArt, setupCodex } from './codex';
import { Backdrop, FONT, FONT_HEAD, Fx, Muzzle, makeFxTextures } from './fx';
import { Rail } from './railgun';
import { accUrl } from './accs';
import { closeEmotes, emoteLabel, emoteOpen, openEmotes, renderEmotes } from './emotes';
import { WeaponFx, wpnCol } from './weaponfx';
import { ENGINE_TINT, GearFx, drawBarrierArc, ensureSaw } from './gearfx';
import { comboOn, keyName, saveSettings, settings, onSettings } from './settings';
import { engine as engineSnd, setCombat, setListener, setScene, sfx, unlockAudio, vibrate, wpnSound, type Sfx } from './audio';
import { refreshGrowth, closeSettings, go as goSettings, openSettings, settingsOpen, setupSettings } from './setui';
import { showMade } from './reveal';
import { checkUpdate, setupUpdate, show as showUpdate } from './update';
import { onAcct, renderAccount, setOpenAcct, setupAccount, takeLogin, takeReg } from './account';
import { closeOnline, coopAsk, coopMates, isMateId, onCoop, onlineOpen, renderOnline, setupOnline } from './online';
setInterval(() => { if (S.coop) onCoop(); }, 1000);
import { closeRank, openRank, rankOpen, renderRank, setupRank } from './rankui';
import { setupTouchScroll } from './scroll';
import { applyLayout, layoutEditing, setupLayout, stickRest } from './layout';
import { ENEMY_TYPES } from '../shared/enemies';
import { RARITY, RARITY_COLOR } from '../shared/defs';
import { chestIsBox, chestIsDrop, chestOpen, closeChest, closeInv, invOpen, openChest, openInv, renderChest, renderInv } from './inv';

const store = {
  get: (k: string, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 保存できない環境でも遊べる */ } },
};
const TOUCH = matchMedia('(pointer: coarse)').matches;

/* ================= スマホは横画面に固定 =================
 * Android: 出撃のときに全画面にして画面の向きを横にロックする。
 * iPhone など向きをロックできないとき: 縦持ちなら画面全体を90度回して横画面として表示する。
 * 回しているときは、指の位置（画面の座標）をゲームの座標に変換する（toApp）。 */
let rotated = false;
let game: Phaser.Game | null = null;
/** 画面上の点 → 横画面にしたアプリの中の点 */
export function toApp(x: number, y: number) { return rotated ? { x: y, y: viewSize()[0] - x } : { x, y }; }
/**
 * 描く細かさ（1 = 画面の点1つに1ピクセル）。スマホの細かい画面でぼやけ・ギザギザにならないよう、端末の細かさに合わせて上げる。
 * 重くならないよう、画質の設定で上限を決め（低1・中1.5・高2）、遅くなったら自動で下げる
 */
let resDrop = 0, resizedAt = 0, perfLow = 0, perfHigh = 0, recoverAt = 0, noRecover = false;
/** 端末が描画用に用意できた大きさが、頼んだ大きさより小さかった時の上限（iPhone などで記憶が足りない時に起きる。合わないまま描くと絵が引き伸ばされて粗くなる） */
let bufCap = 9;
function renderRes() {
  const dpr = Math.max(1, window.devicePixelRatio || 1), cap = { low: 1, mid: 1.5, high: 2, custom: settings.gfx.particles >= 3 ? 2 : 1.5 }[settings.gfx.preset] ?? 1.5;
  return Math.max(1, Math.min(dpr, cap, bufCap) - (settings.gfx.autoRes ? resDrop : 0) * 0.25);
}
/** 描画の大きさが頼んだ通りに取れているかを確かめ、取れていなければ取れる大きさまで下げる */
function checkBuffer() {
  const gl = (game?.renderer as Phaser.Renderer.WebGL.WebGLRenderer | undefined)?.gl, cv = game?.canvas;
  if (gl && cv) {
    const dw = gl.drawingBufferWidth, dh = gl.drawingBufferHeight;
    RENDER.buf = `${cv.width}×${cv.height}${dw < cv.width - 1 || dh < cv.height - 1 ? `（実際 ${dw}×${dh}）` : ''} 細かさ${RES}倍`;
    if ((dw < cv.width - 1 || dh < cv.height - 1) && RES > 1) { bufCap = Math.max(1, Math.floor(RES * Math.min(dw / cv.width, dh / cv.height) * 4) / 4); applyOrientation(); }
  }
  RENDER.res = RES; RENDER.dpr = window.devicePixelRatio || 1; RENDER.drop = resDrop;
}
setInterval(checkBuffer, 2000);
let RES = renderRes();
/** 上のボタンの列を、右上のレーダーに重ならない所に置く（画面の大きさ・HUDの大きさ・PC版の画面の時も） */
function placeTopIcons() {
  const icons = document.getElementById('menuIcons'), radar = document.getElementById('radar'); if (!icons || !radar) return;
  const r = radar.getBoundingClientRect(); if (!r.width) return;
  const z = evZoom() * (parseFloat(getComputedStyle(icons).zoom) || 1);
  const [vw, vh] = viewSize(), W = document.documentElement.classList.contains('rot') ? vh : vw;
  const left = document.documentElement.classList.contains('rot') ? r.top : r.left;   // 縦持ちで回している時は、画面の上下が左右
  icons.style.right = `${Math.max(8, (W - left + 10) / z)}px`;
}
addEventListener('resize', () => requestAnimationFrame(placeTopIcons)); onSettings(() => requestAnimationFrame(placeTopIcons)); setInterval(placeTopIcons, 2000);
/** 画面（UI）を縮めている倍率（PC版の見た目の時） */
export let uiZoom = 1;
function applyOrientation() {
  const [vw, vh] = viewSize();
  rotated = TOUCH && vh > vw;
  const W = rotated ? vh : vw, H = rotated ? vw : vh;
  document.documentElement.classList.toggle('rot', rotated);
  const b = document.body.style;
  // 「PC版の見た目」: 画面（メニュー・HUD）を PC と同じ設計のまま縮めて表示する。
  // 文字がつぶれず、ボタンが押しにくくならない所（0.72倍）より小さくはしない。ゲームの絵とタッチ操作は縮めない
  const UZ = TOUCH && settings.hud.pcui ? Math.max(0.72, Math.min(1, H / 680, W / 1240)) : 1;
  b.zoom = UZ === 1 ? '' : String(UZ);
  for (const id of ['game', 'touch', 'touchR', 'stickL', 'tact', 'aimRing']) { const e = document.getElementById(id); if (e) e.style.zoom = UZ === 1 ? '' : String(1 / UZ); }
  if (rotated) { b.width = W / UZ + 'px'; b.height = H / UZ + 'px'; b.transform = `translate(${vw / UZ}px,0) rotate(90deg)`; }
  else if (TOUCH) { b.width = W / UZ + 'px'; b.height = H / UZ + 'px'; b.transform = ''; }   // 横持ちでも、端の補正（trim）の分を反映する
  else { b.width = b.height = b.transform = ''; }
  document.documentElement.style.setProperty('--vw', W / UZ / 100 + 'px'); document.documentElement.style.setProperty('--vh', H / UZ / 100 + 'px');
  document.documentElement.style.setProperty('--rvw', W / 100 + 'px'); document.documentElement.style.setProperty('--rvh', H / 100 + 'px');
  uiZoom = UZ;
  requestAnimationFrame(placeTopIcons);
  document.body.classList.toggle('phone', TOUCH && H <= 520 && !settings.hud.pcui);   // 小さい画面はスマホ用の見た目（設定で PC版の見た目にもできる）
  document.body.classList.toggle('pcui', TOUCH && settings.hud.pcui);
  RES = renderRes();
  if (game) {
    const gw = Math.round(W * RES), gh = Math.round(H * RES), cs = game.canvas.style;
    if (game.scale.width !== gw || game.scale.height !== gh || game.scale.zoom !== 1 / RES) {   // 大きさ・細かさが同じなら作り直さない（作り直すと一瞬乱れる）
      game.scale.setZoom(1 / RES); game.scale.resize(gw, gh); scene?.fitZoom(); resizedAt = performance.now(); setTimeout(checkBuffer, 300);
    }
    // Phaser は倍率が1倍の時、resize で表示の大きさ（style）を直さず、前の大きさのまま残すことがある。
    // そうなると絵が画面の一部にしか出ない（下や右が描かれない）ので、ここで必ず画面の大きさに合わせる
    if (cs.width !== W + 'px') cs.width = W + 'px'; if (cs.height !== H + 'px') cs.height = H + 'px';
  }
}
onSettings(() => { if (renderRes() !== RES) applyOrientation(); });
if (location.hostname === 'localhost') (window as any).__res = (n: number) => { resDrop = n; applyOrientation(); return RES; };   // 確認用
addEventListener('resize', () => applyOrientation());
// 画面の大きさの知らせが遅れたり来なかったりする時（全画面の切り替え中・重い処理の直後など）に、
// ゲームの絵が古い大きさのまま残って、画面の一部しか描かれないことがある。いくつかの知らせを拾い、さらに定期的に見直す
// スマホは見直さない（文字入力のキーボードやアドレスバーの出し入れで見える範囲が細かく変わり、そのたびに作り直すと絵が乱れ・重くなって画質が下がる）
if (!TOUCH) {
  document.addEventListener('fullscreenchange', () => { applyOrientation(); setTimeout(applyOrientation, 250); setTimeout(applyOrientation, 800); });
  addEventListener('focus', () => applyOrientation());
}
setInterval(() => {
  if (!game || TOUCH) return;
  const [w, h] = appSize(), cv = game.canvas;
  const want = [Math.round(w * RES), Math.round(h * RES)];
  const cssOff = !!cv && (cv.style.width !== w + 'px' || cv.style.height !== h + 'px');
  if (game.scale.width !== want[0] || game.scale.height !== want[1] || cssOff) applyOrientation();
}, 600);
{ let trim = settings.hud.trim, pcui = settings.hud.pcui; onSettings(() => { if (settings.hud.trim !== trim || settings.hud.pcui !== pcui) { trim = settings.hud.trim; pcui = settings.hud.pcui; applyOrientation(); dispatchEvent(new Event('resize')); } }); }   // 端の補正を変えたらすぐ反映
addEventListener('orientationchange', () => setTimeout(applyOrientation, 200));
applyOrientation();
/** Android などで使える: 全画面にして横向きにロック（できなければ何もしない） */
function lockLandscape() {
  if (!TOUCH) return;
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions).then(() => o.lock?.('landscape')).catch(() => {}).finally(() => setTimeout(applyOrientation, 300));
}
// 接続先: ?server=wss://... > ビルド時の VITE_SERVER_URL > この画面と同じ場所
// ?server= は開発用。ログインの鍵を他のサーバーへ送らされないよう、自分の端末（localhost）だけ受け付ける
const qServer = new URLSearchParams(location.search).get('server') ?? '';
const devServer = /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(qServer) ? qServer : '';
const SERVER_URL = devServer || (import.meta as any).env?.VITE_SERVER_URL || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/* ================= タイトル画面 ================= */
let myName = store.get('sf_name'), myColor = store.get('sf_color', 'blue');
$<HTMLInputElement>('#name').value = myName;
const swEl = $('#sw');
for (const c of COLORS) swEl.append(el('button', { type: 'button', 'data-c': c, 'aria-label': c, 'aria-pressed': String(c === myColor), style: `background:#${HEX[c].toString(16).padStart(6, '0')}` }));
swEl.onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.c) { myColor = b.dataset.c; store.set('sf_color', myColor); for (const x of swEl.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.c === myColor)); } };
$<HTMLInputElement>('#name').onchange = () => { myName = $<HTMLInputElement>('#name').value.trim().slice(0, 12); store.set('sf_name', myName); };
markUnread();
const openNews = () => { renderNews(); $('#news').classList.remove('hide'); };
$('#bellBtn').onclick = openNews; $('#newsBtn').onclick = openNews; $('#newsClose').onclick = () => $('#news').classList.add('hide');

$('#codeBtn').onclick = () => S.send({ t: 'st', k: 'code' });
// 設定・お知らせの開く／閉じるボタン（HTMLに処理を直接書かない＝CSPで外部の処理を止められるように）
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open],[data-close]'); if (!b) return;
  if (b.dataset.open === 'settings') openSettings(); else if (b.dataset.open) $('#' + b.dataset.open).classList.remove('hide'); else $('#' + b.dataset.close).classList.add('hide');
});
// 音: スマホは画面に触れるまで音を出せないので、最初の操作で準備する。ボタンを押すと操作音
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => unlockAudio(), true);
document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b && !b.closest('#settings,#tact,#layEd,#menuTabs')) sfx('ui_click'); }, true);
setupLayout(() => rotated);
setupRank(); setupCodex(); setupOnline(); setupUpdate();
setOpenAcct(() => openSettings('reg'));
$('#tLogin').onclick = () => { openSettings('login'); setTimeout(() => $<HTMLInputElement>('#loginId').focus(), 250); };
$('#tReg').onclick = () => { openSettings('reg'); setTimeout(() => ($<HTMLInputElement>('#name').value ? $<HTMLInputElement>('#regId') : $<HTMLInputElement>('#name')).focus(), 250); };
setupAccount({ inGame: () => !!game, start: () => { lockLandscape(); closeSettings(); $('#lstatus').textContent = '接続中…'; wantOnline = true; connect(); }, go: p => goSettings(p) });
if (location.hostname === 'localhost') { (window as any).__S = S; (window as any).__alertLog = alertLog; }   // 開発中の確認用
if (TOUCH) setupTouchScroll(toApp);   // スマホのスクロールは自前で（画面を回していても指どおりに動く）
{ const lv = document.querySelector('#hudL .p') as HTMLElement; let down = 0;   // 左上の機体情報（HP・レベル・シールドなどの枠）のどこを押しても、レベル・実績の画面（スマホで click が出ないことがあるので、押して離したら開く）
  lv.addEventListener('pointerdown', e => { e.stopPropagation(); down = performance.now(); });
  lv.addEventListener('pointerup', e => { e.stopPropagation(); if (performance.now() - down < 800) openSettings('grow'); }); }
setupSettings({ inGame: () => !!game, news: () => openNews(), skin: id => S.send({ t: 'act', k: 'skin', id }) });
setScene('safe');
let transferCode = '';
$('#playBtn').onclick = () => {
  lockLandscape();
  myName = $<HTMLInputElement>('#name').value.trim().slice(0, 12);
  if (!myName) { openSettings('acc'); $<HTMLInputElement>('#name').focus(); $('#lstatus').textContent = 'はじめにパイロット名を決めてください'; return; }
  if (isNg(myName)) { openSettings('acc'); $<HTMLInputElement>('#name').focus(); $('#lstatus').textContent = NG_MSG; $('#nameErr').textContent = NG_MSG; sfx('ui_error'); return; }
  store.set('sf_name', myName);
  transferCode = $<HTMLInputElement>('#codeIn').value.trim().toUpperCase();
  closeSettings();
  $('#lstatus').textContent = '接続中…'; wantOnline = true; connect();
};
// 名前の入力中に、使えない言葉なら知らせる。ゲーム中は「名前を変える」ボタンで変えられる
$<HTMLInputElement>('#name').addEventListener('input', () => { const v = $<HTMLInputElement>('#name').value; $('#nameErr').textContent = v && isNg(v) ? NG_MSG : ''; });
$('#renameBtn').onclick = () => {
  const v = $<HTMLInputElement>('#name').value.trim();
  if (!v || isNg(v)) { $('#nameErr').textContent = v ? NG_MSG : '名前を入力してください'; sfx('ui_error'); return; }
  S.send({ t: 'act', k: 'rename', name: v } as never);
};
$('#setGo').onclick = () => { if (!game) $('#playBtn').click(); else closeSettings(); };

/* ================= スマホでの意図しない拡大を防ぐ ================= */
// iPhone の Safari は「拡大禁止」の設定を無視するため、2本指の操作とダブルタップによる拡大をここで止める
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false } as any);
document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false } as any);
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !(e.target as HTMLElement).closest('#touch')) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
  const now = Date.now(), t = e.target as HTMLElement;
  if (now - lastTouchEnd < 350 && !t.closest('input,select,textarea')) {
    e.preventDefault();                                     // 2回目のタップでは拡大させない
    if (t.closest('button')) (t.closest('button') as HTMLButtonElement).click();   // ボタンなら押した扱いにする
  }
  lastTouchEnd = now;
}, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
// もし拡大されてしまっても、画面を回転・リサイズすれば元の大きさで描き直す
addEventListener('resize', () => window.scrollTo(0, 0));

/* ================= 通信 ================= */
let ws: WebSocket | null = null, wantOnline = false, retry = 0, pingMs = 0, lastMsgAt = 0;
function connect() {
  if (ws && ws.readyState <= 1) return;
  lastMsgAt = performance.now();
  let sock: WebSocket;
  try { sock = new WebSocket(SERVER_URL); } catch { $('#lstatus').textContent = 'サーバーのURLが正しくありません'; return; }
  ws = sock;
  sock.onopen = () => {
    retry = 0; checkUpdate();
    const lg = takeLogin();   // ID・パスワードでのログイン（このときは端末の鍵を送らない）
    const rg = lg ? null : takeReg();
    sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, dev: TOUCH ? 'mo' : 'pc', token: lg ? undefined : store.get('sf_token') || undefined, code: lg ? undefined : transferCode || undefined, login: lg ?? undefined, register: rg ?? undefined, name: myName || 'パイロット', color: myColor }));
    transferCode = '';
  };
  sock.onmessage = ev => { lastMsgAt = performance.now(); try { onMsg(JSON.parse(ev.data)); } catch (e) { console.error(e); } };
  sock.onclose = () => {
    if (ws !== sock) return; ws = null;
    if (!wantOnline) return;
    const wait = Math.min(5000, 500 * 2 ** retry++);
    // 無料サーバーは誰もいないと眠っている。/health を開いて起こしながら、つながるまで待つ
    // 起きているのにデータベースにつながらず始められない時は、その理由を出す
    try { fetch(SERVER_URL.replace(/^ws/, 'http').replace(/\/ws$/, '/health'), { cache: 'no-store' }).then(r => r.json()).then((h: { booting?: boolean; db?: string; why?: string }) => {
      if (h?.booting && h.db === 'error' && !game) $('#lstatus').textContent = `サーバーは起きていますが、データを保存しているデータベースにつながらず始められません。自動でつなぎ直しています…（${retry}回目）${h.why ? `\n理由: ${h.why}` : ''}`;
    }).catch(() => {}); } catch { /* 起こせなくても再接続は続ける */ }
    const msg = game ? `接続が切れました。再接続しています…` : `サーバーを起こしています。しばらく誰もいなかったときは1分ほどかかります…（${retry}回目）`;
    if (game) $('#netmsg').textContent = msg; else $('#lstatus').textContent = msg;   // タイトル画面ではタイトルの文だけ（下にもう1つ薄く重ねない）
    setTimeout(connect, wait);
  };
}
/** 回線が切り替わった（Wi-Fi ⇔ モバイル）ときなど、つながったまま止まった接続を捨ててすぐにつなぎ直す */
function reconnectNow() {
  const old = ws; if (old) { ws = null; old.onclose = null; old.onmessage = null; try { old.close(); } catch { /* 閉じられなくてもよい */ } }
  retry = 0; if (wantOnline) { $('#netmsg').textContent = '接続を立て直しています…'; connect(); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantOnline && (!ws || performance.now() - lastMsgAt > 3000)) reconnectNow(); });
addEventListener('online', () => { if (wantOnline) reconnectNow(); });
// サーバーからは1秒に15回届くはず。4秒以上何も来なければ止まっているとみなす
setInterval(() => { if (wantOnline && ws?.readyState === 1 && document.visibilityState === 'visible' && performance.now() - lastMsgAt > 4000) reconnectNow(); }, 1000);
S.send = (m: object) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
setInterval(() => S.send({ t: 'ping', c: performance.now(), lag: Math.round(pingMs + interpDelay * 1000) }), 2000);   // 撃った時に見えていた相手は「往復の時間＋表示の遅れ」だけ前の位置（サーバーはその分巻き戻して当てる）

let lastEquip = '';
function onMsg(m: ServerMsg) {
  switch (m.t) {
    case 'chatlog': setChatLog(m.list); break;
    case 'dmlog': setDmLog(m.list); break;
    case 'alert': alertLog(m.list); sfx('warn'); vibrate([80, 60, 80]); break;   // 保管箱の危ない知らせ
    case 'typ': onTyping(m); break;
    case 'dm': if (addDm(m.r)) { const r = m.r; feed(`[個人] ${r[2]}: ${r[5]}`, 'chat'); sfx('chat'); } break;
    case 'welcome':
      S.myId = m.id; S.name = m.name; S.color = m.color; S.myAcc = m.acc ?? 0; store.set('sf_token', m.token); store.set('sf_name', m.name); store.set('sf_color', m.color); myName = m.name; myColor = m.color; renderAccount(); $<HTMLInputElement>('#name').value = m.name;
      pending.length = 0; snaps.length = 0; havePred = false; clockOff = NaN; entState.clear(); S.you = null;
      $('#login').classList.add('hide'); $('#titleIcons').classList.add('hide'); $('#netmsg').textContent = ''; $('#codeIssue').classList.remove('hide');
      for (const id of ['#hudL', '#radar', '#radarSweep', '#feed', '#hudB', '#menuIcons']) $(id).classList.remove('hide');
      if (TOUCH) setupTouch();
      startGame(); break;
    case 'room':
      S.layout = m.layout; S.dungeon = m.dungeon ?? 0; S.team = m.team ?? 0;
      pending.length = 0; snaps.length = 0; havePred = false; clockOff = NaN; clearBullets(); sfx('warp'); entState.clear();
      scene?.buildRoom(); closeMenu();
      break;
    case 'prof': {
      loadMarks(m.marks);   // 地図のピン・スタンプ（PCとスマホで同じ）
      const eq = JSON.stringify(m.equip); if (lastEquip && eq !== lastEquip) sfx('equip'); lastEquip = eq;
      S.prof = m; renderMenu(); renderInv(); renderChest(); drawMap(); refreshGrowth(); if (emoteOpen()) renderEmotes(); break;
    }
    case 'fix': showFix(m); break;                     // 名前・IDに使えない言葉 → 直すまで遊べない
    case 'fixErr': fixErr(m.k, m.m); break;
    case 'renamed': S.name = m.name; myName = m.name; store.set('sf_name', m.name); $<HTMLInputElement>('#name').value = m.name; break;
    case 'drop':   // ドロップ品の中身
      if (m.id) { S.drop = { id: m.id, items: m.items }; if (!chestIsDrop()) openChest('drop'); else renderChest(); }
      else { S.drop = null; if (chestIsDrop()) closeChest(); }
      break;
    case 'box':
      if (m.id) { S.box = { id: m.id, items: m.items, mine: !!m.mine }; if (!chestIsBox()) openChest('box'); else renderChest(); }
      else { S.box = null; if (chestIsBox()) closeChest(); }
      break;
    case 'snap': onSnap(m); break;
    case 'market': S.market = m.list; renderMenu(); break;
    case 'made': showMade(m.items, m.dest, m.why); break;
    case 'pings': S.pings = m.list; S.pingsAt = Date.now(); drawMap(); break;
    case 'top': S.top = m.p; break;
    case 'online': S.online = m.list; renderOnline(); chatOnline(); break;
    case 'coopAsk': coopAsk(m.acc, m.name, m.lv, m.color, m.n); break;
    case 'coop': { const key = (c: typeof S.coop) => c ? c.m.map(x => x.acc).join(',') : ''; const was = key(S.coop); S.coop = m.c; if (was !== key(m.c)) renderOnline(); onCoop(); drawMap(); break; }
    case 'acct': if (m.k === 'changeId') fixAcct(m.ok !== false, m.m ?? ''); onAcct(m, () => { store.set('sf_token', ''); try { localStorage.removeItem('sf_lid'); } catch { /* なし */ } setTimeout(() => location.reload(), 900); }); break;
    case 'rank': S.rank = m; renderRank(); break;
    case 'toast': feed(m.m, m.ok ? 'ok' : 'bad'); if (!m.m.startsWith('製作')) sfx(m.ok ? (m.m.includes('クレジット') ? 'coin' : 'ui_ok') : 'ui_error');   // 製作は演出の方で鳴らす
      break;
    case 'code': S.code = m; $('#codeOut').textContent = `${m.code}（${new Date(m.exp).toLocaleTimeString()}まで・1回限り）`; break;
    case 'map': S.found = new Map(m.found.map(([id, e, c]) => [id, { e, c }])); S.cleared = new Map(m.cl ?? []); drawMap(); break;
    case 'pong': pingMs = Math.round(performance.now() - m.c); S.clockSkew = m.s + pingMs / 2 - Date.now(); break;
    case 'err': if (m.m.includes('新しいバージョン')) showUpdate('新しいバージョンが公開されました。読み込み直してください（持ち物や装備はそのまま残ります）。');
      wantOnline = false; $('#lstatus').textContent = m.m; $('#netmsg').textContent = m.m; $('#login').classList.remove('hide'); $('#titleIcons').classList.remove('hide'); break;
  }
}

/* ================= 自機の先読みと補正 ================= */
const me: ShipState = { x: 0, y: 0, vx: 0, vy: 0, a: 0, en: SHIP.energy, bst: 0, fuel: 100 };
let havePred = false, seq = 0;
const pending: Input[] = [];
const corr = { x: 0, y: 0 };
if (location.hostname === 'localhost') { (window as any).__accUrl = accUrl; (window as any).__corr = corr; (window as any).__scene = () => scene; (window as any).__flare = () => scene && flareBurst(scene, me.x, me.y, me.a, () => ({ x: me.x, y: me.y, a: me.a })); }
const snaps: { time: number; ents: Map<number, Ent> }[] = [];
/** サーバーの時計の推定。早く届いた更新に合わせ、遅れて届いた分のばらつき（ジッター）を測る */
let clockOff = NaN, jitter = 0.03, interpDelay = 0.13, rtS = NaN;
const events: GameEvent[] = [];
const pmeta = new Map<number, { color: string; name: string; skin: number; lv: number; shiny: boolean; dev: string; pet: number; petNick?: string; petDeco?: Deco[]; /** 装備の見た目（gearfx.ts） */ gear?: number }>();
/** ほかの人が最後に撃った時刻（同時に出た弾の演出を1回にまとめる） */
const lastShot = new Map<number, number>();
/** 自分が連れているペットの飾り（変わった時だけ作り直す） */
let myDecoK = '', myDecoV: Deco[] = [];
const myDeco = () => { const raw = S.prof.petDecos?.[S.prof.pet ?? -1] ?? [], k = JSON.stringify(raw); if (k !== myDecoK) { myDecoK = k; myDecoV = cleanDeco(raw); } return myDecoV; };
const bullets = new Map<number, { o?: number; x: number; y: number; vx: number; vy: number; t0: number; own: boolean; color: string; sk?: number; look?: ShotSkin; spr?: Phaser.GameObjects.Image; fx?: number; seed?: number; /** 曲がる速さ・加速・残りの寿命 */ w?: number; ac?: number; life?: number }>();
const clearBullets = () => { for (const b of bullets.values()) b.spr?.destroy(); bullets.clear(); };

/** 機体の性能は装備かレベルが変わった時だけ計算し直す（毎フレーム何度も呼ばれるので） */
let stCache: { eq: unknown; lv: number; st: ReturnType<typeof shipStats> } | null = null;
function myStats() { const eq = S.prof.equip, lv = S.prof.lv ?? 1; if (!stCache || stCache.eq !== eq || stCache.lv !== lv) stCache = { eq, lv, st: shipStats(eq, lv) }; return stCache.st; }
function moveEnv(): MoveEnv {
  const y = S.you, L = S.layout;
  const st0 = myStats(), st = (y?.ad ?? 0) > 0 ? { ...st0, speed: st0.speed * ADREN_MUL, boostSpeed: st0.boostSpeed * ADREN_MUL } : st0;   // アドレナリン（サーバーと同じ）
  return { w: L.w, h: L.h, walls: L.walls, st, stunned: (y?.stun ?? 0) > 0,
    burnFuel: L.kind === 'dungeon' || (L.kind === 'space' && !safeAt(me.x, me.y)),
    rocks: L.kind === 'space' ? propsNear(me.x, me.y, 260).filter(o => o.kind === 0) : undefined };
}
/** 画面の上に大きく出す知らせ（レベルアップ・実績） */
let bannerT = 0 as unknown as ReturnType<typeof setTimeout>;
function banner(title: string, sub: string) {
  const b = $('#bigBanner'); b.replaceChildren(el('b', {}, title), el('span', {}, sub));
  b.classList.remove('hide', 'go'); void b.offsetWidth; b.classList.add('go');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.add('hide'), 3200);
}
let lastFac = '', prevHp: number | undefined, hitWarnT = 0 as unknown as ReturnType<typeof setTimeout>;
function onSnap(s: SSnap) {
  const before = { x: me.x, y: me.y }, prevAlive = S.you?.alive;
  // サーバーは変わった所だけ送ってくるので、前回の状態に重ねてから使う（届いた値だけを見ると、無い所が「なし」に見えてしまう）
  const y = { ...(S.you ?? {}), ...s.you } as typeof s.you; S.you = y;
  // 作った・売った・移した直後: 所持金などは prof、手持ち・倉庫の中身はこのスナップショットで届く。
  // 届いたその場で開いている画面を描き直す（待つと「ワンテンポ遅れて」見える）
  if (s.you.cargo !== undefined || s.you.safeHold !== undefined || s.you.ammo !== undefined) {
    const key = JSON.stringify([y.cargo, y.safeHold, y.ammo]);
    if (key !== lastBag) { lastBag = key; if (menuOpen()) renderMenu(); renderOverlaysNow(); }
  }
  // 持ち物・マップなどの画面を開いている間に攻撃を受けたら、画面のふちを赤くして知らせる
  if (prevHp !== undefined && y.alive && y.hp < prevHp && (menuOpen() || mapOpen() || invOpen() || chestOpen() || settingsOpen() || document.querySelector('.ovl:not(.hide)'))) {
    const hw = $('#hitWarn'); if (hw.classList.contains('hide')) { sfx('warn'); vibrate(80); }
    hw.classList.remove('hide'); clearTimeout(hitWarnT); hitWarnT = setTimeout(() => hw.classList.add('hide'), 2500);
  }
  prevHp = y.alive ? y.hp : undefined;
  if (y.fac !== lastFac) { if (chestOpen() && !chestIsBox() && !chestIsDrop()) closeChest(); closeMenu(); }   // 施設を出たらその施設の画面は閉じる
  lastFac = y.fac;
  if (chestIsBox() && !y.near.startsWith('box:')) closeChest();
  if (chestIsDrop() && y.near !== `drop:${S.drop?.id}`) closeChest();                           // ドロップ品から離れたら閉じる                              // 保管箱から離れたら閉じる
  Object.assign(me, { x: y.x, y: y.y, vx: y.vx, vy: y.vy, en: y.en, fuel: y.fuel, a: y.a, bp: y.bp ?? 0, lk: y.lk ?? 0 });
  while (pending.length && pending[0].s <= s.ack) pending.shift();
  if (y.alive) { const env = moveEnv(); for (const i of pending) stepShip(me, i, DT, env); }
  if (havePred && y.alive && prevAlive) {
    corr.x += before.x - me.x; corr.y += before.y - me.y;
    if (Math.hypot(corr.x, corr.y) > 200) corr.x = corr.y = 0;
  } else corr.x = corr.y = 0;
  havePred = !!y.alive;
  const t = s.k / TICK_HZ, sample = t - performance.now() / 1000;
  if (Number.isNaN(clockOff) || Math.abs(sample - clockOff) > 1) { clockOff = sample; jitter = 0.03; }
  else {
    clockOff += (sample - clockOff) * (sample > clockOff ? 0.2 : 0.01);
    jitter += (Math.min(0.5, clockOff - sample) - jitter) * 0.08;
  }
  for (const id of s.x ?? []) entState.delete(id);   // 見えなくなった物
  for (const e of s.e) {
    const id = e[0] as number;
    if (e[1] === 2) {
      if (!bullets.has(id)) {
        const o = e[6] as number; bullets.set(id, { o, x: e[2] as number, y: e[3] as number, vx: e[4] as number, vy: e[5] as number, t0: t, own: o === S.myId, color: o ? pmeta.get(o)?.color ?? 'blue' : '', sk: o ? pmeta.get(o)?.skin : undefined, fx: (e[7] as number) || 0, seed: Math.random(), w: Number(e[8] ?? 0) / 100, ac: Number(e[9] ?? 0) / 100, life: e[10] !== undefined ? Number(e[10]) / 10 : 2.5 });
        if (o && o !== S.myId && e[7] === 3 && scene) {   // ほかの人のレールガン
          for (const sd of [-1, 0, 1]) scene.rail.cancel('p' + o + ':' + sd);
          const vx = e[4] as number, vy = e[5] as number; scene.rail.fire(e[2] as number, e[3] as number, Math.atan2(vy, vx), Math.hypot(vx, vy) * (e[10] !== undefined ? Number(e[10]) / 10 : 0.6), railCol(pmeta.get(o)?.skin), false, railBlocked);
        } else if (o && o !== S.myId && scene && (e[7] as number) < 20) {   // ほかの人の発射: 武器ごとの演出（同じ人の同時発射は1回分）
          const fk = Number(e[7]) || 0, last = lastShot.get(o) ?? 0, now2 = performance.now(), vx = e[4] as number, vy = e[5] as number;
          if (now2 - last > 35) { lastShot.set(o, now2); scene.wfx.muzzle(fk, e[2] as number, e[3] as number, Math.atan2(vy, vx), wpnCol(fk, pmeta.get(o)?.skin), false, false, true); if (!fk) sfx('shot_laser', { x: e[2] as number, y: e[3] as number, vol: 0.6, rate: 0.9 + Math.random() * 0.15 }); }
        } else if (o !== S.myId) sfx(o ? 'shot_laser' : 'shot_enemy', { x: e[2] as number, y: e[3] as number, vol: o ? 0.6 : 0.7, rate: 0.9 + Math.random() * 0.15 });
      }
    } else {
      if (e[1] === 1 && e.length > 9) { const raw = Number(e[12] ?? -1); pmeta.set(id, { color: String(e[10]), name: String(e[11]), skin: raw >= 1000 ? raw - 1000 : raw, shiny: raw >= 1000, lv: Number(e[13] ?? 1), dev: e[14] === 1 ? 'MO' : 'PC', pet: Number(e[15] ?? -1), petNick: String(e[16] ?? ''), petDeco: decoFromStr(String(e[17] ?? '')), gear: Number(e[18] ?? 0) }); }
      entState.set(id, e);
    }
  }
  for (const id of s.g ?? []) {   // 消えた弾（当たった・届いた）: ほかの人の弾は着弾の演出
    const bl = bullets.get(id);
    if (bl?.spr && (!bl.own || FX_SERVER_ONLY.has(bl.fx ?? 0)) && bl.o && scene && (bl.fx ?? 0) < 20 && bl.fx !== 3) { const age = estServerTime() - bl.t0; scene.wfx.impact(bl.fx ?? 0, bl.spr.x, bl.spr.y, Math.atan2(bl.vy, bl.vx), wpnCol(bl.fx ?? 0, bl.sk), age < (bl.life ?? 2.5) - 0.06); }
    bl?.spr?.destroy(); bullets.delete(id);
  }
  const ents = new Map(entState);   // 変わっていない物は前回のまま
  snaps.push({ time: t, ents }); if (snaps.length > 12) snaps.shift();
  if (s.ev) events.push(...s.ev);
}
/** いま見えている実体（サーバーは変わった物だけ送ってくるので、ここに積み重ねる） */
const entState = new Map<number, Ent>();
const estServerTime = () => performance.now() / 1000 + (Number.isNaN(clockOff) ? 0 : clockOff);
/** 他の機体を表示する遅れ。回線が安定していれば短く（約0.12秒）、揺れていれば長く（最大0.35秒）してカクつきを防ぐ */
const targetDelay = () => Math.min(0.35, Math.max(0.12, SNAP_EVERY / TICK_HZ + jitter * 2.5 + 0.03));

/* ================= 入力（PCとスマホ） ================= */
const keys: Record<string, boolean> = {};
const mouse = { x: viewSize()[0] / 2, y: viewSize()[1] / 2, l: false, r: false };
/** スマホの操作の状態。w = 押している攻撃ボタン(ビット)、manual = 引っぱって狙っている */
const touch = { mx: 0, my: 0, aim: 0, w: 0, manual: false, boost: false,
  /** ツインスティック: 右の照準スティック（引いている間その向きへ撃つ） */ stick2: false, aim2: 0,
  /** タップ移動: 目的地（ワールド座標）。hold = 指を置いたまま */ goal: null as { x: number; y: number } | null, hold: false,
  /** ワープドライブ: ブーストボタンを引っぱって決めた行き先（機体から）。upT = 指を離した時刻 */ wAim: null as { dx: number; dy: number } | null, upT: 0 };
/** ワープの狙い（機体から）。PC = マウスの位置、スマホ = ブーストを引っぱった先。なければ null（機首の向きへ最大距離） */
function myWarpAim(): { dx: number; dy: number } | null {
  if (!(moveEnv().st.warp > 0) || !S.you?.alive) return null;
  if (TOUCH) return touch.wAim;
  if (!scene || menuOpen() || mapOpen() || invOpen() || chestOpen() || fixOpen()) return null;
  const wp = scene.cameras.main.getWorldPoint(mouse.x * RES, mouse.y * RES);
  return { dx: wp.x - (me.x + corr.x), dy: wp.y - (me.y + corr.y) };
}
const typing = (e: Event) => ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName);
addEventListener('keydown', e => {
  if (typing(e) || !game || settingsOpen()) return;
  keys[e.code] = true;
  const K = settings.keys, c = e.code;
  if (c === 'Space' || c === 'Tab' || c === K.weapon3 || c === K.boost) e.preventDefault();
  if (e.repeat) return;
  pressKey(c, e);
});
/** キー（とキーに割り当てたマウスのボタン）を押した時の操作 */
function pressKey(c: string, e: Event) {
  const K = settings.keys;
  if (c === K.interact) interact();
  if (c === K.facility) toggleFacility();
  if (c === K.inventory || c === 'Tab') toggleInv();
  if (c === K.map) { if (mapOpen()) { closeMap(); sfx('ui_close'); } else { openMap(mapMe, toApp); sfx('ui_open'); } }
  if (c === K.chat) { e.preventDefault(); openChat(); }
  if (c === K.emote) { e.preventDefault(); openEmotes(); }
  if (c === K.rank) { if (rankOpen()) closeRank(); else openRank(); }
  if (c === K.codex) { if (codexOpen()) closeCodex(); else openCodex(); }
  if (c === K.autoFire) toggleAutoFire();
  if (c === K.lootAll) lootAll();
  for (const [k, kind] of [['useHeal', 'heal'], ['useFuel', 'fuel'], ['useShield', 'shield'], ['useEnergy', 'energy']] as const) if (c === K[k]) useKind(kind);
  if (c === 'Escape') { if (!$('#sheet').classList.contains('hide')) closeSheet(); else { closeEmotes(); closeMap(); closeMenu(); closeInv(); closeChest(); if (rankOpen()) closeRank(); if (onlineOpen()) closeOnline(); if (codexOpen()) closeCodex(); $('#news').classList.add('hide'); } }
}
/** 左・右クリックが、武器ではなくほかの操作に割り当てられているか */
const clickBound = (b: number) => Object.values(settings.keys).includes('Mouse' + b);
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('mousedown', e => {
  if ((e.target as HTMLElement).tagName !== 'CANVAS' || settingsOpen()) return;
  if (e.button === 0 && !clickBound(0)) mouse.l = true; if (e.button === 2 && !clickBound(2)) mouse.r = true;
  if (e.button === 1 || e.button >= 3) e.preventDefault();   // ホイール押しのスクロール・戻る/進むでページが移らないように
  keys['Mouse' + e.button] = true; pressKey('Mouse' + e.button, e);
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; keys['Mouse' + e.button] = false; if (e.button >= 3 && game) e.preventDefault(); });
addEventListener('contextmenu', e => { if ((e.target as HTMLElement).tagName === 'CANVAS') e.preventDefault(); });

/** 自動射撃の入／切（Diep.io の E キーと同じ考え方。入れると前回の方式に戻る） */
function toggleAutoFire() {
  const C = settings.ctl;
  if (C.autoFire === 'off') C.autoFire = C.autoLast; else { C.autoLast = C.autoFire; C.autoFire = 'off'; }
  saveSettings(); sfx('ui_ok');
  feed(C.autoFire === 'off' ? '自動射撃: 切' : `自動射撃: 入（${C.autoFire === 'sight' ? '正面に敵が入ったら撃つ' : '止まると近くの敵を撃つ'}）`, 'ok');
}
/** 近くのドロップ品と宝箱を、開かずにまとめて回収 */
/** 使うアイテムの種類ごとに、持っている物を使う（修理キットは小さい方から） */
const USE_KINDS = { heal: ['repair_kit', 'repair_kit_l'], fuel: ['fuel_can'], shield: ['shield_cell'], energy: ['energy_cell'] } as const;
let lostKey = '', lostAt = 0;
/** 統合ボタン ci を出すか（いま付けている武器のうち2つ以上が入っている時だけ） */
const comboLive = (ci: number, n: number) => { const m = settings.touch.combos[ci]; return comboOn(m) && [0, 1, 2].filter(i => i < n && m & (1 << i)).length >= 2; };
/** まだ押されている武器ボタン（統合ボタンと重なる武器を、離した時に止めないように） */
const pressedMasks = () => [...document.querySelectorAll<HTMLElement>('.atk.on')].map(e => Number(e.dataset.m) || 0);
const haveUse = (d: string) => { const y = S.you; return y ? (y.safeHold[d] ?? 0) + (y.cargo[d] ?? 0) + (y.ammo[d] ?? 0) : 0; };
function useKind(kind: keyof typeof USE_KINDS) {
  const d = USE_KINDS[kind].find(x => haveUse(x) > 0);
  if (!d) { feed(`${itemName(USE_KINDS[kind][0])}を持っていません`, 'bad'); return; }
  S.send({ t: 'act', k: 'use', def: d });
}
/** 画面下の使うアイテムの列（持っている物だけ） */
let useKey = '';
function renderUseBar() {
  const bar = $('#useBar'), K = settings.keys, list = (Object.keys(USE_KINDS) as (keyof typeof USE_KINDS)[]).map(k => [k, USE_KINDS[k].reduce((a, d) => a + haveUse(d), 0)] as const).filter(([, n]) => n > 0);
  const uc = S.you?.uc, safe = !!S.you?.safe && S.layout.kind === 'space', left = (k: string) => (safe || !uc ? null : k === 'heal' ? uc[0] : k === 'fuel' ? uc[1] : null);   // 拠点の外で使える残り回数
  const key = list.map(([k, n]) => k + n + ':' + left(k)).join(',') + (S.you?.alive ? '' : 'x');
  if (key === useKey) return; useKey = key;
  bar.classList.toggle('hide', !list.length || !S.you?.alive);
  const KEY = { heal: K.useHeal, fuel: K.useFuel, shield: K.useShield, energy: K.useEnergy }, JA = { heal: '修理', fuel: '燃料', shield: 'シールド', energy: 'エネルギー' };
  bar.replaceChildren(...list.map(([k, n]) => { const d = USE_KINDS[k][0]; return el('button', { class: left(k) === 0 ? 'cd' : '', onclick: () => useKind(k), title: left(k) === null ? itemName(d) : `${itemName(d)}（拠点の外であと${left(k)}回）` }, el('img', { src: icon(d, itemName(d)), alt: '' }), el('b', {}, String(n)), el('span', {}, left(k) === null ? JA[k] : `${JA[k]} 残${left(k)}`), TOUCH ? null : el('kbd', {}, keyName(KEY[k]))); }));
}
/** 撃墜ログ: 右上に流れる表示（最新5件）と、参加者一覧で見返せる記録（最新50件） */
function killFeed(e: Extract<GameEvent, { k: 'kf' }>) {
  S.kills.unshift({ at: Date.now(), ...e }); if (S.kills.length > 50) S.kills.pop();
  const box = $('#killFeed'), me = S.name;
  const row = el('div', { class: 'kfr' + (e.a === me || e.v === me ? ' mine' : '') },
    el('span', { class: e.ap ? 'kp' : 'ke' }, `${e.al ? `Lv${e.al} ` : ''}${e.a}`), el('i', {}, ' ⟶ '), el('span', { class: 'kv' }, `Lv${e.vl} ${e.v}`), el('small', {}, e.w));
  box.prepend(row); while (box.children.length > 5) box.lastElementChild!.remove();
  setTimeout(() => { row.style.opacity = '0'; setTimeout(() => row.remove(), 600); }, 8000);
  if (onlineOpen()) renderOnline();
}
function lootAll() { if (S.you?.alive) { S.send({ t: 'act', k: 'lootAll' }); sfx('ui_ok'); } }
function interact() {
  const n = S.you?.near ?? ''; if (!n) return;
  const [k, id] = n.split(':');
  if (k === 'box') { if (chestIsBox()) closeChest(); else S.send({ t: 'act', k: 'openBox', id: Number(id) }); return; }
  if (k === 'drop') { if (chestIsDrop()) closeChest(); else S.send({ t: 'act', k: 'openDrop', id: Number(id) }); return; }
  S.send({ t: 'act', k, id: id ? Number(id) : undefined });
}
/** いま立っている拠点の施設を開く（施設ごとに別の場所） */
function toggleFacility() {
  if (menuOpen() || (chestOpen() && !chestIsBox() && !chestIsDrop())) { closeMenu(); closeChest(); sfx('ui_close'); return; }
  const f = S.you?.fac as FacKind | '';
  if (!f || f === 'dock') { feed('拠点の各施設（物資保管倉庫・アウトフィッター・ファブリケーター・トレーディングポスト・コロシアム）の円の中で使えます', 'bad'); return; }
  closeInv(); closeChest();
  if (f === 'storage') openChest('storage'); else openMenu(f);
  sfx('ui_open');
}
function toggleInv() { if (invOpen()) { closeInv(); sfx('ui_close'); } else { closeMenu(); openInv(); sfx('ui_open'); } }
$('#menuClose').onclick = closeMenu; $('#invClose').onclick = closeInv; $('#chestClose').onclick = closeChest;
$('#gearBtn').onclick = () => openSettings();
$('#chatBtn').onclick = openChat; $('#emoBtn').onclick = openEmotes; $('#invBtn').onclick = toggleInv; $('#lostInfo').onclick = () => { const L = S.you?.lost; if (!L) return; setWaypoint(L[0], L[1], 'ロストボックス'); openMap(mapMe, toApp); }; $('#facBtn').onclick = toggleFacility;
/** 星図に渡す自分の位置（開いている間ずっと最新を描く） */
function mapMe() { return { x: me.x, y: me.y, a: me.a }; }
setupMap(); $('#actBtn').onclick = interact; $('#lootBtn').onclick = lootAll;
(window as any).__openInv = () => { closeMenu(); openInv(); };
setupChat();

let scene: Space | null = null;
/** 設定（グラフィック・画面表示）を画面に反映する */
function applyView() {
  const G = settings.gfx, H = settings.hud, st = document.body.style;
  st.setProperty('--hudz', String(H.scale / 100)); st.setProperty('--radz', String(H.radar / 100));
  $('#vignette').classList.toggle('hide', !G.vignette);
  $('#ping').classList.toggle('hide', !H.ping); $('#pos').classList.toggle('hide', !H.coords); $('#feed').style.visibility = H.feed ? '' : 'hidden';
  scene?.applyGfx();
  if (game) { const L = game.loop as any; L.hasFpsLimit = G.fps === 30; L.fpsLimit = G.fps === 30 ? 30 : 0; L._limitRate = G.fps === 30 ? 1000 / 30 : 0; }
  if (TOUCH) applyLayout();
}
onSettings(applyView);
const localCd: Record<string, number> = {};
/** ガトリングの回っている秒・照射ビームを撃っている枠（押している間） */
const localSpin: Record<string, number> = {}, beamOn: Record<string, number> = {};
/** オーバードライブコア: HPが40%より少ない時（サーバーと同じ条件） */
const myPinch = () => { const st = myStats(); return st.overdrive > 1 && !!S.you && S.you.hp < st.hp * 0.4; };
/** ためる武器（レールガン）の、ためている秒 */
const localChg: Record<string, number> = {};
/** レールガンの光の色（レジェンダリー以上のスキンはスキンの色） */
const railCol = (skin?: number) => skin !== undefined && hasTracer(skin % 1000) ? skinGlow(skin) : 0x8fe8ff;
/** 光線を止める壁・岩 */
const railBlocked = (x: number, y: number) => (S.layout.kind === 'space' && !!propHit(x, y)) || S.layout.walls.some(w => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h);
/** 自分の機体の、各枠の砲口（見た目の位置） */
const myMuzzle = (slot: string) => { if (!S.you?.alive) return null; const side = slot === 'atkL' ? -1 : slot === 'atkR' ? 1 : 0, x = me.x + corr.x, y = me.y + corr.y, c = Math.cos(me.a), sn = Math.sin(me.a);
  return { x: x + c * (side ? 14 : 26) - sn * side * 22 + c * 8, y: y + sn * (side ? 14 : 26) + c * side * 22 + sn * 8, a: me.a }; };
const localBullets: { hit?: boolean; look?: ShotSkin; pierce?: number; x: number; y: number; vx: number; vy: number; life: number; big?: boolean; spr?: Phaser.GameObjects.Image; fx?: number; life0?: number; seed?: number; /** 加速する弾（ガウス） */ ac?: number; age?: number }[] = [];
/** 自分がダッシュした時刻（フェイズダッシュの無敵の見た目） */
let myDashT = 0;
/** 同じ所で同じ音を何度も鳴らさない（4本まとめて撃つホーミングレーザーなど） */
const sndOnce = new Map<string, number>();
function wpnSoundOnce(k: 'homing' | 'disc', x: number, y: number) { const n = performance.now(), key = k + Math.round(x / 60) + ':' + Math.round(y / 60); if (n - (sndOnce.get(key) ?? 0) < 120) return; sndOnce.set(key, n); if (sndOnce.size > 50) sndOnce.clear(); wpnSound(k, x, y); }
/** ほかの人の照射ビーム（届いた長さ・当たったか。届かなくなると0.15秒で消える） */
const otherBeams = new Map<string, { id: number; s: number; l: number; h: boolean; until: number }>();
/** 照射ビームの長さ（画面の見た目）: 壁・小惑星か、最初に重なった敵・ほかの人まで */
function beamCast(sc: { views: Map<number, { r?: number; t?: number; spr: Phaser.GameObjects.Image }> }, x: number, y: number, a: number, range: number, me0: number) {
  const c = Math.cos(a), s = Math.sin(a); let len = range, hit = false;
  for (let t = 16; t < range; t += 16) { const px = x + c * t, py = y + s * t; if (railBlocked(px, py)) { len = t; break; } }
  for (const [id, v] of sc.views) {
    if (!v.r || !v.spr.visible || id === me0 || (v.t !== 1 && v.t !== 3)) continue;
    const rx = v.spr.x - x, ry = v.spr.y - y, t = rx * c + ry * s; if (t < 0 || t > len + 40) continue;
    const perp = Math.abs(-rx * s + ry * c), r = v.r + 6; if (perp > r) continue;
    const tt = Math.max(0, t - Math.sqrt(r * r - perp * perp)); if (tt < len) { len = tt; hit = true; }
  }
  return { len, hit };
}
/** 操作を作って送る。タイマーは重い端末だと遅れるので、実際に経った時間ぶん（1/30秒ごとに1つ）まとめて作る。
 *  こうするとサーバーと画面で進む量が必ずそろい、引き戻し（ロールバック）が起きない */
let inAcc = 0, inLast = performance.now();
function pumpInput() {
  const now = performance.now(); inAcc += (now - inLast) / 1000; inLast = now;
  if (inAcc > 0.4) inAcc = 0.4;                                   // 裏に回っていた時などは追いかけすぎない
  while (inAcc >= DT) { inAcc -= DT; makeInput(); }
}
setInterval(pumpInput, 1000 / TICK_HZ / 2);
/** 戦車式の旋回の速さ（機体の旋回性能に対する割合）。標準で約180°/秒、旋回モジュールで約290°/秒 */
const TANK_TURN = 0.4;
/** 試験用（手元の開発サーバーの時だけ）。最後に送った操作を見られるようにする */
const DEV_HOOKS = location.hostname === 'localhost';
function makeInput() {
  if (!scene || !S.you) return;
  const busy = menuOpen() || mapOpen() || invOpen() || chestOpen() || fixOpen();
  // 武器ボタン: 1つ目=右スティック/左クリック、2つ目=ボタン/右クリック/Q、3つ目=ボタン/Space
  // a = 機首の向き（移動の向き）。t = 手動照準砲で狙う向き（マウス・右スティック）
  let mx = 0, my = 0, a = me.a, t = me.a, w = 0, b: 0 | 1 = 0;
  // 戦車式: 左右 = 旋回（turn）、前後 = 前進・後退（fwd）。PCもスマホも同じ
  const pcMode = settings.ctl.move, tm = settings.ctl.touchMove;
  const tank = TOUCH ? tm === 'tank' : pcMode === 'tank';
  /** 機首を自分で狙っている（マウスや右スティック）時は、撃つ時の自動の寄せをしない */
  let aiming = false;
  let turn = 0, fwd = 0;
  const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : Math.sign(v) * (Math.abs(v) - 0.18) / 0.82);   // スティックの遊び
  if (TOUCH) {
    w = touch.w; b = touch.boost ? 1 : 0;
    if (fixOpen()) { touch.mx = touch.my = 0; touch.goal = null; w = 0; b = 0; }
    if (tank) { turn = dz(touch.mx); fwd = dz(-touch.my); }
    else {
      if (tm === 'tap') {
        // タップ移動（Brawl Stars の Tap to Move）: 触った場所へ飛ぶ。近づくと減速し、着いたら止まる
        const g = touch.goal;
        if (g) {
          const dx = g.x - me.x, dy = g.y - me.y, d = Math.hypot(dx, dy);
          if (d < 24 && !touch.hold) touch.goal = null;
          else if (d > 8) { const k = Math.min(1, d / 160); mx = (dx / d) * k; my = (dy / d) * k; a = Math.atan2(dy, dx); }
        }
      } else {
        // おまかせ・ツインスティック: スティックを倒した方向へ進む（倒した量で速さが変わる）。機首もそちらを向く
        const mag = Math.hypot(touch.mx, touch.my), k = mag < 0.12 ? 0 : Math.min(1, (mag - 0.12) / 0.78);
        if (k) { mx = (touch.mx / mag) * k; my = (touch.my / mag) * k; a = Math.atan2(my, mx); }
      }
      // ツインスティック（ZombsRoyale・Diep.io）: 右のスティックを引いている間、その向きへ機首を向けて武器1を撃つ
      if (tm === 'twin' && touch.stick2) { a = touch.aim2; w |= 1; aiming = true; }
      // 攻撃ボタンを押している間は、近くの敵へ自動で機首を向ける（移動はスティックの方向のまま）。引っぱればその方向
      else if (touch.w) { if (touch.manual) a = touch.aim; else { const tg = autoAim(); if (tg !== null) { a = tg; lockT = performance.now(); } } }
    }
    const auto = touch.w && !touch.manual && settings.touch.autoAim ? autoAim() : null;
    t = touch.stick2 ? touch.aim2 : touch.manual ? touch.aim : auto ?? a;
  }
  else if (!busy) {
    const K = settings.keys;
    const R = keys[K.right] || keys.ArrowRight ? 1 : 0, L = keys[K.left] || keys.ArrowLeft ? 1 : 0, D = keys[K.down] || keys.ArrowDown ? 1 : 0, U = keys[K.up] || keys.ArrowUp ? 1 : 0;
    const wp = scene.cameras.main.getWorldPoint(mouse.x * RES, mouse.y * RES), cdx = wp.x - (me.x + corr.x), cdy = wp.y - (me.y + corr.y);
    t = Math.atan2(cdy, cdx);
    if (tank) { turn = R - L; fwd = U - D; }
    else if (pcMode === 'dir') { mx = R - L; my = D - U; if (mx || my) a = Math.atan2(my, mx); }
    else {
      // マウス操作（Starsector・Starblast）: 機首はマウスの方。W でその向きへ前進、S で後退、A・D で横へ平行移動
      if (cdx * cdx + cdy * cdy > 30 * 30) a = t;   // 機体の真上にカーソルがある時は向きを変えない
      aiming = true;
      const f = U - D * 0.6, sd = (R - L) * 0.75; mx = Math.cos(a) * f - Math.sin(a) * sd; my = Math.sin(a) * f + Math.cos(a) * sd;
      const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    }
    const F = settings.ctl.fire;   // クリック・キーごとに撃つ武器（設定で変えられる。複数をまとめて撃てる）
    w = (mouse.l ? F.l : 0) | (mouse.r ? F.r : 0) | (keys[K.weapon2] ? F.k2 : 0) | (keys[K.weapon3] ? F.k3 : 0) | (keys[K.combo1] ? F.c1 : 0) | (keys[K.combo2] ? F.c2 : 0); b = keys[K.boost] || (K.boost === 'ShiftLeft' && keys.ShiftRight) ? 1 : 0;
  }
  if (tank) {
    // 旋回: 機体の旋回速度ぶんだけ向きを回す（スティックは倒した量に比例）
    if (turn) a = me.a + turn * moveEnv().st.turn * TANK_TURN * DT;
    // 前進・後退: 機首の向きへ押す（後退は少し遅い）
    const f = fwd >= 0 ? fwd : fwd * 0.6;
    mx = Math.cos(me.a) * f; my = Math.sin(me.a) * f;
  }
  // 自動射撃（設定で選ぶ。何も押していない時だけ。武器1で撃つ）
  //  sight: 機首の正面（左右25°）に敵が入ったら撃つ（Bullet Echo）。少しだけそちらへ向ける
  //  stop : 止まっている間、いちばん近い敵へ向いて撃つ（Archero）
  const AF = settings.ctl.autoFire;
  if (AF !== 'off' && !w && !busy && S.you.alive) {
    if (AF === 'sight') { const tg = autoAim(a, 0.44); if (tg !== null) { w = 1; if (!turn && !aiming) a = tg; lockT = performance.now(); } }
    else if (!mx && !my && !turn && !fwd) { const tg = autoAim(); if (tg !== null) { w = 1; a = tg; lockT = performance.now(); } }
    if (w && !TOUCH) t = a;
  }
  // 機首の向きの武器を撃っている時、向いている方向（左右20°以内）に敵がいれば、少しだけそちらへ向ける（自分で旋回・照準している間はじゃましない）
  if (!turn && !aiming && !(TOUCH && !tank) && w && weaponGroups(S.prof.equip).some((g, gi) => (w & (1 << gi)) && !item(S.prof.equip[g.slots[0]] ?? g.def)?.stats?.aim)) {
    const as = autoAim(a, 0.35); if (as !== null) a = as;
  }
  // 送る値を丸めておく（通信量を減らす）。先読みも丸めた値で計算するのでサーバーと同じ結果になる
  const q = (v: number, k: number) => Math.round(v * k) / k;
  const i: Input = { s: ++seq, mx: q(mx, 100), my: q(my, 100), a: q(a, 1000), w, b, t: q(t, 1000) };
  if (DEV_HOOKS) (window as any).__lastIn = i;
  if (S.you.alive) {
    const env = moveEnv();
    const dashed = stepShip(me, i, DT, env); pending.push(i);
    if (dashed) { scene?.gfx.dash(me.x + corr.x, me.y + corr.y, Math.atan2(me.vy, me.vx), ITEMS[baseOf(S.prof.equip.booster ?? '')]?.look ?? 0, scene.myTex(), true); myDashT = performance.now(); }
    if (pending.length > 90) pending.shift();
    for (const k in localCd) localCd[k] -= DT;
    const canFire = !(S.layout.kind === 'space' && safeAt(me.x, me.y)) && !env.stunned && !(env.st.cruise && me.bst);   // クルーズドライブ: ブースト中は撃てない
    // 見た目だけの自弾（命中はサーバーが判定）。各枠の先端から、サーバーと同じ向きで出す
    weaponGroups(S.prof.equip).forEach((g, gi) => {
      if (!(w & (1 << gi)) || !canFire) { for (const slot of g.slots) { delete localSpin[slot]; delete beamOn[slot]; if (localChg[slot] !== undefined) { delete localChg[slot]; scene?.rail.cancel('me' + slot); } } return; }
      let shot: Sfx | null = null, wsnd = false;
      for (const slot of g.slots) {
        const st = item(S.prof.equip[slot] ?? g.def)?.stats; if (!st) continue;
        localSpin[slot] = (localSpin[slot] ?? 0) + DT;
        if (st.kind === 'beam') { beamOn[slot] = performance.now(); continue; }   // 照射ビーム: 押している間は描画の方で光線を描く
        if (st.kind === 'homing' || st.kind === 'disc') {   // 曲がるレーザー・ノコギリ: 実体はサーバーから。撃った瞬間の光と音だけ
          if ((localCd[slot] ?? 0) > 0) continue;
          localCd[slot] = (st.cd ?? 1) * (moveEnv().st.rofMul || 1) * (myPinch() ? 0.8 : 1);
          const mz = myMuzzle(slot); if (mz && scene) { scene.wfx.pulse(mz.x, mz.y, 3, st.kind === 'disc' ? 22 : 16, 0.2, st.kind === 'disc' ? 0xdfe8f2 : 0x7fffff, 2); }
          sfx('shot_laser', { rate: st.kind === 'disc' ? 0.6 : 1.4, vol: 0.4 });
          continue;
        }
        if (st.kind !== 'bullet') continue;
        if ((localCd[slot] ?? 0) > 0) continue;
        if (st.charge) {   // レールガン: 押し続けてためてから撃つ（サーバーと同じ数え方）
          if (localChg[slot] === undefined) { localChg[slot] = 0; scene?.rail.charge('me' + slot, st.charge, () => myMuzzle(slot), railCol(S.prof.skin)); }
          localChg[slot] += DT; if (localChg[slot] + 1e-6 < st.charge) continue;
          delete localChg[slot];
        }
        const spun = st.spinUp ? Math.min(1, (localSpin[slot] ?? 0) / st.spinUp) : 0;   // ガトリング（サーバーと同じ式）
        localCd[slot] = (st.spinUp ? (st.cd ?? 0.17) + ((st.cdMin ?? 0.05) - (st.cd ?? 0.17)) * spun : st.cd ?? 0.14) * (moveEnv().st.rofMul || 1) * (myPinch() ? 0.8 : 1);
        const side = slot === 'atkL' ? -1 : slot === 'atkR' ? 1 : 0, c = Math.cos(me.a), sn = Math.sin(me.a);
        const ox = me.x + c * (side ? 14 : 26) - sn * side * 22, oy = me.y + sn * (side ? 14 : 26) + c * side * 22;
        const base = st.aim ? t : me.a, n = Math.max(1, st.pellets ?? 1), sp = st.speed ?? 900;
        for (let k = 0; k < n; k++) {   // サーバーと同じ並べ方（扇形・平行）
          const off = n > 1 ? k - (n - 1) / 2 : 0, fan = n > 1 && !st.twin;
          const aa = base + (fan ? off * ((st.spread ?? 0.2) * 2 / (n - 1)) : 0) + (Math.random() - 0.5) * 2 * (fan ? 0.03 : st.spread ?? 0);
          const px = st.twin ? -Math.sin(base) * off * 9 : 0, py = st.twin ? Math.cos(base) * off * 9 : 0;
          const life = st.frag ? Math.min(st.frag, st.life ?? 0.9) : st.life ?? 0.9;   // クラスターは割れる所まで（破片はサーバーから）
          localBullets.push({ pierce: st.pierce ?? 0, x: ox + Math.cos(aa) * 6 + px, y: oy + Math.sin(aa) * 6 + py, vx: Math.cos(aa) * sp + me.vx * 0.3, vy: Math.sin(aa) * sp + me.vy * 0.3, life, big: (st.dmg ?? 8) >= 20 || !!st.aoe, fx: bulletFx(S.prof.equip[slot] ?? g.def), life0: life, seed: Math.random(), ac: st.acc, age: 0 });
        }
        if (st.charge) { scene?.rail.fire(ox + Math.cos(base) * 8, oy + Math.sin(base) * 8, base, sp * (st.life ?? 0.9), railCol(S.prof.skin), true, railBlocked); continue; }
        const fxk = bulletFx(S.prof.equip[slot] ?? g.def), heavy = (st.dmg ?? 8) >= 20;
        if (!fxk) shot = heavy ? 'shot_heavy' : 'shot_laser';
        scene?.wfx.muzzle(fxk, ox + Math.cos(base) * 10, oy + Math.sin(base) * 10, base, wpnCol(fxk, S.prof.skin), true, heavy, !wsnd); wsnd = true;   // 武器ごとの発射の演出と音
        scene?.muzzle.flash(ox + Math.cos(base) * 8, oy + Math.sin(base) * 8, hasTracer(S.prof.skin) ? skinGlow(S.prof.skin!) : bulletFx(S.prof.equip[slot] ?? g.def) === 1 ? 0xffa040 : 0xcfeeff, (st.dmg ?? 8) >= 20 ? 0.5 : 0.32);   // 銃口の光
      }
      if (shot) sfx(shot, { rate: 0.94 + Math.random() * 0.12, vol: 0.8 });
    });
  }
  const wa = myWarpAim();
  S.send(wa ? [0, i.s, Math.round(i.mx * 100), Math.round(i.my * 100), Math.round(i.a * 1000), i.w, i.b, Math.round(t * 1000), Math.round(wa.dx), Math.round(wa.dy)]
    : [0, i.s, Math.round(i.mx * 100), Math.round(i.my * 100), Math.round(i.a * 1000), i.w, i.b, Math.round(t * 1000)]);   // 操作は数字の並びで送る（約半分の大きさ）
}

/** スマホの操作（ブロスタ・原神ふう）
 *  左半分: なぞると移動（離すと左下の定位置に戻るスティック）
 *  右下: 攻撃ボタン（武器の種類ごと）。押したままだと近くの敵を自動で狙って撃つ。押したまま引っぱると、その方向を狙って撃つ
 *  ブースト: 押している間 */
function setupTouch() {
  document.body.classList.add('touch');
  const t = $('#touch'), sl = $('#stickL'), ring = $('#aimRing');
  for (const id of ['#touch', '#tact', '#hintL', '#hintR']) $(id).classList.remove('hide');
  if ('requestFullscreen' in document.documentElement) $('#fsBtn').classList.remove('hide');
  // スティックの大きさと休んでいる位置は設定（ボタン配置の編集）で変えられる
  let R = 56;
  const rest = () => { const p = stickRest(); R = 56 * p.s; sl.classList.remove('hide', 'active'); sl.classList.add('rest'); sl.style.left = p.x + 'px'; sl.style.top = p.y + 'px'; (sl.firstElementChild as HTMLElement).style.transform = ''; };
  rest(); addEventListener('resize', () => { if (stick === null) rest(); }); onSettings(() => { if (stick === null) rest(); });
  let stick: { id: number; x: number; y: number } | null = null;
  // タップ移動: 触った場所（ワールド）を目的地にする。指を置いたまま動かすと目的地もついてくる
  const goalAt = (e: PointerEvent) => { if (!scene) return; const P = toApp(e.clientX, e.clientY), wp = scene.cameras.main.getWorldPoint(P.x * RES, P.y * RES); touch.goal = { x: wp.x, y: wp.y }; };
  let tapId = -1;
  t.onpointerdown = e => {
    if (layoutEditing()) return;
    if (settings.ctl.touchMove === 'tap') { if (tapId >= 0) return; tapId = e.pointerId; touch.hold = true; goalAt(e); t.setPointerCapture(e.pointerId); $('#hintL').classList.add('hide'); return; }
    if (stick) return;
    const P = toApp(e.clientX, e.clientY), r = stickRest();
    // 「触った所に出る」なら指の位置、「決まった位置」なら休んでいる位置が中心
    stick = settings.touch.stickFloat ? { id: e.pointerId, x: P.x, y: P.y } : { id: e.pointerId, x: r.x, y: r.y };
    sl.classList.remove('rest'); sl.classList.add('active'); sl.style.left = stick.x + 'px'; sl.style.top = stick.y + 'px'; (sl.firstElementChild as HTMLElement).style.transform = '';
    $('#hintL').classList.add('hide'); t.setPointerCapture(e.pointerId);
  };
  t.onpointermove = e => {
    if (e.pointerId === tapId) { goalAt(e); return; }
    if (!stick || stick.id !== e.pointerId) return;
    const P = toApp(e.clientX, e.clientY);
    let dx = P.x - stick.x, dy = P.y - stick.y; const d = Math.hypot(dx, dy);
    if (d > R) {   // 指が外へ出たら、スティックの中心も指についていく（端で引っかからない）
      stick.x += (dx / d) * (d - R); stick.y += (dy / d) * (d - R); sl.style.left = stick.x + 'px'; sl.style.top = stick.y + 'px';
      dx = dx / d * R; dy = dy / d * R;
    }
    (sl.firstElementChild as HTMLElement).style.transform = `translate(${dx / stickRest().s}px,${dy / stickRest().s}px)`;
    touch.mx = dx / R; touch.my = dy / R;
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId === tapId) { tapId = -1; touch.hold = false; return; }
    if (!stick || stick.id !== e.pointerId) return; stick = null; touch.mx = touch.my = 0; rest();
  };
  // ツインスティック: 画面の右半分（ボタン以外）を触ると、そこに照準スティックが出る
  const t2 = $('#touchR'); let s2: { id: number; x: number; y: number } | null = null;
  t2.onpointerdown = e => {
    if (s2 || layoutEditing() || settings.ctl.touchMove !== 'twin') return;
    const P = toApp(e.clientX, e.clientY); s2 = { id: e.pointerId, x: P.x, y: P.y }; t2.setPointerCapture(e.pointerId);
    ring.classList.remove('hide'); ring.style.left = P.x + 'px'; ring.style.top = P.y + 'px'; (ring.firstElementChild as HTMLElement).style.transform = '';
    $('#hintR').classList.add('hide');
  };
  t2.onpointermove = e => {
    if (!s2 || s2.id !== e.pointerId) return;
    const P = toApp(e.clientX, e.clientY), dx = P.x - s2.x, dy = P.y - s2.y, d = Math.hypot(dx, dy);
    if (d > 14) { touch.stick2 = true; touch.aim2 = Math.atan2(dy, dx); }
    const k = d ? Math.min(d, 60) / d : 0; (ring.firstElementChild as HTMLElement).style.transform = `translate(${dx * k}px,${dy * k}px)`;
  };
  const end2 = (e: PointerEvent) => { if (!s2 || s2.id !== e.pointerId) return; s2 = null; touch.stick2 = false; ring.classList.add('hide'); };
  t2.onpointerup = end2; t2.onpointercancel = end2;
  const modeCls = () => { for (const m of ['smart', 'tank', 'twin', 'tap']) document.body.classList.toggle('tm-' + m, settings.ctl.touchMove === m); if (settings.ctl.touchMove !== 'tap') touch.goal = null; };
  modeCls(); onSettings(modeCls);
  t.onpointerup = end; t.onpointercancel = end;
  // 攻撃ボタン
  // 武器1〜3と、設定で作った統合ボタン（押すと選んだ武器をまとめて撃つ）
  ([['#atk0', () => 1], ['#atk1', () => 2], ['#atk2', () => 4], ['#cmb0', () => settings.touch.combos[0]], ['#cmb1', () => settings.touch.combos[1]]] as [string, () => number][]).forEach(([id, maskOf]) => {
    const b = $(id); let pid = -1, cx = 0, cy = 0, held = 0;
    b.onpointerdown = e => {
      e.preventDefault(); pid = e.pointerId; b.setPointerCapture(pid); b.classList.add('on');
      const r = b.getBoundingClientRect(), c = toApp(r.left + r.width / 2, r.top + r.height / 2); cx = c.x; cy = c.y;
      held = maskOf(); b.dataset.m = String(held); touch.w |= held; touch.manual = false; $('#hintR').classList.add('hide');
    };
    b.onpointermove = e => {
      if (e.pointerId !== pid) return;
      const P = toApp(e.clientX, e.clientY), dx = P.x - cx, dy = P.y - cy, d = Math.hypot(dx, dy);
      if (d > 18) {                       // 引っぱった方向を狙う
        touch.manual = true; touch.aim = Math.atan2(dy, dx);
        ring.classList.remove('hide'); ring.style.left = cx + 'px'; ring.style.top = cy + 'px';
        const k = Math.min(d, 60) / d; (ring.firstElementChild as HTMLElement).style.transform = `translate(${dx * k}px,${dy * k}px)`;
      }
    };
    const up = (e: PointerEvent) => { if (e.pointerId !== pid) return; pid = -1; b.classList.remove('on'); touch.w &= ~held; b.dataset.m = '0'; for (const o of pressedMasks()) touch.w |= o; held = 0; if (!touch.w) { touch.manual = false; ring.classList.add('hide'); } };
    b.onpointerup = up; b.onpointercancel = up;
  });
  const bb = $('#boostBtn');
  // ワープドライブを付けている時は、ブーストボタンを押したまま引っぱった方向・長さが行き先になる（引っぱらなければ機首の向きへ最大距離）
  let bpid = -1, bcx = 0, bcy = 0;
  bb.onpointerdown = e => {
    e.preventDefault(); touch.boost = true; bb.classList.add('on');
    if (moveEnv().st.warp > 0) {
      bpid = e.pointerId; bb.setPointerCapture(bpid); touch.wAim = null;
      const r = bb.getBoundingClientRect(), c = toApp(r.left + r.width / 2, r.top + r.height / 2); bcx = c.x; bcy = c.y;
    }
  };
  bb.onpointermove = e => {
    if (e.pointerId !== bpid) return;
    const P = toApp(e.clientX, e.clientY), dx = P.x - bcx, dy = P.y - bcy, d = Math.hypot(dx, dy), wd = moveEnv().st.warp;
    if (d < 20) return;
    const k = Math.min(1, (d - 20) / 110), dist = WARP_MIN + (wd - WARP_MIN) * k;   // 引っぱるほど遠く（130pxで最大）
    touch.wAim = { dx: (dx / d) * dist, dy: (dy / d) * dist };
    ring.classList.remove('hide'); ring.style.left = bcx + 'px'; ring.style.top = bcy + 'px';
    const kk = Math.min(d, 60) / d; (ring.firstElementChild as HTMLElement).style.transform = `translate(${dx * kk}px,${dy * kk}px)`;
  };
  const bUp = (e: PointerEvent) => {
    if (bpid !== -1 && e.pointerId !== bpid) return;
    if (bpid !== -1) { bpid = -1; touch.upT = performance.now(); if (!touch.w && !touch.stick2) ring.classList.add('hide'); }
    touch.boost = false; bb.classList.remove('on');
  };
  bb.onpointerup = bb.onpointercancel = bUp;
  bb.onpointerleave = e => { if (bpid === -1) bUp(e); };
  $('#fsBtn').onclick = () => lockLandscape();
  applyLayout();
}
/** 近くの敵（敵NPCと、撃てるプレイヤー）の方向。いなければ null */
/** 近くの敵を狙う向き。dir と cone を渡すと、その向きの左右 cone（ラジアン）以内にいる敵だけ（いちばん向きの近い敵） */
/** 自動で狙っている相手（照準マークを出す） */
let aimTarget: Phaser.GameObjects.Image | null = null, lockT = 0;
function autoAim(dir?: number, cone = Math.PI): number | null {
  if (!scene) return null;
  aimTarget = null;
  let best: number | null = null, bd = 950 ** 2, bs = Infinity;
  for (const v of scene.views.values()) {
    if (v.t !== 3 && v.t !== 1) continue;
    if (v.t === 1 && S.layout.kind === 'space' && (safeAt(v.spr.x, v.spr.y) || safeAt(me.x, me.y))) continue;
    if (!v.spr.visible) continue;
    // 動いている相手は、弾が届くまでに進む分だけ先を狙う（プレイヤーは画面の遅れの分も）
    const o = v as View & { lx?: number; ly?: number; lt?: number; vx?: number; vy?: number }, now = performance.now();
    if (o.lt && now - o.lt > 1) { const k = Math.min(1, (now - o.lt) / 120); o.vx = (o.vx ?? 0) * (1 - k) + ((v.spr.x - o.lx!) / ((now - o.lt) / 1000)) * k; o.vy = (o.vy ?? 0) * (1 - k) + ((v.spr.y - o.ly!) / ((now - o.lt) / 1000)) * k; }
    o.lx = v.spr.x; o.ly = v.spr.y; o.lt = now;
    const q = (v.spr.x - me.x) ** 2 + (v.spr.y - me.y) ** 2;
    if (q > 950 ** 2) continue;
    const ahead = Math.sqrt(q) / 900 + (v.t === 1 ? interpDelay + pingMs / 2000 : 0), vx = Math.max(-500, Math.min(500, o.vx ?? 0)), vy = Math.max(-500, Math.min(500, o.vy ?? 0));
    const ang = Math.atan2(v.spr.y + vy * ahead - me.y, v.spr.x + vx * ahead - me.x);
    if (dir === undefined) { if (q < bd) { bd = q; best = ang; aimTarget = v.spr; } continue; }
    const off = Math.abs(angDiff(ang, dir)); if (off > cone) continue;
    const score = off + Math.sqrt(q) / 3000;   // 向きの近さを優先、同じくらいなら近い敵
    if (score < bs) { bs = score; best = ang; aimTarget = v.spr; }
  }
  return best;
}

/* ================= 描画（Phaser） ================= */
interface View { /** ミサイルの見た目・前回の位置（尾を引く） */ mv?: number; px?: number; py?: number; t?: number; /** 当たりの半径（見た目弾が当たったか調べる）・前のHP・当たって白く光った時刻 */ r?: number; hp?: number; flashAt?: number; fx?: SkinFxInst | null; fxSkin?: number; /** 連れているペット */ pet?: PetInst | null; /** 敵の下の光 */ glow?: Phaser.GameObjects.Image; spr: Phaser.GameObjects.Image; flame?: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text; bar?: Phaser.GameObjects.Graphics; ring?: Phaser.GameObjects.Graphics; }
/** バリアを付けた方向（1前 2右 4後ろ 8左）に青い弧を描く */
/**
 * 図形は形が変わった時だけ (0,0) を中心に描き直し、毎フレームは位置と向きだけ動かす（描き直しは重い）
 * key が前回と同じなら draw は呼ばない
 */
function shape(g: Phaser.GameObjects.Graphics, key: string | number, draw: (g: Phaser.GameObjects.Graphics) => void) {
  const o = g as Phaser.GameObjects.Graphics & { _k?: string | number };
  if (o._k !== key) { o._k = key; g.clear(); draw(g); }
  return g;
}
function drawBarrier(g: Phaser.GameObjects.Graphics, x: number, y: number, a: number, bits: number) {
  shape(g, bits, g => {
    for (let i = 0; i < 4; i++) { const look = (bits >> (i * 3)) & 7; if (look) drawBarrierArc(g, i * Math.PI / 2, look); }
  }).setPosition(x, y).setRotation(a);
}
const myBarrier = () => barrierBits(S.prof.equip);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rngLite = (seed: number) => { let t = seed; return () => { t = (t * 1103515245 + 12345) >>> 0; return t / 4294967296; }; };
/** 文字の色を変える。Phaser は色を設定するたびに文字の絵を作り直すので、変わる時だけにする */
const tcol = (t: Phaser.GameObjects.Text, c: string) => { if (t.style.color !== c) t.setColor(c); return t; };
const lerpAng = (a: number, b: number, t: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

class Space extends Phaser.Scene {
  views = new Map<number, View>();
  propObjs = new Map<number, Phaser.GameObjects.Image[]>(); propT = 0;
  roomObjs: Phaser.GameObjects.GameObject[] = [];
  mePet: PetInst | null = null; bg!: Backdrop; fx!: Fx; wasBoost = false; meShadow!: Phaser.GameObjects.Image; muzzle!: Muzzle; rail!: Rail; wfx!: WeaponFx; gfx!: GearFx; perfT = 0; perfN = 0; warpG!: Phaser.GameObjects.Graphics; spin: Phaser.GameObjects.Image[] = [];
  meSpr!: Phaser.GameObjects.Image; meFlame!: Phaser.GameObjects.Image; meRing!: Phaser.GameObjects.Graphics; aimG!: Phaser.GameObjects.Graphics;
  meFx: SkinFxInst | null = null; meFxSkin = -2;
  dLabels: { d: typeof DUNGEONS[number]; t: Phaser.GameObjects.Text; s: Phaser.GameObjects.Image }[] = [];
  /** 画面の外なら描かない図形（Phaser は図形の中身を毎フレーム描き直すので、見えない物は止める） */
  culls: { objs: Phaser.GameObjects.Graphics[]; x0: number; y0: number; x1: number; y1: number }[] = [];
  cullG(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T, x0: number, y0: number, x1: number, y1: number) {
    const g = add(this.add.graphics()); this.culls.push({ objs: [g], x0, y0, x1, y1 }); return g;
  }
  constructor() { super('space'); }
  preload() {
    for (const c of COLORS) this.load.image(`frame_${c}`, `assets/ships/frame_${c}_128.png`);
    for (const c of COLORS) this.load.image(`laser_${c}`, `assets/fx/laser_${c}.png`);
    this.load.image('plasma', 'assets/fx/plasma_red.png'); this.load.image('missile', 'assets/fx/missile.png');
    this.load.image('flame', 'assets/fx/flame_normal.png'); this.load.image('flameB', 'assets/fx/flame_boost.png');
    for (let i = 1; i <= 4; i++) this.load.image(`rock${i}`, `assets/fx/asteroid_${i}_192.png`);
    this.load.spritesheet('boom', 'assets/fx/explosion_8frames_128.png', { frameWidth: 128, frameHeight: 128 });
  }
  create() {
    // 加算合成で画面の透明度（アルファ）を変えない。標準のままだと、爆発やエンジンの光の絵の四角い範囲だけ背景の見え方が変わり、薄い四角い枠が出る
    { const r = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer; if (r.gl) { const gl = r.gl; r.blendModes[Phaser.BlendModes.ADD].func = [gl.ONE, gl.ONE, gl.ZERO, gl.ONE]; } }
    this.makeTextures();
    this.bg = new Backdrop(this, STATIONS, TOUCH); this.fx = new Fx(this); this.muzzle = new Muzzle(this); this.rail = new Rail(this, this.fx.sparks); this.wfx = new WeaponFx(this); this.gfx = new GearFx(this, this.wfx);
    this.anims.create({ key: 'boom', frames: this.anims.generateFrameNumbers('boom', { start: 0, end: 7 }), frameRate: 18, hideOnComplete: true });
    this.aimG = this.add.graphics().setDepth(5);
    this.meRing = this.add.graphics().setDepth(6);
    this.meFlame = this.add.image(0, 0, 'flame').setOrigin(1, 0.5).setScale(0.5).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
    this.warpG = this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    this.meShadow = this.add.image(0, 0, `frame_${S.color}`).setScale(0.5).setDepth(3).setTintFill(0x000000).setAlpha(0.35);
    this.meSpr = this.add.image(0, 0, `frame_${S.color}`).setScale(0.5).setDepth(6);
    this.scale.on('resize', (sz: Phaser.Structs.Size) => { this.cameras.resize(sz.width, sz.height); this.fitZoom(); }); this.fitZoom();
    scene = this; this.buildRoom(); applyView();
  }
  /** 画面の周りのセルの残骸・小惑星だけ置く（宇宙全体は広すぎるので） */
  updateProps(x: number, y: number) {
    const cam = this.cameras.main, hw = cam.width / cam.zoom / 2 + PCELL, hh = cam.height / cam.zoom / 2 + PCELL, keep = new Set<number>();
    for (let cx = Math.floor((x - hw) / PCELL); cx <= Math.floor((x + hw) / PCELL); cx++) for (let cy = Math.floor((y - hh) / PCELL); cy <= Math.floor((y + hh) / PCELL); cy++) {
      const key = cx * 100003 + cy; keep.add(key); if (this.propObjs.has(key)) continue;
      this.propObjs.set(key, propsInCell(cx, cy).map(p => p.kind === 0 ? this.add.image(p.x, p.y, `rock${p.v + 1}`).setScale(p.r * 2.3 / 192).setRotation(p.rot).setDepth(1)
        : p.kind === 1 ? this.add.image(p.x, p.y, `wreck${p.v}`).setScale(p.r * 2 / 128).setRotation(p.rot).setDepth(2)
        : this.add.image(p.x, p.y, 'scrap').setScale(p.r / 12).setRotation(p.rot).setDepth(1).setAlpha(0.8)));
    }
    for (const [k, a] of this.propObjs) if (!keep.has(k)) { for (const o of a) o.destroy(); this.propObjs.delete(k); }
  }
  /** 画面の広さに合わせて拡大率を決める。スマホは小さくなりすぎないように下限を付ける（機体が豆粒にならない） */
  baseZoom = 1; warpView = 0;
  fitZoom() { this.baseZoom = RES * Math.min(1.25, Math.max(TOUCH ? 0.7 : 0.55, Math.sqrt((this.scale.width * this.scale.height) / (RES * RES) / (1400 * 880)))); this.cameras.main.setZoom(this.baseZoom); }
  makeTextures() {
    const mk = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => { const g = this.make.graphics({}, false); draw(g); g.generateTexture(key, w, h); g.destroy(); };
    makeEnemyTextures(this); { const tx = this.textures, cache = new Map<string, string>(); setEnemyArt(id => { let u = cache.get(id); if (u === undefined) { u = tx.exists(`en_${id}`) ? String(tx.getBase64(`en_${id}`)) : ''; cache.set(id, u); } return u; }); }
    mk('wreck', 48, 48, g => { g.fillStyle(0x6b5a3a).fillRect(8, 10, 32, 28).lineStyle(3, 0xffb547).strokeRect(8, 10, 32, 28).lineBetween(8, 24, 40, 24); });
    // 宇宙施設の残骸（ハザードの遮蔽物。保管箱もこれと同じ見た目）
    const wreckArt = (g: Phaser.GameObjects.Graphics, v: number) => {
      const R = rngLite(v * 97 + 5);
      g.fillStyle(0x000000, 0.15).fillCircle(66, 68, 52);
      if (v === 0) { g.fillStyle(0x4a5562).fillRect(10, 40, 108, 46).fillStyle(0x5f6b78).fillRect(16, 46, 96, 34).lineStyle(3, 0x2a3038).strokeRect(10, 40, 108, 46);
        g.fillStyle(0x6f4a2a).fillTriangle(110, 40, 124, 30, 118, 62); for (let i = 0; i < 5; i++) g.fillStyle(0x8fb0d0, 0.5).fillRect(22 + i * 18, 54, 10, 10); }
      else if (v === 1) { g.lineStyle(6, 0x6a7684); g.strokeRect(20, 20, 88, 88); g.lineBetween(20, 20, 108, 108); g.lineBetween(108, 20, 20, 108);
        g.fillStyle(0x4a5562).fillRect(56, 10, 16, 108).fillStyle(0x3a2a20).fillCircle(64, 64, 12); }
      else if (v === 2) { g.fillStyle(0x56616e).fillCircle(64, 64, 46).fillStyle(0x3c4652).fillCircle(64, 64, 30).fillStyle(0x0c1018).fillTriangle(64, 64, 120, 30, 120, 100);
        g.lineStyle(4, 0x7f8b98).strokeCircle(64, 64, 46); g.fillStyle(0xff7a3c, 0.5).fillCircle(84, 54, 4); }
      else { g.fillStyle(0x4f5966).fillRect(10, 54, 110, 22).fillStyle(0x6a7684).fillRect(40, 20, 22, 92).fillStyle(0x2f6a9a, 0.7).fillRect(66, 26, 44, 22).fillRect(66, 82, 44, 22);
        g.lineStyle(2, 0x9fb8d0, 0.5).strokeRect(66, 26, 44, 22).strokeRect(66, 82, 44, 22); }
      for (let i = 0; i < 6; i++) g.fillStyle(0x2a3038).fillRect(8 + R() * 110, 8 + R() * 110, 4 + R() * 10, 3 + R() * 6);
    };
    for (let v = 0; v < 4; v++) mk(`wreck${v}`, 128, 128, g => wreckArt(g, v));
    mk('scrap', 24, 24, g => { g.fillStyle(0x6a7684).fillTriangle(2, 4, 22, 8, 10, 22).lineStyle(1, 0x2a3038).strokeTriangle(2, 4, 22, 8, 10, 22); });
    mk('chest', 64, 52, g => { g.fillStyle(0x7a5a1a).fillRoundedRect(4, 10, 56, 38, 6).lineStyle(4, 0xffd36a).strokeRoundedRect(4, 10, 56, 38, 6).fillStyle(0xffd36a).fillRect(28, 22, 8, 12); });
    mk('chestOpen', 64, 52, g => { g.fillStyle(0x3a2e18).fillRoundedRect(4, 18, 56, 30, 6).lineStyle(3, 0x8a7a4a).strokeRoundedRect(4, 18, 56, 30, 6); });
    mk('mine', 32, 32, g => { g.fillStyle(0x222222).fillCircle(16, 16, 11).lineStyle(2, 0xff5d5d).strokeCircle(16, 16, 11).fillStyle(0xff5d5d).fillCircle(16, 16, 4); });
    makeFxTextures(this);   // 背景・天体・ステーション・施設・入口の絵（fx.ts）
  }
  applyGfx() {
    const G = settings.gfx; this.bg?.setSimple(G.bg === 'simple'); if (this.fx) { this.fx.level = G.particles; this.fx.shake = G.shake; } if (this.rail) { this.rail.level = G.particles; this.rail.shake = G.shake; } if (this.wfx) { this.wfx.level = G.particles; this.wfx.shake = G.shake; }
    for (const v of this.views.values()) if (v.t === 1) v.label?.setVisible(G.names);
  }
  /** 部屋（宇宙・ダンジョン・コロシアム）の地形を作り直す */
  buildRoom() {
    for (const o of this.roomObjs) o.destroy(); this.roomObjs = []; this.dLabels = []; this.spin = []; this.culls = [];
    for (const a of this.propObjs.values()) for (const o of a) o.destroy(); this.propObjs.clear();
    for (const v of this.views.values()) this.dropView(v); this.views.clear();
    const L = S.layout, add = <T extends Phaser.GameObjects.GameObject>(o: T) => { this.roomObjs.push(o); return o; };
    if (L.kind === 'space') {
      this.spin = [];
      for (const s of STATIONS) {
        const g = this.cullG(add, s.x - s.safeR - 20, s.y - s.safeR - 20, s.x + s.safeR + 20, s.y + s.safeR + 20);   // 拠点ごとに分けて、画面に入っている拠点だけ描く
        // セーフティの境界: 薄い膜と、点線の光る縁
        g.fillStyle(0x5be37d, 0.025).fillCircle(s.x, s.y, s.safeR);
        for (let i = 0; i < 120; i++) { const a0 = (i / 120) * Math.PI * 2; g.lineStyle(i % 6 === 0 ? 10 : 5, 0x5be37d, i % 6 === 0 ? 0.7 : 0.35).beginPath().arc(s.x, s.y, s.safeR, a0, a0 + Math.PI / 150).strokePath(); }
        const ring = add(this.add.image(s.x, s.y, 'stRing').setScale(0.75).setDepth(1)); this.spin.push(ring);
        add(this.add.image(s.x, s.y, 'stHub').setScale(0.75).setDepth(1));
        for (let i = 0; i < 4; i++) {      // 航行灯の点滅
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4, b = add(this.add.image(s.x + Math.cos(a) * 165, s.y + Math.sin(a) * 165, 'glow').setScale(0.5).setTint(i % 2 ? 0xff4a4a : 0x5be37d).setBlendMode(Phaser.BlendModes.ADD).setDepth(1));
          this.tweens.add({ targets: b, alpha: 0.1, duration: 700, yoyo: true, repeat: -1, delay: i * 350 });
        }
        add(this.add.text(s.x, s.y + 260, s.name, { fontSize: '30px', color: '#d8ffe4', fontFamily: FONT_HEAD, fontStyle: 'bold', stroke: '#02140a', strokeThickness: 6 }).setOrigin(0.5).setShadow(0, 0, '#5be37d', 14, true, true).setDepth(2));
        for (const f of FACILITIES.filter(x => x.station === s.id)) {
          const col = '#' + FAC_COLOR[f.kind].toString(16).padStart(6, '0');
          for (let i = 0; i < 48; i++) { const a0 = (i / 48) * Math.PI * 2; g.lineStyle(3, FAC_COLOR[f.kind], 0.55).beginPath().arc(f.x, f.y, f.r, a0, a0 + Math.PI / 40).strokePath(); }
          if (f.kind === 'dock') { add(this.add.text(s.x, s.y + 298, 'ドック：円に入ると修理・給油（復活地点）', { fontSize: '18px', color: '#8fa3bd', fontFamily: FONT }).setOrigin(0.5)); continue; }
          // ステーションから施設へ伸びる連絡通路（ガイド灯つき）
          const x0 = s.x + (f.x - s.x) * 0.2, y0 = s.y + (f.y - s.y) * 0.2, x1 = s.x + (f.x - s.x) * 0.8, y1 = s.y + (f.y - s.y) * 0.8;
          g.lineStyle(16, 0x2a3242, 0.8).lineBetween(x0, y0, x1, y1).lineStyle(2, 0x8a96aa, 0.6).lineBetween(x0, y0, x1, y1);
          for (let t = 0; t <= 1; t += 0.08) g.fillStyle(FAC_COLOR[f.kind], 0.7).fillCircle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 3.5);
          add(this.add.image(f.x, f.y, `fac_${f.kind}`).setScale(1.0).setDepth(1));
          add(this.add.text(f.x, f.y + f.r + 24, FAC_LABEL[f.kind], { fontSize: '28px', color: col, fontFamily: FONT, fontStyle: 'bold', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5));
          add(this.add.text(f.x, f.y + f.r + 56, FAC_DESC[f.kind], { fontSize: '17px', color: '#c9d6ea', fontFamily: FONT, stroke: '#000', strokeThickness: 3 }).setOrigin(0.5));
        }
      }
      for (const d of DUNGEONS) {
        const s = add(this.add.image(d.x, d.y, `dg_${d.kind}`).setScale(1.05).setVisible(false));
        const t = add(this.add.text(d.x, d.y + 140, `${DUNGEON_LABEL[d.kind]}  Lv${d.level}`, { fontSize: '22px', color: '#c9d6ea', fontFamily: FONT }).setOrigin(0.5).setVisible(false));
        this.dLabels.push({ d, t, s });
      }
    } else {
      const g = add(this.add.graphics());
      const TH: Record<string, [number, number, number, number]> = {   // 床, 壁, 壁の中, 縁
        planet: [0x14201a, 0x3a4a2a, 0x55683a, 0x9fcf6a], station: [0x101822, 0x3a4654, 0x56636f, 0x7f93ad], military: [0x1c1214, 0x4a2a2a, 0x6a3a36, 0xd05a4a],
        mining: [0x1e1810, 0x5a4a30, 0x7a6440, 0xffc04a], research: [0x161228, 0x34284e, 0x4a3a6e, 0xc77dff], derelict: [0x121416, 0x34383e, 0x4a4f56, 0x8a909a] };
      const th = TH[L.theme ?? ''] ?? [L.kind === 'arena' ? 0x1a1430 : 0x101822, 0x3a4654, 0x56636f, 0x7f93ad];
      // 床: 金属パネルの模様にテーマの色を掛ける
      const lift = (c: number, k: number) => (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k);
      g.setDepth(-5); add(this.add.tileSprite(0, 0, L.w, L.h, 'floor').setOrigin(0).setTint(lift(th[0], 2.2)).setAlpha(0.95).setDepth(-6));
      // 壁は区画ごとのまとまりに分け、画面に入っている区画だけ描く（大きなダンジョンでも軽く）
      const CH = 1200, chunks = new Map<number, { sh: Phaser.GameObjects.Graphics; wg: Phaser.GameObjects.Graphics; eg: Phaser.GameObjects.Graphics; b: Space['culls'][number] }>();
      const chunkOf = (w: { x: number; y: number; w: number; h: number }) => {
        const k = Math.floor((w.x + w.w / 2) / CH) * 1000 + Math.floor((w.y + w.h / 2) / CH);
        let c = chunks.get(k);
        if (!c) {
          const sh = add(this.add.graphics().setDepth(-5)), wg = add(this.add.graphics().setDepth(-4)), eg = add(this.add.graphics().setDepth(-3).setBlendMode(Phaser.BlendModes.ADD));
          const b = { objs: [sh, wg, eg], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; this.culls.push(b);
          chunks.set(k, (c = { sh, wg, eg, b }));
        }
        const b = c.b; b.x0 = Math.min(b.x0, w.x - 8); b.y0 = Math.min(b.y0, w.y - 8); b.x1 = Math.max(b.x1, w.x + w.w + 20); b.y1 = Math.max(b.y1, w.y + w.h + 24);
        return c;
      };
      for (const w of L.walls) chunkOf(w).sh.fillStyle(0x000000, 0.45).fillRect(w.x + 12, w.y + 16, w.w, w.h);
      const eg = add(this.add.graphics().setDepth(-3).setBlendMode(Phaser.BlendModes.ADD));   // 外周の縁（常に一部が見える）
      for (const w of L.walls) {
        const { wg, eg } = chunkOf(w);
        wg.fillStyle(th[1]).fillRect(w.x, w.y, w.w, w.h).fillStyle(th[2]).fillRect(w.x + 6, w.y + 6, Math.max(0, w.w - 12), Math.max(0, w.h - 12));
        wg.fillStyle(0xffffff, 0.07).fillRect(w.x + 6, w.y + 6, Math.max(0, w.w - 12), 4).fillStyle(0x000000, 0.25).fillRect(w.x + 6, w.y + w.h - 10, Math.max(0, w.w - 12), 4);
        if (w.w > 60 && w.h > 60) { wg.lineStyle(2, 0x000000, 0.25); for (let x = w.x + 40; x < w.x + w.w - 20; x += 60) wg.lineBetween(x, w.y + 8, x, w.y + w.h - 8); }
        eg.lineStyle(3, th[3], 0.55).strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
      }
      const edge = L.kind === 'arena' ? 0xc77dff : 0xff5d5d;
      eg.lineStyle(14, edge, 0.18).strokeRect(0, 0, L.w, L.h).lineStyle(4, edge, 0.8).strokeRect(0, 0, L.w, L.h);
      if (L.exit) { const pt = add(this.add.image(L.exit.x, L.exit.y, 'portal').setBlendMode(Phaser.BlendModes.ADD)); this.spin.push(pt); add(this.add.text(L.exit.x, L.exit.y + 100, '出口（宇宙へ）', { fontSize: '22px', color: '#bff5cf', fontFamily: FONT }).setOrigin(0.5)); }
      if (L.kind === 'dungeon') add(this.add.text(L.w / 2, 60, L.title, { fontSize: '44px', color: '#c9d6ea', fontFamily: FONT_HEAD }).setOrigin(0.5).setAlpha(0.6));
    }
  }
  dropView(v: View) { v.pet?.destroy(); v.glow?.destroy(); v.fx?.destroy(); v.spr.destroy(); v.flame?.destroy(); v.label?.destroy(); v.bar?.destroy(); v.ring?.destroy(); }
  view(e: Ent): View {
    let v = this.views.get(e[0] as number);
    if (v) return v;
    const type = e[1];
    if (type === 1) {
      const pm = pmeta.get(e[0] as number) ?? { color: 'blue', name: '?' };
      v = { spr: this.add.image(0, 0, `frame_${pm.color}`).setScale(0.5).setDepth(4), flame: this.add.image(0, 0, 'flame').setOrigin(1, 0.5).setScale(0.5).setDepth(3).setBlendMode(Phaser.BlendModes.ADD),
        label: this.add.text(0, 0, pm.name, { fontSize: '16px', color: '#ffffff', fontFamily: FONT, stroke: '#000', strokeThickness: 3, resolution: Math.min(3, devicePixelRatio || 1) }).setOrigin(0.5).setDepth(7),
        bar: this.add.graphics().setDepth(7), ring: this.add.graphics().setDepth(4) };
      v.label!.setVisible(settings.gfx.names);
    } else if (type === 3) {
      const T = ENEMY_TYPES[e[6] as number] ?? ENEMY_TYPES[0], gr = Number(e[7]) || 0;
      v = { spr: this.add.image(0, 0, `en_${T.id}`).setDepth(4).setScale(0.5), bar: this.add.graphics().setDepth(7), ring: this.add.graphics().setDepth(3), glow: this.add.image(0, 0, 'glow').setDepth(3.5).setBlendMode(Phaser.BlendModes.ADD).setTint(T.look.a),
        label: T.boss || gr >= 2 ? this.add.text(0, 0, `${gr ? RARITY[gr] + '装備の' : ''}${T.name}`, { fontSize: T.boss ? '20px' : '14px', color: RARITY_COLOR[gr], fontFamily: FONT, stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(7) : undefined };
    }
    else if (type === 4) v = { spr: this.add.image(0, 0, 'wreck').setDepth(2) };
    else if (type === 5) { v = { spr: this.add.image(0, 0, 'mine').setDepth(2) }; sfx('mine', { x: e[2] as number, y: e[3] as number }); }
    else if (type === 6) {   // ミサイル。見た目: 1 ホーミングレーザー（光の玉と長い尾）・2 リッパーディスク（回るノコギリ）・3 魚雷
      const mv = Number(e[6]) || 0, x0 = e[2] as number, y0 = e[3] as number;
      if (mv === 1) { v = { spr: this.add.image(0, 0, 'glow').setDepth(5).setScale(0.34).setTint(0x7fffff).setBlendMode(Phaser.BlendModes.ADD), mv }; this.wfx.pulse(x0, y0, 2, 14, 0.18, 0x7fffff, 2); wpnSoundOnce('homing', x0, y0); }
      else if (mv === 2) { ensureSaw(this); v = { spr: this.add.image(0, 0, 'sawdisc').setDepth(5).setScale(0.72), mv }; wpnSoundOnce('disc', x0, y0); }
      else { v = { spr: this.add.image(0, 0, 'missile').setDepth(5).setScale(mv === 3 ? 1.15 : 0.8), mv }; if (mv === 3) v.spr.setTint(0xffd080); sfx('missile', { x: x0, y: y0 }); }
    }
    else if (type === 8) {
      v = { spr: this.add.image(0, 0, `wreck${e[4]}`).setScale(92 / 128).setRotation(Number(e[5])).setDepth(2), ring: this.add.graphics().setDepth(3),
        label: this.add.text(0, 0, '', { fontSize: '16px', color: '#ffd9a0', fontFamily: FONT, stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(7) };
    }
    else v = { spr: this.add.image(0, 0, 'chest').setDepth(2) };
    v.t = Number(type); v.r = type === 1 ? SHIP.radius : type === 3 ? (ENEMY_TYPES[e[6] as number] ?? ENEMY_TYPES[0]).r : undefined;
    this.views.set(e[0] as number, v); return v;
  }
  /** 自分の機体の絵（残像に使う） */
  myTex() { return this.meSpr?.texture.key; }
  update(_t: number, dms: number) {
    const dt = dms / 1000, cam = this.cameras.main;
    this.gfx.begin(dt);
    // 遅い端末: 4秒の平均が目標より遅ければ、描く細かさを1段下げる（ラグを避ける）
    this.perfT += dt; this.perfN++;
    if (this.perfT >= 4) {
      const fps = this.perfN / this.perfT, goal = settings.gfx.fps === 30 ? 26 : 45; this.perfT = 0; this.perfN = 0;
      // 画面を作り直した直後・裏に回っていた時は数えない。2回続けて遅い時だけ下げ、ずっと余裕があれば少しずつ戻す（一時的な重さで画質が下がったままにならない）
      if (performance.now() - resizedAt < 3000 || document.hidden) { perfLow = perfHigh = 0; }
      else if (fps < goal && settings.gfx.autoRes) { perfHigh = 0; if (++perfLow >= 2 && RES > 1 && resDrop < 4) { if (performance.now() - recoverAt < 30_000) noRecover = true; resDrop++; perfLow = 0; applyOrientation(); } }   // 戻してすぐ重くなったら、もう戻さない
      else if (fps > goal + 10 && resDrop > 0 && !noRecover) { perfLow = 0; if (++perfHigh >= 4) { resDrop--; perfHigh = 0; recoverAt = performance.now(); applyOrientation(); } }
      else perfLow = perfHigh = 0;
    }
    pumpInput();   // 描画のたびにも入力を作る（タイマーが遅れても自機がカクつかない）
    corr.x *= Math.pow(0.004, dt); corr.y *= Math.pow(0.004, dt);   // ずれは一瞬で戻さず、約0.2秒かけてなめらかに吸収（ロールバック感をなくす）
    const mx = me.x + corr.x, my = me.y + corr.y, y = S.you;
    const alive = !!y?.alive;
    this.meSpr.setVisible(alive).setPosition(mx, my).setRotation(me.a).setTexture(skinKey(this, S.prof.skin, S.color)).setAlpha((y?.inv ?? 0) > 0 && (performance.now() / 120 | 0) % 2 ? 0.4 : y?.ck === 0 ? 0.45 + 0.55 * cloakVis(mx, my) : 1);   // 透明化中は半透明（自分だけに見える）
    if (warpActive() || (y?.wc ?? 0) > 0) { // ワープドライブ: ためている機体の行き先とルート（だれもためていない時は何もしない）
      const myAim = myWarpAim(), ships: { id: number; x: number; y: number; a: number; mine: boolean; aim?: { dx: number; dy: number } | null }[] = [...(alive ? [{ id: S.myId, x: mx, y: my, a: me.a, mine: true, aim: myAim }] : [])];
      for (const [id, v] of this.views) if (v.t === 1 && v.spr.visible) ships.push({ id, x: v.spr.x, y: v.spr.y, a: v.spr.rotation, mine: false });
      const env = moveEnv(); drawWarp(this.warpG, ships, env.st.warp, { ...env, rocks: S.layout.kind === 'space' ? propsNear(mx, my, env.st.warp + 300).filter(o => o.kind === 0) : undefined }, y?.wc, S.myId);
    } else if (this.warpG.commandBuffer.length) this.warpG.clear();
    // スキンのエフェクト（オーラ・炎・残像など）
    const myShiny = !!S.prof.skinInfo?.find(r => r[0] === S.prof.skin)?.[1], myFk = S.prof.skin + (myShiny ? 1000 : 0);
    if (myShiny && S.prof.skin >= 0) this.meSpr.setTexture(skinKeyShiny(this, S.prof.skin));
    if (this.meFxSkin !== myFk) { this.meFx?.destroy(); this.meFx = makeSkinFx(this, S.prof.skin, myShiny); this.meFxSkin = myFk; this.meSpr.clearTint(); }
    this.meFx?.update(mx, my, me.a, Math.hypot(me.vx, me.vy) > 40, dt, this.meSpr, y?.stg ?? 1);
    // 自分のペット（見た目だけ）
    if ((this.mePet?.id ?? -1) !== (S.prof.pet ?? -1)) { this.mePet?.destroy(); this.mePet = (S.prof.pet ?? -1) >= 0 ? makePet(this, S.prof.pet) : null; }
    this.mePet?.setName(S.prof.petNames?.[S.prof.pet] ?? ''); this.mePet?.setDeco(myDeco());
    this.mePet?.update(dt, mx, my, me.a, Math.hypot(me.vx, me.vy) > 40, alive ? (y?.ck === 0 ? 0.8 : 1) : 0);   // 点滅中・透明化中でもペットははっきり（自分だけ少し薄く）
    drawBarrier(this.meRing, mx, my, me.a, alive && !y?.sh?.[2] ? myBarrier() : 0);   // 割れている間は出さない
    this.meFlame.setVisible(alive && Math.hypot(me.vx, me.vy) > 40).setTexture(me.bst ? 'flameB' : 'flame').setPosition(mx - Math.cos(me.a) * 22, my - Math.sin(me.a) * 22).setRotation(me.a);
    { // 2026-12-19 追加の装備の見た目（噴射・刃・オプション・泡・オーラ）と、照射ビーム
      const st = myStats(), eng = st.gear & 7, moving = Math.hypot(me.vx, me.vy) > 40;
      if (eng) this.meFlame.setTint(ENGINE_TINT[eng] ?? 0xffffff); else this.meFlame.clearTint();
      const flags = ((y?.os ?? 0) > 0 && st.osh ? 64 : 0) | ((y?.ad ?? 0) > 0 ? 128 : 0) | (performance.now() - myDashT < st.phase * 1000 ? 256 : 0) | (myPinch() ? 512 : 0);
      if (alive) this.gfx.draw({ id: S.myId, x: mx, y: my, a: me.a, gear: st.gear, flags, moving, boost: !!me.bst, alpha: 1, tex: this.myTex() }, dt);
      const nowMs = performance.now();
      for (const slot of Object.keys(beamOn)) {
        if (!alive || nowMs - beamOn[slot] > 90) { delete beamOn[slot]; continue; }
        const it = item(S.prof.equip[slot as keyof typeof S.prof.equip] ?? ''), range = it?.stats?.range ?? 560, mz = myMuzzle(slot); if (!mz) continue;
        const r = beamCast(this, mz.x, mz.y, me.a, range, S.myId);
        this.wfx.beam('me' + slot, mz.x, mz.y, me.a, r.len, r.hit, hasTracer(S.prof.skin) ? skinGlow(S.prof.skin!) : 0x6fe0ff);
      }
      for (const [key, b] of otherBeams) {   // ほかの人の照射ビーム（サーバーから届いた長さ）
        if (nowMs > b.until) { otherBeams.delete(key); continue; }
        const v = this.views.get(b.id); if (!v || !v.spr.visible) continue;
        const a = v.spr.rotation, c = Math.cos(a), sn = Math.sin(a), side = b.s;
        this.wfx.beam(key, v.spr.x + c * (side ? 22 : 34) - sn * side * 22, v.spr.y + sn * (side ? 22 : 34) + c * side * 22, a, b.l, b.h, wpnCol(0, pmeta.get(b.id)?.skin) === 0xcfeeff ? 0x6fe0ff : wpnCol(0, pmeta.get(b.id)?.skin));
      }
    }
    { // ワープをためている間は、行き先まで見えるようにカメラを寄せて少し引く
      const wd = moveEnv().st.warp, on = alive && (y?.wc ?? 0) > 0 && wd > 0;
      if (touch.wAim && !touch.boost && !on && performance.now() - touch.upT > 600) touch.wAim = null;   // ワープし終わったら、引っぱった行き先は忘れる
      this.warpView += ((on ? 1 : 0) - this.warpView) * Math.min(1, dt * 10);
      // PC: カーソルの下が行き先なので、機体を真ん中のまま、どの向きでも最大距離まで見えるように引く
      // スマホ: 引っぱった行き先の方へカメラを寄せる
      const k = this.warpView, wa = TOUCH ? warpAim(me.a, wd, touch.wAim?.dx, touch.wAim?.dy) : null, half = (wa?.d ?? 0) / 2, ox = wa ? Math.cos(wa.a) * half * k : 0, oy = wa ? Math.sin(wa.a) * half * k : 0;
      const need = wa ? Math.min((cam.width / 2 - 80) / (Math.abs(Math.cos(wa.a)) * half + 90), (cam.height / 2 - 80) / (Math.abs(Math.sin(wa.a)) * half + 90))
        : (Math.min(cam.width, cam.height) / 2 - 60) / (wd + 90);
      cam.setZoom(this.baseZoom + (Math.max(0.3, Math.min(this.baseZoom, need)) - this.baseZoom) * k);
      cam.centerOn(mx + ox, my + oy);
    }
    this.bg.update(cam, mx, my, S.layout.kind !== 'space' || !y?.safe, S.layout.kind === 'space', dt);
    for (const o of this.spin) (o as Phaser.GameObjects.Image).rotation += dt * (o.texture.key === 'portal' ? 0.8 : 0.03);
    this.meShadow.setVisible(alive).setTexture(`frame_${S.color}`).setPosition(mx + 10, my + 14).setRotation(me.a);
    const mvMe = alive && Math.hypot(me.vx, me.vy) > 40;
    setListener(mx, my);
    engineSnd(Math.hypot(me.vx, me.vy) / Math.max(100, myStats().speed), !!me.bst, alive && !settingsOpen());
    if (me.bst && !this.wasBoost && alive) sfx('boost'); this.wasBoost = !!me.bst;
    if (mvMe) this.fx.trail(mx - Math.cos(me.a) * 26, my - Math.sin(me.a) * 26, HEX[S.color] ?? 0x7fd4ff, 1, !!me.bst);
    if (S.layout.kind === 'space' && (this.propT -= dt) <= 0) { this.propT = 0.25; this.updateProps(mx, my); }
    this.aimG.clear();
    // 自動で狙っている敵に照準マーク
    if (alive && (TOUCH && touch.w && !touch.manual || settings.ctl.autoFire !== 'off') && aimTarget?.visible && performance.now() - lockT < 300) {
      const tx = aimTarget.x, ty = aimTarget.y, rr = 30 + 3 * Math.sin(performance.now() / 90), c = 0xff5d5d;
      this.aimG.lineStyle(2.5, c, 0.9);
      for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + Math.PI / 4; this.aimG.beginPath(); this.aimG.arc(tx, ty, rr, an - 0.38, an + 0.38, false); this.aimG.strokePath(); }
      this.aimG.lineStyle(1.5, c, 0.6).strokeCircle(tx, ty, 6);
    }
    // 自分のピン: 機体のまわりに、その方向を色の矢印で出す（遠い物だけ）
    if (alive && S.layout.kind === 'space') marks.p.forEach((pp, i) => {
      if (!pp) return; const dx = pp[0] - mx, dy = pp[1] - my, d = Math.hypot(dx, dy); if (d < 700) return;
      const an = Math.atan2(dy, dx), cx = mx + Math.cos(an) * 70, cy = my + Math.sin(an) * 70, col = Phaser.Display.Color.HexStringToColor(PIN_COLORS[i]).color;
      this.aimG.fillStyle(col, 0.85).fillTriangle(cx + Math.cos(an) * 9, cy + Math.sin(an) * 9, cx + Math.cos(an + 2.4) * 7, cy + Math.sin(an + 2.4) * 7, cx + Math.cos(an - 2.4) * 7, cy + Math.sin(an - 2.4) * 7);
    });
    // タップ移動の目的地
    if (alive && TOUCH && touch.goal) { const g = touch.goal, p = 0.5 + 0.5 * Math.sin(performance.now() / 160); this.aimG.lineStyle(2, 0x7fd4ff, 0.8).strokeCircle(g.x, g.y, 14 + p * 6).lineStyle(1.5, 0x7fd4ff, 0.25).lineBetween(mx, my, g.x, g.y); }
    // ツインスティックで狙っている向き
    if (alive && TOUCH && touch.stick2) { this.aimG.lineStyle(3, 0x7fd4ff, 0.4); this.aimG.lineBetween(mx + Math.cos(touch.aim2) * 40, my + Math.sin(touch.aim2) * 40, mx + Math.cos(touch.aim2) * 420, my + Math.sin(touch.aim2) * 420); }
    if (alive && TOUCH && touch.w) { this.aimG.lineStyle(3, 0xffb547, 0.35); this.aimG.lineBetween(mx + Math.cos(me.a) * 40, my + Math.sin(me.a) * 40, mx + Math.cos(me.a) * 420, my + Math.sin(me.a) * 420); }
    if (alive && !TOUCH) { this.aimG.lineStyle(2, 0xffffff, 0.18); this.aimG.lineBetween(mx + Math.cos(me.a) * 40, my + Math.sin(me.a) * 40, mx + Math.cos(me.a) * 300, my + Math.sin(me.a) * 300); }
    { const v = this.cameras.main.worldView; for (const c of this.culls) { const on = c.x1 > v.x && c.x0 < v.right && c.y1 > v.y && c.y0 < v.bottom; for (const o of c.objs) if (o.visible !== on) o.setVisible(on); } }
    for (const o of this.dLabels) {
      const near = Math.abs(o.d.x - mx) < 2500 && Math.abs(o.d.y - my) < 2000; o.s.setVisible(near); o.t.setVisible(near);
      if (near) {   // 攻略済みなら、入口の名前の下にリセットまでの時間
        const ct = clearedText(o.d.id), txt = `${DUNGEON_LABEL[o.d.kind]}  Lv${o.d.level}` + (ct ? `\n✓ ${ct}` : '');
        if (o.t.text !== txt) o.t.setText(txt).setAlign('center').setColor(ct ? '#ffd36a' : '#c9d6ea');
        o.s.setAlpha(ct ? 0.6 : 1);
      }
    }
    // 他の実体: 約100ミリ秒前を補間して表示
    interpDelay += (targetDelay() - interpDelay) * Math.min(1, dt * 2);
    // 表示時刻は毎フレーム dt ずつ進め、目標とのずれは少しずつ寄せる（時刻が戻ったり跳んだりしてカクつくのを防ぐ）
    const rtT = estServerTime() - interpDelay;
    rtS = Number.isNaN(rtS) || Math.abs(rtT - rtS) > 0.5 ? rtT : rtS + dt + (rtT - rtS) * Math.min(1, dt * 2);
    const rt = rtS;
    // 表示時刻をはさむ2つの更新を選ぶ。届くのが遅れて最新より先を表示する時は、最後の2つから少しだけ先読みする
    const L = snaps.length;
    let a = snaps[Math.max(0, L - 2)], b = snaps[L - 1];
    if (L && rt <= snaps[0].time) a = b = snaps[0];
    else for (let n = 0; n < L - 1; n++) if (snaps[n].time <= rt && snaps[n + 1].time >= rt) { a = snaps[n]; b = snaps[n + 1]; break; }
    const k = b && a && b.time > a.time ? Phaser.Math.Clamp((rt - a.time) / (b.time - a.time), 0, 1.5) : 1;
    const seen = new Set<number>();
    if (b) for (const [id, eb] of b.ents) {
      seen.add(id);
      const v = this.view(eb), ea = a?.ents.get(id) ?? eb;
      const x = lerp(ea[2] as number, eb[2] as number, k), yy = lerp(ea[3] as number, eb[3] as number, k);
      v.spr.setPosition(x, yy);
      const type = eb[1];
      if (type === 1 || type === 3 || (type === 6 && v.mv !== 2)) v.spr.setRotation(lerpAng(ea[4] as number, eb[4] as number, Math.min(1, k)));
      if (type === 6 && v.mv) {   // ホーミングレーザーの尾・ノコギリの回転と火花
        const px = v.px ?? x, py = v.py ?? yy; v.px = x; v.py = yy;
        if (v.mv === 1) { const d = Math.hypot(x - px, yy - py); if (d > 0.5) { const an = Math.atan2(yy - py, x - px); this.wfx.spark(x, yy, 0, 0, 0.35, 1, 0x7fffff, 2, 0, d + 3, an); this.wfx.spark((x + px) / 2, (yy + py) / 2, 0, 0, 0.22, 2.4, 0xbfffff, 0); } v.spr.setScale(0.3 + 0.06 * Math.sin(performance.now() / 40 + id)); }
        else if (v.mv === 2) { v.spr.setRotation(v.spr.rotation + dt * 22); if (Math.random() < 0.3) this.wfx.spark(x, yy, (Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, 0.15, 1, 0xfff0c0, 2, 2, 6); }
        else if (v.mv === 3 && Math.random() < 0.5) this.wfx.spark(x - Math.cos(v.spr.rotation) * 16, yy - Math.sin(v.spr.rotation) * 16, 0, 0, 0.5, 5, 0x5a5450, 1, 1);
      }
      if (type === 7) v.spr.setTexture(eb[4] ? 'chestOpen' : 'chest');
      if (type === 8) {          // 保管箱: 持ち主には印、偽装が解けたら全員に見える
        const mine = !!eb[7], exposed = !!eb[6], left = Number(eb[8]) || 0;
        // 偽装が解けたら、だれにでも普通のチェストに見える
        if (exposed) v.spr.setTexture('chest').setScale(1.5).setRotation(0); else v.spr.setTexture(`wreck${eb[4]}`).setScale(92 / 128).setRotation(Number(eb[5]));
        shape(v.ring!, mine && !exposed ? 1 : 0, g => { if (mine && !exposed) g.lineStyle(3, 0xffb547, 0.85).strokeCircle(0, 0, 58); }).setPosition(x, yy);
        tcol(v.label!.setPosition(x, yy - 62).setScale(RES / cam.zoom), exposed ? '#ffd36a' : '#ffd9a0')
          .setText(exposed ? (left > 0 ? `チェスト　あと ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} で開けられる` : 'チェスト（開けられる）') + (mine ? '・自分の' : '') : mine ? '自分の保管箱' : '');
      }
      if (type === 5) v.spr.setAlpha(0.5 + 0.5 * Math.sin(performance.now() / 150));
      if (type === 1) {
        const mv = Math.hypot((eb[2] as number) - (ea[2] as number), (eb[3] as number) - (ea[3] as number)) > 1;
        const fl = Number(eb[6]) | 0, boost = !!(fl & 1), idle = !!(fl & 2), stage = ((fl >> 2) & 3) || 1, vis = fl & 32 ? cloakVis(x, yy) : 1;   // ビット: 1=ブースト 2=放置中 4・8=ミシックの進化段階 32=透明化中（拠点の中心から離れるほど薄く）
        if (mv && vis > 0.3) this.fx.trail(x - Math.cos(v.spr.rotation) * 26, yy - Math.sin(v.spr.rotation) * 26, HEX[pmeta.get(id)?.color ?? 'blue'] ?? 0x7fd4ff, 1, boost);
        v.spr.setAlpha(idle ? 0.55 : 1); v.label!.setAlpha(vis); v.ring!.setAlpha(vis); v.bar?.setAlpha(vis);
        { const pm = pmeta.get(id); const hm = S.layout.kind === 'space' && safeAt(x, yy) ? 1 : pvpLvMul(S.prof.lv ?? 1, pm?.lv ?? 1);   // レベル差ハンデ（自分の攻撃がこの人にどれだけ届くか）
          v.label!.setText((isMateId(id) ? '🤝 ' : '') + `${pm?.dev ?? 'PC'}｜Lv${pm?.lv ?? 1} ${pm?.name ?? ''}` + (hm > 1 ? `  ▲与ダメ+${Math.round((hm - 1) * 100)}%` : hm < 1 ? `  ▼与ダメ-${Math.round((1 - hm) * 100)}%` : '') + (idle ? '  [放置中・無敵]' : '')); if (pm) { const tk = pm.shiny && pm.skin >= 0 ? skinKeyShiny(this, pm.skin) : skinKey(this, pm.skin, pm.color); if (v.spr.texture.key !== tk) v.spr.setTexture(tk); const fk = pm.skin + (pm.shiny ? 1000 : 0); if (v.fxSkin !== fk) { v.fx?.destroy(); v.fx = makeSkinFx(this, pm.skin, pm.shiny); v.fxSkin = fk; v.spr.clearTint(); } if (vis >= 0.5) v.fx?.update(x, yy, v.spr.rotation, mv, dt, v.spr, stage);
          if ((v.pet?.id ?? -1) !== pm.pet) { v.pet?.destroy(); v.pet = pm.pet >= 0 ? makePet(this, pm.pet) : null; }
          v.pet?.setName(pm.petNick ?? ''); v.pet?.setDeco(pm.petDeco ?? []);
          v.pet?.update(dt, x, yy, v.spr.rotation, mv, vis * (idle ? 0.55 : 1)); } }
        if (vis < 1) v.spr.setAlpha(v.spr.alpha * vis);   // 透明化中: 拠点の中心から離れるとだんだん見えなくなる
        v.flame!.setVisible(mv && vis > 0.3).setTexture(boost ? 'flameB' : 'flame').setPosition(x - Math.cos(v.spr.rotation) * 22, yy - Math.sin(v.spr.rotation) * 22).setRotation(v.spr.rotation);
        { const gear = pmeta.get(id)?.gear ?? 0, eng = gear & 7; if (eng) v.flame!.setTint(ENGINE_TINT[eng] ?? 0xffffff); else v.flame!.clearTint();
          if (gear || fl & (64 | 128 | 256 | 512)) this.gfx.draw({ id, x, y: yy, a: v.spr.rotation, gear, flags: fl, moving: mv, boost, alpha: vis * (idle ? 0.55 : 1), tex: v.spr.texture.key }, dt);
          if (fl & 256) v.spr.setAlpha(v.spr.alpha * (0.4 + 0.4 * ((performance.now() / 60 | 0) % 2))); }   // フェイズダッシュの無敵: 点滅
        const team = eb[8] as number;
        tcol(v.label!.setPosition(x, yy - 46).setScale(RES / cam.zoom), team ? (team === S.team ? '#7fd4ff' : '#ff8a8a') : isMateId(id) ? '#7dffb0' : '#ffffff');
        drawBarrier(v.ring!, x, yy, v.spr.rotation, Number(eb[7]) || 0);
      }
      if (v.bar) {
        const ET = type === 3 ? ENEMY_TYPES[eb[6] as number] : undefined;
        if (ET) {                   // 敵: 装備のレアリティの輪、シールドで守られている間は青い膜
          const gr = Number(eb[7]) || 0, fl = Number(eb[8]) || 0, shd = !!(fl & 1), rage = !!(fl & 2), warn = !!(fl & 4), dash = !!(fl & 8), now = performance.now() / 1000, an = ET.look.anim;
          // 動き: 回る・脈打つ・ゆれる。本気モードのボスは赤く脈打つ。突進の予告は点滅
          if (an === 'spin') v.spr.setRotation(now * (ET.boss ? 0.8 : 2.4) + id);
          const pul = an === 'pulse' ? 1 + 0.06 * Math.sin(now * 5 + id) : an === 'wobble' ? 1 + 0.04 * Math.sin(now * 9 + id) : 1;
          v.spr.setScale(0.5 * pul, 0.5 * (an === 'wobble' ? 2 - pul : pul));   // 絵は2倍の解像度
          if (!v.flashAt) { if (warn) v.spr.setTint(Math.floor(now * 12) % 2 ? 0xffffff : 0xff6a6a); else if (rage) v.spr.setTint(Phaser.Display.Color.GetColor(255, Math.round(170 + 85 * Math.sin(now * 6)), Math.round(170 + 85 * Math.sin(now * 6)))); else v.spr.clearTint(); }
          v.glow?.setPosition(x, yy).setScale((ET.r / 22) * (rage ? 1.6 + 0.2 * Math.sin(now * 8) : 1.1)).setTint(rage || warn ? 0xff4a3a : ET.look.a).setAlpha((rage ? 0.5 : dash ? 0.6 : 0.22) + 0.06 * Math.sin(now * 3 + id));
          if (dash && Math.random() < 0.6) this.fx.trail(x, yy, rage ? 0xff4a3a : ET.look.a, 1.2, true);
          shape(v.ring!, gr * 2 + (shd ? 1 : 0), g => {
            if (gr >= 1) g.lineStyle(gr >= 3 ? 4 : 2, Phaser.Display.Color.HexStringToColor(RARITY_COLOR[gr]).color, 0.85).strokeCircle(0, 0, ET.r + 8);
            if (shd) g.fillStyle(0x7fd4ff, 0.18).fillCircle(0, 0, ET.r + 14).lineStyle(2, 0x7fd4ff, 0.7).strokeCircle(0, 0, ET.r + 14);
          }).setPosition(x, yy);
          v.label?.setPosition(x, yy - ET.r - (ET.boss ? 46 : 30)).setScale(RES / cam.zoom);
        }
        const hp = (eb[5] as number) / 100;
        if (v.hp !== undefined && hp < v.hp - 1e-6) v.flashAt = performance.now();   // ダメージを受けた瞬間に白く光る（当たったのが分かる）
        v.hp = hp;
        if (v.flashAt) { if (performance.now() - v.flashAt < 70) v.spr.setTintFill(0xffffff); else { v.flashAt = 0; v.spr.clearTint(); } }
        const wd = ET ? (ET.boss ? 180 : Math.max(40, ET.r * 2)) : 44, off = ET ? ET.r + (ET.boss ? 26 : 14) : 34;
        shape(v.bar, hp * 1000 + wd, g => g.fillStyle(0x000000, .5).fillRect(-wd / 2, -off, wd, 5).fillStyle(hp > .5 ? 0x5be37d : hp > .25 ? 0xffcf3f : 0xff5d5d).fillRect(-wd / 2, -off, wd * hp, 5)).setPosition(x, yy);
      }
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.dropView(v); this.views.delete(id); }
    // 弾: サーバーから届いた発射位置から直進（自分の弾は手元の見た目弾で表示）
    const stt = estServerTime();
    for (const [id, bl] of bullets) {
      const age = stt - bl.t0;
      if (age > Math.min(4, (bl.life ?? 2.5) + 0.1)) { bl.spr?.destroy(); bullets.delete(id); continue; }
      if (bl.own && !FX_SERVER_ONLY.has(bl.fx ?? 0)) continue;   // 自分の弾は手元の見た目弾で（破片・オプション・跳ね返した弾はサーバーから）
      if (!bl.spr) {   // 形は武器、色はスキン（レジェンダリー以上）か機体カラー・武器の色（shots.ts の shotLook）
        const L = shotLook(this, bl.fx ?? 0, bl.sk, bl.color ? `laser_${bl.color}` : 'plasma'); bl.look = L.sk;
        bl.spr = this.add.image(0, 0, L.tex).setScale(0.8).setRotation(Math.atan2(bl.vy, bl.vx)).setDepth(5).setBlendMode(Phaser.BlendModes.ADD); if (L.tint !== undefined) bl.spr.setTint(L.tint);
      }
      let bx = bl.x + bl.vx * age, by = bl.y + bl.vy * age, ba = Math.atan2(bl.vy, bl.vx);
      if (bl.w) { const w = bl.w, s = Math.sin(w * age), c = 1 - Math.cos(w * age); bx = bl.x + (bl.vx * s - bl.vy * c) / w; by = bl.y + (bl.vy * s + bl.vx * c) / w; ba += w * age; bl.spr.setRotation(ba); }   // 曲がる弾（サーバーと同じ式）
      else if (bl.ac) { const k = age + bl.ac * age * age / 2; bx = bl.x + bl.vx * k; by = bl.y + bl.vy * k; }   // 加速する弾
      if (S.layout.kind === 'space' && propHit(bx, by)) { bl.spr.destroy(); bullets.delete(id); continue; }
      bl.spr.setPosition(bx, by);
      if (bl.o && bl.fx && bl.fx < 20) this.wfx.trail(bl.fx, bx, by, bl.vx, bl.vy, wpnCol(bl.fx, bl.sk), dt);
      if (bl.fx) { const L = FX_LIFE[bl.fx]; if (L && age > L) { bl.spr.destroy(); bullets.delete(id); continue; } const [jx, jy] = styleShot(bl.spr, bl.fx, L ? age / L : 0.5, bl.seed ?? 0, ba, bl.look); bl.spr.setPosition(bx + jx, by + jy); }
    }
    this.muzzle.update(dt); this.rail.update(dt); this.wfx.update(dt);
    for (let n = localBullets.length - 1; n >= 0; n--) {
      const lb = localBullets[n];
      if (lb.ac) { const t0 = lb.age ?? 0, k = (1 + lb.ac * (t0 + dt)) / (1 + lb.ac * t0); lb.vx *= k; lb.vy *= k; lb.age = t0 + dt; }   // ガウス: 飛ぶほど速く（サーバーと同じ）
      lb.x += lb.vx * dt; lb.y += lb.vy * dt; lb.life -= dt;
      if (!lb.spr) { const L = shotLook(this, lb.fx ?? 0, S.prof.skin, `laser_${S.color}`); lb.look = L.sk; lb.spr = this.add.image(lb.x, lb.y, L.tex).setScale(lb.big ? 1.3 : 0.8).setDepth(5).setBlendMode(Phaser.BlendModes.ADD); if (L.tint !== undefined) lb.spr.setTint(L.tint); }
      lb.spr.setPosition(lb.x, lb.y).setRotation(Math.atan2(lb.vy, lb.vx));
      if (lb.fx) { const [jx, jy] = styleShot(lb.spr, lb.fx, 1 - lb.life / (lb.life0 || 1), lb.seed ?? 0, Math.atan2(lb.vy, lb.vx), lb.look); lb.spr.setPosition(lb.x + jx, lb.y + jy); }
      // 見た目の弾が相手に重なったら、その場で消す（当たりの判定はサーバー。消えずにすり抜けて見えるのを防ぐ）
      if (!lb.pierce && lb.life > 0) for (const v of this.views.values()) {
        if (!v.r || !v.spr.visible || (v.t === 1 && S.layout.kind === 'space' && safeAt(v.spr.x, v.spr.y))) continue;
        const dx = lb.x - v.spr.x, dy = lb.y - v.spr.y, R = v.r + 6; if (dx * dx + dy * dy < R * R) { lb.life = 0; lb.hit = true; break; }
      }
      if (lb.fx && lb.fx !== 3) this.wfx.trail(lb.fx, lb.x, lb.y, lb.vx, lb.vy, wpnCol(lb.fx, S.prof.skin), dt);
      const wall = lb.life > 0 && ((S.layout.kind === 'space' && !!propHit(lb.x, lb.y)) || (S.layout.walls.length > 0 && S.layout.walls.some(w => lb.x > w.x && lb.x < w.x + w.w && lb.y > w.y && lb.y < w.y + w.h)));
      if (lb.life <= 0 || wall) {
        if (lb.fx !== 3) this.wfx.impact(lb.fx ?? 0, lb.x, lb.y, Math.atan2(lb.vy, lb.vx), wpnCol(lb.fx ?? 0, S.prof.skin), !!lb.hit || wall, !!lb.big && !lb.fx);   // 着弾の演出
        lb.spr.destroy(); localBullets.splice(n, 1);
      }
    }
    for (const e of events.splice(0)) {
      const near = 'x' in e && Math.hypot(e.x - mx, e.y - my) < 900;
      if (e.k === 'boom' || e.k === 'kill') sfx(e.k === 'kill' || ('big' in e && e.big) ? 'boom_l' : 'boom_s', { x: e.x, y: e.y, rate: 0.9 + Math.random() * 0.2 });
      if (e.k === 'kill' && e.a === S.name) sfx('kill');
      if (e.k === 'hit') { if (Math.hypot(e.x - mx, e.y - my) < 45) { sfx('hit_me'); vibrate(40); } else sfx('hit', { x: e.x, y: e.y, vol: 0.7, rate: 0.9 + Math.random() * 0.25 }); }
      if (e.k === 'emp') sfx('emp', { x: e.x, y: e.y });
      if (e.k === 'guard') sfx('shield', { x: e.x, y: e.y });
      if (e.k === 'shbreak' || e.k === 'shup') {   // シールドが割れた・戻った: 青い輪が広がる
        const br = e.k === 'shbreak', g = this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
        const o = { r: br ? 30 : 60, a: 1 };
        this.tweens.add({ targets: o, r: br ? 90 : 34, a: 0, duration: br ? 500 : 420, onUpdate: () => { g.clear(); g.lineStyle(br ? 4 : 3, br ? 0x9fdcff : 0x5fd0ff, o.a).strokeCircle(e.x, e.y, o.r); }, onComplete: () => g.destroy() });
        sfx(br ? 'shield' : 'ui_ok', { x: e.x, y: e.y, rate: br ? 0.55 : 1.2, vol: br ? 1 : 0.6 });
        if (br && Math.hypot(e.x - mx, e.y - my) < 45) vibrate(120);
      }
      if (e.k === 'chat') sfx('chat');
      if (e.k === 'msg' && e.m.includes('発見')) sfx('discover');
      if (e.k === 'boom' || e.k === 'kill') { const sz = e.k === 'kill' || ('big' in e && e.big) ? 1.7 : 1; this.add.sprite(e.x, e.y, 'boom').setScale(sz).setDepth(8).setBlendMode(Phaser.BlendModes.ADD).play('boom'); this.fx.boom(e.x, e.y, sz, near); if ('sk' in e && e.sk !== undefined) killFx(this, e.x, e.y, e.sk); }
      else if (e.k === 'pemote') {   // ペットのエモート（自分もほかの人も）
        if (e.id === S.myId) { this.mePet?.emote(e.e); emoteLabel(this, me.x + corr.x, me.y + corr.y, e.e); }
        else { const v = this.views.get(e.id); v?.pet?.emote(e.e); if (v) emoteLabel(this, v.spr.x, v.spr.y, e.e); }
      }
      else if (e.k === 'rch') { if (e.id !== S.myId) { const id = e.id, sd = e.s; this.rail.charge('p' + id + ':' + sd, e.t, () => { const v = this.views.get(id); if (!v || !v.spr.visible) return null; const a = v.spr.rotation, c = Math.cos(a), sn = Math.sin(a);
        return { x: v.spr.x + c * (sd ? 22 : 34) - sn * sd * 22, y: v.spr.y + sn * (sd ? 22 : 34) + c * sd * 22, a }; }, railCol(pmeta.get(id)?.skin)); } }
      else if (e.k === 'wtg') { if (e.id !== S.myId) warpTarget(e.id, e.dx, e.dy); }
      else if (e.k === 'wch') { warpCharge(e.id, e.t, e.d); if (e.t > 0 && e.id === S.myId) sfx('shield', { rate: 0.5, vol: 0.5 }); }
      else if (e.k === 'tp') { warpDone(e.id); warpJump(this, e.x, e.y, e.x2, e.y2, e.id === S.myId); if (e.id === S.myId) { me.x = e.x2; me.y = e.y2; } }
      else if (e.k === 'warp') { warpFx(this, e.x, e.y, e.sk); sfx('discover', { x: e.x, y: e.y, rate: 1.4, vol: 0.6 }); }
      else if (e.k === 'hit') { this.fx.boom(e.x, e.y, 0.3, near); for (const lb of localBullets) if (Math.hypot(lb.x - e.x, lb.y - e.y) < 50) lb.life = 0; }
      else if (e.k === 'tele') {   // 敵の攻撃の予告線（狙撃・突進・なぎ払い）: だんだん濃く、時間が来たら消える
        const g = this.add.graphics().setDepth(6).setBlendMode(Phaser.BlendModes.ADD), t0 = performance.now(), dur = e.t * 1000;
        const draw = () => {
          const k = Math.min(1, (performance.now() - t0) / dur); g.clear();
          if (e.arc) { for (let i = 0; i <= 8; i++) { const a = e.a + e.arc * (i / 8) * Math.min(1, k * 1.6); g.lineStyle(2, 0xff3050, 0.15 + 0.35 * k).lineBetween(e.x, e.y, e.x + Math.cos(a) * e.len, e.y + Math.sin(a) * e.len); } return; }
          const ex = e.x + Math.cos(e.a) * e.len, ey = e.y + Math.sin(e.a) * e.len, wd = e.wd ?? 3;
          g.lineStyle(wd * (1 + k), 0xff2a40, 0.08 + 0.2 * k).lineBetween(e.x, e.y, ex, ey);
          g.lineStyle(Math.max(1.5, wd * 0.25), Math.floor(k * 10) % 2 ? 0xffffff : 0xff5d6a, 0.4 + 0.5 * k).lineBetween(e.x, e.y, ex, ey);
        };
        draw(); const ev = this.time.addEvent({ delay: 30, loop: true, callback: draw }); this.time.delayedCall(dur, () => { ev.remove(); g.destroy(); });
        if (Math.hypot(e.x - mx, e.y - my) < 1200) sfx('ui_error', { x: e.x, y: e.y, vol: 0.35, rate: 1.6 });
      }
      else if (e.k === 'rage') {   // ボスの本気モード: 赤い衝撃波と画面のゆれ
        for (const [d, w] of [[0, 8], [160, 5], [320, 3]] as const) this.time.delayedCall(d, () => { const c = this.add.circle(e.x, e.y, e.r).setStrokeStyle(w, 0xff3a3a, 0.9).setDepth(8); this.tweens.add({ targets: c, radius: e.r * 6, alpha: 0, duration: 700, onComplete: () => c.destroy() }); });
        if (settings.gfx.shake && Math.hypot(e.x - mx, e.y - my) < 1500) this.cameras.main.shake(400, 0.01);
        sfx('boom_l', { x: e.x, y: e.y, rate: 0.6 });
      }
      else if (e.k === 'emp') { const c = this.add.circle(e.x, e.y, 20).setStrokeStyle(6, 0x7fd4ff, 0.9).setDepth(8); this.tweens.add({ targets: c, radius: e.r, alpha: 0, duration: 500, onComplete: () => c.destroy() }); }
      else if (e.k === 'zap' && e.v === 1) this.wfx.intercept(e.x, e.y, e.x2, e.y2);   // 迎撃ドローン
      else if (e.k === 'zap' && e.v === 2) this.wfx.drain(e.x, e.y, e.x2, e.y2);       // ドレイン
      // ---- 2026-12-19 追加の装備の演出 ----
      else if (e.k === 'bm') { if (e.id !== S.myId) otherBeams.set('p' + e.id + ':' + e.s, { id: e.id, s: e.s, l: e.l, h: !!e.h, until: performance.now() + 150 }); }
      else if (e.k === 'zone') this.wfx.zone(e.x, e.y, e.r, e.t, e.z);
      else if (e.k === 'zend') this.wfx.zoneEnd(e.x, e.y, e.r, Math.hypot(e.x - mx, e.y - my) < 500);
      else if (e.k === 'nova') this.wfx.nova(e.x, e.y, e.r, e.id === S.myId);
      else if (e.k === 'dfl') this.wfx.deflect(e.x, e.y, e.a);
      else if (e.k === 'rct') this.wfx.react(e.x, e.y, e.r);
      else if (e.k === 'crit') this.wfx.crit(e.x, e.y);
      else if (e.k === 'ram') this.wfx.ram(e.x, e.y, e.a);
      else if (e.k === 'osh') this.gfx.shieldHit(e.id, e.x, e.y, !!e.b);
      else if (e.k === 'phs') { const v = e.id === S.myId ? null : this.views.get(e.id); this.gfx.phase(e.x, e.y, e.id === S.myId ? this.myTex() : v?.spr.texture.key, e.id === S.myId ? me.a : v?.spr.rotation ?? 0); }
      else if (e.k === 'dash') { if (e.id !== S.myId) { const v = this.views.get(e.id); this.gfx.dash(e.x, e.y, e.a, e.t, v?.spr.texture.key, false); } }
      else if (e.k === 'adr') { const v = e.id === S.myId ? null : this.views.get(e.id); this.gfx.adrenaline(v ? v.spr.x : mx, v ? v.spr.y : my); }
      else if (e.k === 'zap') {   // テスラコイルの連鎖・迎撃レーザー: ぎざぎざの電撃
        const g = this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD), o = { k: 0 };
        const pts: [number, number][] = []; const n = 6;
        for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 14 : 0; pts.push([e.x + (e.x2 - e.x) * t + (Math.random() - 0.5) * j, e.y + (e.y2 - e.y) * t + (Math.random() - 0.5) * j]); }
        this.tweens.add({ targets: o, k: 1, duration: 220, onUpdate: () => { g.clear(); for (const [w, c, al] of [[6, 0x4fb3ff, 0.35], [2, 0xffffff, 0.95]] as const) { g.lineStyle(w, c, al * (1 - o.k)); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.strokePath(); } }, onComplete: () => g.destroy() });
        sfx('emp', { x: e.x, y: e.y, rate: 2.2, vol: 0.35 });
      }
      else if (e.k === 'heal') {   // 修理キット: 緑の輪
        const c = this.add.circle(e.x, e.y, 24).setStrokeStyle(4, 0x5be37d, 0.9).setDepth(8); this.tweens.add({ targets: c, radius: 70, alpha: 0, duration: 600, onComplete: () => c.destroy() });
        sfx('ui_ok', { x: e.x, y: e.y });
      }
      else if (e.k === 'flare') { const id = e.id; flareBurst(this, e.x, e.y, e.a ?? 0, () => { if (id === S.myId) return S.you?.alive ? { x: me.x, y: me.y, a: me.a } : null; const v = id ? this.views.get(id) : undefined; return v?.spr.visible ? { x: v.spr.x, y: v.spr.y, a: v.spr.rotation } : null; }); }
      if (e.k === 'kf') killFeed(e);
      if (e.k === 'msg') feed(e.m);
      if (e.k === 'lvup') {   // レベルアップ: 金色の輪と大きな文字
        const g = this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD), o = { r: 20, a: 1 };
        this.tweens.add({ targets: o, r: 130, a: 0, duration: 900, ease: 'Cubic.easeOut', onUpdate: () => { g.clear(); g.lineStyle(5, 0xffd36a, o.a).strokeCircle(e.x, e.y, o.r); g.lineStyle(2, 0xffffff, o.a * 0.8).strokeCircle(e.x, e.y, o.r * 0.75); }, onComplete: () => g.destroy() });
        if (e.id === S.myId) { sfx('ui_ok', { rate: 0.8 }); banner(`LEVEL UP!`, `レベル ${e.lv}`); vibrate([40, 40, 80]); }
      }
      if (e.k === 'ach') { sfx('ui_ok', { rate: 1.3 }); banner('実績達成', `${e.name}（${e.desc}）`); }
      if (e.k === 'chat') { feed(`${e.d ? `[${e.d}] ` : ''}${e.lv ? `Lv${e.lv} ` : ''}${e.n}: ${e.m}`, 'chat'); addChatLine(e.at ?? Date.now(), e.n, e.lv ?? 1, e.m, e.d ?? '', e.a); }
    }
  }
}

function startGame() {
  if (game) { scene?.buildRoom(); return; }
  RES = renderRes();
  game = new Phaser.Game({ type: Phaser.AUTO, parent: 'game', transparent: true, scale: { mode: Phaser.Scale.NONE, width: Math.round(appSize()[0] * RES), height: Math.round(appSize()[1] * RES), zoom: 1 / RES },   // 細かく描いて、表示は画面の大きさに縮める   // 大きさは applyOrientation で合わせる（回していると親の大きさが逆に見えるため）
    fps: { target: 60, limit: settings.gfx.fps === 30 ? 30 : 0 }, render: { antialias: true, powerPreference: 'high-performance' }, scene: [Space], input: { keyboard: false, mouse: false, touch: false } });
}

/* ================= HUD ================= */
let lastKey = '', lastBag = '';
function renderOverlaysNow() { lastKey = ''; renderOverlaysThrottled(); }
function renderOverlaysThrottled() {           // 持ち物・倉庫は中身が変わったときだけ描き直す（スクロール位置を保つ）
  const y = S.you; if (!y || !(invOpen() || chestOpen())) return;
  const key = JSON.stringify([y.cargo, y.safeHold, y.ammo, Math.round(y.fuel), Math.ceil(y.hp), y.fac, y.safe]);
  if (key !== lastKey) { lastKey = key; renderInv(); renderChest(); }
}
/** 音の状態: BGMの場面と戦闘の激しさ、撃墜・復活・入港・拾った・HPが少ない */
const snd = { alive: true, docked: false, kg: 0, warnT: 0 };
function soundState(y: NonNullable<typeof S.you>, maxHp: number) {
  const L = S.layout.kind;
  setScene(L === 'arena' ? 'arena' : L === 'dungeon' ? 'dungeon' : y.safe ? 'safe' : 'hazard');
  let near = false;
  const last = snaps[snaps.length - 1];
  if (last) for (const e of last.ents.values()) if (e[1] === 3 && Math.hypot((e[2] as number) - me.x, (e[3] as number) - me.y) < 1100) { near = true; break; }
  setCombat(!y.alive ? 0 : y.cb > 0 ? 1 : near ? 0.75 : 0);
  if (snd.alive && !y.alive) { sfx('death'); vibrate([60, 40, 120]); }
  if (!snd.alive && y.alive) sfx('respawn');
  if (!snd.docked && y.docked) sfx('dock');
  const k = kg(y.cargo); if (y.alive && snd.alive && k > snd.kg + 0.01 && !y.docked) sfx('pickup');
  const now = performance.now();
  if (y.alive && y.hp / maxHp < 0.25 && now - snd.warnT > 1800) { snd.warnT = now; sfx('warn'); }
  Object.assign(snd, { alive: !!y.alive, docked: !!y.docked, kg: k });
}
const radar = $<HTMLCanvasElement>('#radar'), rc = radar.getContext('2d')!;
radar.onclick = () => openMap(mapMe, toApp);   // ミニマップをタップで星図
setInterval(() => {
  const y = S.you; if (!y) return;
  const st = moveEnv().st;
  soundState(y, st.hp);
  const z = $('#zone');
  if (S.layout.kind === 'space') { z.textContent = y.safe ? (y.ck === 0 ? (cloakVis(me.x, me.y) > 0 ? 'セーフティ・透明化中（中心付近は見える）' : 'セーフティ・透明化中') : y.ck != null && y.ck <= 50 ? `セーフティ・あと${y.ck}秒で透明化` : 'セーフティ') : 'ハザード'; z.className = 'zone ' + (y.safe ? 'safe' : 'haz'); }
  else { z.textContent = S.layout.kind === 'arena' ? 'コロシアム' : `${S.layout.title}（PvP可）`; z.className = 'zone haz'; }
  $('#ping').textContent = `${pingMs}ms`;
  $('#cr').textContent = `${S.prof.credits.toLocaleString()} cr`;
  $('#combat').textContent = y.stun > 0 ? `EMPで停止中 ${y.stun.toFixed(1)}秒` : y.cb > 0 ? `戦闘中 ${Math.ceil(y.cb)}秒（回復・燃料補給・施設は使えません）` : y.fac ? `${FAC_LABEL[y.fac as FacKind]}` : '';
  $('#hp').style.width = `${(100 * y.hp) / st.hp}%`;
  $('#lvNum').textContent = String(S.prof.lv ?? 1); $('#xpBar').style.width = `${(100 * (S.prof.xp ?? 0)) / Math.max(1, S.prof.next ?? 1)}%`;
  { // シールド（バリアを付けている時だけ）。割れたら回復までの秒数
    const sh = y.sh ?? [0, 0, 0, 0], row = $('#shRow');
    row.classList.toggle('hide', !sh[1]);
    if (sh[1]) {
      $('#sh').style.width = `${(100 * sh[0]) / sh[1]}%`;
      row.classList.toggle('broke', !!sh[2]);
      $('#shTxt').textContent = sh[2] ? `破損 あと${sh[3]}秒` : sh[0] < sh[1] && sh[3] ? `回復まで${sh[3]}秒` : '';
    }
  }
  { const eb = $('#en'); eb.style.width = `${me.en / SHIP.energy * 100}%`; eb.classList.toggle('lock', !!me.lk); } $('#fu').style.width = `${me.fuel}%`;
  $('#fu').style.background = me.fuel < 20 ? '#ff5d5d' : '#ffb547';
  $('#cw').textContent = `${kg(y.cargo).toFixed(1)}/${st.cargoCap}kg`;
  $('#spd').textContent = `速度 ${Math.round(st.speed)}${me.fuel <= 0 ? '（燃料切れ）' : ''}`;
  // 武器ボタン（武器の種類ごと）
  const groups = weaponGroups(S.prof.equip), FF = settings.ctl.fire, KN: Record<string, string> = { l: '左クリック', r: '右クリック', k2: keyName(settings.keys.weapon2), k3: keyName(settings.keys.weapon3), c1: keyName(settings.keys.combo1), c2: keyName(settings.keys.combo2) };
  const KEYS = [0, 1, 2].map(gi => (Object.keys(FF) as (keyof typeof FF)[]).filter(k => FF[k] & (1 << gi)).map(k => KN[k]).join('/') || '割り当てなし');
  const wl = $('#wpn'); wl.textContent = '';
  if (!groups.length) wl.textContent = '武器なし（「持ち物」で攻撃枠に付ける）';
  groups.forEach((g, gi) => {
    const st = item(g.def)!.stats!, cd = y.wcd?.[gi] ?? 0, ammo = st.ammo ? ` ${y.ammo[st.ammo] ?? 0}発` : '';
    wl.append(el('div', {}, el('kbd', {}, KEYS[gi]), ` ${itemName(g.def)}${g.slots.length > 1 ? `×${g.slots.length}` : ''}${ammo}${(st.cd ?? 0) >= 1 && cd > 0 ? ` ${cd.toFixed(1)}s` : ''}`));
  });
  if (TOUCH && !layoutEditing()) for (let gi = 0; gi < 3; gi++) {             // 攻撃ボタン: 武器の絵・名前・弾数・待ち時間の輪
    const g = groups[gi], btn = $(`#atk${gi}`); btn.classList.toggle('hide', (!g && gi > 0) || (!!g && settings.touch.hideMerged && [0, 1].some(ci => comboLive(ci, groups.length) && settings.touch.combos[ci] & (1 << gi)))); btn.classList.toggle('empty', !g);
    if (!g) { if (gi === 0) { (btn.querySelector('small') as HTMLElement).textContent = '武器なし'; (btn.querySelector('img') as HTMLImageElement).removeAttribute('src'); } continue; }
    const it = item(g.def)!, st2 = it.stats!, cdMax = (st2.cd ?? 0.2), cd = y.wcd?.[gi] ?? 0, img = btn.querySelector('img') as HTMLImageElement, src = icon(g.def, it.name);
    if (img.getAttribute('src') !== src) img.src = src;
    (btn.querySelector('small') as HTMLElement).textContent = `${it.name.replace('追跡', '')}${g.slots.length > 1 ? '×' + g.slots.length : ''}${st2.ammo ? ` ${y.ammo[st2.ammo] ?? 0}` : ''}`;
    (btn.querySelector('.cd') as HTMLElement).style.setProperty('--cd', cdMax >= 1 && cd > 0 ? `${Math.round((cd / cdMax) * 100)}%` : '0%');
  }
  if (TOUCH && !layoutEditing()) for (let ci = 0; ci < 2; ci++) {           // 統合ボタン: まとめた武器の絵を並べる
    const m = settings.touch.combos[ci], btn = $(`#cmb${ci}`), gs = groups.map((g, gi) => (m & (1 << gi) ? g : null)).filter(Boolean) as typeof groups;
    btn.classList.toggle('hide', !comboLive(ci, groups.length));
    if (!comboLive(ci, groups.length)) continue;
    const key = gs.map(g => g.def).join(','), box = btn.querySelector('.cmbi') as HTMLElement;
    if (box.dataset.k !== key) { box.dataset.k = key; box.textContent = ''; for (const g of gs) box.append(el('img', { src: icon(g.def, itemName(g.def)), alt: '' })); }
    const lb = [0, 1, 2].filter(i => m & (1 << i)).map(i => i + 1).join('+'), sm = btn.querySelector('small') as HTMLElement; if (sm.textContent !== `武器${lb}`) sm.textContent = `武器${lb}`;
  }
  $('#afkBadge').classList.toggle('hide', !y.afk || !y.alive);
  if (!(menuOpen() || mapOpen() || invOpen() || chestOpen() || settingsOpen() || document.querySelector('.ovl:not(.hide)'))) $('#hitWarn').classList.add('hide');   // 画面を閉じたら警告も消す   // 1分動いていないと放置中（無敵）
  renderUseBar();
  if (S.layout.kind === 'space' && y.alive) for (const i of reachPins(me.x, me.y)) feed(`${pinName(i)}に到着`, 'ok');   // ゼルダと同じく、着いたピンは消える
  // ロストボックス（撃墜されて落とした戦利品）の残り時間。押すと地図でその場所を見る
  { const li = $('#lostInfo'), L = y.lost, left = lostLeft();
    li.classList.toggle('hide', !L || !y.alive);
    // 復活してから数秒だけ大きく出し、あとは小さな表示にする（邪魔にならないように）
    const lk = L ? `${L[0]},${L[1]},${y.alive}` : ''; if (lk !== lostKey) { lostKey = lk; lostAt = performance.now(); }
    const mini = performance.now() - lostAt > 8000; li.classList.toggle('mini', mini);
    if (L && left !== null) {
      const dist = Math.round(Math.hypot(L[0] - me.x, L[1] - me.y) / 100), tx = mini ? `📦 ${left < 0 ? 'ダンジョン内' : minSec(left)}` : `ロストボックス　${left < 0 ? 'ダンジョンのリセットまで残る' : `あと ${minSec(left)} で消える`}${L[3] ? '（ダンジョンの中）' : `　距離 ${dist}`}`;
      if (li.textContent !== tx) li.textContent = tx;
      li.classList.toggle('urgent', left >= 0 && left < 60);
    } }
  // 近くの「調べる」
  const n = y.near, ab = $('#actBtn');
  if (!layoutEditing()) ab.classList.toggle('hide', !n);
  const lb = $('#lootBtn'), canLoot = !!y.lt || n.startsWith('drop:') || n.startsWith('open:');
  if (!layoutEditing()) lb.classList.toggle('hide', !canLoot);
  if (canLoot) { const tx = `まとめて回収${TOUCH ? '' : `（${keyName(settings.keys.lootAll)}）`}`; if (lb.textContent !== tx) lb.textContent = tx; }
  if (n.startsWith('enter:')) { const d = DUNGEONS.find(x => x.id === Number(n.slice(6))), ct = d ? clearedText(d.id) : ''; ab.textContent = `${d ? DUNGEON_LABEL[d.kind] : ''}に入る${ct ? `（${ct}）` : ''}${TOUCH ? '' : `（${keyName(settings.keys.interact)}）`}`; }
  else if (n === 'exit') ab.textContent = `宇宙へ出る${TOUCH ? '' : `（${keyName(settings.keys.interact)}）`}`;
  else if (n.startsWith('open:')) ab.textContent = `宝箱を開ける${TOUCH ? '' : `（${keyName(settings.keys.interact)}）`}`;
  else if (n.startsWith('drop:')) ab.textContent = `ドロップ品を開ける${TOUCH ? '' : `（${keyName(settings.keys.interact)}）`}`;
  else if (n.startsWith('box:')) ab.textContent = `チェストを開ける${TOUCH ? '' : `（${keyName(settings.keys.interact)}）`}`;
  const fb = $('#facBtn'), fk = y.fac as FacKind | '';
  fb.classList.toggle('hide', !fk || fk === 'dock');
  if (fk && fk !== 'dock') fb.textContent = `${FAC_LABEL[fk]}${TOUCH ? '' : `（${keyName(settings.keys.facility)}）`}`;
  renderOverlaysThrottled();
  // コロシアム
  const ar = $('#arena');
  ar.classList.toggle('hide', !y.ar);
  if (y.ar) { const mine = S.team === 1 ? y.ar.s0 : y.ar.s1, other = S.team === 1 ? y.ar.s1 : y.ar.s0; ar.textContent = `味方 ${mine} － ${other} 敵　（${y.ar.goal}点先取・残り${y.ar.left}秒）`; }
  const c = $('#center');
  c.classList.toggle('hide', !!y.alive);
  if (!y.alive) { $('#cBig').textContent = '撃墜されました'; $('#cSm').textContent = S.layout.kind === 'arena' ? `${Math.ceil(y.rs)}秒後に復活` : `戦利品はその場に残りました（メモリーバンクは無事）。${Math.ceil(y.rs)}秒後に拠点で復活します`; }
  // 座標と目的地の矢印
  const inSpace = S.layout.kind === 'space';
  $('#pos').textContent = inSpace ? `座標 ${coord(me.x, me.y)}${S.waypoint ? `　目的地 ${S.waypoint.label}` : ''}` : '';
  const wp = $('#wp');
  if (inSpace && S.waypoint && y.alive) {
    const dx = S.waypoint.x - me.x, dy = S.waypoint.y - me.y, dist = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    wp.classList.toggle('hide', dist < 300);
    const r = Math.min(...viewSize()) * 0.22;
    ($('#wp i') as HTMLElement).style.transform = `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${a}rad)`;
    const t = $('#wpTxt'); t.textContent = `${Math.round(dist / 100)}`; t.style.left = `${Math.cos(a) * (r + 24)}px`; t.style.top = `${Math.sin(a) * (r + 24)}px`;
  } else wp.classList.add('hide');
  // レーダー
  const W = radar.width, R = W / 2, range = S.layout.kind === 'space' ? st.radar : Math.max(S.layout.w, S.layout.h) * 0.6, Sc = R / range;
  rc.clearRect(0, 0, W, W); rc.save(); rc.beginPath(); rc.arc(R, R, R - 2, 0, 7); rc.clip();
  rc.strokeStyle = 'rgba(79,214,255,.22)'; rc.lineWidth = 1.5; for (const r of [R / 3, (R * 2) / 3, R - 2]) { rc.beginPath(); rc.arc(R, R, r, 0, 7); rc.stroke(); }
  rc.beginPath(); rc.moveTo(R, 0); rc.lineTo(R, W); rc.moveTo(0, R); rc.lineTo(W, R); rc.strokeStyle = 'rgba(79,214,255,.12)'; rc.stroke();
  const pt = (x: number, yy: number) => [R + (x - me.x) * Sc, R + (yy - me.y) * Sc];
  /** 範囲内なら draw で描き、範囲外ならミニマップの端にその色の矢印を出す */
  const edgeMark = (wx: number, wy: number, col: string, draw: (x: number, y: number) => void) => {
    const [x, yy] = pt(wx, wy);
    if (Math.hypot(x - R, yy - R) < R - 6) { draw(x, yy); return; }
    const ang = Math.atan2(yy - R, x - R); rc.save(); rc.translate(R + Math.cos(ang) * (R - 12), R + Math.sin(ang) * (R - 12)); rc.rotate(ang);
    rc.fillStyle = col; rc.beginPath(); rc.moveTo(8, 0); rc.lineTo(-5, -6); rc.lineTo(-2, 0); rc.lineTo(-5, 6); rc.closePath(); rc.fill(); rc.strokeStyle = '#000'; rc.lineWidth = 1; rc.stroke(); rc.restore();
  };
  if (S.layout.kind === 'space') {
    for (const s of STATIONS) { const [px, py] = pt(s.x, s.y); rc.fillStyle = 'rgba(91,227,125,.3)'; rc.beginPath(); rc.arc(px, py, Math.max(4, s.safeR * Sc), 0, 7); rc.fill(); rc.strokeStyle = 'rgba(91,227,125,.6)'; rc.lineWidth = 1.5; rc.stroke(); rc.fillStyle = '#5be37d'; rc.beginPath(); rc.arc(px, py, 4, 0, 7); rc.fill(); }
    // 施設（星図と同じ色の丸。ファブリケーターなどの場所）
    for (const f of FACILITIES) { const [px, py] = pt(f.x, f.y); if (px < -10 || py < -10 || px > W + 10 || py > W + 10) continue; const col = '#' + FAC_COLOR[f.kind].toString(16).padStart(6, '0'), rr = Math.max(3.5, f.r * Sc); rc.fillStyle = col + '44'; rc.strokeStyle = col; rc.lineWidth = 1.5; rc.beginPath(); rc.arc(px, py, rr, 0, 7); rc.fill(); rc.stroke(); }
    // 発見したダンジョンは種類の色、まだのものは近く（8000以内）だけ「?」で出す
    rc.font = 'bold 14px sans-serif'; rc.textAlign = 'center';
    for (const d of DUNGEONS) {
      const [px, py] = pt(d.x, d.y); if (px < 0 || py < 0 || px > W || py > W) continue;
      const fd = S.found.get(d.id);
      if (fd) { dgShape(rc, d.kind, px, py, 5); rc.fillStyle = KIND_COLOR[d.kind]; rc.fill(); rc.strokeStyle = 'rgba(0,0,0,.6)'; rc.lineWidth = 1.2; rc.stroke(); if (fd.e) { rc.strokeStyle = 'rgba(255,255,255,.8)'; rc.lineWidth = 1.2; rc.beginPath(); rc.arc(px, py, 8, 0, 7); rc.stroke(); } if (fd.c || clearedLeftMin(d.id)) { rc.fillStyle = '#ffd36a'; rc.font = 'bold 11px sans-serif'; rc.fillText('✓', px + 8, py + 4); rc.font = 'bold 14px sans-serif'; } }
      else if (Math.hypot(d.x - me.x, d.y - me.y) < 8000) { rc.fillStyle = 'rgba(200,210,230,.55)'; rc.fillText('?', px, py + 5); }
    }
    // 自分の保管箱（範囲外なら端に矢印）
    for (const [, bx2, by2, , left] of S.prof.boxes ?? []) edgeMark(bx2, by2, left >= 0 ? '#ff5d5d' : '#ffb547', (x, yy) => { rc.fillStyle = left >= 0 ? '#ff5d5d' : '#ffb547'; rc.fillRect(x - 5, yy - 5, 10, 10); rc.strokeStyle = '#1a1206'; rc.lineWidth = 1.5; rc.strokeRect(x - 5, yy - 5, 10, 10); rc.fillStyle = '#1a1206'; rc.fillRect(x - 5, yy - 1, 10, 2); });
    // 目的地: 自分からの点線と旗（範囲外なら端に矢印）
    if (S.waypoint) {
      const [px, py] = pt(S.waypoint.x, S.waypoint.y);
      rc.strokeStyle = 'rgba(255,181,71,.75)'; rc.lineWidth = 1.5; rc.setLineDash([5, 5]); rc.lineDashOffset = -performance.now() / 60; rc.beginPath(); rc.moveTo(R, R); rc.lineTo(px, py); rc.stroke(); rc.setLineDash([]);
      edgeMark(S.waypoint.x, S.waypoint.y, '#ffb547', (x, yy) => { rc.fillStyle = '#ffb547'; rc.beginPath(); rc.moveTo(x, yy); rc.arc(x, yy - 11, 6, Math.PI * 0.75, Math.PI * 2.25); rc.closePath(); rc.fill(); rc.fillStyle = '#201300'; rc.beginPath(); rc.arc(x, yy - 11, 2.2, 0, 7); rc.fill(); });
    }
  } else {
    rc.fillStyle = 'rgba(150,170,190,.45)'; for (const w of S.layout.walls) { const [px, py] = pt(w.x, w.y); rc.fillRect(px, py, Math.max(1, w.w * Sc), Math.max(1, w.h * Sc)); }
    if (S.layout.exit) { const [px, py] = pt(S.layout.exit.x, S.layout.exit.y); rc.fillStyle = '#5be37d'; rc.beginPath(); rc.arc(px, py, 5, 0, 7); rc.fill(); }
  }
  const last = snaps[snaps.length - 1];
  if (last) for (const e of last.ents.values()) {
    if (e[1] !== 1 && e[1] !== 3 && e[1] !== 7) continue; if (e[1] === 7 && e[4]) continue;
    const [px, py] = pt(e[2] as number, e[3] as number);
    rc.fillStyle = e[1] === 1 ? (e[8] && e[8] === S.team ? '#7fd4ff' : '#ffcf3f') : e[1] === 7 ? '#ffd36a' : '#ff5d5d';
    rc.beginPath(); rc.arc(px, py, e[1] === 3 && e[6] === 3 ? 7 : 4, 0, 7); rc.fill();
  }
  // ほかのプレイヤーの1分ごとの位置（ミニマップの範囲内だけ。星図と同じく2つ前まで線でたどる）
  if (S.layout.kind === 'space') {
    const inR = (px: number, py: number) => Math.hypot(px - R, py - R) < R - 4;
    for (const [acc, , color, hist] of S.pings) {
      if (acc === S.myAcc || acc === S.top?.acc || !hist.length) continue;
      const col = COLOR_HEX[color] ?? '#7fd4ff';
      rc.strokeStyle = col; rc.lineWidth = 1.2;
      for (let i = hist.length - 1; i > 0; i--) {
        if (hist[i][2] === 'dungeon' || hist[i - 1][2] === 'dungeon') continue;
        const [ax, ay] = pt(hist[i][0], hist[i][1]), [bx, by] = pt(hist[i - 1][0], hist[i - 1][1]);
        if (!inR(ax, ay) && !inR(bx, by)) continue;
        rc.globalAlpha = 0.5; rc.beginPath(); rc.moveTo(ax, ay); rc.lineTo(bx, by); rc.stroke();
      }
      rc.globalAlpha = 1;
      if (hist[0][2] === 'dungeon') continue;
      const [x, yy] = pt(hist[0][0], hist[0][1]); if (!inR(x, yy)) continue;
      rc.fillStyle = col; rc.beginPath(); rc.moveTo(x, yy - 5); rc.lineTo(x + 4.5, yy); rc.lineTo(x, yy + 5); rc.lineTo(x - 4.5, yy); rc.closePath(); rc.fill();
      rc.strokeStyle = '#000'; rc.lineWidth = 1; rc.stroke();
    }
    // 自分のマーク: スタンプは範囲内だけ、ピンは範囲外なら端に色の矢印
    rc.font = 'bold 10px sans-serif'; rc.textAlign = 'center'; rc.textBaseline = 'middle';
    for (const [k, sx, sy] of marks.s) { const [x, yy] = pt(sx, sy); if (!inR(x, yy)) continue; rc.fillStyle = 'rgba(10,18,36,.85)'; rc.beginPath(); rc.arc(x, yy, 6, 0, 7); rc.fill(); rc.fillStyle = '#ffe7a8'; rc.fillText(STAMPS[k][0], x, yy + 0.5); }
    rc.textBaseline = 'alphabetic';
    marks.p.forEach((pp, i) => {
      if (!pp) return;
      let [x, yy] = pt(pp[0], pp[1]); const out = !inR(x, yy), ang = Math.atan2(yy - R, x - R);
      if (out) { x = R + Math.cos(ang) * (R - 12); yy = R + Math.sin(ang) * (R - 12); rc.save(); rc.translate(x, yy); rc.rotate(ang); rc.fillStyle = PIN_COLORS[i]; rc.beginPath(); rc.moveTo(8, 0); rc.lineTo(-5, -6); rc.lineTo(-5, 6); rc.closePath(); rc.fill(); rc.strokeStyle = '#000'; rc.lineWidth = 1; rc.stroke(); rc.restore(); }
      else _dp(rc, x, yy, PIN_COLORS[i], 0.55);
    });
    // ロストボックス: 範囲内なら赤い箱、範囲外なら端に赤い矢印
    const L = S.you?.lost;
    if (L) {
      let [x, yy] = pt(L[0], L[1]); const out = !inR(x, yy), ang = Math.atan2(yy - R, x - R), blink = 0.55 + 0.45 * Math.sin(performance.now() / 180);
      if (out) { x = R + Math.cos(ang) * (R - 12); yy = R + Math.sin(ang) * (R - 12); }
      rc.save(); rc.translate(x, yy); rc.globalAlpha = blink;
      if (out) { rc.rotate(ang); rc.fillStyle = '#ff5d5d'; rc.beginPath(); rc.moveTo(9, 0); rc.lineTo(-5, -7); rc.lineTo(-2, 0); rc.lineTo(-5, 7); rc.closePath(); rc.fill(); }
      else { rc.fillStyle = '#ff5d5d'; rc.fillRect(-5, -5, 10, 10); rc.strokeStyle = '#2a0808'; rc.lineWidth = 1.5; rc.strokeRect(-5, -5, 10, 10); rc.beginPath(); rc.moveTo(-5, -5); rc.lineTo(5, 5); rc.moveTo(5, -5); rc.lineTo(-5, 5); rc.stroke(); }
      rc.restore();
    }
    // 協力者: 範囲内なら緑のひし形、範囲外なら端に緑の矢印（0.5秒ごとの位置。同じ場所にいれば画面の機体の位置）
    for (const cm of coopMates()) if (cm.place !== 'arena' && (cm.x || cm.y)) {
      const live = cm.id ? snaps[snaps.length - 1]?.ents.get(cm.id) : undefined;
      const wx = live ? live[2] as number : cm.x, wy = live ? live[3] as number : cm.y;
      let [x, yy] = pt(wx, wy); const out = !inR(x, yy), ang = Math.atan2(yy - R, x - R);
      if (out) { x = R + Math.cos(ang) * (R - 12); yy = R + Math.sin(ang) * (R - 12); }
      rc.save(); rc.translate(x, yy); rc.globalAlpha = cm.on ? 1 : 0.55; rc.fillStyle = '#7dffb0'; rc.strokeStyle = '#06210f'; rc.lineWidth = 1.2;
      if (out) { rc.rotate(ang); rc.beginPath(); rc.moveTo(10, 0); rc.lineTo(-5, -7); rc.lineTo(-2, 0); rc.lineTo(-5, 7); rc.closePath(); rc.fill(); rc.stroke(); }
      else { rc.beginPath(); rc.moveTo(0, -6); rc.lineTo(5.5, 0); rc.lineTo(0, 6); rc.lineTo(-5.5, 0); rc.closePath(); rc.fill(); rc.stroke(); rc.strokeStyle = 'rgba(125,255,176,.6)'; rc.beginPath(); rc.arc(0, 0, 9 + 2 * Math.sin(performance.now() / 250), 0, 7); rc.stroke(); }
      rc.restore();
    }
    // ランキング1位: 範囲内なら王冠、範囲外ならミニマップの端に方向を出す（1秒ごとに最新の位置）
    if (S.top && S.top.acc !== S.myAcc && S.top.place !== 'dungeon') {
      let [x, yy] = pt(S.top.x, S.top.y); const out = !inR(x, yy), t = performance.now() / 300;
      const ang = Math.atan2(yy - R, x - R);
      if (out) { x = R + Math.cos(ang) * (R - 12); yy = R + Math.sin(ang) * (R - 12); }
      rc.save(); rc.translate(x, yy);
      if (out) {   // 端の矢印
        rc.rotate(ang); rc.fillStyle = '#ffd36a'; rc.beginPath(); rc.moveTo(9, 0); rc.lineTo(-5, -7); rc.lineTo(-2, 0); rc.lineTo(-5, 7); rc.closePath(); rc.fill();
        rc.strokeStyle = '#3a2600'; rc.lineWidth = 1.2; rc.stroke(); rc.rotate(-ang);
        rc.font = 'bold 10px sans-serif'; rc.textAlign = 'center'; rc.fillStyle = '#ffd36a'; rc.fillText('👑', -Math.cos(ang) * 14, -Math.sin(ang) * 14 + 4);
      } else {
        rc.strokeStyle = `rgba(255,211,106,${0.5 + 0.4 * Math.sin(t)})`; rc.lineWidth = 1.5; rc.beginPath(); rc.arc(0, 0, 9 + 2 * Math.sin(t), 0, 7); rc.stroke();
        rc.fillStyle = '#ffd36a'; rc.beginPath(); rc.moveTo(-6, 3); rc.lineTo(-6, -4); rc.lineTo(-3, -1); rc.lineTo(0, -6); rc.lineTo(3, -1); rc.lineTo(6, -4); rc.lineTo(6, 3); rc.closePath(); rc.fill();
      }
      rc.restore();
    }
  }
  // 自分（向きの分かる矢印。星図と同じ）
  rc.save(); rc.translate(R, R); rc.rotate(me.a); rc.fillStyle = 'rgba(79,179,255,.25)'; rc.beginPath(); rc.arc(0, 0, 11, 0, 7); rc.fill();
  rc.fillStyle = '#fff'; rc.strokeStyle = '#4fb3ff'; rc.lineWidth = 2; rc.beginPath(); rc.moveTo(9, 0); rc.lineTo(-6, -6); rc.lineTo(-2.5, 0); rc.lineTo(-6, 6); rc.closePath(); rc.fill(); rc.stroke(); rc.restore();
  rc.restore();
}, 200);
