// ゲームルールの自動テスト: npm test
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { Store } from '../server/db';
import { World, type Player } from '../server/game';
import { STATIONS, DUNGEONS } from '../shared/world';
import { COMBAT_FLAG_SEC, DOCK_RADIUS } from '../shared/constants';
import { ITEMS } from '../shared/defs';

const file = '/tmp/sf-test.db'; for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true });
const store = new Store(file), w = new World(store);
const inbox: Record<string, any[]> = {};
const conn = (k: string) => { inbox[k] = inbox[k] ?? []; return { send: (m: any) => inbox[k].push(m), close() {} }; };
const last = (k: string, t: string) => [...inbox[k]].reverse().find(m => m.t === t);
const A = w.join(conn('a'), undefined, undefined, 'アタッカー', 'red', 'arrow');
const B = w.join(conn('b'), undefined, undefined, 'キャリアー', 'blue', 'heavy');
const run = (sec: number) => { for (let i = 0; i < sec * 30; i++) w.step(); };
let seq = 1;
const hold = (p: Player, inp: object = {}) => { for (let i = 0; i < 8; i++) w.input(p, { s: seq++, mx: 0, my: 0, a: p.a, f: 0, f2: 0, u: 0, b: 0, ...inp }); };
const st = STATIONS[0];
const place = (p: Player, x: number, y: number) => Object.assign(p, { x, y, vx: 0, vy: 0, inv: 0 });
const dock = (p: Player) => { place(p, st.x + 50, st.y); hold(p); w.step(); assert.ok(p.docked, `${p.name}が入庫できる場所にいない`); };
const ok = (m: string) => console.log('✓ ' + m);

// --- セーフティとPvP ---
place(A, st.x + 1000, st.y); place(B, st.x + 1200, st.y); A.a = 0;
for (let i = 0; i < 60; i++) { hold(A, { a: 0, f: 1 }); w.step(); }
assert.equal(B.hp, B.st.hp); ok('セーフティ内では撃てない・当たらない');

place(A, st.x + 6000, st.y); place(B, st.x + 6200, st.y); A.a = 0;
B.cargo = { ore_iron: 7, core_chip: 1 }; B.safe = { circuit: 2 }; B.ammo = { ammo_missile: 10 };
for (let i = 0; i < 400 && B.alive; i++) { hold(A, { a: 0, f: 1 }); hold(B); w.step(); }
assert.equal(B.alive, false, '撃墜できなかった');
const wreck = [...w.space.wrecks.values()].find(x => x.cargo.ore_iron === 7)!;
assert.deepEqual(wreck.cargo, { ore_iron: 7, core_chip: 1, ammo_missile: 5 }); ok('撃墜 → 積荷すべてと弾薬の半分が残骸に落ちた');
assert.deepEqual(B.safe, { circuit: 2 }); ok('安全保持欄の中身は失わない');
assert.ok(A.combat > COMBAT_FLAG_SEC - 1); ok('攻撃側は「戦闘中」になった');

place(A, wreck.x, wreck.y); hold(A); w.step();
assert.equal(A.cargo.ore_iron, 7); assert.equal(store.get(A.acc, 'cargo').ore_iron, 7); ok('残骸から回収し、その場でDBに保存');

// --- メモリーバンク（安全保持欄、kgで上限） ---
w.act(A, { t: 'act', k: 'protect', def: 'core_chip' });
assert.deepEqual(A.safe, { core_chip: 1 }); assert.equal(A.cargo.core_chip, undefined);
A.cargo.boss_core = 10;                                  // 1.2kg × 10 = 12kg（メモリーバンクは5kg）
w.act(A, { t: 'act', k: 'protect', def: 'boss_core' });
assert.equal(A.safe.boss_core, 4, 'メモリーバンクの上限(5kg)を超えて入った'); delete A.cargo.boss_core; delete A.safe.boss_core;
ok('メモリーバンクには5kgまで入る（超える分は残る）');

// --- 入庫 ---
place(A, st.x + 100, st.y); hold(A); run(1);
assert.equal(A.docked, false); ok('戦闘中は入庫できない');
run(COMBAT_FLAG_SEC);
assert.ok(A.docked); assert.equal(A.cargo.ore_iron, 7); ok('拠点に戻っても戦利品は自動では倉庫に入らない（チェストと同じく自分で移す）');
w.station(A, { t: 'st', k: 'depositAll' });
w.act(A, { t: 'act', k: 'move', def: 'core_chip', from: 'safe', to: 'storage', n: 1 });
assert.deepEqual(A.cargo, {}); assert.deepEqual(A.safe, {});
const stor = store.get(A.acc, 'storage');
assert.equal(stor.ore_iron, 7); assert.equal(stor.core_chip, 1); ok('「全部入れる」とメモリーバンクからの移動で倉庫へ（DB）');
// --- 格納庫: 貯蔵タンク（弾薬＋燃料）の積み込み ---
w.station(A, { t: 'st', k: 'fuel', n: 100 });          // 燃料満タン = 2.0kg
const ammo0 = A.ammo.ammo_missile ?? 0;
w.station(A, { t: 'st', k: 'move', def: 'ammo_missile', from: 'storage', to: 'ammo', n: 99 });
assert.ok(A.st.tankCap - 2.0 - 0.25 * (A.ammo.ammo_missile ?? 0) < 0.25 + 1e-9, '貯蔵タンクの空きが残っている');
const fullAmmo = A.ammo.ammo_missile;
w.station(A, { t: 'st', k: 'fuel', n: 100 }); w.station(A, { t: 'st', k: 'move', def: 'ammo_missile', from: 'ammo', to: 'storage', n: fullAmmo - ammo0 });
w.station(A, { t: 'st', k: 'fuel', n: 50 }); assert.equal(A.fuelLoad, 50);
ok(`貯蔵タンクは弾薬と燃料で${A.st.tankCap}kgを分け合う（燃料を減らすと弾薬を多く積める）`);
w.station(A, { t: 'st', k: 'fuel', n: 100 });

// --- 製作・売買・装備と重量 ---
w.station(A, { t: 'st', k: 'craft', def: 'alloy', n: 2 });
assert.equal(store.get(A.acc, 'storage').alloy, 2); assert.equal(store.get(A.acc, 'storage').ore_iron, 1); ok('製作: 鉄鉱石3 → 合金板1');
const c0 = store.account(A.acc).credits;
w.station(A, { t: 'st', k: 'sell', def: 'alloy', n: 1 });
assert.equal(store.account(A.acc).credits, c0 + ITEMS.alloy.price); ok('売却でクレジットが増える');
const speed0 = A.st.speed;
w.station(A, { t: 'st', k: 'buy', def: 'minigun', n: 1 });
w.act(A, { t: 'act', k: 'move', def: 'minigun', from: 'storage', to: 'cargo', n: 1 });
w.act(A, { t: 'act', k: 'equip', def: 'minigun' });
assert.equal(A.equip.primary, 'minigun'); assert.equal(A.cargo.laser_mk1, 1); assert.equal(store.equip(A.acc).primary, 'minigun');
w.act(A, { t: 'act', k: 'move', def: 'laser_mk1', from: 'cargo', to: 'storage', n: 1 });
assert.ok(A.st.speed < speed0, '重い武器で遅くならない'); ok('購入して装備 → 外した装備は倉庫へ、重くなって遅くなる');
w.station(A, { t: 'st', k: 'buy', def: 'minigun', n: 50 });
assert.equal(last('a', 'toast').ok, false); ok('お金が足りないと買えない');

// --- 拡張チップ2枠 ---
(store as any).tx(() => (store as any).add(A.acc, 'chip_cargo', 'storage', 2, 'test'));
const cap0 = A.st.cargoCap, slots0 = A.st.cargoSlots;
w.act(A, { t: 'act', k: 'move', def: 'chip_cargo', from: 'storage', to: 'cargo', n: 2 });
w.act(A, { t: 'act', k: 'equip', def: 'chip_cargo' }); w.act(A, { t: 'act', k: 'equip', def: 'chip_cargo' });
assert.equal(A.equip.chip, 'chip_cargo'); assert.equal(A.equip.chip2, 'chip_cargo'); assert.equal(A.st.cargoCap, cap0 + 16); assert.equal(A.st.cargoSlots, slots0 + 12);
ok('拡張チップは2枠。積載拡張チップ2枚で保管庫 +12マス・+16kg');
w.act(A, { t: 'act', k: 'unequip', slot: 'chip2' }); w.act(A, { t: 'act', k: 'unequip', slot: 'chip' });
assert.equal(A.cargo.chip_cargo, 2); w.station(A, { t: 'st', k: 'depositAll' });

// --- マス目の上限と、宇宙での装備・捨てる ---
{ const slots = A.st.cargoSlots;
  (store as any).tx(() => (store as any).add(A.acc, 'flare', 'storage', slots + 3, 'test'));
  w.act(A, { t: 'act', k: 'move', def: 'flare', from: 'storage', to: 'cargo', n: slots + 3 });
  assert.equal(A.cargo.flare, slots, 'マスの数より多く入った'); ok(`部品は1マスに1個。保管庫は${slots}マスまで`);
  w.station(A, { t: 'st', k: 'depositAll' }); }
(store as any).tx(() => (store as any).add(A.acc, 'ore_iron', 'storage', 45, 'test'));
w.act(A, { t: 'act', k: 'move', def: 'ore_iron', from: 'storage', to: 'cargo', n: 45 });
assert.equal(A.cargo.ore_iron, 36, '18kgの上限を超えた'); ok('素材は1マスに20個まで重なるが、kgの上限（鉄鉱石なら18kgで36個）でも止まる');
w.station(A, { t: 'st', k: 'depositAll' });

{ place(A, st.x + 7000, st.y); A.docked = false; (store as any).tx(() => (store as any).add(A.acc, 'emp', 'cargo', 1, 'test')); A.cargo = store.get(A.acc, 'cargo');
  w.act(A, { t: 'act', k: 'equip', def: 'emp' }); assert.equal(A.equip.utility, 'emp'); ok('持ち物欄からなら宇宙でも装備を付け替えられる');
  assert.throws(() => (w as any).shipMove(A, 'ore_iron', 'storage', 'cargo', 1)); ok('拠点の外では倉庫は使えない');
  w.act(A, { t: 'act', k: 'unequip', slot: 'utility' }); w.act(A, { t: 'act', k: 'drop', def: 'emp', n: 1 });
  const dropped = [...w.space.wrecks.values()].find(x => x.cargo.emp === 1); assert.ok(dropped && !A.cargo.emp); ok('いらない物は宇宙に捨てられる（残骸になり誰でも拾える）');
  w.space.wrecks.delete(dropped!.id); dock(A); }

// --- 取引所 ---
w.station(A, { t: 'st', k: 'list', def: 'laser_mk1', n: 1, price: 70 });
const listing = store.market()[0];
if (!B.alive) run(31); B.combat = 0; dock(B); const cb = store.account(B.acc).credits, ca = store.account(A.acc).credits;
w.station(B, { t: 'st', k: 'buyl', id: listing.id });
assert.equal(store.get(B.acc, 'storage').laser_mk1, 1); assert.equal(store.account(B.acc).credits, cb - 70); assert.equal(store.account(A.acc).credits, ca + 70);
assert.equal(store.market().length, 0); ok('取引所: 代金と品物が1回で入れ替わる');

// --- 引き継ぎコード ---
w.station(A, { t: 'st', k: 'code' });
const code = last('a', 'code').code, oldToken = last('a', 'welcome').token;
const again = store.login(undefined, code, 'x', 'red', 'arrow');
assert.equal(again.id, A.acc); assert.notEqual(again.token, oldToken);
assert.throws(() => store.login(undefined, code, 'x', 'red', 'arrow')); ok('引き継ぎコードで別の端末から同じ口座に入れる（1回限り）');

// --- 発見の記録（マップ） ---
{ const d0 = DUNGEONS[5]; place(A, d0.x + 1000, d0.y); A.combat = 0; hold(A); for (let i = 0; i < 16; i++) w.step();
  assert.ok(store.discoveries(A.acc).some(r => r[0] === d0.id), '近づいても発見にならない');
  assert.ok(last('a', 'map').found.some((r: number[]) => r[0] === d0.id)); ok('ダンジョンに近づくと発見として記録され、マップに送られる'); }

// --- ダンジョン ---
const d = DUNGEONS[0];
place(A, d.x, d.y); A.combat = 0; hold(A); w.step();
w.act(A, { t: 'act', k: 'enter', id: d.id });
assert.equal(A.room.kind, 'dungeon'); const room = A.room;
assert.equal(store.discoveries(A.acc).find(r => r[0] === d.id)?.[1], 1); ok('入ったダンジョンは「入った」と記録される');
const boss = [...room.enemies.values()].find(e => e.sub === 3)!;
assert.ok(boss && room.enemies.size > 5 && room.chests.size >= 3); ok(`ダンジョンに入った（敵${room.enemies.size}体・宝箱${room.chests.size}個・ボス1体）`);
const chest = [...room.chests.values()][0];
place(A, chest.x, chest.y + 60); A.cargo = {}; hold(A); w.step();
w.act(A, { t: 'act', k: 'open', id: chest.id });
assert.ok(chest.opened && Object.keys(A.cargo).length > 0); ok('宝箱を開けると積荷に入る');
(w as any).hurtEnemy(room, boss, 1e6);
assert.ok(store.dungeonRespawnAt(d.id) > Date.now()); ok('ボスを倒すと攻略済みになり、復活時刻が記録される');
assert.equal(store.discoveries(A.acc).find(r => r[0] === d.id)?.[2], 1); ok('攻略した回数もマップ用に記録される');
place(A, room.layout.exit!.x, room.layout.exit!.y); hold(A); w.step();
w.act(A, { t: 'act', k: 'exit' });
assert.equal(A.room, w.space); ok('出口から宇宙へ戻れる');
room.emptySince = Date.now() - 61_000; w.step(); assert.equal(w.rooms.has(room.key), false);
w.act(A, { t: 'act', k: 'enter', id: d.id }); place(A, d.x, d.y); hold(A); w.step(); w.act(A, { t: 'act', k: 'enter', id: d.id });
assert.equal(A.room.enemies.size, 0); ok('攻略済みのダンジョンは、復活するまで敵も宝もない');
A.room.layout.exit && place(A, A.room.layout.exit.x, A.room.layout.exit.y); hold(A); w.step(); w.act(A, { t: 'act', k: 'exit' });

// --- 追跡ミサイル ---
place(A, st.x + 9000, st.y); A.a = 0; A.combat = 0;
w.space.enemies.clear(); w.sectorSeen.clear(); (w as any).spawnEnemy(w.space, st.x + 9400, st.y, 1, 2);
const tank = [...w.space.enemies.values()].find(e => e.sub === 2 && Math.abs(e.x - (st.x + 9400)) < 50)!;
A.equip.secondary = 'missile_launcher'; (w as any).recalc(A); A.ammo = { ammo_missile: 3 }; const hp0 = tank.hp;
A.inputs = []; w.input(A, { s: seq++, mx: 0, my: 0, a: 0, f: 0, f2: 1, u: 0, b: 0 }); w.step(); hold(A, { a: 0 }); run(1.5);
assert.ok(tank.hp < hp0 || !w.space.enemies.has(tank.id)); assert.equal(A.ammo.ammo_missile, 2); ok('追跡ミサイルが弾を1発使って敵に当たる');

// --- 地雷・EMP・バリア ---
w.space.enemies.clear(); (w as any).spawnEnemy(w.space, st.x + 9000, st.y + 2000, 1, 0);
const dr = [...w.space.enemies.values()][0]; dr.stun = 99;
(w.space.mines as Map<number, any>).set(9e6, { kind: 5, id: 9e6, x: dr.x + 20, y: dr.y, owner: A.id, arm: 0, life: 60, dmg: 36, r: 90, team: 0 });
const dhp = dr.hp; w.step(); w.step();
assert.ok(!w.space.mines.has(9e6) && (dr.hp < dhp || !w.space.enemies.has(dr.id))); ok('地雷は敵が近づくと爆発してダメージ');
(w as any).spawnEnemy(w.space, st.x + 9100, st.y, 1, 0); const dr2 = [...w.space.enemies.values()].at(-1)!;
A.equip.utility = 'emp'; (w as any).recalc(A); A.cdu = 0; A.inputs = []; place(A, st.x + 9000, st.y);
w.input(A, { s: seq++, mx: 0, my: 0, a: 0, f: 0, f2: 0, u: 1, b: 0 }); w.step();
assert.ok(dr2.stun > 2); ok('EMPで周りの敵が止まる');
A.equip.utility = 'barrier'; (w as any).recalc(A); A.sh = A.st.shield; A.inv = 0; const hpB = A.hp;
(w as any).hurtPlayer(w.space, A, 30, null);
assert.equal(A.hp, hpB); assert.equal(A.sh, 10); ok('バリアが先にダメージを受け止める');
A.equip.utility = undefined; A.equip.secondary = undefined; (w as any).recalc(A); A.hp = A.st.hp; w.space.enemies.clear();

// --- コロシアム ---
for (const p of [A, B]) { if (!p.alive) run(31); p.combat = 0; dock(p); }
w.station(A, { t: 'st', k: 'queue', mode: '1v1' }); w.station(B, { t: 'st', k: 'queue', mode: '1v1' });
assert.equal(A.room.kind, 'arena'); assert.equal(A.room, B.room); ok('1v1の参加者がそろうとコロシアムが始まる');
const ar = A.room;
place(A, 1000, 750); place(B, 1100, 750); A.a = 0; B.cargo = {};
B.inv = 0; for (let i = 0; i < 400 && ar.match!.score[0] === 0; i++) { hold(A, { a: 0, f: 1 }); hold(B); w.step(); }
assert.equal(ar.match!.score[0], 1); assert.equal([...ar.wrecks.values()].length, 0); ok('コロシアムで撃墜すると得点、何も落とさない');
ar.match!.score[0] = 5; w.step();
assert.equal(A.room, w.space); assert.equal(store.account(A.acc).wins, 1); assert.equal(store.account(B.acc).losses, 1); ok('勝敗が記録され、拠点に戻る');

// --- 再接続 ---
const tokenB = last('b', 'welcome').token;
w.disconnect(B, (B as any).conn); const B2 = w.join(conn('b'), tokenB, undefined, 'キャリアー', 'blue', 'heavy');
assert.equal(B2, B); ok('同じトークンで再接続すると同じ機体に戻る');
const bx = B.x; B.inv = 0;
for (let i = 1; i <= 30; i++) { w.input(B, { s: i, mx: 1, my: 0, a: 0, f: 0, f2: 0, u: 0, b: 0 }); w.step(); }
assert.ok(B.x > bx + 50, '再接続後、番号1からの操作が受け付けられていない'); ok('ページを開き直しても（番号が1に戻っても）操作が効く');
store.close(); console.log('すべて合格');
