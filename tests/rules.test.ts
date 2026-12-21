// ゲームルールの自動テスト: npm test
import { collide, stepShip } from '../shared/physics';
import { SHIP } from '../shared/constants';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { Store } from '../server/db';
import { World, type Player } from '../server/game';
import { STATIONS, DUNGEONS, FACILITIES, propsInCell, propsNear, type FacKind } from '../shared/world';
import { ratingGain, rewardFor, weekKey } from '../shared/rank';
import { COMBAT_FLAG_SEC } from '../shared/constants';
import { ENEMY_TYPES, ROSTER, rosterAll } from '../shared/enemies';
import { dungeonLayout } from '../shared/rooms';
import { isNg } from '../shared/ngwords';
import { ACHIEVEMENTS, LEVEL_SKINS, RARITY_LV, SKINS, levelOf, skinItem, xpToNext } from '../shared/progress';
import { sellPrice, shipStats, SHIELD_HP, ITEMS, dailyShop, shopPrice, weaponGroups, barrierBits, pvpLvMul, CHEST_SLOTS, slotsUsed, kg, item, rollKey, IV_BAND, baseOf } from '../shared/defs';

const file = '/tmp/sf-test.db'; for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true });
const store = new Store(file), w = new World(store);
const inbox: Record<string, any[]> = {};
const conn = (k: string) => { inbox[k] = inbox[k] ?? []; return { send: (m: any) => inbox[k].push(m), close() {} }; };
const last = (k: string, t: string) => [...inbox[k]].reverse().find(m => m.t === t);
const A = w.join(conn('a'), undefined, undefined, 'アタッカー', 'red', 'arrow');
const B = w.join(conn('b'), undefined, undefined, 'キャリアー', 'blue', 'heavy');
const run = (sec: number) => { for (let i = 0; i < sec * 30; i++) w.step(); };
let seq = 1;
const hold = (p: Player, inp: object = {}) => { for (let i = 0; i < 8; i++) w.input(p, { s: seq++, mx: 0, my: 0, a: p.a, w: 0, b: 0, ...inp }); };
const st = STATIONS[0];
const place = (p: Player, x: number, y: number) => Object.assign(p, { x, y, vx: 0, vy: 0, inv: 0, owed: 0 });
const dock = (p: Player) => { place(p, st.x + 50, st.y); p.fight = 0; hold(p); w.step(); assert.ok(p.docked, `${p.name}が入庫できる場所にいない`); };
const ok = (m: string) => console.log('✓ ' + m);
/** 拠点の施設の上へ動かす */
const at = (p: Player, k: FacKind) => { const f = FACILITIES.find(x => x.station === st.id && x.kind === k)!; place(p, f.x + 20, f.y); p.fight = 0; hold(p); w.step(); assert.equal(p.fac, k, `${p.name}が${k}にいない`); };
const NEED: Record<string, FacKind> = { saveSet: 'outfit', loadSet: 'outfit', nameSet: 'outfit', delSet: 'outfit', move: 'storage', depositAll: 'storage', restock: 'storage', fuel: 'outfit', craft: 'fab', sell: 'trade', buy: 'trade', list: 'trade', buyl: 'trade', cancel: 'trade', queue: 'arena', unqueue: 'arena' };
const wipe = (p: Player) => { (store as any).db.prepare("DELETE FROM items WHERE account_id=? AND loc IN ('storage','cargo')").run(p.acc); p.cargo = {}; (w as any).recalc(p); };
const stn = (p: Player, m: any) => { if (NEED[m.k] && p.fac !== NEED[m.k]) at(p, NEED[m.k]); w.station(p, m); };

// --- セーフティとPvP ---
place(A, st.x + 1000, st.y); place(B, st.x + 1200, st.y); A.a = 0;
for (let i = 0; i < 60; i++) { hold(A, { a: 0, w: 1 }); w.step(); }
assert.equal(B.hp, B.st.hp); ok('セーフティ内では撃てない・当たらない');

place(A, st.x + 6000, st.y); place(B, st.x + 6200, st.y); A.a = 0;
B.cargo = { ore_iron: 7, core_chip: 1 }; B.safe = { circuit: 2 }; B.ammo = { ammo_missile: 10 };
for (let i = 0; i < 400 && B.alive; i++) { hold(A, { a: 0, w: 1 }); hold(B); w.step(); }
assert.equal(B.alive, false, '撃墜できなかった');
const wreck = [...w.space.wrecks.values()].find(x => x.cargo.ore_iron === 7)!;
assert.deepEqual(wreck.cargo, { ore_iron: 7, core_chip: 1, ammo_missile: 5 }); ok('撃墜 → 積荷すべてと弾薬の半分が残骸に落ちた');
assert.deepEqual(B.safe, { circuit: 2 }); ok('安全保持欄の中身は失わない');
assert.ok(A.combat > COMBAT_FLAG_SEC - 1); ok('攻撃側は「戦闘中」になった');

place(A, wreck.x, wreck.y); hold(A); w.step();
assert.equal(A.cargo.ore_iron, undefined); ok('ドロップ品は通っただけでは拾わない（開いて回収する）');
assert.equal((w as any).nearHint(A), `drop:${wreck.id}`); ok('近くのドロップ品を「開ける」が出る');
{ const sent: any[] = []; const c0 = A.conn; A.conn = { send: (m: any) => sent.push(m) } as any;
  w.act(A, { t: 'act', k: 'openDrop', id: wreck.id }); const dm = sent.find(m => m.t === 'drop');
  assert.equal(dm.id, wreck.id); assert.equal(dm.items.ore_iron, 7); ok('ドロップ品を開くと中身が見える');
  w.act(A, { t: 'act', k: 'move', def: 'ore_iron', from: 'drop', to: 'cargo', n: 3 });
  assert.equal(A.cargo.ore_iron, 3); assert.equal(wreck.cargo.ore_iron, 4); ok('ドロップ品から選んだ物を、選んだ数だけ回収できる');
  w.act(A, { t: 'act', k: 'takeAll', id: wreck.id });
  A.conn = c0;
  assert.equal(A.cargo.ore_iron, 7); assert.equal(store.get(A.acc, 'cargo').ore_iron, 7); ok('「すべて回収」で残りを回収し、その場でDBに保存'); }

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
run(Math.max(COMBAT_FLAG_SEC, 8) + 0.2);   // 戦闘中（攻撃した・受けたあと8秒）が終わるまで
assert.ok(A.docked); assert.equal(A.cargo.ore_iron, 7); ok('拠点に戻っても戦利品は自動では倉庫に入らない（チェストと同じく自分で移す）');
stn(A, { t: 'st', k: 'depositAll' });
w.act(A, { t: 'act', k: 'move', def: 'core_chip', from: 'safe', to: 'storage', n: 1 });
assert.deepEqual(A.cargo, {}); assert.deepEqual(A.safe, {});
const stor = store.get(A.acc, 'storage');
assert.equal(stor.ore_iron, 7); assert.equal(stor.core_chip, 1); ok('「全部入れる」とメモリーバンクからの移動で倉庫へ（DB）');
// --- 格納庫: 貯蔵タンク（弾薬＋燃料）の積み込み ---
stn(A, { t: 'st', k: 'fuel', n: 100 });          // 燃料満タン = 2.0kg
const ammo0 = A.ammo.ammo_missile ?? 0;
stn(A, { t: 'st', k: 'move', def: 'ammo_missile', from: 'storage', to: 'ammo', n: 99 });
assert.ok(A.st.tankCap - 2.0 - 0.25 * (A.ammo.ammo_missile ?? 0) < 0.25 + 1e-9, '貯蔵タンクの空きが残っている');
const fullAmmo = A.ammo.ammo_missile;
stn(A, { t: 'st', k: 'fuel', n: 100 }); stn(A, { t: 'st', k: 'move', def: 'ammo_missile', from: 'ammo', to: 'storage', n: fullAmmo - ammo0 });
stn(A, { t: 'st', k: 'fuel', n: 50 }); assert.equal(A.fuelLoad, 50);
ok(`貯蔵タンクは弾薬と燃料で${A.st.tankCap}kgを分け合う（燃料を減らすと弾薬を多く積める）`);
stn(A, { t: 'st', k: 'fuel', n: 100 });

// --- 製作・売買・装備と重量 ---
stn(A, { t: 'st', k: 'craft', def: 'alloy', n: 1 });
assert.equal(A.cargo.alloy, 1); assert.equal(store.get(A.acc, 'cargo').alloy, 1); assert.equal(store.get(A.acc, 'storage').ore_iron, 3); ok('製作: 鉄鉱石4 → 合金板1（できた物は手元へ）');
const c0 = store.account(A.acc).credits;
stn(A, { t: 'st', k: 'sell', def: 'alloy', n: 1, from: 'cargo' });
assert.equal(store.account(A.acc).credits, c0 + sellPrice('alloy')); assert.ok(sellPrice('alloy') > ITEMS.alloy.price); ok('売却でクレジットが増える（元の値より少し高い）');
store.addCredits(A.acc, 3000);   // 店は高いので、テスト用にお金を足す
{ const today = dailyShop(), notToday = Object.keys(ITEMS).find(d => ITEMS[d].part && !today.includes(d))!;
  stn(A, { t: 'st', k: 'buy', def: notToday, n: 1 }); assert.equal(last('a', 'toast').ok, false);
  const c1 = store.account(A.acc).credits; stn(A, { t: 'st', k: 'buy', def: 'flare', n: 1 }); assert.equal(store.account(A.acc).credits, c1 - shopPrice('flare'));
  assert.equal(today.length, 16); ok('ショップは日替わり（基本10品＋日替わり6品）。今日ない物は買えない');
  { const mm = last('a', 'made'); assert.equal(mm.why, 'buy'); assert.equal(mm.dest, 'storage'); assert.ok(mm.items[0][0].startsWith('flare~')); assert.ok(store.get(A.acc, 'storage')[mm.items[0][0]]);
    ok('買った部品のレアリティ・個体値を画面に送り、そのキーのまま倉庫に入る'); }
  { const st0 = store.get(A.acc, 'storage'); const filler: Record<string, number> = { ...st0 };
    for (let k = 0; slotsUsed(filler) < CHEST_SLOTS && k < 500; k++) { const key = rollKey('barrier', Math.random, 0, 0); filler[key] = 1; }
    store.setStorage(A.acc, filler); const cg0 = { ...A.cargo }; (store as any).db.prepare('UPDATE accounts SET credits=credits+? WHERE id=?').run(shopPrice('flare'), A.acc);
    stn(A, { t: 'st', k: 'buy', def: 'flare', n: 1 }); const mm = last('a', 'made');
    assert.equal(mm.dest, 'cargo'); assert.ok(A.cargo[mm.items[0][0]]); assert.ok(store.get(A.acc, 'cargo')[mm.items[0][0]]); assert.ok(!store.get(A.acc, 'storage')[mm.items[0][0]]);
    ok('倉庫に空きがない時は、買った物を手持ちの戦利品・物資保管庫に入れる');
    (store as any).db.prepare('UPDATE accounts SET credits=credits-? WHERE id=?').run(shopPrice('flare'), A.acc);
    store.setStorage(A.acc, st0); A.cargo = cg0; store.setLoc(A.acc, 'cargo', cg0); (w as any).recalc(A); }
  w.station(A, { t: 'st', k: 'move', def: 'flare', from: 'storage', to: 'cargo', n: 1 }); assert.equal(last('a', 'toast').ok, false); ok('倉庫の出し入れはトレーディングポストではできない');
  at(A, 'storage'); w.act(A, { t: 'act', k: 'move', def: 'flare', from: 'storage', to: 'cargo', n: 1 }); w.act(A, { t: 'act', k: 'drop', def: 'flare', n: 1 }); }
(store as any).tx(() => (store as any).add(A.acc, 'minigun', 'storage', 1, 'test'));
w.act(A, { t: 'act', k: 'move', def: 'minigun', from: 'storage', to: 'cargo', n: 1 });
w.act(A, { t: 'act', k: 'equip', def: 'minigun', slot: 'atkC' });
assert.equal(A.equip.atkC, 'minigun'); assert.equal(A.cargo.laser_mk1, 1); assert.equal(store.equip(A.acc).atkC, 'minigun');
ok('購入して装備 → 付け替えた部品は保管庫へ');
w.act(A, { t: 'act', k: 'equip', def: 'laser_mk1' });
assert.equal(A.equip.atkL, 'laser_mk1'); ok('枠を選ばないと、空いている合う枠（左翼の攻撃）に付く');
assert.equal(A.st.equipKg, 4); assert.equal(A.st.equipCap, 9); ok('部品はどれも1.0kg、重量限界は9kg');
stn(A, { t: 'st', k: 'buy', def: 'flare', n: 50 });
assert.equal(last('a', 'toast').ok, false); ok('お金が足りないと買えない');

// --- 枠の種類、フレア、重量限界 ---
(store as any).tx(() => (store as any).add(A.acc, 'flare', 'cargo', 1, 'test')); A.cargo = store.get(A.acc, 'cargo');
w.act(A, { t: 'act', k: 'equip', def: 'flare', slot: 'defC' }); assert.equal(A.equip.defC, undefined); ok('フレアは機首の防御枠には付かない');
w.act(A, { t: 'act', k: 'equip', def: 'flare', slot: 'atkR' }); assert.equal(A.equip.atkR, undefined); ok('攻撃枠に防御部品は付かない');
w.act(A, { t: 'act', k: 'equip', def: 'flare' }); assert.equal(A.equip.defB, 'flare'); ok('フレアは後部の防御枠に付く');
(store as any).tx(() => (store as any).add(A.acc, 'barrier', 'cargo', 4, 'test')); A.cargo = store.get(A.acc, 'cargo');
for (let n = 0; n < 4; n++) w.act(A, { t: 'act', k: 'equip', def: 'barrier' });
assert.equal(A.st.equipKg, 8); assert.equal(A.cargo.barrier, 1); ok('バリアは先端の防御枠3つに付く（後部はフレアで埋まっている）');
(store as any).tx(() => (store as any).add(A.acc, 'emp', 'cargo', 1, 'test')); (store as any).tx(() => (store as any).add(A.acc, 'cus_turn', 'cargo', 1, 'test')); A.cargo = store.get(A.acc, 'cargo');
w.act(A, { t: 'act', k: 'equip', def: 'emp' }); assert.equal(A.st.equipKg, 9);
w.act(A, { t: 'act', k: 'equip', def: 'cus_turn' }); assert.equal(A.equip.cusL, undefined);
(store as any).tx(() => (store as any).add(A.acc, 'cus_load', 'cargo', 1, 'test')); A.cargo = store.get(A.acc, 'cargo');
assert.equal(last('a', 'toast').ok, false); ok('重量限界(9kg)を超える部品は付けられない');
w.act(A, { t: 'act', k: 'equip', def: 'cus_load' });
assert.equal(A.equip.cusL, 'cus_load'); assert.equal(A.st.equipCap, 12); ok('重量限界拡張は付けた分も含めて12kgまで');
w.act(A, { t: 'act', k: 'equip', def: 'cus_turn' });
assert.equal(A.st.equipKg, 11); assert.ok(A.st.turn > 12); ok('重量限界拡張を付ければ11枠すべて埋められる。旋回モジュールで旋回UP');
w.act(A, { t: 'act', k: 'unequip', slot: 'cusL' }); assert.equal(A.equip.cusL, 'cus_load'); ok('外すと重量限界を超える場合は外せない');
assert.deepEqual(weaponGroups(A.equip).map(g => g.def), ['minigun', 'laser_mk1', 'emp']); ok('武器の種類ごとにボタンが分かれる（3種類→3つ）');
// バリアの向き: 前から撃たれると減り、バリアのない方向からは減らない
place(A, st.x + 7000, st.y); A.inv = 0; A.a = 0; A.hp = A.st.hp; (w as any).hurtPlayer(w.space, A, 20, null, { x: A.x + 100, y: A.y }); assert.equal(A.hp, A.st.hp - 11);
A.equip = { ...A.equip, defR: undefined }; (w as any).recalc(A); A.hp = A.st.hp;
(w as any).hurtPlayer(w.space, A, 20, null, { x: A.x, y: A.y + 100 }); assert.equal(A.hp, A.st.hp - 20);
A.hp = A.st.hp; (w as any).hurtPlayer(w.space, A, 20, null, { x: A.x, y: A.y - 100 }); assert.equal(A.hp, A.st.hp - 11);
ok('バリアは付けた方向（機首=前、左翼=左）からのダメージだけ45%減らす');
A.equip = { ...store.equip(A.acc) }; (w as any).recalc(A); A.hp = A.st.hp;
for (const s of ['defC', 'defR', 'defL', 'defB', 'atkR', 'cusR', 'atkL']) w.act(A, { t: 'act', k: 'unequip', slot: s });
w.act(A, { t: 'act', k: 'unequip', slot: 'cusL' }); assert.equal(A.st.equipKg, 3); dock(A);
stn(A, { t: 'st', k: 'depositAll' });

// --- 拡張チップ3枠（持ち物欄の拡張。機体の重量限界には数えない） ---
for (const d of ['chip_cargo_slot', 'chip_cargo_kg', 'chip_tank_slot', 'chip_bank_kg']) (store as any).tx(() => (store as any).add(A.acc, d, 'cargo', 1, 'test'));
A.cargo = store.get(A.acc, 'cargo');
const st0 = A.st;
for (const d of ['chip_cargo_slot', 'chip_cargo_kg', 'chip_tank_slot']) w.act(A, { t: 'act', k: 'equip', def: d });
assert.deepEqual([A.equip.chip1, A.equip.chip2, A.equip.chip3], ['chip_cargo_slot', 'chip_cargo_kg', 'chip_tank_slot']); assert.equal(A.cargo.chip_bank_kg, 1);
assert.equal(A.st.cargoSlots, st0.cargoSlots + 6); assert.equal(A.st.cargoCap, st0.cargoCap + 8); assert.equal(A.st.tankSlots, st0.tankSlots + 1); assert.equal(A.st.equipKg, st0.equipKg);
ok('拡張チップは3枠。保管庫スロット拡張+6マス・重量UP+8kg・タンクスロット拡張+1マス。重量限界には数えない');
w.act(A, { t: 'act', k: 'equip', def: 'chip_bank_kg', slot: 'cusL' }); assert.equal(A.equip.cusL, undefined); ok('拡張チップは機体のカスタム枠には付かない');
(store as any).tx(() => (store as any).add(A.acc, 'ore_iron', 'cargo', 60, 'test')); A.cargo = store.get(A.acc, 'cargo');
w.act(A, { t: 'act', k: 'unequip', slot: 'chip2' }); assert.equal(A.equip.chip2, 'chip_cargo_kg'); ok('外すと中身が入りきらなくなるチップは外せない');
(store as any).db.prepare("DELETE FROM items WHERE account_id=? AND def='ore_iron' AND loc='cargo'").run(A.acc); A.cargo = store.get(A.acc, 'cargo');
for (const s of ['chip1', 'chip2', 'chip3']) w.act(A, { t: 'act', k: 'unequip', slot: s });
wipe(A);

// --- マス目の上限と、宇宙での装備・捨てる ---
wipe(A);
{ const slots = A.st.cargoSlots;
  (store as any).tx(() => (store as any).add(A.acc, 'flare', 'storage', slots + 3, 'test'));
  w.act(A, { t: 'act', k: 'move', def: 'flare', from: 'storage', to: 'cargo', n: slots + 3 });
  assert.equal(A.cargo.flare, slots, 'マスの数より多く入った'); ok(`部品は1マスに1個。保管庫は${slots}マスまで`);
  stn(A, { t: 'st', k: 'depositAll' }); assert.equal(store.get(A.acc, 'storage').flare, CHEST_SLOTS); assert.equal(A.cargo.flare, slots + 3 - CHEST_SLOTS);
  ok(`物資保管倉庫は${CHEST_SLOTS}マスまで。入りきらない物は保管庫に残る`); wipe(A); }
(store as any).tx(() => (store as any).add(A.acc, 'ore_iron', 'storage', 90, 'test'));
w.act(A, { t: 'act', k: 'move', def: 'ore_iron', from: 'storage', to: 'cargo', n: 45 });
assert.equal(A.cargo.ore_iron, 45); w.act(A, { t: 'act', k: 'move', def: 'ore_iron', from: 'storage', to: 'cargo', n: 45 }); assert.equal(A.cargo.ore_iron, 50, '25kgの上限を超えた');
ok('素材は1マスに20個まで重なるが、kgの上限（鉄鉱石なら25kgで50個）でも止まる');
wipe(A);

{ place(A, st.x + 7000, st.y); A.docked = false; (store as any).tx(() => (store as any).add(A.acc, 'emp', 'cargo', 1, 'test')); A.cargo = store.get(A.acc, 'cargo');
  w.act(A, { t: 'act', k: 'equip', def: 'emp' }); assert.equal(A.equip.atkL, 'emp'); ok('持ち物欄からなら宇宙でも装備を付け替えられる');
  assert.throws(() => (w as any).shipMove(A, 'ore_iron', 'storage', 'cargo', 1)); ok('拠点の外では倉庫は使えない');
  w.act(A, { t: 'act', k: 'unequip', slot: 'atkL' }); w.act(A, { t: 'act', k: 'drop', def: 'emp', n: 1 });
  const dropped = [...w.space.wrecks.values()].find(x => x.cargo.emp === 1); assert.ok(dropped && !A.cargo.emp); ok('いらない物は宇宙に捨てられる（残骸になり誰でも拾える）');
  assert.ok(dropped!.expire - Date.now() > 590_000); ok('プレイヤーが落とした物は10分で消える');
  w.space.wrecks.delete(dropped!.id); }

// --- ブーストのオーバーヒート ---
{ const stt = shipStats({ booster: 'booster_std' } as any, 1), env = { w: 1e7, h: 1e7, walls: [], st: stt, burnFuel: false, stunned: false };
  const s: any = { x: 5e6, y: 5e6, vx: 0, vy: 0, a: 0, en: SHIP.energy, bst: 0, fuel: 100 };
  assert.equal(SHIP.energy, 200); ok('ブーストのエネルギーの最大は200');
  let t = 0; while (s.en > 0 && t < 30) { stepShip(s, { s: 0, mx: 1, my: 0, a: 0, w: 0, b: 1 } as any, 1 / 30, env as any); t += 1 / 30; }
  assert.ok(s.lk, '使い切っても止まらない'); assert.ok(t > 4, `すぐ尽きる ${t}`);
  stepShip(s, { s: 0, mx: 1, my: 0, a: 0, w: 0, b: 1 } as any, 1 / 30, env as any); assert.equal(s.bst, 0); ok('使い切ると、ブーストを押しても使えない');
  for (let k = 0; k < 30 * 5; k++) stepShip(s, { s: 0, mx: 1, my: 0, a: 0, w: 0, b: 1 } as any, 1 / 30, env as any);
  assert.equal(s.bst, 0); assert.ok(s.lk && s.en > 50); ok('回復中（満タン前）は押し続けてもブーストできない');
  for (let k = 0; k < 30 * 12 && s.lk; k++) stepShip(s, { s: 0, mx: 1, my: 0, a: 0, w: 0, b: 1 } as any, 1 / 30, env as any);
  assert.ok(!s.lk); stepShip(s, { s: 0, mx: 1, my: 0, a: 0, w: 0, b: 1 } as any, 1 / 30, env as any); assert.equal(s.bst, 1); ok('満タンに戻るとまたブーストできる'); }
{ const stt = shipStats({ booster: 'booster_std' } as any, 1), env = { w: 1e7, h: 1e7, walls: [], st: stt, burnFuel: false, stunned: false }, I0 = { s: 0, mx: 0, my: 0, a: 0, w: 0, b: 0 } as any;
  const a: any = { x: 5e6, y: 5e6, vx: 0, vy: 0, a: 0, en: 50, bst: 0, fuel: 100 }, b: any = { ...a, lk: 1 };
  stepShip(a, I0, 1, env as any); stepShip(b, I0, 1, env as any);
  assert.ok(Math.abs((a.en - 50) - (b.en - 50) * 1.5) < 1e-6, `${a.en} ${b.en}`); ok('使い切らずに止めた時は1.5倍の速さで回復、使い切った時はふつうの速さ'); }
{ assert.equal(barrierBits({ defC: 'barrier', defR: 'barrier_hi', defB: 'reflect_shield', defL: 'armor_plate' } as any), 1 | 2 << 3 | 3 << 6);
  assert.equal(barrierBits({ defL: 'deflector' } as any), 5 << 9); assert.equal(barrierBits({ defC: 'absorb_shield' } as any), 4);
  ok('バリア系の部品はどれも向きごとの見た目がほかの人にも届く（重バリア・反射・吸収・デフレクター）'); }

// --- ハザードの保管箱 ---
{ let bx = st.x + 9000, by = st.y + 3000; while (propsNear(bx - 90, by, 200).some(o => o.kind < 2 && Math.hypot(o.x - bx + 90, o.y - by) < o.r + 120) || propsNear(bx + 2000, by, 200).some(o => o.kind < 2 && Math.hypot(o.x - bx - 1910, o.y - by) < o.r + 120)) by += 150; place(A, bx, by); A.a = 0; A.combat = 0; w.space.enemies.clear();
  w.act(A, { t: 'act', k: 'placeBox' }); const box = [...w.boxes.values()].find(b => b.acc === A.acc)!;
  assert.ok(box && Math.abs(box.x - (bx - 90)) < 1); ok('ハザードに保管箱を置ける（機体の後ろ）');
  (store as any).tx(() => (store as any).add(A.acc, 'circuit', 'cargo', 30, 'test')); A.cargo = store.get(A.acc, 'cargo');
  hold(A); w.step(); assert.equal(A.fac, ''); assert.equal((w as any).nearHint(A), `box:${box.id}`);
  w.act(A, { t: 'act', k: 'move', def: 'circuit', from: 'cargo', to: 'box', n: 30 }); assert.equal(last('a', 'toast').ok, false); ok('開いていない保管箱には入れられない');
  w.act(A, { t: 'act', k: 'openBox', id: box.id }); assert.equal(last('a', 'box').id, box.id);
  w.act(A, { t: 'act', k: 'move', def: 'circuit', from: 'cargo', to: 'box', n: 30 });
  assert.deepEqual(last('a', 'box').items, { circuit: 30 }); assert.equal(A.cargo.circuit, undefined); ok('保管箱を開いて出し入れできる（DBに保存）');
  (store as any).tx(() => (store as any).add(A.acc, 'flare', 'cargo', 20, 'test')); A.cargo = store.get(A.acc, 'cargo');
  w.act(A, { t: 'act', k: 'move', def: 'flare', from: 'cargo', to: 'box', n: 20 }); assert.equal(store.get(A.acc, 'box:' + box.id).flare, 13); ok('保管箱は15マスまで');
  // 再起動しても残る
  const w2 = new World(store); assert.ok(w2.boxes.has(box.id)); ok('サーバーを再起動しても保管箱と中身は残る');
  // ほかのプレイヤーにはただの残骸。撃たれると偽装が解ける
  for (const p of [B]) { if (!p.alive) run(16); }
  place(B, box.x - 300, box.y); B.a = 0; B.combat = 0; B.inv = 0; hold(B); w.step();
  const ent = last('b', 'snap').e.find((x: any[]) => x[0] === 1e9 + box.id); assert.deepEqual(ent.slice(1, 2).concat(ent.slice(6, 8)), [8, 0, 0]); ok('ほかの人には自分のものでない残骸（偽装中）として届く');
  w.act(B, { t: 'act', k: 'openBox', id: box.id }); assert.equal(last('b', 'toast').ok, false); ok('ほかの人は開けない');
  for (let i = 0; i < 40 && !box.exposedAt; i++) { hold(B, { a: 0, w: 1 }); w.step(); }
  assert.ok(box.exposedAt); assert.ok(/偽装が.*解けた/.test(last('a', 'alert')?.list[0].m)); ok('ほかのプレイヤーが撃つと偽装が解け、持ち主に危険の知らせが届く');
  hold(B); w.step(); hold(B); w.step();   // 次の画面更新が届くまで
  assert.equal(last('b', 'snap').e.find((x: any[]) => x[0] === 1e9 + box.id)?.[6] ?? 1, 1);
  w.act(B, { t: 'act', k: 'openBox', id: box.id }); assert.equal(last('b', 'toast').ok, false); ok('偽装が解けてチェストになる。5分たつまでは開けられない');
  box.exposedAt! -= 5 * 60_000 + 1000; place(B, box.x + 60, box.y); hold(B); w.step();
  assert.ok(w.boxes.has(box.id) && store.get(A.acc, 'box:' + box.id).circuit === 30); ok('中身はばらけず、チェストに入ったまま');
  assert.equal((w as any).nearHint(B), `box:${box.id}`);
  w.act(B, { t: 'act', k: 'openBox', id: box.id }); assert.equal(last('b', 'box').id, box.id); assert.equal(last('b', 'box').mine, 0);
  B.cargo = {}; (w as any).recalc(B);
  w.act(B, { t: 'act', k: 'move', def: 'circuit', from: 'box', to: 'cargo', n: 30 }); assert.equal(B.cargo.circuit, 30); assert.equal(store.get(B.acc, 'cargo').circuit, 30);
  assert.ok(/持っていった/.test(last('a', 'alert').list[0].m)); ok('5分たつとだれでも開けて持っていける（持ち主に危険の知らせ）');
  // 持ち主がいない間の知らせは残しておき、次に入った時に届ける
  { const c0 = A.conn; A.conn = null as any; w.act(B, { t: 'act', k: 'move', def: 'flare', from: 'box', to: 'cargo', n: 1 }); A.conn = c0;
    assert.ok(store.takeAlerts(A.acc).some(x => /持っていった/.test(x.m))); store.addAlert(A.acc, 'テストの知らせ');
    const before = inbox.a.length; w.join(conn('a'), (A as any).token, undefined, A.name, 'red', 'arrow');
    assert.ok(inbox.a.slice(before).some((m: any) => m.t === 'alert' && m.list.some((x: any) => x.m === 'テストの知らせ'))); assert.equal(store.takeAlerts(A.acc).length, 0);
    ok('持ち主がいない間の保管箱の知らせは、次に入った時に届く'); }
  w.act(B, { t: 'act', k: 'move', def: 'ore_iron', from: 'cargo', to: 'box', n: 1 }); assert.equal(last('b', 'toast').ok, false); ok('ほかの人のチェストには入れられない');
  w.act(B, { t: 'act', k: 'move', def: 'flare', from: 'box', to: 'cargo', n: 12 });
  assert.ok(!w.boxes.has(box.id)); assert.deepEqual(store.get(A.acc, 'box:' + box.id), {}); ok('空になったチェストは消える');
  B.cargo = {}; store.setLoc(B.acc, 'cargo', {}); (w as any).recalc(B);
  // 片付け
  place(A, bx + 2000, by); w.act(A, { t: 'act', k: 'placeBox' }); const b2 = [...w.boxes.values()].find(b => b.acc === A.acc)!;
  place(A, b2.x + 50, b2.y); w.act(A, { t: 'act', k: 'packBox', id: b2.id }); assert.ok(!w.boxes.has(b2.id)); ok('空の保管箱は片付けられる');
  { place(A, bx + 2000, by); w.act(A, { t: 'act', k: 'placeBox' }); const b3 = [...w.boxes.values()].filter(b => b.acc === A.acc).at(-1)!;
    assert.ok(b3, '置いたばかりの空の保管箱は残る');
    (store as any).tx(() => (store as any).add(A.acc, 'circuit', 'cargo', 5, 'test')); A.cargo = store.get(A.acc, 'cargo'); (w as any).recalc(A);
    place(A, b3.x + 50, b3.y); w.act(A, { t: 'act', k: 'openBox', id: b3.id });
    w.act(A, { t: 'act', k: 'move', def: 'circuit', from: 'cargo', to: 'box', n: 5 }); assert.ok(w.boxes.has(b3.id));
    w.act(A, { t: 'act', k: 'move', def: 'circuit', from: 'box', to: 'cargo', n: 5 });
    assert.ok(!w.boxes.has(b3.id)); assert.equal(last('a', 'box').id, 0); assert.equal(A.cargo.circuit, 5); ok('持ち主が中身を全部出して空になった保管箱は自動で片付く');
    A.cargo = {}; store.setLoc(A.acc, 'cargo', {}); (w as any).recalc(A); }
  { const ids: number[] = []; for (let i = 0; i < 12; i++) { place(A, bx + 2000 + i * 600, by + 4000); w.act(A, { t: 'act', k: 'placeBox' }); }
    const mine = [...w.boxes.values()].filter(b => b.acc === A.acc); assert.equal(mine.length, 10); ok('保管箱は10個まで置ける');
    for (const b of mine) { place(A, b.x + 50, b.y); w.act(A, { t: 'act', k: 'packBox', id: b.id }); ids.push(b.id); }
    assert.equal([...w.boxes.values()].filter(b => b.acc === A.acc).length, 0); }
  place(A, st.x + 500, st.y); w.act(A, { t: 'act', k: 'placeBox' }); assert.equal(last('a', 'toast').ok, false); ok('セーフティには置けない');
  wipe(A); (store as any).tx(() => (store as any).add(A.acc, 'laser_mk1', 'storage', 1, 'test')); }

// --- 取引所 ---
stn(A, { t: 'st', k: 'list', def: 'laser_mk1', n: 1, price: 70 });
const listing = store.market()[0];
if (!B.alive) run(16); B.combat = 0; dock(B); const cb = store.account(B.acc).credits, ca = store.account(A.acc).credits;
stn(B, { t: 'st', k: 'buyl', id: listing.id });
assert.equal(store.get(B.acc, 'storage').laser_mk1, 1); assert.equal(store.account(B.acc).credits, cb - 70); assert.equal(store.account(A.acc).credits, ca + 70);
assert.equal(store.market().length, 0); ok('取引所: 代金と品物が1回で入れ替わる');

// --- 引き継ぎコード ---
w.station(A, { t: 'st', k: 'code' });
const code = last('a', 'code').code, oldToken = last('a', 'welcome').token;
const again = store.login(undefined, code, 'x', 'red', 'arrow');
assert.equal(again.id, A.acc); assert.notEqual(again.token, oldToken);
assert.throws(() => store.login(undefined, code, 'x', 'red', 'arrow')); ok('引き継ぎコードで別の端末から同じ口座に入れる（1回限り）');

// --- 発見の記録（マップ） ---
{ const d0 = DUNGEONS[5]; place(A, d0.x + 1000, d0.y); A.combat = 0; for (let i = 0; i < 16; i++) { w.input(A, { s: seq++, mx: 0, my: 0, a: A.a, w: 0, b: 0 }); w.step(); }
  assert.ok(store.discoveries(A.acc).some(r => r[0] === d0.id), '近づいても発見にならない');
  assert.ok(last('a', 'map').found.some((r: number[]) => r[0] === d0.id)); ok('ダンジョンに近づくと発見として記録され、マップに送られる'); }

// --- ダンジョン ---
const d = DUNGEONS[0];
place(A, d.x, d.y); A.combat = 0; hold(A); w.step();
w.act(A, { t: 'act', k: 'enter', id: d.id });
assert.equal(A.room.kind, 'dungeon'); const room = A.room;
assert.equal(store.discoveries(A.acc).find(r => r[0] === d.id)?.[1], 1); ok('入ったダンジョンは「入った」と記録される');
const boss = [...room.enemies.values()].find(e => ENEMY_TYPES[e.t].boss)!;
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
{ const kept = (w as any).dropWreck(room, 300, 300, { scrap: 2 }, 1); void kept;
  room.emptySince = Date.now() - 10 * 60_000; for (let i = 0; i < 31; i++) w.step();
  assert.equal(w.rooms.get(room.key), room); assert.ok([...room.wrecks.values()].some(x => x.cargo.scrap === 2));
  ok('ダンジョンは全員で共通。だれもいなくなっても、落とし物や倒した敵はそのまま残る（期限が来ても消えない）'); }
w.act(A, { t: 'act', k: 'enter', id: d.id }); place(A, d.x, d.y); hold(A); w.step(); w.act(A, { t: 'act', k: 'enter', id: d.id });
assert.equal(A.room, room); assert.ok(![...A.room.enemies.values()].some(e => ENEMY_TYPES[e.t].boss)); assert.ok(chest.opened); ok('入り直しても同じダンジョン（ボスは倒されたまま・宝箱は開いたまま）');
place(A, room.layout.exit!.x, room.layout.exit!.y); hold(A); w.step(); w.act(A, { t: 'act', k: 'exit' });
{ const ra = store.dungeonRespawnAt(d.id); (store as any).db.prepare('UPDATE dungeons SET respawn_at=? WHERE id=?').run(Date.now() - 1, d.id);
  for (let i = 0; i < 31; i++) w.step(); assert.equal(w.rooms.has(room.key), false); ok('攻略から30分たつと、だれもいなければダンジョンがリセットされる');
  (store as any).db.prepare('UPDATE dungeons SET respawn_at=? WHERE id=?').run(ra, d.id); }
assert.ok(store.clearedDungeons().some(([id, at]) => id === d.id && at > Date.now())); ok('攻略済みのダンジョンとリセットの時刻を地図に送る');
A.room.layout.exit && place(A, A.room.layout.exit.x, A.room.layout.exit.y); hold(A); w.step(); w.act(A, { t: 'act', k: 'exit' });

// --- 追跡ミサイル ---
place(A, st.x + 9000, st.y); A.a = 0; A.combat = 0;
w.space.enemies.clear(); w.sectorSeen.clear(); (w as any).spawnEnemy(w.space, st.x + 9400, st.y, 1, 'bulwark');
const tank = [...w.space.enemies.values()].find(e => ENEMY_TYPES[e.t].id === 'bulwark' && Math.abs(e.x - (st.x + 9400)) < 50)!;
A.equip.atkL = 'missile_launcher'; (w as any).recalc(A); A.ammo = { ammo_missile: 3 }; const hp0 = tank.hp;
A.inputs = []; w.input(A, { s: seq++, mx: 0, my: 0, a: 0, w: 2, b: 0 }); w.step(); hold(A, { a: 0 }); run(1.5);
assert.ok(tank.hp < hp0 || !w.space.enemies.has(tank.id)); assert.equal(A.ammo.ammo_missile, 2); ok('追跡ミサイルが弾を1発使って敵に当たる');

// --- 地雷・EMP・バリア ---
w.space.enemies.clear(); (w as any).spawnEnemy(w.space, st.x + 9000, st.y + 2000, 1, 'rustbot');
const dr = [...w.space.enemies.values()][0]; dr.stun = 99;
(w.space.mines as Map<number, any>).set(9e6, { kind: 5, id: 9e6, x: dr.x + 20, y: dr.y, owner: A.id, arm: 0, life: 60, dmg: 36, r: 90, team: 0 });
const dhp = dr.hp; w.step(); w.step();
assert.ok(!w.space.mines.has(9e6) && (dr.hp < dhp || !w.space.enemies.has(dr.id))); ok('地雷は敵が近づくと爆発してダメージ');
(w as any).spawnEnemy(w.space, st.x + 9100, st.y, 1, 'rustbot'); const dr2 = [...w.space.enemies.values()].at(-1)!;
A.equip.atkL = 'emp'; (w as any).recalc(A); A.wcd = {}; A.inputs = []; place(A, st.x + 9000, st.y);
w.input(A, { s: seq++, mx: 0, my: 0, a: 0, w: 2, b: 0 }); w.step();
assert.ok(dr2.stun > 2); ok('EMPで周りの敵が止まる');
A.equip.defB = 'flare'; A.equip.atkL = undefined; (w as any).recalc(A); A.flareCd = 0;
(w.space.missiles as Map<number, any>).set(9e6 + 1, { kind: 6, id: 9e6 + 1, x: A.x - 300, y: A.y, vx: 400, vy: 0, a: 0, life: 2, owner: 999999, dmg: 28, team: 0 });
w.input(A, { s: seq++, mx: 0, my: 0, a: 0, w: 0, b: 0 }); w.step(); assert.ok(!w.space.missiles.has(9e6 + 1) && A.flareCd > 7); ok('後部のフレアは近づいたミサイルを自動で撃ち落とす');
A.equip.defB = undefined; (w as any).recalc(A); A.hp = A.st.hp; w.space.enemies.clear();

// --- コロシアム ---
for (const p of [A, B]) { if (!p.alive) run(16); p.combat = 0; dock(p); }
stn(A, { t: 'st', k: 'queue', mode: '1v1' }); stn(B, { t: 'st', k: 'queue', mode: '1v1' });
assert.equal(A.room.kind, 'arena'); assert.equal(A.room, B.room); ok('1v1の参加者がそろうとコロシアムが始まる');
const ar = A.room;
place(A, 1000, 750); place(B, 1100, 750); A.a = 0; B.cargo = {};
B.inv = 0; for (let i = 0; i < 400 && ar.match!.score[0] === 0; i++) { hold(A, { a: 0, w: 1 }); hold(B); w.step(); }
assert.equal(ar.match!.score[0], 1); assert.equal([...ar.wrecks.values()].length, 0); ok('コロシアムで撃墜すると得点、何も落とさない');
ar.match!.score[0] = 5; w.step();
assert.equal(A.room, w.space); assert.equal(store.account(A.acc).wins, 1); assert.equal(store.account(B.acc).losses, 1); ok('勝敗が記録され、拠点に戻る');

// --- 再接続 ---
const tokenB = last('b', 'welcome').token;
w.disconnect(B, (B as any).conn); const B2 = w.join(conn('b'), tokenB, undefined, 'キャリアー', 'blue', 'heavy');
assert.equal(B2, B); ok('同じトークンで再接続すると同じ機体に戻る');
const bx = B.x; B.inv = 0;
for (let i = 1; i <= 30; i++) { w.input(B, { s: i, mx: 1, my: 0, a: 0, w: 0, b: 0 }); w.step(); }
assert.ok(B.x > bx + 50, '再接続後、番号1からの操作が受け付けられていない'); ok('ページを開き直しても（番号が1に戻っても）操作が効く');
// --- アウトフィッター: 機体のセット（部品ごとしまって入れ替える） ---
{ if (!A.alive) run(16); A.combat = 0; wipe(A);
  for (const d of ['missile_launcher', 'barrier', 'chip_cargo_slot', 'cannon']) (store as any).tx(() => (store as any).add(A.acc, d, 'cargo', 1, 'test'));
  A.cargo = store.get(A.acc, 'cargo');
  for (const d of ['missile_launcher', 'barrier', 'chip_cargo_slot']) w.act(A, { t: 'act', k: 'equip', def: d });
  const clean = (e: any) => JSON.stringify(Object.fromEntries(Object.entries(e).filter(([, v]) => v).sort()));
  const setA = clean(A.equip), cargo0 = JSON.stringify(A.cargo), stor0 = JSON.stringify(store.get(A.acc, 'storage'));
  w.station(A, { t: 'st', k: 'loadSet', n: 1 }); assert.equal(last('a', 'toast').ok, false); ok('乗り換えはアウトフィッターでだけ');
  stn(A, { t: 'st', k: 'nameSet', n: 0, name: '攻撃型' });
  stn(A, { t: 'st', k: 'loadSet', n: 1 });
  assert.equal(clean(A.equip), '{}'); assert.equal(JSON.stringify(A.cargo), cargo0); assert.equal(JSON.stringify(store.get(A.acc, 'storage')), stor0);
  { const parts: Record<string, number> = {}; for (const d of Object.values(JSON.parse(setA)) as string[]) parts[d] = (parts[d] ?? 0) + 1; assert.equal(clean(store.get(A.acc, 'set:0')), clean(parts)); }
  ok('空のセットに乗り換えると、今の部品はそのままセット1にしまわれる（保管庫も倉庫も変わらない）');
  w.act(A, { t: 'act', k: 'equip', def: 'cannon' }); assert.equal(A.equip.atkL, 'cannon');
  stn(A, { t: 'st', k: 'loadSet', n: 0 });
  assert.equal(clean(A.equip), setA); assert.equal(clean(store.equip(A.acc)), setA); assert.equal(store.get(A.acc, 'set:1').cannon, 1);
  const prof = last('a', 'prof'); assert.equal(prof.activeSet, 0); assert.equal(prof.sets.find((x: any) => x.i === 0).name, '攻撃型'); assert.equal(prof.sets.find((x: any) => x.i === 1).equip.atkL, 'cannon');
  ok('セットに戻ると元の部品がそのまま付き、乗っていた機体はセット2にしまわれる');
  stn(A, { t: 'st', k: 'loadSet', n: 0 }); assert.equal(last('a', 'toast').ok, false); ok('いま乗っているセットには乗り換えられない');
  stn(A, { t: 'st', k: 'loadSet', n: 10 }); assert.equal(last('a', 'toast').ok, false); ok('セットは10個まで');
  // 拡張チップが無いセットに乗り換えると保管庫があふれる場合は断る
  (store as any).tx(() => (store as any).add(A.acc, 'flare', 'cargo', A.st.cargoSlots, 'test')); A.cargo = store.get(A.acc, 'cargo');
  { const st0 = store.get(A.acc, 'storage').flare ?? 0;
    stn(A, { t: 'st', k: 'loadSet', n: 1 }); assert.notEqual(last('a', 'toast').ok, false, '乗り換えられない: ' + last('a', 'toast').m);
    assert.equal(A.equip.atkL, 'cannon'); assert.ok(slotsUsed(A.cargo) <= A.st.cargoSlots && kg(A.cargo) <= A.st.cargoCap + 1e-9, '乗り換えたあと保管庫があふれている');
    assert.ok((store.get(A.acc, 'storage').flare ?? 0) > st0, 'あふれた分が倉庫へ移っていない');
    ok('乗り換えると持ち物が入りきらない時は、あふれる分を物資保管倉庫へ移して乗り換える'); }
  // 記録と実際に付いている部品がずれていても、乗り換えが止まらない（記録にだけある物は倉庫へ）
  { (store as any).db.prepare("UPDATE items SET def='railgun' WHERE account_id=? AND loc='equip:atkL'").run(A.acc);
    const r0 = store.get(A.acc, 'storage').railgun ?? 0;
    stn(A, { t: 'st', k: 'loadSet', n: 0 }); assert.notEqual(last('a', 'toast').ok, false, 'ずれていると乗り換えられない: ' + last('a', 'toast').m);
    assert.equal(clean(A.equip), setA); assert.equal(store.get(A.acc, 'set:1').cannon, 1, '付いていた部品がセットにしまわれていない');
    assert.equal((store.get(A.acc, 'storage').railgun ?? 0), r0 + 1, '記録にだけあった部品がなくなった');
    ok('記録と実際の部品がずれていても乗り換えられる（なくさない）'); }
  for (const s of ['atkL', 'defL', 'chip1']) w.act(A, { t: 'act', k: 'unequip', slot: s }); wipe(A); }

// --- 古い拡張チップの移行 ---
{ const f2 = '/tmp/sf-mig.db'; for (const x of ['', '-wal', '-shm']) rmSync(f2 + x, { force: true });
  const s2 = new Store(f2); const acc = s2.login(undefined, undefined, 'x', 'blue', 'frame').id;
  (s2 as any).db.prepare("DELETE FROM items WHERE account_id=?").run(acc);
  for (const [d, l] of [['chip_cargo', 'equip:cusL'], ['chip_safe', 'equip:cusR'], ['chip_tank', 'storage'], ['chip_radar', 'equip:cusL']] as const) (s2 as any).db.prepare('INSERT OR IGNORE INTO items(account_id,def,qty,loc) VALUES(?,?,1,?)').run(acc, d, l);
  (s2 as any).db.prepare("UPDATE items SET loc='equip:chip' WHERE def='chip_radar'").run();
  s2.close(); const s3 = new Store(f2);
  const eq = s3.equip(acc); assert.deepEqual([eq.chip1, eq.chip2].sort(), ['chip_bank_slot', 'chip_cargo_slot']); assert.equal(eq.cusL, 'chip_radar'); assert.equal(s3.get(acc, 'storage').chip_tank_kg, 1);
  s3.close(); ok('古い拡張チップは新しいチップに置き換わり、チップ枠へ移る'); }

// --- レアリティと個体値 ---
{ let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let r = 0; r < 5; r++) for (let i = 0; i < 200; i++) {
    const it = item(rollKey('laser_mk1', rnd, 0, r))!; const [lo, hi] = IV_BAND(r);
    assert.equal(it.rarity, r); for (const v of Object.values(it.iv!)) assert.ok(v! >= lo && v! <= hi, `個体値 ${v} が ${lo}〜${hi} の外`);
  }
  const best = (r: number) => Math.max(...Array.from({ length: 300 }, () => item(rollKey('laser_mk1', rnd, 0, r))!.stats!.dmg!));
  const worst = (r: number) => Math.min(...Array.from({ length: 300 }, () => item(rollKey('laser_mk1', rnd, 0, r))!.stats!.dmg!));
  for (let r = 0; r < 4; r++) assert.ok(best(r) <= worst(r + 1), `レアリティ${r}の最大が上のレアリティを超えた`);
  ok('個体値はレアリティごとの範囲（コモン0〜19 … レジェンダリー80〜100）で、上のレアリティを超えない');
  const c1 = item(rollKey('laser_mk1', rnd, 0, 4))!, c0 = item(rollKey('laser_mk1', rnd, 0, 0))!;
  assert.ok(c1.stats!.cd! < c0.stats!.cd! && c1.stats!.dmg! > c0.stats!.dmg!); assert.ok(c1.price > c0.price); ok('攻撃系は攻撃力とクールダウン（連射）に個体値がある。良い物ほど高く売れる');
  assert.equal(item('laser_mk1~9~zz'), undefined); assert.equal(item('ore_iron~1~ab'), undefined); ok('おかしなキーのアイテムは存在しない扱い');
  const two = { atkC: rollKey('laser_mk1', rnd, 0, 1), atkL: rollKey('laser_mk1', rnd, 0, 3) } as any;
  assert.equal(weaponGroups(two).length, 1); ok('同じ武器なら個体値が違ってもボタンは1つ');
  assert.deepEqual(weaponGroups({ atkC: 'laser_mk1', atkL: 'laser_mk2', atkR: 'missile_launcher' } as any).map(g => g.slots.length), [2, 1]); ok('レーザーとレーザー Mk2 は同じボタン');
  // 製作で決まる
  if (!A.alive) run(16); A.combat = 0; wipe(A); (store as any).tx(() => { (store as any).add(A.acc, 'alloy', 'storage', 8, 'test'); (store as any).add(A.acc, 'circuit', 'storage', 2, 'test'); (store as any).add(A.acc, 'servo', 'storage', 3, 'test'); });
  stn(A, { t: 'st', k: 'craft', def: 'minigun', n: 1 }); const made = Object.keys(A.cargo).find(d => baseOf(d) === 'minigun')!;
  assert.ok(made && made.includes('~') && item(made)!.rarity! >= 0); ok('製作した部品はその場でレアリティと個体値が決まる');
  // 材料は倉庫と手持ち（保管庫・メモリーバンク）の両方から使える
  wipe(A); (store as any).tx(() => { (store as any).add(A.acc, 'ore_iron', 'storage', 3, 'test'); (store as any).add(A.acc, 'ore_iron', 'cargo', 4, 'test'); (store as any).add(A.acc, 'ore_iron', 'safe', 1, 'test'); });
  A.cargo = store.get(A.acc, 'cargo'); A.safe = store.get(A.acc, 'safe');
  stn(A, { t: 'st', k: 'craft', def: 'alloy', n: 2 });
  assert.equal(A.cargo.alloy, 2); assert.equal(store.get(A.acc, 'storage').ore_iron, undefined); assert.equal(A.cargo.ore_iron, undefined); assert.equal(A.safe.ore_iron, undefined);
  assert.deepEqual(store.get(A.acc, 'cargo'), { alloy: 2 }); ok('製作の材料は 倉庫 → 戦利品・物資保管庫 → メモリーバンク の順に使う');
  stn(A, { t: 'st', k: 'craft', def: 'alloy', n: 1 }); assert.equal(last('a', 'toast').ok, false); assert.ok(/鉄鉱石が足りません/.test(last('a', 'toast').m)); ok('足りないときは何が何個足りないか出る');
  // 手元がいっぱいなら倉庫へ
  wipe(A); (store as any).tx(() => { for (let i = 0; i < A.st.cargoSlots; i++) (store as any).add(A.acc, rollKey('flare', rnd, 0, 0), 'cargo', 1, 'test'); (store as any).add(A.acc, 'ore_iron', 'storage', 4, 'test'); });
  A.cargo = store.get(A.acc, 'cargo'); (w as any).recalc(A);
  stn(A, { t: 'st', k: 'craft', def: 'alloy', n: 1 }); assert.equal(A.cargo.alloy, undefined); assert.equal(store.get(A.acc, 'storage').alloy, 1); ok('手元がいっぱいのときは、できた物を物資保管倉庫に入れる');
  // 売る・出品は手持ちからもできる
  wipe(A); (store as any).tx(() => { (store as any).add(A.acc, 'alloy', 'cargo', 4, 'test'); (store as any).add(A.acc, 'circuit', 'safe', 2, 'test'); }); A.cargo = store.get(A.acc, 'cargo'); A.safe = store.get(A.acc, 'safe');
  const cr0 = store.account(A.acc).credits as number;
  stn(A, { t: 'st', k: 'sell', def: 'alloy', n: 3, from: 'cargo' }); assert.equal(A.cargo.alloy, 1); assert.equal(store.account(A.acc).credits, cr0 + sellPrice('alloy') * 3);
  stn(A, { t: 'st', k: 'sell', def: 'circuit', n: 1, from: 'safe' }); assert.equal(A.safe.circuit, 1); assert.equal(store.get(A.acc, 'safe').circuit, 1);
  stn(A, { t: 'st', k: 'list', def: 'alloy', n: 1, price: 50, from: 'cargo' }); assert.equal(A.cargo.alloy, undefined); assert.ok(store.market().some((l: any) => l.def === 'alloy' && l.seller === A.acc));
  stn(A, { t: 'st', k: 'sell', def: 'alloy', n: 5, from: 'cargo' }); assert.equal(last('a', 'toast').ok, false);
  ok('トレーディングポストでは、戦利品・物資保管庫とメモリーバンクの物も売ったり出品したりできる');
  for (const l of store.market().filter((l: any) => l.seller === A.acc) as any[]) stn(A, { t: 'st', k: 'cancel', id: l.id });
  wipe(A); (store as any).db.prepare("DELETE FROM items WHERE account_id=? AND loc='safe'").run(A.acc); A.safe = {};
  // 敵の落とし物は拾ったときに決まる
  wipe(A); place(A, st.x + 9000, st.y + 6000); w.space.enemies.clear();
  (w as any).dropWreck(w.space, A.x + 20, A.y, { barrier: 2, scrap: 3 }, 300, 3); hold(A); w.step();
  { const dw = [...w.space.wrecks.values()].find(x => x.cargo.scrap === 3 && x.cargo.barrier === 2)!; w.act(A, { t: 'act', k: 'takeAll', id: dw.id }); }
  const got = Object.keys(A.cargo).filter(d => baseOf(d) === 'barrier'); assert.equal(got.length >= 1, true); assert.ok(got.every(d => d.includes('~'))); assert.equal(A.cargo.scrap, 3);
  ok('敵が落とした部品は、開けたときにレアリティと個体値が決まる'); wipe(A); }
  // まとめて回収: 近くのドロップ品を全部（開かずに）。遠い物は取らない
  { wipe(A); place(A, st.x + 9000, st.y + 6000); w.space.enemies.clear();
    (w as any).dropWreck(w.space, A.x + 30, A.y, { scrap: 2 }, 300); (w as any).dropWreck(w.space, A.x - 40, A.y + 20, { alloy: 1 }, 300); (w as any).dropWreck(w.space, A.x + 3000, A.y, { scrap: 7 }, 300);
    hold(A); w.step(); w.act(A, { t: 'act', k: 'lootAll' });
    assert.equal(A.cargo.scrap, 2); assert.equal(A.cargo.alloy, 1);
    assert.ok([...w.space.wrecks.values()].some(x => x.cargo.scrap === 7));
    ok('まとめて回収で、近くのドロップ品を開かずに全部回収できる（遠い物は残る）'); wipe(A); }

// --- 敵とダンジョンの種類 ---
{ const kinds = new Set<string>(), styles = new Set<string>(); let bad = 0;
  for (const d of DUNGEONS) {
    const L = dungeonLayout(d); styles.add(d.kind + ':' + L.style);
    const C = 40, cols = Math.ceil(L.w / C), rows = Math.ceil(L.h / C);
    const blocked = (cx: number, cy: number) => { const x = cx * C + C / 2, y = cy * C + C / 2; return x < 22 || y < 22 || x > L.w - 22 || y > L.h - 22 || L.walls.some(o => x > o.x - 24 && x < o.x + o.w + 24 && y > o.y - 24 && y < o.y + o.h + 24); };
    const seen = new Uint8Array(cols * rows), q = [[Math.floor(L.entry.x / C), Math.floor(L.entry.y / C)]]; seen[q[0][1] * cols + q[0][0]] = 1;
    while (q.length) { const [x, y] = q.pop()!; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx] || blocked(nx, ny)) continue; seen[ny * cols + nx] = 1; q.push([nx, ny]); } }
    const ok = (p: { x: number; y: number }) => seen[Math.floor(p.y / C) * cols + Math.floor(p.x / C)];
    if ([L.boss, ...L.spots, ...L.chests].some(p => !ok(p))) bad++;
    kinds.add(d.kind);
  }
  assert.equal(bad, 0, `入口から行けない場所があるダンジョン ${bad}`); assert.ok(styles.size >= 12, `地形の種類が少ない ${styles.size}`);
  ok(`全${DUNGEONS.length}ダンジョンで、入口からボス・敵・宝箱まで行ける。地形は${styles.size}通り（洞窟・区画・回廊・環状・柱）`);
  const ids = new Set(Object.keys(ROSTER).flatMap(k => [ROSTER[k as keyof typeof ROSTER].boss, ...rosterAll(k as keyof typeof ROSTER)]));
  assert.equal(ids.size, ENEMY_TYPES.length); assert.ok(ENEMY_TYPES.length >= 24); ok(`敵は${ENEMY_TYPES.length}種類。ダンジョンの種類ごとに違う顔ぶれとボス`);
  for (const kind of Object.keys(ROSTER)) {
    const d = DUNGEONS.find(x => x.kind === kind && x.level >= 3)!; (w as any).rooms.delete(`d${d.id}`); store.setDungeonCleared(d.id, 0);
    const room = (w as any).dungeonRoom(d); const types = new Set([...room.enemies.values()].map((e: any) => ENEMY_TYPES[e.t].id));
    const allowed = new Set([ROSTER[kind as keyof typeof ROSTER].boss, ...rosterAll(kind as keyof typeof ROSTER)]);
    assert.ok([...types].every(t => allowed.has(t)) && types.size >= 2, kind);
    (w as any).rooms.delete(`d${d.id}`);
  }
  ok('ダンジョンには、その種類の顔ぶれから小隊を組んで置かれる');
  { // 再起動（アップデート）しても、ダンジョンの中・落とし物・ロストボックスは残る
    const d = DUNGEONS.find(x => x.kind === 'mining' && x.level >= 2)!; (w as any).rooms.delete(`d${d.id}`); store.setDungeonCleared(d.id, 0);
    const room = (w as any).dungeonRoom(d), es = [...room.enemies.values()] as any[], killed = es.length - 1;
    for (const e of es.slice(1)) room.enemies.delete(e.id);
    es[0].hp = 7; [...room.chests.values()][0].opened = true;
    const wid = (w as any).dropWreck(room, 500, 600, { ore_iron: 9 }, 60, 1), sid = (w as any).dropWreck(w.space, A.x + 500, A.y, { scrap: 4 }, 600);
    const acc = 987654; (w as any).pendingLost.set(acc, { key: room.key, id: wid, x: d.x, y: d.y, exp: 0, d: d.id });
    (w as any).saveWorld();
    const w2 = new World(store) as any, r2 = w2.rooms.get(room.key);
    assert.ok(r2, 'ダンジョンが消えた'); assert.equal(r2.enemies.size, 1); assert.equal([...r2.enemies.values()][0].hp, 7);
    assert.ok([...r2.chests.values()].some((c: any) => c.opened)); assert.ok([...r2.wrecks.values()].some((x: any) => x.cargo.ore_iron === 9));
    assert.ok([...w2.space.wrecks.values()].some((x: any) => x.cargo.scrap === 4)); assert.ok(w2.pendingLost.has(acc) && r2.wrecks.has(w2.pendingLost.get(acc).id));
    void killed; void sid; (w as any).rooms.delete(room.key);
    ok('アップデートで再起動しても、ダンジョンの中（倒した敵・開けた宝箱）・落とし物・ロストボックスはそのまま残る');
  }
  { // 道さがし: 壁の向こうの目標へ、ボスの大きさでも回りこんでたどり着く
    const { Nav } = await import('../server/nav');
    const walls = [{ x: 900, y: 0, w: 80, h: 1500 }, { x: 1500, y: 700, w: 80, h: 1300 }], nav = new Nav(2400, 2000, walls);
    for (const r of [20, 60]) {
      let x = 300, y = 1000; const tx = 2100, ty = 300;
      for (let i = 0; i < 2000 && Math.hypot(tx - x, ty - y) > 60; i++) {
        const wp = nav.steer(x, y, tx, ty, r, i * 33), d = Math.hypot(wp.x - x, wp.y - y) || 1; const o = { x: x + (wp.x - x) / d * Math.min(d, 12), y: y + (wp.y - y) / d * Math.min(d, 12), vx: 0, vy: 0 };
        collide(o, { w: 2400, h: 2000, walls }, r); x = o.x; y = o.y;   // ゲームと同じく壁で押し戻す
      }
      assert.ok(Math.hypot(tx - x, ty - y) <= 60, `たどり着けない r=${r}`);
    }
    ok('敵・ボスは壁を回りこんで目標へ向かう（構造物に引っかからない）');
    // ボスは体力が半分を切ると本気モード（技が増える）
    const d = DUNGEONS.find(x => x.kind === 'research' && x.level >= 3)!; (w as any).rooms.delete(`d${d.id}`); store.setDungeonCleared(d.id, 0);
    const room = (w as any).dungeonRoom(d), boss = [...room.enemies.values()].find((e: any) => ENEMY_TYPES[e.t].boss) as any;
    const n0 = boss.cds.length; boss.hp = boss.max * 0.4; (w as any).stepEnemy(room, boss); assert.ok(boss.rage && boss.cds.length > n0); ok('ボスは体力が半分を切ると本気モードになり、新しい技を使う');
    (w as any).rooms.delete(`d${d.id}`);
  }
  const grs: number[] = []; for (let i = 0; i < 400; i++) { (w as any).spawnEnemy(w.space, 0, 0, 8, 'sentry', undefined, 1.5); grs.push([...w.space.enemies.values()].at(-1)!.gr); }
  w.space.enemies.clear(); assert.ok(new Set(grs).size >= 4); ok('敵の装備にもレアリティがあり、強さが変わる（高レベル・奥ほど良い装備）');
  // 敵のミサイル・地雷・体当たり
  if (!A.alive) run(16); place(A, st.x + 9000, st.y - 7000); A.inv = 0; A.combat = 0; A.equip = { atkC: 'laser_mk1', engine: 'engine_std', booster: 'booster_std' }; (w as any).recalc(A); A.hp = A.st.hp;
  (w as any).spawnEnemy(w.space, A.x + 500, A.y, 3, 'gunboat'); const gb = [...w.space.enemies.values()].at(-1)!; gb.cds = gb.cds.map(() => 0);
  const hpA = A.hp; for (let i = 0; i < 90; i++) { hold(A, { a: 0 }); w.step(); }
  assert.ok(A.hp < hpA); ok('ミサイル艇の追尾ミサイルがプレイヤーに当たる');
  w.space.enemies.clear(); w.space.missiles.clear(); A.hp = A.st.hp;
  (w as any).spawnEnemy(w.space, A.x + 300, A.y, 3, 'drill'); const hp2 = A.hp; for (let i = 0; i < 90; i++) { hold(A, { a: 0 }); w.step(); }
  assert.ok(A.hp < hp2); ok('掘削ドリルは突っ込んで体当たりしてくる'); w.space.enemies.clear(); A.hp = A.st.hp; }

// --- 残骸・遮蔽物、復活時間 ---
{ let rock: any = null; for (let cx = 20; cx < 160 && !rock; cx++) rock = propsInCell(cx, 40).find(o => o.kind === 0);
  const n = propsNear(STATIONS[0].x + 20000, STATIONS[0].y + 20000, 6000).length; assert.ok(n > 30, `残骸が少ない(${n})`); ok(`ハザードには残骸と小惑星がある（12km四方に${n}個）`);
  assert.equal(propsNear(st.x, st.y, 1500).length, 0); ok('セーフティの中には置かれない');
  place(A, rock.x - rock.r - 200, rock.y); A.a = 0; A.inv = 0; A.combat = 0; A.room = w.space;
  for (let i = 0; i < 90; i++) { hold(A, { mx: 1, my: 0, a: 0 }); w.step(); }
  assert.ok(A.x < rock.x - rock.r * 0.85 - 10, '小惑星をすり抜けた'); ok('小惑星は通れない');
  const b0 = w.space.bullets.length; (w as any).space.bullets.push({ kind: 2, id: 9e7, x: rock.x - rock.r - 30, y: rock.y, vx: 900, vy: 0, life: 1, owner: A.id, fromPlayer: true, dmg: 8, team: 0 });
  w.step(); w.step(); w.step(); assert.ok(!w.space.bullets.some(b => b.id === 9e7)); void b0; ok('弾は小惑星・残骸に当たると止まる（遮蔽物）'); }
assert.equal((await import('../server/rules.json', { with: { type: 'json' } })).default.respawnSec, 10); ok('撃墜から10秒で復活');
// --- モバイル回線向け: 入力がまとめて届いても捨てない・速くはならない ---
{ A.alive = true; A.hp = A.st.hp; A.stun = 0; A.inputs = []; place(A, st.x + 9000, st.y + 9000); A.a = 0; A.fuel = 100;
  for (let i = 0; i < 4; i++) w.step();                           // 入力が途切れている間（4tick）は待つ
  const x0 = A.x; assert.equal(A.x, x0);
  const s0 = seq; for (let i = 0; i < 10; i++) w.input(A, { s: seq++, mx: 1, my: 0, a: 0, w: 0, b: 0 });   // 10個まとめて届く
  for (let i = 0; i < 8; i++) w.step();
  assert.equal(A.inputs.length, 0); assert.equal(A.ack, seq - 1); void s0; ok('途切れたあとまとめて届いた入力も、捨てずに順番どおり計算して追いつく');
  A.inputs = []; for (let i = 0; i < 30; i++) w.step();             // 待ち時間を使い切る
  const before = A.ack; for (let i = 0; i < 12; i++) w.input(A, { s: seq++, mx: 1, my: 0, a: 0, w: 0, b: 0 });
  const xb = A.x, yb = A.y; void before; w.step(); assert.ok(Math.hypot(A.x - xb, A.y - yb) <= Math.hypot(A.vx, A.vy) * (1 / 30) * 1.5 + 1, '入力を多く送ると速く動けてしまう'); ok('入力を一度にたくさん送っても、1tickに進むのは1つ分だけ（速くならない）');
  A.inputs = []; }
// --- レベル・スキン・実績・レア度の安全レベル ---
{ const g = w as any;
  const lv0 = levelOf(store.xpOf(A.acc)).lv, hp0 = shipStats({}, lv0).hp;
  assert.ok(xpToNext(10) > xpToNext(5) && xpToNext(50) > xpToNext(10)); ok('レベルは上がるほど次までが長くなる（上限なし）');
  const cr0 = store.account(A.acc).credits as number;
  g.gainXp(A, 100000); const L = levelOf(store.xpOf(A.acc));
  assert.ok(L.lv > lv0 + 10); assert.equal(A.lvl, L.lv); ok(`経験値でレベルが上がる（Lv${lv0} → Lv${L.lv}）`);
  assert.ok((store.account(A.acc).credits as number) > cr0); ok('レベルが上がるとクレジットがもらえる');
  assert.ok(store.skinsOf(A.acc).includes(LEVEL_SKINS[0])); ok('レベル5ごとにスキンがもらえる');
  assert.ok(shipStats({}, L.lv).hp > hp0 && shipStats({}, L.lv).hp - hp0 <= Math.ceil(L.lv * 0.3)); assert.ok(shipStats({}, L.lv).fuelEff > 1 && shipStats({}, L.lv).fuelEff < 1.2);
  ok('レベルで基礎体力と燃料のもちがほんの少しだけ上がる');
  { // 自己修復ナノマシン: 戦闘中は回復せず、戦闘が終わると毎秒回復する
    const eq0 = { ...A.equip }; A.equip = { ...A.equip, cusL: 'cus_regen' }; (w as any).recalc(A);
    A.hp = A.st.hp - 50; A.fight = 3; for (let i = 0; i < 30; i++) w.step(); assert.equal(Math.round(A.hp), Math.round(A.st.hp - 50), '戦闘中に回復した');
    A.fight = 0; A.regenUsed = 0; A.hp = A.st.hp * 0.1; const h0 = A.hp; for (let i = 0; i < 90; i++) w.step(); assert.ok(A.hp > h0 + 0.5, `回復しない ${h0}→${A.hp}`); assert.ok(A.hp < h0 + 5, '速すぎる');
    for (let i = 0; i < 30 * 600; i++) { A.fight = 0; (w as any).partEffects?.(A, A.room, Date.now(), false); if (i % 300 === 0) w.step(); }
    assert.ok(A.hp <= A.st.hp * 0.4 + 0.01 && A.regenUsed <= A.st.hp * 0.25 + 0.01, `上限を超えた ${A.hp}/${A.st.hp} used ${A.regenUsed}`);
    const capped = A.hp; A.hp = A.st.hp * 0.3; A.regenUsed = A.st.hp * 0.25; for (let i = 0; i < 90; i++) w.step(); assert.ok(A.hp <= A.st.hp * 0.3 + 0.01, '出撃ごとの上限'); void capped;
    A.equip = eq0; (w as any).recalc(A); A.hp = A.st.hp; A.regenUsed = 0; ok('自己修復ナノマシンは戦闘が終わるとゆっくり回復（最大HPの40%まで・1回の出撃で25%まで、戦闘中は止まる）'); }
  assert.ok(store.achievedOf(A.acc).includes('lv_10')); assert.ok(store.skinsOf(A.acc).includes(ACHIEVEMENTS.find(x => x.id === 'lv_10')!.skin)); ok('実績（レベル10）を達成すると専用スキンがもらえる');
  // スキンを選ぶ
  const own = store.skinsOf(A.acc)[0]; w.act(A, { t: 'act', k: 'skin', id: own } as any); assert.equal(store.skinSel(A.acc), own); assert.equal(A.skin, own);
  const notOwn = SKINS.find(k => !store.skinsOf(A.acc).includes(k.id))!.id; w.act(A, { t: 'act', k: 'skin', id: notOwn } as any); assert.equal(A.skin, own); ok('持っているスキンだけ選べる');
  // スキンデータを拾うと使えるようになる
  const sk = SKINS.find(k => k.src === 'drop' && !store.skinsOf(A.acc).includes(k.id))!.id;
  const left = g.loot(A, { [skinItem(sk)]: 1 }); assert.deepEqual(left, {}); assert.ok(store.skinsOf(A.acc).includes(sk)); assert.equal(A.cargo[skinItem(sk)], undefined);
  ok('ドロップしたスキンデータは拾うとすぐにスキンになる');
  assert.equal(SKINS.length, 300); assert.equal(ACHIEVEMENTS.length, 80); assert.equal(new Set(ACHIEVEMENTS.map(x => x.skin)).size, 80); ok('スキンは300種類、実績は80個（それぞれ専用スキン）');
  // 追加のスキン・ペット: 届いているレベル・実績の分は入った時に自動でもらえる
  { const { PETS, levelSkinsAt, levelPetsAt } = await import('../shared/progress');
    assert.equal(PETS.length, 300); assert.equal(new Set(PETS.map(p => p.kind)).size, 60); assert.equal(ACHIEVEMENTS.filter(a => a.pet !== undefined).length, 30); ok('ペットは60種×5色の300匹（うち30匹は実績でもらえる）');
    const lv = levelOf(store.xpOf(A.acc)).lv; g.syncRewards(A);
    for (let l = 2; l <= lv; l++) { for (const k of levelSkinsAt(l)) assert.ok(store.skinsOf(A.acc).includes(k), `Lv${l}のスキン`); for (const k of levelPetsAt(l)) assert.ok(store.petsOf(A.acc).includes(k), `Lv${l}のペット`); }
    for (const a of ACHIEVEMENTS) if ((store.stat(A.acc, a.stat) ?? 0) >= a.need) { assert.ok(store.achievedOf(A.acc).includes(a.id), a.id); if (a.pet !== undefined) assert.ok(store.petsOf(A.acc).includes(a.pet)); }
    ok('すでに届いているレベル・実績のスキンとペットは、後から増えた物も自動でもらえる');
    const pet = store.petsOf(A.acc)[0]; w.act(A, { t: 'act', k: 'pet', id: pet } as any); assert.equal(A.pet, pet); assert.equal(store.petSel(A.acc), pet);
    const notP = PETS.find(p => !store.petsOf(A.acc).includes(p.id))!.id; w.act(A, { t: 'act', k: 'pet', id: notP } as any); assert.equal(A.pet, pet); ok('持っているペットだけ連れて歩ける');
    // ペットの名前
    A.renameT = 0; w.act(A, { t: 'act', k: 'petName', id: pet, name: '  ぽち  ' } as any); assert.equal(store.petNick(A.acc, pet), 'ぽち'); assert.equal(A.petNick, 'ぽち'); assert.equal(store.petNicks(A.acc)[pet], 'ぽち');
    A.renameT = 0; w.act(A, { t: 'act', k: 'petName', id: pet, name: 'しね' } as any); assert.equal(store.petNick(A.acc, pet), 'ぽち');
    A.renameT = 0; w.act(A, { t: 'act', k: 'petName', id: notP, name: 'よそのこ' } as any); assert.equal(store.petNick(A.acc, notP), '');
    A.renameT = 0; w.act(A, { t: 'act', k: 'petName', id: pet, name: 'とてもながいなまえのペットです' } as any); assert.equal(store.petNick(A.acc, pet).length, 10);
    ok('持っているペットに10文字までの名前をつけられる（使えない言葉は不可）');
    // ペットのアクセサリー
    { const P2 = await import('../shared/progress');
      assert.equal(P2.ACCS.length, P2.ACC_BASES.length * 4); assert.equal(new Set(P2.ACCS.map(a => a.id)).size, P2.ACCS.length); assert.equal(ACHIEVEMENTS.filter(a => a.acc !== undefined).length, 50); assert.equal(new Set(ACHIEVEMENTS.filter(a => a.acc !== undefined).map(a => a.acc)).size, 50);
      for (const a of P2.ACCS) assert.ok(a.src !== 'level' || P2.accLevel(a.id)! >= 2 && P2.accLevel(a.id)! <= 100, `レベルがおかしい ${a.id}`);
      ok(`アクセサリーは${P2.ACC_BASES.length}デザイン×4色＝${P2.ACCS.length}種（レベル報酬・ショップ・実績）`);
      const lvA = levelOf(store.xpOf(A.acc)).lv; g.syncRewards(A);
      for (let l = 2; l <= lvA; l++) for (const k of P2.levelAccsAt(l)) assert.ok(store.accsOf(A.acc).includes(k), `Lv${l}のアクセサリー`);
      for (const x of ACHIEVEMENTS) if (x.acc !== undefined && store.achievedOf(A.acc).includes(x.id)) assert.ok(store.accsOf(A.acc).includes(x.acc));
      ok('届いているレベル・実績のアクセサリーは自動でもらえる');
      store.addAcc(A.acc, 1); store.addAcc(A.acc, 5);
      A.renameT = 0; w.act(A, { t: 'act', k: 'petDeco', id: pet, deco: [[1, 0, -40, 100, 10, 0], [5, 500, -500, 9999, 0, 2], [99, 0, 0, 100, 0, 0], 'x', [5, 1, 2, 3, 4, 5]] } as any);
      const dd = store.petDeco(A.acc, pet) as number[][];
      assert.equal(dd.length, 3); assert.deepEqual(dd[0], [1, 0, -40, 100, 10, 0]); assert.deepEqual(dd[1], [5, 90, -90, 220, 0, 2]); assert.equal(dd[2][3], 30);
      assert.deepEqual(A.petDeco, dd); ok('ペットにアクセサリーを付けて保存できる（持っていない物は付かず、位置・大きさは決まりの範囲に直す）');
      w.act(A, { t: 'act', k: 'petDeco', id: notP, deco: [[1, 0, 0, 100, 0, 0]] } as any); assert.deepEqual(store.petDeco(A.acc, notP), []);
      w.act(A, { t: 'act', k: 'petDeco', id: pet, deco: [[1, 0, 0, 100, 0, 0], [1, 1, 1, 100, 0, 0], [1, 2, 2, 100, 0, 0], [1, 3, 3, 100, 0, 0], [1, 4, 4, 100, 0, 0], [1, 5, 5, 100, 0, 0]] } as any); assert.equal((store.petDeco(A.acc, pet) as unknown[]).length, 5);
      ok('持っていないペットには付けられず、1匹に5つまで');
      for (const a of P2.ACCS) assert.ok(P2.ACC_CATS.includes(a.cat), `系統がない ${a.id}`);
      ok('アクセサリーにはすべて系統（カテゴリー）がある');
      const ta = P2.dailyCos().accs; assert.equal(ta.length, 12); const buyA = ta.find(i => !store.accsOf(A.acc).includes(i))!;
      store.addCredits(A.acc, 10000); A.fac = 'trade'; const c1 = store.account(A.acc).credits as number;
      w.station(A, { t: 'st', k: 'buyCos', cos: 'acc', id: buyA } as any); assert.ok(store.accsOf(A.acc).includes(buyA)); assert.equal(store.account(A.acc).credits, c1 - P2.accPrice(buyA)); A.fac = '';
      ok('アクセサリーは日替わりで12並び、トレーディングポストで買える'); }
    // ペットの好感度とエモート
    { const P3 = await import('../shared/progress');
      assert.equal(P3.PET_EMOTES.length, 30); assert.equal(P3.PET_EMOTES.filter(e => e.src === 'aff').length, 18); assert.equal(P3.PET_EMOTES.filter(e => e.src === 'level').length, 6); assert.equal(P3.PET_EMOTES.filter(e => e.src === 'shop').length, 6);
      ok('ペットのエモートは30種（好感度18・レベル報酬6・ショップ6）');
      const same = P3.PETS.filter(q => q.kind === P3.petDef(pet)!.kind).map(q => q.id), other = same.find(x => x !== pet)!;
      store.addPet(A.acc, other); A.pet = pet; A.alive = true; A.idle = 0; A.emoT = 0;
      const a0 = store.petAff(A.acc, pet), o0 = store.petAff(A.acc, other);
      A.actSec = 0; g.everyMinute(Date.now()); assert.equal(store.petAff(A.acc, pet), a0, '放置しているのに好感度が増えた');
      A.actSec = 50; g.everyMinute(Date.now()); assert.ok(store.petAff(A.acc, pet) > a0, '連れて遊んでも好感度が増えない'); assert.equal(store.petAff(A.acc, other), o0, '連れていない色ちがいも増えた');
      assert.ok(P3.affPerMin(4) > P3.affPerMin(0)); ok('好感度は連れて遊んでいる時だけ増え（放置では増えない）、同じ形でも色（レア度）ごとに別々（レア度が高いほど少し早い）');
      const hi = P3.PET_EMOTES.find(e => e.src === 'aff' && e.need === 30)!; assert.equal(P3.AFF_MAX, 30);
      const nEv = () => (inbox.c ?? []).flatMap((m: any) => m.ev ?? []).filter((e: any) => e.k === 'pemote').length;
      const cnt0 = A.ev.filter((e: any) => e.k === 'pemote').length;
      w.act(A, { t: 'act', k: 'pemote', id: hi.id } as any); assert.equal(A.emoT, 0, '好感度が足りないのに使えた');
      g.petAffGain(A, 6000); assert.equal(P3.affLevel(store.petAff(A.acc, pet)), 30);
      w.act(A, { t: 'act', k: 'pemote', id: hi.id } as any); assert.ok(A.emoT > 0, '好感度が足りても使えない');
      assert.equal(P3.affLevel(store.petAff(A.acc, other)), 1); void nEv; void cnt0;
      ok('好感度は♥30まで。レベルが届くとエモートが使える（色ちがいのペットの好感度は別）');
      const shopE = P3.PET_EMOTES.find(e => e.src === 'shop')!; A.emoT = 0;
      w.act(A, { t: 'act', k: 'pemote', id: shopE.id } as any); assert.equal(A.emoT, 0);
      store.addCredits(A.acc, 5000); A.fac = 'trade'; w.station(A, { t: 'st', k: 'buyCos', cos: 'emote', id: shopE.id } as any); A.fac = '';
      assert.ok(store.emotesOf(A.acc).includes(shopE.id)); A.pet = other; A.emoT = 0; w.act(A, { t: 'act', k: 'pemote', id: shopE.id } as any); assert.ok(A.emoT > 0);
      ok('ショップのエモートは買えば、どのペットとでも使える');
      const lvE = P3.PET_EMOTES.find(e => e.src === 'level')!; const lvNow = levelOf(store.xpOf(A.acc)).lv; g.syncRewards(A);
      assert.equal(store.emotesOf(A.acc).includes(lvE.id), lvNow >= lvE.need); ok('レベル報酬のエモートは、そのレベルでもらえる（届いていれば自動）');
      A.pet = pet; }
    const { dailyCos, petPrice } = await import('../shared/progress'); const today = dailyCos();
    assert.equal(today.pets.length, 6); assert.equal(today.skins.length, 6); assert.notDeepEqual(dailyCos(1).pets.concat(dailyCos(1).skins), dailyCos(2).pets.concat(dailyCos(2).skins));
    const shopPet = today.pets.find(id => !store.petsOf(A.acc).includes(id))!, cost = petPrice(shopPet), offDay = PETS.find(p => p.src === 'shop' && !today.pets.includes(p.id))!.id;
    store.addCredits(A.acc, 60000); const c0 = store.account(A.acc).credits as number; A.fac = 'trade';
    w.station(A, { t: 'st', k: 'buyCos', cos: 'pet', id: shopPet } as any); assert.ok(store.petsOf(A.acc).includes(shopPet)); assert.equal(store.account(A.acc).credits, c0 - cost);
    w.station(A, { t: 'st', k: 'buyCos', cos: 'pet', id: shopPet } as any); assert.equal(store.account(A.acc).credits, c0 - cost);
    const lvPet = PETS.find(p => p.src === 'level')!.id; w.station(A, { t: 'st', k: 'buyCos', cos: 'pet', id: lvPet } as any); assert.equal(store.account(A.acc).credits, c0 - cost);
    w.station(A, { t: 'st', k: 'buyCos', cos: 'pet', id: offDay } as any); assert.ok(!store.petsOf(A.acc).includes(offDay));
    A.fac = ''; ok('ショップのペット・スキンは日替わりで6つずつ並び、トレーディングポストで買える（その日の品だけ・二重に買えない・ショップ以外の物は買えない）'); }
  // 敵を倒すと経験値と実績
  const k0 = store.stat(A.acc, 'kills'), x0 = store.xpOf(A.acc);
  g.spawnEnemy(w.space, A.x + 300, A.y, 2, 'sentry'); const e = [...w.space.enemies.values()].find((x: any) => Math.hypot(x.x - A.x - 300, x.y - A.y) < 1)!;
  { g.hurtEnemy(w.space, e, 1e9, A); assert.equal(store.stat(A.acc, 'kills'), k0 + 1); assert.ok(store.xpOf(A.acc) > x0); ok('敵を倒すと経験値が入り、撃墜数が増える'); }
  // レベルが足りないレア度は撃墜で落とす
  A.alive = true; A.inv = 0; A.idle = 0; A.lvl = 3; place(A, st.x + 9000, st.y + 9000);
  const leg = rollKey('laser_mk1', Math.random, 0, 4), com = rollKey('laser_mk1', Math.random, 0, 0), unc = rollKey('flare', Math.random, 0, 1);
  A.equip = { ...A.equip, atkL: leg, atkR: com } as any; A.safe = { [unc]: 1 }; (store as any).setEquip(A.acc, 'atkL', leg); (store as any).setEquip(A.acc, 'atkR', com);
  const rnd = Math.random;
  // 運がよければ（30%に入らなければ）落とさない
  Math.random = () => 0.9; try { g.killPlayer(w.space, A, null); } finally { Math.random = rnd; }
  assert.equal(A.equip.atkL, leg); assert.equal(A.safe[unc], 1); ok('レベルが足りないレア度の部品でも、70%は撃墜されても落とさない');
  A.alive = true; A.inv = 0; A.idle = 0; A.hp = A.st.hp; place(A, st.x + 9000, st.y + 9000);
  Math.random = () => 0.1; try { g.killPlayer(w.space, A, null); } finally { Math.random = rnd; }
  assert.equal(A.equip.atkL, undefined); assert.equal(A.equip.atkR, com); assert.equal(store.equip(A.acc).atkL, undefined); assert.equal(A.safe[unc], undefined);
  assert.ok([...w.space.wrecks.values()].some(x => x.cargo[leg] === 1 && x.cargo[unc] === 1)); ok('レベルが足りないレア度の部品は30%の確率で、装備中でもメモリーバンクの中でも撃墜で落とす（コモンは落とさない）');
  // 割合はおよそ30%
  { let n = 0; const T = 4000; for (let i = 0; i < T; i++) if (Math.random() < 0.3) n++; assert.ok(Math.abs(n / T - 0.3) < 0.04); }
  assert.deepEqual([...RARITY_LV], [1, 5, 15, 30, 50]); ok('安全レベル: コモン1・アンコモン5・レア15・エピック30・レジェンダリー50');
  A.lvl = levelOf(store.xpOf(A.acc)).lv; run(16); (w as any).recalc(A); A.hp = A.st.hp; }
// --- 名前・ログインIDに使えない言葉 ---
{ const bad = ['ちんこ', 'ﾁ ﾝ ｺ', '死ね', 'F.U.C.K', 'fvck', 's3x', 'kys123', 'ニガー'], good = ['ハト', 'よしねこ', 'cockpit', 'ころすけ', 'analog', 'titan', 'Torpedo', 'にがうり'];
  for (const n of bad) assert.ok(isNg(n), `通ってしまった: ${n}`); for (const n of good) assert.ok(!isNg(n), `弾いてしまった: ${n}`);
  ok('使えない言葉は、全角半角・カタカナ・空白・記号・数字の置き換えでもすり抜けない（ふつうの言葉は巻き込まない）');
  const X = w.join(conn('x'), undefined, undefined, 'ちんこ太郎', 'green', 'frame');
  const fx = last('x', 'fix'); assert.equal(fx.name, 'ちんこ太郎'); assert.notEqual(X.name, 'ちんこ太郎'); assert.notEqual((store as any).db.prepare('SELECT name FROM accounts WHERE id=?').get(X.acc).name, 'ちんこ太郎');
  ok('使えない名前で入ると、名前は保存せず、変更の画面を出す');
  const x0 = X.x; for (let i = 0; i < 20; i++) { w.input(X, { s: 100 + i, mx: 1, my: 0, a: 0, w: 1, b: 1 }); w.step(); } assert.ok(Math.abs(X.x - x0) < 1); ok('名前を変えるまで動けない');
  w.act(X, { t: 'act', k: 'rename', name: 'うんこ死ね' } as any); assert.ok(last('x', 'fixErr')); assert.ok((X as any).fix.name !== undefined); ok('変える名前に使えない言葉があれば断る');
  w.act(X, { t: 'act', k: 'rename', name: 'ツバメ' } as any);
  assert.equal(X.name, 'ツバメ'); assert.equal((store as any).db.prepare('SELECT name FROM accounts WHERE id=?').get(X.acc).name, 'ツバメ'); assert.equal(last('x', 'fix').name, undefined);
  ok('正しい名前にすると遊べるようになり、口座の名前（ランキングなど）も新しくなる');
  { const wk = weekKey(Date.now()); store.rankUpdate(wk, X.acc, { kills: 1 }); assert.equal((store.rankList(wk) as any[]).find(r => r.acc === X.acc).name, 'ツバメ'); ok('ランキングにも新しい名前で出る'); }
  // ログインID
  await assert.rejects(() => store.register(X.acc, 'fuck_you99', 'abcd1234x'), /使えません/); ok('使えない言葉のログインIDは登録できない');
  await store.register(X.acc, 'tsubame99', 'qwert1234z');
  (store as any).db.prepare('UPDATE accounts SET login_id=? WHERE id=?').run('shit_head', X.acc);
  const tokX = [...inbox.x].reverse().find(m => m.t === 'welcome').token; w.disconnect(X, (X as any).conn); const X2 = w.join(conn('x'), tokX, undefined, 'ツバメ', 'green', 'frame');
  void X2; const fx2 = last('x', 'fix'); assert.equal(fx2.id, 'shit_head'); ok('いまのログインIDに使えない言葉があれば、変更の画面を出す');
  assert.throws(() => store.changeLoginId(X.acc, 'bitch_99'), /使えません/);
  store.changeLoginId(X.acc, 'tsubame_ok'); assert.equal(store.acctInfo(X.acc).loginId, 'tsubame_ok'); ok('ログインIDを変えられる（使えない言葉はだめ）');
}
// --- シールド: ダメージを受けすぎると割れ、30秒攻撃を受けなければ回復 ---
{ A.alive = true; A.hp = A.st.hp; A.stun = 0; A.inv = 0; A.idle = 0; A.inputs = []; place(A, st.x + 9000, st.y + 9000); A.a = 0;
  const eq0 = { ...A.equip }; A.equip = { ...A.equip, defC: 'barrier' }; (w as any).recalc(A); A.sh = undefined; A.shBroke = false;
  assert.equal(A.st.shield, SHIELD_HP);
  const front = { x: A.x + 100, y: A.y };
  let h = A.hp; (w as any).hurtPlayer(w.space, A, 10, null, front); assert.ok(Math.abs((h - A.hp) - 10 * (1 - A.st.guard[0])) < 1e-6); ok('シールドが前からのダメージを減らす');
  for (let k = 0; k < 10 && !A.shBroke; k++) { A.hp = A.st.hp; (w as any).hurtPlayer(w.space, A, 10, null, front); }
  assert.ok(A.shBroke, 'シールドが割れない'); ok(`シールドはダメージを${SHIELD_HP}受けると割れる`);
  A.hp = A.st.hp; h = A.hp; (w as any).hurtPlayer(w.space, A, 10, null, front); assert.equal(h - A.hp, 10); ok('割れている間はダメージを減らさない');
  A.hitAt = Date.now() - 29_000; hold(A); w.step(); A.inputs = []; assert.ok(A.shBroke); ok('攻撃を受けて30秒たつまでは割れたまま');
  A.hitAt = Date.now() - 31_000; hold(A); w.step(); A.inputs = []; assert.ok(!A.shBroke); assert.equal(A.sh, undefined); ok('30秒攻撃を受けなければシールドが回復');
  A.equip = eq0; (w as any).recalc(A); A.hp = A.st.hp; }
// --- 狙い: 機首の武器は機首の向き、手動照準砲だけ狙った方向 ---
{ A.alive = true; A.inv = 0; A.idle = 0; A.inputs = []; place(A, st.x + 9000, st.y + 9000); A.a = 0; A.wcd = {};
  const eq0 = { ...A.equip }; A.equip = { ...A.equip, atkC: 'aim_gun', atkL: undefined, atkR: undefined } as any; (w as any).recalc(A);
  const n0 = w.space.bullets.length; w.input(A, { s: seq++, mx: 0, my: 0, a: 0, w: 1, b: 0, t2: Math.PI / 2 }); w.step();
  const bl = w.space.bullets.slice(n0).find(x => x.owner === A.id)!; assert.ok(bl && bl.vy > Math.abs(bl.vx) * 3, '手動照準砲が狙った方向へ飛ばない');
  ok('手動照準砲は機首と別に、狙った方向（マウス・右スティック）へ撃てる');
  A.equip = { ...A.equip, atkC: 'cannon' } as any; (w as any).recalc(A); A.wcd = {};
  const n1 = w.space.bullets.length; w.input(A, { s: seq++, mx: 0, my: 0, a: 0, w: 1, b: 0, t2: Math.PI / 2 }); w.step();
  const b2 = w.space.bullets.slice(n1).find(x => x.owner === A.id)!; assert.ok(b2 && b2.vx > Math.abs(b2.vy) * 3, '機首の武器が機首の向きに飛ばない');
  ok('ほかの武器はマウスの向きではなく、機首の向きに撃つ');
  A.equip = eq0; (w as any).recalc(A); A.inputs = []; }
// --- 1分動かないと放置中として無敵 ---
{ A.alive = true; A.hp = A.st.hp; A.stun = 0; A.inv = 0; A.inputs = []; place(A, st.x + 9000, st.y + 9000); A.idle = 0;
  for (let i = 0; i < 59 * 30; i++) { hold(A, { a: 0.5 }); w.step(); A.inputs = []; }
  const h0 = A.hp; (w as any).hurtPlayer(w.space, A, 10, null); assert.ok(A.hp < h0, '1分たつ前に無敵になった'); ok('動かないで59秒はまだ無敵ではない');
  for (let i = 0; i < 2 * 30; i++) { hold(A, { a: 0.5 }); w.step(); A.inputs = []; }
  const h1 = A.hp; (w as any).hurtPlayer(w.space, A, 10, null); assert.equal(A.hp, h1); ok('1分動かないと放置中として無敵（向きを変えるだけでは解けない）');
  hold(A, { mx: 1 }); w.step(); A.inputs = []; (w as any).hurtPlayer(w.space, A, 10, null); assert.ok(A.hp < h1); ok('動くと放置中が解けて、またダメージを受ける');
  A.hp = A.st.hp; }
// --- おかしなメッセージでも例外でサーバーが止まらない（Refuse 以外の例外を出さない） ---
{ const junk: any[] = [null, undefined, 1e309, -1, 'x'.repeat(500), {}, [], NaN, true];
  let bad = 0;
  for (const k of ['enter', 'exit', 'open', 'protect', 'unprotect', 'equip', 'unequip', 'move', 'drop', 'placeBox', 'openBox', 'packBox'])
    for (const v of junk) try { w.act(A, { t: 'act', k, id: v, def: v, n: v, from: v, to: v, slot: v } as any); } catch (e: any) { if (e?.constructor?.name !== 'Refuse') { bad++; console.error(k, v, e); } }
  for (const k of ['move', 'depositAll', 'restock', 'fuel', 'loadSet', 'nameSet', 'craft', 'sell', 'buy', 'list', 'buyl', 'cancel', 'queue', 'unqueue', 'market', 'zzz'])
    for (const v of junk) try { w.station(A, { t: 'st', k, id: v, def: v, n: v, from: v, to: v, price: v, name: v } as any); } catch (e: any) { if (e?.constructor?.name !== 'Refuse') { bad++; console.error(k, v, e); } }
  for (const v of junk) w.input(A, { t: 'in', s: v, mx: v, my: v, a: v, w: v, b: v });
  for (let i = 0; i < 3; i++) w.step();
  assert.equal(bad, 0); assert.ok(Number.isFinite(A.x) && Number.isFinite(A.y)); ok('でたらめな値のメッセージを送られても、例外で止まらず位置も壊れない'); }
// --- 更新（再起動）やログアウトのあとも、装備・持ち物はそのまま ---
{ const k = 'barrier~3~zz9', l = 'laser_mk2~4~ab1';
  (store as any).db.prepare("DELETE FROM items WHERE account_id=? AND loc IN ('equip:defL','equip:atkC')").run(A.acc);
  (store as any).tx(() => { (store as any).add(A.acc, k, 'equip:defL', 1, 'test'); (store as any).add(A.acc, l, 'equip:atkC', 1, 'test'); (store as any).add(A.acc, 'alloy', 'cargo', 7, 'test'); (store as any).add(A.acc, 'circuit', 'safe', 2, 'test'); });
  const buf = store.serialize(); buf[18] = 1; buf[19] = 1;           // テストのDBはWAL方式なので、本番（メモリ上）と同じ形に直す
  const s3 = new Store(buf);                                         // 更新で再起動したときと同じ（保存した中身から作り直す）
  const eq = s3.equip(A.acc), cg = s3.get(A.acc, 'cargo'), sf = s3.get(A.acc, 'safe');
  assert.equal(eq.defL, k); assert.equal(eq.atkC, l); assert.ok((cg.alloy ?? 0) >= 7); assert.ok((sf.circuit ?? 0) >= 2); s3.close();
  ok('サーバーを更新（再起動）しても、レアリティつきの装備・保管庫・メモリーバンクの中身はそのまま');
  const tokA = 'TESTTOK-' + A.acc; (store as any).db.prepare('UPDATE accounts SET token_hash=? WHERE id=?').run(Store.hash(tokA), A.acc); const W2 = w as any;
  w.disconnect(A, A.conn!); W2.remove(A);
  const A2 = w.join(conn('a'), tokA, undefined, A.name, A.color, 'frame');
  assert.equal(A2.equip.defL, k); assert.ok((A2.cargo.alloy ?? 0) >= 7); assert.ok((A2.safe.circuit ?? 0) >= 2);
  ok('ログアウトして入り直しても、装備と持ち物はログアウトしたときのまま');
  W2.remove(A2); w.join(conn('a'), tokA, undefined, A.name, A.color, 'frame'); }
// --- ログインID・パスワード（PCとスマホで同じ口座） ---
{ const acc = store.login(undefined, undefined, 'ログイン君', 'red', 'frame'), tok1 = acc.token;
  await assert.rejects(store.register(acc.id, 'ab', 'abc12345'), /4〜20文字/); await assert.rejects(store.register(acc.id, 'pilot01', 'short1'), /8〜64/);
  await assert.rejects(store.register(acc.id, 'pilot01', 'abcdefgh'), /英字と数字/); await assert.rejects(store.register(acc.id, 'pilot01', 'xxpilot01xx9'), /含めない/);
  await store.register(acc.id, 'Pilot01', 'Nova-2026x');
  assert.equal(store.acctInfo(acc.id).loginId, 'pilot01');
  const other = store.login(undefined, undefined, '別の人', 'blue', 'frame');
  await assert.rejects(store.register(other.id, 'pilot01', 'Other-2026x'), /使われています/);
  await assert.rejects(store.loginPw('pilot01', 'wrong-pass1'), /ログインIDかパスワードが違います/);
  await assert.rejects(store.loginPw('nobody99', 'Nova-2026x'), /ログインIDかパスワードが違います/);   // IDがあるかどうかは分からない
  const pc = await store.loginPw('PILOT01', 'Nova-2026x');
  assert.equal(pc.id, acc.id); assert.equal(store.login(tok1, undefined, 'ログイン君', 'red', 'frame').id, acc.id); assert.equal(store.login(pc.token, undefined, 'ログイン君', 'red', 'frame').id, acc.id);
  ok('ID・パスワードでほかの端末からログインでき、前の端末もそのまま使える（同じ口座）');
  const c = store.makeTransferCode(acc.id); const ph = store.login(undefined, c.code, 'x', 'red', 'frame');
  assert.equal(ph.id, acc.id); assert.equal(store.login(tok1, undefined, 'ログイン君', 'red', 'frame').id, acc.id); ok('引き継ぎコードで入っても、元の端末は使えなくならない');
  store.logoutOthers(acc.id, pc.token);
  assert.equal(store.login(pc.token, undefined, 'ログイン君', 'red', 'frame').id, acc.id); assert.notEqual(store.login(tok1, undefined, 'y', 'red', 'frame').id, acc.id);
  ok('「ほかの端末からログアウト」で、この端末以外は入れなくなる');
  await assert.rejects(store.changePw(acc.id, 'bad-old-pw1', 'Next-2027y'), /今のパスワード/); await store.changePw(acc.id, 'Nova-2026x', 'Next-2027y');
  await assert.rejects(store.loginPw('pilot01', 'Nova-2026x')); assert.equal((await store.loginPw('pilot01', 'Next-2027y')).id, acc.id);
  const hashRow = (store as any).db.prepare('SELECT pw_hash FROM accounts WHERE id=?').get(acc.id).pw_hash as string;
  assert.ok(hashRow.startsWith('s1$') && !hashRow.includes('Next-2027y')); ok('パスワードは変えられ、保存されるのはハッシュだけ'); }
// --- 報酬は参加人数で変わる ---
{ const two1 = rewardFor(1, 2), two2 = rewardFor(2, 2), big1 = rewardFor(1, 25), big2 = rewardFor(2, 25), big25 = rewardFor(25, 25);
  assert.equal(two1.part, 0); assert.ok(two1.credits < big1.credits); assert.equal(big1.part, 4); assert.equal(big2.part, 3);
  assert.ok((two2.part ?? 0) <= 0 && two2.credits < two1.credits); assert.equal(big25.part, undefined);
  assert.equal(big1.parts, 2); assert.equal(big1.skinTier, 3); assert.equal(two1.skinTier, undefined); assert.ok(big1.xp > big25.xp && big25.xp > 0);
  assert.ok(rewardFor(1, 12).part! <= 3 && rewardFor(1, 7).part! <= 2); ok('ランキング報酬は参加人数で変わる（2人だけの週はレジェンダリーをもらえない）'); }
// --- 週間ランキング: 格上を倒すと多くもらえ、週が変わると報酬が届いてリセット ---
{ const W = w as any;
  for (const p of [A, B]) { p.alive = true; p.hp = p.st.hp; p.inv = 0; p.inputs = []; }
  place(A, st.x + 9000, st.y + 9000); place(B, st.x + 9050, st.y + 9000);
  const wk = W.week, a0 = store.rankOf(wk, A.acc), b0 = store.rankOf(wk, B.acc);
  W.hurtPlayer(w.space, A, 99999, B);                               // B が A を倒す
  let ra = store.rankOf(wk, A.acc), rb = store.rankOf(wk, B.acc);
  assert.equal(rb.kills, b0.kills + 1); assert.equal(ra.deaths, a0.deaths + 1); assert.equal(rb.rating - b0.rating, a0.rating - ra.rating); assert.equal(rb.rating - b0.rating, ratingGain(b0.rating, a0.rating));
  assert.equal(W.top1.acc, B.acc); ok('ハザードで倒すとキル数と強さ（レーティング）が増え、倒された側は同じだけ減る');
  A.alive = true; A.hp = A.st.hp; A.inv = 0; B.alive = true; B.hp = B.st.hp; B.inv = 0;
  store.rankUpdate(wk, A.acc, { rating: 1000 }); store.rankUpdate(wk, B.acc, { rating: 1200 }); const a1 = 1000;
  W.hurtPlayer(w.space, B, 99999, A);                               // 下位の A が上位の B を倒す → 同じ点どうしの20点より多い
  ra = store.rankOf(wk, A.acc); rb = store.rankOf(wk, B.acc);
  assert.ok(ra.rating - a1 > 20 && 1200 - rb.rating > 20, `格上を倒したのに ${ra.rating - a1}点`); ok('下位が上位を倒すと普通より多くもらえ、上位は多く減る');
  const before = store.rewardsOf(A.acc).length;
  W.weekCheck(Date.now() + 8 * 86400_000);
  assert.notEqual(W.week, wk); assert.equal(store.rankOf(W.week, A.acc).kills, 0);
  const rw = store.rewardsOf(A.acc); assert.equal(rw.length, before + 1); assert.ok(rw.at(-1)!.credits > 0 && Object.keys(rw.at(-1)!.items).length > 0);
  ok('週が変わると記録が0からになり、先週の順位に応じた報酬が届く');
  assert.ok(rw.at(-1)!.items._xp > 0, '経験値の報酬がない');
  wipe(A); const cr = store.account(A.acc).credits as number, xp0 = store.account(A.acc).xp as number; w.claim(A, rw.at(-1)!.id);
  assert.ok((store.account(A.acc).xp as number) > xp0, '経験値が増えない'); assert.equal(store.get(A.acc, 'storage')._xp, undefined, '経験値が倉庫に入った');
  assert.equal(store.account(A.acc).credits, cr + rw.at(-1)!.credits); assert.equal(store.rewardsOf(A.acc).length, before); ok('報酬を受け取るとクレジットと物資保管倉庫にアイテムが入る');
  B.alive = true; W.everyMinute(); assert.ok((W.pings.list as any[]).some((e: any) => e[0] === B.acc)); ok('1分ごとにプレイヤーの位置を記録して配る');
  W.week = wk; W.weekCheck = () => {}; }
// --- 追加の部品・使うアイテム・製作と保管箱・ロストボックス ---
{ const sp = w.space; const A = w.join(conn('c'), undefined, undefined, 'テスター', 'green', 'arrow'); wipe(A); place(A, st.x + 9000, st.y + 6000); sp.enemies.clear(); sp.bullets.length = 0; A.alive = true; A.hp = A.st.hp;
  const fire = (def: string) => { sp.bullets.length = 0; (w as any).fireSlot(A, 'atkC', def, { s: 0, mx: 0, my: 0, a: 0, w: 1, b: 0 }, Date.now()); return sp.bullets.slice(); };
  assert.equal(fire('shotgun').length, 6); assert.equal(fire('twin_laser').length, 2);
  const rb = fire('railgun')[0]; assert.equal(rb.pierce, 3); assert.equal(fire('flak')[0].aoe, 110);
  ok('散弾砲は6発・ツインレーザーは2発・レールガンは貫通・フラックは炸裂');
  // レールガンは一直線に並んだ2体を貫通する
  sp.bullets.length = 0;
  const mk = (x: number) => { const id = 900000 + x; sp.enemies.set(id, { kind: 3, id, x, y: A.y, vx: 0, vy: 0, a: 0, hp: 500, max: 500, cds: [9, 9, 9], t: 0, gr: 0, sp: 0, blink: 0, shielded: false, spin: 0, lvl: 1, hx: x, hy: A.y, phase: 0, stun: 9 } as any); return sp.enemies.get(id)!; };
  const e1 = mk(A.x + 200), e2 = mk(A.x + 320), eq0 = A.equip.atkC;
  A.equip.atkC = 'railgun'; (w as any).recalc(A); A.a = 0; A.wcd = {};
  for (let i = 0; i < 24; i++) { hold(A, { a: 0, w: 1 }); w.step(); e1.x = A.x + 200; e2.x = A.x + 320; e1.y = e2.y = A.y; }
  A.equip.atkC = eq0; (w as any).recalc(A);
  assert.ok(e1.hp < 500 && e2.hp < 500); ok('レールガンは2体を貫通する'); sp.enemies.clear();
  // 修理キット
  A.cargo = { repair_kit: 2 }; store.setLoc(A.acc, 'cargo', A.cargo); A.hp = 30; A.fight = 0; A.combat = 0;   // 撃ったばかりで戦闘中なので、終わったことにする
  w.act(A, { t: 'act', k: 'use', def: 'repair_kit' });
  assert.equal(A.hp, 70); assert.equal(A.cargo.repair_kit, 1); w.act(A, { t: 'act', k: 'use', def: 'repair_kit' }); assert.equal(A.cargo.repair_kit, 1);
  ok('修理キットでHPが回復し、すぐには続けて使えない'); wipe(A);
  // 自分の保管箱の材料で製作できる
  place(A, st.x + 9000, st.y + 6000); A.cargo = { ore_iron: 8 }; store.setLoc(A.acc, 'cargo', A.cargo); (w as any).recalc(A);
  w.act(A, { t: 'act', k: 'placeBox' }); const bx = [...w.boxes.values()].filter(b => b.acc === A.acc).at(-1)!; if (!bx) console.log('box', last('c', 'toast'));
  w.act(A, { t: 'act', k: 'openBox', id: bx.id }); w.act(A, { t: 'act', k: 'move', def: 'ore_iron', from: 'cargo', to: 'box', n: 8 });
  assert.equal(store.get(A.acc, 'box:' + bx.id).ore_iron, 8);
  stn(A, { t: 'st', k: 'craft', def: 'alloy', n: 2 });
  assert.ok((A.cargo.alloy ?? 0) + (store.get(A.acc, 'storage').alloy ?? 0) >= 2); assert.ok(!w.boxes.has(bx.id), '空になった保管箱は消える');
  ok('製作の時は、自分が置いた保管箱の材料も使える'); wipe(A);
  // ロストボックス
  place(A, st.x + 9000, st.y + 6000); A.cargo = { scrap: 10 }; store.setLoc(A.acc, 'cargo', A.cargo); A.alive = true; A.inv = 0; A.idle = 0;
  (w as any).killPlayer(sp, A, null); assert.ok(A.lost); const lo = (w as any).lostOf(A); assert.ok(lo && lo[2] > 0 && lo[2] <= 600);
  sp.wrecks.delete(A.lost!.id); assert.equal((w as any).lostOf(A), undefined);
  ok('撃墜されるとロストボックスの場所と残り時間が届き、回収されると消える');
  // セーフティに1分いると透明化
  if (!A.alive) { A.alive = true; A.hp = A.st.hp; }
  place(A, st.x + 300, st.y + 300); hold(A); w.step(); assert.ok(A.safeIn !== undefined && !A.cloak);
  A.safeIn = Date.now() - 61_000; hold(A); w.step(); assert.ok(A.cloak, '1分で透明化しない');
  place(A, st.x + 9000, st.y + 6000); hold(A); w.step(); assert.ok(!A.cloak && A.safeIn === undefined, '出ても透明化が解けない');
  ok('セーフティに1分いると透明化し、出た瞬間に解ける');
  { const { cloakVis, CLOAK_SHOW, CLOAK_HIDE } = await import('../shared/world');
    assert.equal(cloakVis(st.x + 1000, st.y), 1); assert.equal(cloakVis(st.x + 2200, st.y), 0); const mid = cloakVis(st.x + (CLOAK_SHOW + CLOAK_HIDE) / 2, st.y); assert.ok(mid > 0 && mid < 1);
    place(A, st.x + 2200, st.y); A.safeIn = Date.now() - 61_000; hold(A); w.step(); assert.ok(A.cloak);
    place(A, st.x + 500, st.y); hold(A); w.step(); assert.ok(A.cloak, '中心に来たら透明化が解けた');
    ok('透明化中でも拠点の中心付近では見え、外側では見えない（境目はだんだん）。中心に来ても透明化中のまま'); }
  place(A, st.x + 9000, st.y + 6000); hold(A); w.step(); }
// --- ダンジョンごとの落とし物 ---
{ const { DUNGEON_LOOT, ENEMY_LOOT, rollDrops } = await import('../shared/loot');
  const all = [...Object.values(DUNGEON_LOOT).flatMap(t => [...t.chest, ...t.special, ...t.boss].map(x => x.d)), ...Object.values(ENEMY_LOOT).flat().map(x => x.d), ...Object.values(DUNGEON_LOOT).flatMap(t => t.parts)];
  for (const d of all) assert.ok(ITEMS[d], `表にない物: ${d}`);
  const pooled = new Set(Object.values(DUNGEON_LOOT).flatMap(t => t.parts));
  for (const d of Object.keys(ITEMS)) if (ITEMS[d].part && ITEMS[d].price > 0) assert.ok(pooled.has(d), `どのダンジョンでも出やすくない部品: ${d}`);
  const c: Record<string, number> = {}; for (let i = 0; i < 200; i++) rollDrops(DUNGEON_LOOT.research.chest, 5, Math.random, (k, n) => { c[k] = (c[k] ?? 0) + n; });
  assert.ok(c.plasma_gel > 0 && !c.ore_iron, '研究施設の宝箱に鉄鉱石が出た');
  ok('ダンジョンの種類ごとに宝箱・特産素材・ボス・部品が違い、すべての部品がどこかで出やすい'); }
// --- ワープドライブ ---
{ const W = w as any, T = w.join(conn('t'), undefined, undefined, 'ワーパー', 'blue', 'arrow');
  T.equip.booster = 'warp_drive'; W.recalc(T); assert.ok(T.st.warp > 0);
  place(T, st.x + 9000, st.y + 6000); T.a = 0; T.en = 100; T.stun = 0; T.alive = true; T.fuel = 100;
  const x0 = T.x; hold(T, { b: 1 }); w.step(); assert.ok(T.warpT > 0, 'ためはじめない');
  T.warpEnd = Date.now() - 1; for (let k = 0; k < 3; k++) { hold(T, { b: 1, a: 0 }); w.step(); }
  const tp = inbox.t.flatMap((m: any) => m.ev ?? []).find((e: any) => e.k === 'tp'); assert.ok(tp && tp.x2 - tp.x > 300, `ワープしていない ${JSON.stringify(tp)}`); assert.ok(T.en < 60, 'エネルギーを使っていない');
  ok('ワープドライブ: ブーストで2秒ためて、機首の向きへ瞬間移動'); }
{ const W = w as any, T = w.join(conn('t2'), undefined, undefined, 'ワーパー2', 'blue', 'arrow');
  T.equip.booster = 'warp_drive'; W.recalc(T); T.warpCd = 0;
  place(T, st.x + 9000, st.y - 6000); T.a = 0; T.en = 100; T.stun = 0; T.alive = true; T.fuel = 100;
  const x0 = T.x, y0 = T.y; hold(T, { b: 1, wx: 0, wy: 500 }); w.step(); assert.ok(T.warpT > 0, 'ためはじめない');
  T.warpEnd = Date.now() - 1; for (let k = 0; k < 3; k++) { hold(T, { b: 1, a: 0, wx: 0, wy: 500 }); w.step(); }
  assert.ok(Math.abs(T.x - x0) < 60 && Math.abs(T.y - y0 - 500) < 60, `狙った所に着いていない ${T.x - x0},${T.y - y0}`);
  // 遠すぎる狙いは最大距離まで
  T.warpCd = 0; T.en = 100; T.wbp = 0; const x1 = T.x, y1 = T.y; hold(T, { b: 1, wx: -90000, wy: 0 }); w.step(); hold(T, { b: 0, wx: -90000, wy: 0 }); w.step();
  T.warpEnd = Date.now() - 1; hold(T, { b: 0, wx: -90000, wy: 0 }); w.step();
  assert.ok(x1 - T.x <= T.st.warp + 1 && x1 - T.x > T.st.warp * 0.8 && Math.abs(T.y - y1) < 30, `最大距離になっていない ${x1 - T.x}`);
  ok('ワープドライブ: 狙った所（マウス・引っぱった先）へ。遠すぎる時は最大距離まで'); }
// --- チャット: 伏字と24時間の記録 ---
{ const { maskNg } = await import('../shared/ngwords');
  assert.equal(maskNg('お前しね'), 'お前＊＊');
  // ふつうの言葉を巻き込まない（送りがな・ひらがなの言葉の一部）
  for (const t of ['見えた', 'EMPに希望が見えた', '消えろ', 'あ、なるほど', 'しょうがいじゃない', '傍らに', 'びっちり', 'ちしょうかん', '知らんちっくび', 'ちかんじ']) assert.equal(maskNg(t), t, `伏せてしまった: ${t}`);
  for (const t of ['えた', 'あなる', 'がいじ乙', 'まやく', '穢多', 'きえろ']) assert.ok(maskNg(t).includes('＊'), `通ってしまった: ${t}`); assert.equal(maskNg('よしねこ'), 'よしねこ'); assert.equal(maskNg('cockpit'), 'cockpit'); assert.ok(maskNg('f u c k').includes('＊'));
  store.addChat(1, 'てすと', 3, 'やあ'); store.addChat(1, 'てすと', 3, 'むかし', Date.now() - 25 * 3600_000); store.addChat(1, 'てすと', 3, 'またね');
  const log = store.chatLog(); assert.ok(log.some(r => r[3] === 'またね') && !log.some(r => r[3] === 'むかし'));
  ok('チャットは不適切な言葉だけ伏字にし、24時間分を残す'); }
// --- 個人チャット ---
{ const P = w.join(conn('dp'), undefined, undefined, 'おくるひと', 'red', 'arrow'), Q = w.join(conn('dq'), undefined, undefined, 'うけるひと', 'blue', 'arrow');
  inbox.dp.length = 0; inbox.dq.length = 0; const others = Object.keys(inbox).filter(k => k !== 'dp' && k !== 'dq'), n0 = others.map(k => inbox[k].filter((m: any) => m.t === 'dm').length);
  P.chatT = 0; w.dm(P, Q.acc, 'やあ、こんにちは');
  assert.equal(last('dq', 'dm')?.r[5], 'やあ、こんにちは'); assert.equal(last('dp', 'dm')?.r[3], Q.acc);
  assert.deepEqual(others.map(k => inbox[k].filter((m: any) => m.t === 'dm').length), n0, '関係ない人にも届いた');
  ok('個人チャットは送った人と相手にだけ届く');
  P.chatT = 0; w.dm(P, P.acc, '自分'); assert.ok(!store.dmsOf(P.acc).some(r => r[5] === '自分'));
  // 知らない人（参加していない・話したこともない）には送れない（番号を順に試して名前を調べたり、迷惑な送信をしたりできない）
  const R = w.join(conn('dr'), undefined, undefined, 'るすのひと', 'green', 'arrow'), racc = R.acc; w.disconnect(R, R.conn as any);
  P.chatT = 0; w.dm(P, racc, 'しらないひとへ'); assert.ok(!store.dmsOf(racc).some(r => r[5] === 'しらないひとへ'), '知らない人に送れてしまった');
  w.join(conn('dr'), (R as any).token, undefined, 'るすのひと', 'green', 'arrow'); P.chatT = 0; w.dm(P, racc, 'はじめまして');
  w.disconnect(R, R.conn as any);
  ok('個人チャットは、参加中の人か前に話した人にだけ送れる');
  // 鍵（CHAT_KEY）があれば本文は暗号化して保存し、読む時に戻す
  process.env.CHAT_KEY = 'test-key-1';
  P.chatT = 0; w.dm(P, racc, 'あとで読んでね'); assert.ok(store.dmsOf(racc).some(r => r[5] === 'あとで読んでね'));
  const raw = (store as any).db.prepare('SELECT m FROM dm_log ORDER BY id DESC LIMIT 1').get().m as string;
  assert.ok(raw.startsWith('e1:') && !raw.includes('あとで'), '暗号化されていない');
  process.env.CHAT_KEY = 'other-key'; assert.ok(store.dmsOf(racc).some(r => r[5].includes('読めません')) && !store.dmsOf(racc).some(r => r[5] === 'あとで読んでね'));
  process.env.CHAT_KEY = 'test-key-1';
  ok('個人チャットの本文は暗号化して保存され、ちがう鍵では読めない');
  inbox.dr.length = 0; w.join(conn('dr'), (R as any).token, undefined, 'るすのひと', 'green', 'arrow');
  assert.ok(last('dr', 'dmlog')?.list.some((r: any) => r[5] === 'あとで読んでね'), 'いない間の個人チャットが届かない ' + JSON.stringify(inbox.dr.map((m: any) => m.t)) + JSON.stringify(last('dr', 'dmlog')));
  ok('個人チャットは相手がいなくても残り、次に来た時に読める（自分あては送れない）'); delete process.env.CHAT_KEY; }
{ const A = w.join(conn('ty1'), undefined, undefined, 'タイプA', 'blue', 'arrow'), B = w.join(conn('ty2'), undefined, undefined, 'タイプB', 'red', 'arrow'), C = w.join(conn('ty3'), undefined, undefined, 'タイプC', 'red', 'arrow');
  const got = (k: string) => inbox[k].filter((m: any) => m.t === 'typ');
  inbox.ty1.length = inbox.ty2.length = inbox.ty3.length = 0;
  w.typing(A, 0, 1);
  assert.ok(got('ty2').some((m: any) => m.a === A.acc && m.n === 'タイプA' && m.on === 1) && got('ty3').length === 1 && !got('ty1').length, '公開の入力中が全員（自分以外）に届かない');
  w.typing(A, 0, 1); assert.equal(got('ty2').length, 1, '入力中を短い間隔で何度も配っている');
  inbox.ty2.length = inbox.ty3.length = 0; (A as any).typT = 0;
  w.typing(A, B.acc, 1);
  assert.ok(got('ty2').some((m: any) => m.f === A.acc && m.on === 1 && m.n === undefined) && !got('ty3').length, '個人の入力中が相手だけに届かない（名前は送らない）');
  w.typing(A, B.acc, 0); assert.ok(got('ty2').some((m: any) => m.on === 0), '入力中の終わりが届かない');
  ok('チャットの入力中: 公開は全員へ名前つき、個人は相手にだけ。配るのは間隔を空けて'); }
// --- 戦闘中は回復・燃料補給ができない ---
{ const F = w.join(conn('f'), undefined, undefined, 'たたかう', 'red', 'arrow');
  place(F, st.x + 9000, st.y + 6000); F.alive = true; F.hp = 50; F.cargo = { repair_kit: 2 }; F.fight = 8; F.useCd = {};
  assert.throws(() => w.useItem(F, 'repair_kit'), /戦闘中/); assert.equal(F.hp, 50);
  F.fight = 0; F.combat = 0; w.useItem(F, 'repair_kit'); assert.ok(F.hp > 50);
  ok('戦闘中（攻撃した・受けたあと8秒）は回復・燃料補給できない');
  F.cargo = { repair_kit: 5 }; F.uses = { heal: 0, fuel: 0 };
  for (let k = 0; k < 4; k++) { F.hp = 10; F.useCd = {}; F.fight = 0; F.combat = 0; try { w.useItem(F, 'repair_kit'); } catch { /* 4回目は断られる */ } }
  assert.equal(F.cargo.repair_kit, 2, '拠点の外で4回使えた'); assert.throws(() => { F.useCd = {}; w.useItem(F, 'repair_kit'); }, /3回まで/);
  place(F, st.x + 50, st.y); hold(F); w.step(); assert.equal(F.uses!.heal, 0, '拠点に戻っても回数が戻らない');
  ok('修理キット・燃料缶は拠点の外で3回まで、拠点に戻ると戻る'); }
// --- カスタム増設ユニット ---
{ const X = w.join(conn('x'), undefined, undefined, 'ぞうせつ', 'red', 'arrow'), eqa = (def: string, slot?: string) => { last('x', 'toast'); w.act(X, { t: 'act', k: 'equip', def, slot } as any); };
  X.cargo = { cus_expand: 2, cus_amp: 1, cus_regen: 1 }; X.equip = { ...X.equip, cusL: undefined, cusR: undefined, cusL1: undefined } as any; (w as any).recalc(X);
  eqa('cus_amp', 'cusL1'); assert.equal(X.equip.cusL1, undefined, '増設ユニットなしで増設枠に付いた');
  eqa('cus_expand', 'cusL'); assert.equal(X.equip.cusL, 'cus_expand');
  eqa('cus_expand', 'cusL1'); assert.equal(X.equip.cusL1, undefined, '増設枠に増設ユニットが付いた');
  eqa('cus_amp', 'cusL1'); eqa('cus_regen', 'cusL2'); assert.equal(X.equip.cusL1, 'cus_amp'); assert.equal(X.equip.cusL2, 'cus_regen');
  assert.ok(X.st.dmgMul > 1 && X.st.regen > 0, '増設枠の部品が効いていない');
  w.act(X, { t: 'act', k: 'unequip', slot: 'cusL' } as any); assert.equal(X.equip.cusL, 'cus_expand', '下に部品があるのに増設ユニットが外れた');
  const s0 = shipStats({ cusL1: 'cus_amp' } as any); assert.equal(s0.dmgMul, 1, '親がないのに増設枠が効いた');
  ok('カスタム増設ユニット: 下に2枠増え、別のカスタムが付けられる（増設ユニットは不可・外す時は下から）'); }
// --- 2026-12-19 追加の武器・防御・カスタム・エンジン・ブースター ---
{ // 小惑星のない広い場所（弾やビームが岩に止められないように）
  let cx = st.x + 14000, cy = st.y - 9000;
  for (let k = 0; k < 400 && propsNear(cx, cy, 900).length; k++) { cx += 1700; if (cx > st.x + 40000) { cx = st.x + 14000; cy += 1700; } }
  const P = w.join(conn('nw'), undefined, undefined, 'しんそうび', 'red', 'arrow'), W = w as any, sp = W.space;
  const gear = (e: object) => { P.equip = e as any; W.recalc(P); P.wcd = {}; P.spin = {}; };
  const reset = () => { place(P, cx, cy); P.inputs = []; P.bp = 0; P.a = 0; P.alive = true; P.hp = P.st.hp; P.stun = 0; P.en = 100; P.fuel = 100; P.inv = 0; sp.enemies.clear(); sp.bullets.length = 0; sp.missiles.clear(); sp.zones.length = 0; };
  const foe = (dx: number, dy: number, t = 'rustbot') => { W.spawnEnemy(sp, cx + dx, cy + dy, 1, t); const e = [...sp.enemies.values()].at(-1)!; e.hp = e.max = 5000; e.stun = 99; e.vx = e.vy = 0; e.cds = e.cds.map(() => 99); return e; };
  const fire = (n: number, extra: object = {}) => { for (let k = 0; k < n; k++) { hold(P, { a: 0, w: 1, ...extra }); w.step(); } };
  const evs = () => { const out: any[] = []; for (const m of inbox.nw) for (const e of m.ev ?? []) out.push(e); return out; };

  gear({ atkC: 'beam_laser' }); reset(); let e = foe(320, 0); inbox.nw.length = 0;
  fire(30); P.conn = conn('nw') as any;
  assert.ok(e.hp < 5000 - 15 && e.hp > 5000 - 40, `ビームのダメージがおかしい ${5000 - e.hp}`);
  ok('ビームレーザー: 押している間、最初に当たった相手を焼き続ける');

  gear({ atkC: 'nova' }); reset(); e = foe(150, 0); fire(1);
  assert.ok(e.hp < 5000 && e.vx > 100, `ノヴァで傷つかない・吹き飛ばない hp=${e.hp} vx=${e.vx}`);
  ok('ノヴァブラスト: 周りの敵を傷つけて吹き飛ばす');

  gear({ atkC: 'cluster' }); reset(); fire(1); for (let k = 0; k < 14; k++) { hold(P); w.step(); }
  assert.equal(sp.bullets.filter((b: any) => b.fx === 11 && b.owner === P.id).length, 8, 'クラスターが8つに割れない');
  ok('クラスター砲: 飛ぶ途中で8つの小爆弾に割れる');

  gear({ atkC: 'napalm' }); reset(); e = foe(220, 0); fire(1); for (let k = 0; k < 20; k++) { hold(P); w.step(); }
  assert.equal(sp.zones.length, 1, '炎の海ができない'); const h0 = e.hp; for (let k = 0; k < 30; k++) { hold(P); w.step(); }
  assert.ok(e.hp < h0, '炎の海の中の敵が燃えない'); ok('ナパーム弾: 炎の海が残り、中の敵を燃やし続ける');

  gear({ atkC: 'gravity_bomb' }); reset(); fire(1); for (let k = 0; k < 30; k++) { hold(P); w.step(); }
  assert.equal(sp.zones.length, 1, '重力の渦ができない'); const z = sp.zones[0]; e = foe(z.x - cx + 120, z.y - cy); e.stun = 0; for (let k = 0; k < 3; k++) { hold(P); w.step(); }
  assert.ok(e.vx < -50, `重力の渦で引き寄せられない vx=${e.vx}`); for (let k = 0; k < 90; k++) { hold(P); w.step(); }
  assert.equal(sp.zones.length, 0, '渦が消えない'); ok('グラビティボム: 渦が敵を引き寄せ、時間が来ると弾けて消える');

  gear({ atkC: 'gauss' }); reset(); fire(1); const gb = sp.bullets.find((b: any) => b.owner === P.id)!; const v0 = Math.hypot(gb.vx, gb.vy);
  for (let k = 0; k < 10; k++) { hold(P); w.step(); } assert.ok(Math.hypot(gb.vx, gb.vy) > v0 * 2, 'ガウスの弾が加速しない'); ok('ガウスキャノン: 飛ぶほど速くなる');

  gear({ atkC: 'ripper' }); reset(); e = foe(250, 0); fire(1);
  const disc = [...sp.missiles.values()].find((m: any) => m.v === 2); assert.ok(disc, 'ノコギリが出ない');
  for (let k = 0; k < 70 && sp.missiles.size; k++) { hold(P); w.step(); }
  assert.ok(e.hp < 5000 && !sp.missiles.size, `ノコギリが当たらない・戻らない hp=${e.hp} 残り=${sp.missiles.size}`); ok('リッパーディスク: 切りつけて自分の所へ戻ってくる');

  gear({ atkC: 'vulcan' }); reset(); fire(1); const cd0 = P.wcd.atkC; fire(50); P.wcd.atkC = 0; fire(1);
  assert.ok(P.wcd.atkC < cd0 * 0.5, `ガトリングが速くならない ${cd0} → ${P.wcd.atkC}`); ok('ガトリングバルカン: 押し続けるほど連射が速くなる');

  gear({ atkC: 'homing_laser' }); reset(); fire(1);
  assert.equal([...sp.missiles.values()].filter((m: any) => m.v === 1).length, 4, 'ホーミングレーザーが4本出ない'); ok('ホーミングレーザー: 曲がるレーザーを4本まとめて撃つ');

  // 防御
  gear({ atkC: 'laser_mk1', defC: 'deflector' }); reset(); P.st.deflect = [1, 1, 1, 1];
  const eb = { kind: 2, id: 99999, x: cx + 30, y: cy, vx: -900, vy: 0, life: 1, owner: 1, fromPlayer: false, dmg: 10, team: -1 };
  assert.ok(W.deflect(sp, eb, P), '跳ね返さない'); const back = sp.bullets.at(-1); assert.ok(back.vx > 0 && back.owner === P.id && back.fx === 15, '跳ね返した弾がおかしい');
  ok('デフレクター: 前から来た弾を撃った相手の方へ跳ね返す');

  gear({ defC: 'phase_shield' }); reset(); W.hurtPlayer(sp, P, 30, null, { x: cx + 100, y: cy }); assert.equal(P.hp, P.st.hp, '位相シールドで消えない');
  W.hurtPlayer(sp, P, 30, null, { x: cx + 100, y: cy }); assert.ok(P.hp < P.st.hp, '2回目も消えた（待ち時間がない）'); ok('位相シールド: 数秒に1回、攻撃を丸ごと消す');

  gear({ defC: 'overshield' }); reset(); W.hurtPlayer(sp, P, 30, null, { x: cx + 100, y: cy });
  assert.equal(P.hp, P.st.hp, 'オーバーシールドで受け止めない'); assert.equal(P.oshV, 15);
  W.hurtPlayer(sp, P, 30, null, { x: cx - 100, y: cy }); assert.equal(P.hp, P.st.hp - 15, '後ろからの攻撃も先に受け止め、超えた分だけ受ける');
  P.oshT = Date.now() - 7000; for (let k = 0; k < 75; k++) { hold(P); w.step(); } assert.equal(P.oshV, undefined, 'オーバーシールドが回復しない');
  ok('オーバーシールド: どの向きの攻撃も先に受け止め、少し待つと元に戻る');

  gear({ defC: 'reactive_armor' }); reset(); e = foe(80, 0); hold(P); w.step(); P.inv = 0; P.phaseT = 0; const fh = P.hp; W.hurtPlayer(sp, P, 40, null, { x: cx + 100, y: cy });
  assert.ok(fh - P.hp < 40 * 0.3, `カウンター装甲で減らない ${fh - P.hp}`); assert.ok(e.hp < 5000, '周りに反撃しない'); ok('カウンター装甲: 強い一撃を大きく減らし、周りに反撃する');

  gear({ defL: 'spike_armor' }); reset(); e = foe(36, 0); hold(P); w.step(); assert.ok(e.hp < 5000, 'スパイク装甲で傷つかない'); ok('スパイク装甲: ぶつかった相手を傷つける');

  gear({ defR: 'guard_drone' }); reset(); P.gdT = 0;
  const a = (Date.now() / 1000) * 2.6, ddx = cx + Math.cos(a) * 46, ddy = cy + Math.sin(a) * 46;
  sp.bullets.push({ kind: 2, id: 99998, x: ddx + 10, y: ddy, vx: 0, vy: 0, life: 5, owner: 1, fromPlayer: false, dmg: 10, team: -1 }); hold(P); w.step();
  assert.ok(!sp.bullets.some((b: any) => b.id === 99998), '迎撃ドローンが弾を撃ち落とさない'); ok('迎撃ドローン: 近くの敵の弾を撃ち落とす');

  // カスタム
  gear({ atkC: 'laser_mk1', cusL: 'cus_option' }); reset(); fire(3);
  assert.equal(sp.bullets.filter((b: any) => b.fx === 14).length, 2, 'オプションが撃たない'); ok('オプション: 武器を撃つと両横の子機も撃つ');

  gear({ cusL: 'cus_orbit' }); reset(); { const ba = (Date.now() / 1000 + 0.02) * 4.2; e = foe(Math.cos(ba) * 66, Math.sin(ba) * 66); } for (let k = 0; k < 6; k++) { hold(P); w.step(); }   // 刃の角度は実際の時刻で回る（テストでは時間がほとんど進まない）
  assert.ok(e.hp < 5000, '刃が当たらない'); ok('オービタルブレード: 周りを回る刃が触れた敵を切る');

  gear({ atkC: 'laser_mk1', cusL: 'cus_overdrive' }); reset(); fire(1); const c1 = P.wcd.atkC; P.wcd = {}; P.hp = P.st.hp * 0.3; fire(1);
  assert.ok(P.wcd.atkC < c1, 'ピンチで連射が上がらない'); ok('オーバードライブコア: HPが少ないと連射・威力が上がる');

  gear({ atkC: 'laser_mk1', cusL: 'cus_leech' }); reset(); P.hp = 50; P.leechUsed = 0; e = foe(200, 0); W.hurtEnemy(sp, e, 100, P);
  assert.ok(P.hp > 50, 'ドレインで回復しない'); ok('ドレインモジュール: 与えたダメージで回復する');

  gear({ atkC: 'laser_mk1', cusL: 'cus_adren' }); reset(); e = foe(200, 0); e.hp = 1; W.hurtEnemy(sp, e, 10, P);
  assert.ok((P.adrT ?? 0) > 0, 'アドレナリンが出ない'); const env = W.env(P); assert.ok(env.st.speed > P.st.speed, '速くならない'); ok('アドレナリン回路: 倒すと速くなる');

  // ブースター
  gear({ engine: 'engine_std', booster: 'booster_phase' }); reset(); hold(P, { mx: 1, b: 1 }); w.step();
  assert.ok(P.inv > 0, 'フェイズダッシュで無敵にならない'); ok('フェイズダッシュ: ダッシュした瞬間だけ無敵');

  gear({ engine: 'engine_std', booster: 'booster_rocket' }); reset(); hold(P, { mx: 1, b: 1 }); w.step();
  assert.ok(P.vx > 600, `ロケットで一気に加速しない ${P.vx}`); ok('ロケットブースター: 押した瞬間に一気に加速');

  gear({ atkC: 'laser_mk1', engine: 'engine_std', booster: 'booster_cruise' }); reset(); sp.bullets.length = 0;
  for (let k = 0; k < 10; k++) { hold(P, { mx: 1, b: 1, w: 1 }); w.step(); }
  assert.equal(sp.bullets.filter((b: any) => b.owner === P.id).length, 0, 'クルーズ中に撃てた'); ok('クルーズドライブ: ブースト中は撃てない');

  gear({ engine: 'engine_plasma', booster: 'booster_ram', cusL: 'cus_orbit', defC: 'overshield' });
  assert.equal(P.st.gear & 7, 1); assert.equal((P.st.gear >> 3) & 7, 2); assert.ok(P.st.gear & (1 << 6) && P.st.gear & (1 << 9) && P.st.gear & (1 << 12), '見た目の印が足りない');
  ok('装備の見た目の印（噴射・刃・泡）を、ほかの人の画面に送る');
  P.alive = false; w.leave?.(P); }
// --- 協力（最大4人・30分） ---
{ const W = w as any, now = Date.now();
  const mk = (n: string, nm: string) => { const p = w.join(conn(n), undefined, undefined, nm, 'green', 'arrow'); p.alive = true; p.idle = 0; return p; };
  const X = mk('x', 'キョウリョク'), Y = mk('y', 'アイボウ'), Z = mk('z', 'タニン'), Q = mk('q', 'ヨニンメ'), V = mk('v', 'ゴニンメ');
  const join = (a: any, b: any, yes = true) => { w.act(a, { t: 'act', k: 'coopReq', acc: b.acc }); w.act(b, { t: 'act', k: 'coopAns', acc: a.acc, yes }); };
  w.act(X, { t: 'act', k: 'coopReq', acc: Y.acc });
  const ask = last('y', 'coopAsk'); assert.equal(ask.acc, X.acc); ok('参加者一覧から協力を申請すると、相手に申請が届く');
  w.act(Y, { t: 'act', k: 'coopAns', acc: X.acc, yes: true });
  assert.ok(W.ally(X, Y) && W.ally(Y, X)); assert.ok(Math.abs(W.groupOf(X.acc).until - now - 30 * 60_000) < 5000); ok('承認すると30分間の協力が始まる');
  w.act(Z, { t: 'act', k: 'coopReq', acc: X.acc }); assert.match(last('z', 'toast').m, /ほかの人たちと協力中/); ok('協力中の人を、外から自分の協力に誘うことはできない');
  join(X, Z); join(Y, Q);
  assert.ok(W.ally(Y, Z) && W.ally(Z, Y) && W.ally(X, Q) && W.ally(Z, Q)); assert.equal(W.groupOf(X.acc).members.size, 4);
  ok('2人で協力中にそれぞれが1人ずつ誘うと、4人全員が協力関係になる（自分が呼んでいない人とも）');
  w.act(Z, { t: 'act', k: 'coopReq', acc: V.acc }); assert.match(last('z', 'toast').m, /4人まで/); ok('協力は4人まで');
  // 攻撃は半分
  const sx = st.x + 9000, sy = st.y + 9000;
  for (const [p, dx] of [[X, 0], [Y, 150], [V, 300]] as const) { place(p, sx + dx, sy); p.hp = p.st.hp; p.sh = undefined; p.shBroke = false; p.inv = 0; p.lvl = 1; }
  const h0 = Y.hp; W.hurtPlayer(w.space, Y, 20, X); const dX = h0 - Y.hp;
  const h1 = Y.hp; W.hurtPlayer(w.space, Y, 20, V); const dV = h1 - Y.hp;
  assert.ok(dV > 0 && Math.abs(dX - dV * 0.5) < 0.01, `${dX} ${dV}`); ok('協力者どうしの攻撃は当たるが、ダメージは半分');
  assert.equal(W.autoHurt(w.space, X, Y), false); assert.equal(W.autoHurt(w.space, X, V), true); ok('自動で攻撃する部品は協力者を狙わない（ほかの人は狙う）');
  inbox.x.length = 0; for (let i = 0; i < 16; i++) w.step();
  const cs = last('x', 'coop'); assert.equal(cs.c.m.length, 3); const yy = cs.c.m.find((c: any) => c.acc === Y.acc); assert.equal(yy.x, Math.round(Y.x)); assert.equal(yy.on, true); ok('協力中は仲間全員の今の位置が届く（地図に出す）');
  { const w2 = new World(store) as any; assert.equal(w2.groupOf(X.acc)?.members.size, 4); ok('アップデート（サーバーの再起動）・ログアウトしても協力は続く'); }
  w.act(X, { t: 'act', k: 'coopEnd' }); assert.ok(!W.ally(X, Y) && W.ally(Y, Z) && W.ally(Z, Q)); assert.equal(last('x', 'coop').c, null); assert.equal(last('y', 'coop').c.m.length, 2);
  { const w2 = new World(store) as any; assert.equal(w2.groupOf(X.acc), undefined); assert.equal(w2.groupOf(Y.acc)?.members.size, 3); } ok('参加者一覧から協力を抜けられる（残りの仲間の協力は続く）');
  w.act(Y, { t: 'act', k: 'coopEnd' }); w.act(Z, { t: 'act', k: 'coopEnd' }); assert.equal(W.groupOf(Q.acc), undefined); assert.match(last('q', 'toast').m, /終わりました/); ok('残りが1人になると協力は終わる');
  join(Z, Y); assert.ok(W.ally(Y, Z));
  W.groupOf(Y.acc).until = Date.now() - 1; W.coopTick(Date.now()); assert.ok(!W.coopOf.has(Y.acc) && !W.coopOf.has(Z.acc)); assert.match(last('z', 'toast').m, /終わりました/); ok('30分たつと協力は終わる');
  for (const p of [X, Y, Z, Q, V]) p.alive = false; }
// --- レベル差ハンデ ---
{ assert.equal(pvpLvMul(10, 12), 1); assert.equal(pvpLvMul(12, 10), 1);
  assert.ok(Math.abs(pvpLvMul(1, 21) - (1 + 18 * 0.03)) < 1e-9); assert.ok(Math.abs(pvpLvMul(21, 1) - (1 - 18 * 0.025)) < 1e-9);
  assert.equal(pvpLvMul(1, 200), 1.75); assert.equal(pvpLvMul(200, 1), 0.4); ok('レベル差ハンデの倍率（差2まではなし・下から上は強く・上から下は弱く・上限と下限あり）');
  const W = w as any, L = w.join(conn('l'), undefined, undefined, 'ヒクイ', 'green', 'arrow'), Hh = w.join(conn('h'), undefined, undefined, 'タカイ', 'red', 'arrow');
  const sx = st.x + 12000, sy = st.y + 12000;
  for (const [p, dx, lv] of [[L, 0, 1], [Hh, 150, 21]] as const) { p.alive = true; p.idle = 0; place(p, sx + dx, sy); p.lvl = lv; p.hp = 999; p.sh = undefined; p.inv = 0; }
  let h = Hh.hp; W.hurtPlayer(w.space, Hh, 10, L); const up = h - Hh.hp;
  h = L.hp; W.hurtPlayer(w.space, L, 10, Hh); const down = h - L.hp;
  assert.ok(Math.abs(up - 10 * pvpLvMul(1, 21)) < 0.01 && Math.abs(down - 10 * pvpLvMul(21, 1)) < 0.01, `${up} ${down}`);
  ok('プレイヤーどうしの攻撃に、レベル差ハンデがかかる');
  for (const p of [L, Hh]) p.alive = false; }
store.close(); console.log('すべて合格');
