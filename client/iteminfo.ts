/**
 * アイテムの説明（持ち物の動かせる情報カード・製作の結果・ショップなどで共通）
 * 「どんな物か」「何ができて、付けると機体がどう変わるか」「性能と個体値」「使い道・手に入る場所」を1か所にまとめる
 */
import { sellPrice, REGEN_CAP, REGEN_POOL, FRAME, KIND_JA, RARITY, RARITY_COLOR, RECIPES, SHIELD_HP, SHIELD_REGEN_SEC, SHOP_ALWAYS, SLOTS, SLOT_JA, STAT_JA, fitsSlot, slotOpen, isAmmo, item, itemName, ITEMS, shipStats, shopPrice, type ItemDef, type ShipStats, type Slot } from '../shared/defs';
import { ADREN_MUL, DASH_COST, KICK_COST, WARP_COST, WARP_CD } from '../shared/physics';
import { RARITY_LV, safeFor } from '../shared/progress';
import { DUNGEON_LOOT, ENEMY_LOOT, LOOT_KIND_JA } from '../shared/loot';
import { DUNGEON_LABEL, type DungeonKind } from '../shared/world';
import { S, el } from './state';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
const x2 = (v: number) => `×${Math.round(v * 100) / 100}`;   // 倍率は小数2桁まで（1.16 を 1.2 と丸めない）
const DIR = ['前（機首）', '右', '後ろ', '左'];
const DEF_DIR: Partial<Record<Slot, number>> = { defC: 0, defR: 1, defB: 2, defL: 3 };

/** どこに付ける・入れる物か */
export function placeOf(key: string) {
  const it = item(key); if (!it) return '';
  if (it.part === 'atk') return '攻撃枠（左翼・機首・右翼の先端）に付ける';
  if (it.part === 'def') return it.rearOnly ? '防御枠のうち、後部（中央の下）だけに付ける' : '防御枠（左翼・機首・右翼の先端と後部）に付ける。付けた向きを守る';
  if (it.part === 'cus') return 'カスタム枠（左右の翼の胴）に付ける';
  if (it.part === 'engine') return 'エンジン枠（中央の下）に付ける';
  if (it.part === 'booster') return 'ブースター枠（中央の下）に付ける';
  if (it.part === 'chip') return '拡張チップ枠に付ける。持ち物欄を広げる';
  if (isAmmo(key)) return '貯蔵タンク（弾薬）に入れておくと、武器が自動で使う';
  if (it.use) return '持ち物に入れておき、必要な時に使う';
  if (key.startsWith('skin_')) return '拾うとすぐスキンが使えるようになる';
  return '素材。ファブリケーターで加工・製作に使う。トレーディングポストで売れる';
}

/** 武器の毎秒のダメージ（目安） */
function dps(it: ItemDef) { const s = it.stats ?? {}; return s.dmg && s.cd ? (s.dmg * (s.pellets ?? 1)) / s.cd : 0; }

/** 何ができるか（実際の性能の数値で） */
export function effectLines(it: ItemDef): string[] {
  const s = it.stats ?? {}, L: string[] = [];
  const ammo = s.ammo ? `${itemName(s.ammo)}を1回に1つ使う（貯蔵タンクに入れておく）` : '';
  if (it.part === 'atk') {
    if (s.kind === 'bullet') {
      L.push(s.aim ? '狙った方向（マウス・右スティック）へ撃てる。機首の向きと関係なし' : '機首の向きへ撃つ');
      L.push(`1発の威力 ${n1(s.dmg ?? 0)}${(s.pellets ?? 1) > 1 ? ` × 1回に${s.pellets}発（${s.twin ? '平行に並べて' : '扇形に広げて'}）` : ''}`);
      L.push(`撃つ間隔 ${n1(s.cd ?? 0)}秒（1秒に約${n1(1 / (s.cd || 1))}回）→ 全部当たると毎秒 約${Math.round(dps(it))}ダメージ`);
      L.push(`射程 約${Math.round((s.speed ?? 0) * (s.life ?? 0))}（弾の速さ ${s.speed}）${(s.spread ?? 0) >= 0.1 ? '。弾が散らばる' : ''}`);
      if (s.pierce) L.push(`敵を${s.pierce}体まで貫通する`);
      if (s.charge) L.push(`押し続けると${s.charge}秒ためてから撃つ`);
      if (s.aoe) L.push(`当たると半径${s.aoe}が爆発し、周りの敵にも威力の60%${it.base === 'flak' || it.id === 'flak' ? '。当たらなくても射程の端で炸裂（80%）' : ''}`);
      if (s.chain) L.push(`当たると近くの敵へ電撃が${s.chain}回まで飛び移る（1回ごとに威力70%）`);
      if (s.stunHit) L.push(`当てた相手を${s.stunHit}秒止める（武器・ブーストが使えなくなる）`);
      if (s.spinUp) L.push(`押し続けると砲身が回り、${n1(s.spinUp)}秒で撃つ間隔が ${n1(s.cdMin ?? 0)}秒（1秒に約${n1(1 / (s.cdMin || 1))}回）まで速くなる。離すと元に戻る`);
      if (s.acc) L.push(`飛ぶほど速くなる（1秒で速さ ×${n1(1 + s.acc)}）。遠くの相手ほど避けにくい`);
      if (s.frag) L.push(`${n1(s.frag)}秒飛ぶと${s.fragN}個の小爆弾に割れる（1つの威力 ${n1(s.fragDmg ?? 0)}・半径${s.aoe}の爆発）`);
      if (s.zone === 'fire') L.push(`当たった所・届いた所に半径${s.zoneR}の炎の海が${s.zoneT}秒残り、中の相手を毎秒${n1(s.zoneDps ?? 0)}で燃やし続ける`);
      if (s.zone === 'grav') L.push(`当たった所・届いた所に半径${s.zoneR}の重力の渦が${s.zoneT}秒できる。中の敵を引き寄せて毎秒${n1(s.zoneDps ?? 0)}で押しつぶし、最後に弾ける（ボスは引き寄せない）`);
    } else if (s.kind === 'beam') {
      L.push(`押している間、機首の向きへ長さ${s.range}の光線を照射し続ける。最初に当たった相手を焼く`);
      L.push(`${n1(s.cd ?? 0)}秒ごとに威力 ${n1(s.dmg ?? 0)}（照射し続けると毎秒 約${Math.round((s.dmg ?? 0) / (s.cd || 1))}ダメージ）。壁・小惑星で止まる`);
    } else if (s.kind === 'homing') {
      L.push(`曲がりながら敵を追う細いレーザーを${s.pellets ?? 1}本まとめて撃つ（弾薬はいらない）`);
      L.push(`1本の威力 ${n1(s.dmg ?? 0)}、撃つ間隔 ${n1(s.cd ?? 0)}秒。約${n1(s.life ?? 0)}秒飛ぶ（射程 約${Math.round((s.speed ?? 0) * (s.life ?? 0))}）`);
      L.push('相手のフレア・迎撃レーザーでは撃ち落とされない（ミサイルではない）');
    } else if (s.kind === 'disc') {
      L.push('回るノコギリ刃を投げる。約0.5秒飛ぶと減速して、自分の所へ戻ってくる');
      L.push(`行きも帰りも、触れた相手を何度でも切る（威力 ${n1(s.dmg ?? 0)}・同じ相手には0.3秒に1回）。撃つ間隔 ${n1(s.cd ?? 0)}秒`);
    } else if (s.kind === 'nova') {
      L.push(`機体の周り半径${s.radius}へ衝撃波を放つ（威力 最大${n1(s.dmg ?? 0)}・遠いほど弱い）。${n1(s.cd ?? 0)}秒に1回`);
      L.push('当たった敵を吹き飛ばして、一瞬よろめかせる（ボスは吹き飛ばない）');
    } else if (s.kind === 'missile') {
      L.push('近くの敵を自動で追いかけるミサイル（狙わなくてよい）');
      L.push(`威力 ${n1(s.dmg ?? 0)}${(s.pellets ?? 1) > 1 ? ` × 1回に${s.pellets}発` : ''}、撃つ間隔 ${n1(s.cd ?? 0)}秒`);
      L.push(`飛ぶ速さ ${s.speed}、約${n1(s.life ?? 0)}秒飛ぶ（射程 約${Math.round((s.speed ?? 0) * (s.life ?? 0))}）`);
      if (s.aoe) L.push(`当たると半径${s.aoe}が爆発し、周りの敵にも威力の60%`);
      if (ammo) L.push(ammo);
      L.push('相手のフレア・迎撃レーザーで撃ち落とされることがある');
    } else if (s.kind === 'mine') {
      L.push(`機体の後ろに地雷を置く（1秒後に作動し、${Math.round(s.life ?? 0)}秒残る）`);
      L.push(`近づいた敵に威力 ${n1(s.dmg ?? 0)}（半径${s.radius}）。置ける間隔 ${n1(s.cd ?? 0)}秒`);
      if (ammo) L.push(ammo);
    } else if (s.kind === 'emp') {
      L.push(`周り半径${s.radius}の敵の武器とブーストを止める（敵は3秒・プレイヤーは2秒）`);
      L.push(`${n1(s.cd ?? 0)}秒に1回使える`);
    }
    L.push('同じ種類の武器を複数付けると、同じボタンでまとめて撃つ');
  } else if (it.part === 'def') {
    if (s.kind === 'barrier') {
      L.push(`付けた向きから受けるダメージを${pct(s.guard ?? 0)}減らす`);
      L.push(`耐久 ${s.shieldHp ?? SHIELD_HP}: 合計でこれだけ防ぐと割れる。${SHIELD_REGEN_SEC}秒攻撃を受けなければ元に戻る（シールドセルですぐ戻せる）`);
      if (s.reflect) L.push(`受けたダメージの${pct(s.reflect)}を、撃ってきた相手に返す`);
      if (s.absorb) L.push(`防いだダメージの${n1(s.absorb)}倍を、ブーストのエネルギーに変える`);
      if (s.deflect) L.push(`その向きから来た弾を、${pct(s.deflect)}の確率で撃った相手へ跳ね返す（威力80%）`);
    } else if (s.kind === 'armor') {
      L.push(`付けた向きから受けるダメージを${pct(s.guard ?? 0)}減らす。何発受けても割れない`);
      if (s.reactCd) L.push(`その向きから強い攻撃（12以上）を受けると表面が爆発し、その一撃を65%減らして、半径${s.radius}の敵に威力${n1(s.dmg ?? 0)}で反撃する（${n1(s.reactCd)}秒に1回）`);
      if (s.ram) L.push(`ぶつかった相手に威力${n1(s.ram)}を与えて押し返す（同じ相手には0.5秒に1回）。どの向きに付けても全周に効く`);
    }
    else if (s.kind === 'phase') L.push(`${n1(s.phaseCd ?? 0)}秒に1回、受けた攻撃を丸ごと消す（自動）。どの向きに付けても全周に効く`);
    else if (s.kind === 'osh') L.push(`耐久${s.osh}の全方位シールド。どの向きの攻撃も先に受け止める。${n1(s.oshDelay ?? 6)}秒攻撃を受けなければ、約2秒で元に戻る`);
    else if (s.kind === 'gdrone') L.push(`機体の周りを回るドローンが、近く（${s.radius}）に来た相手の弾を${n1(s.cd ?? 0)}秒ごとに1発撃ち落とす`);
    else if (s.kind === 'pd') L.push(`半径${s.radius}に近づいたミサイル・地雷を、${n1(s.cd ?? 0)}秒ごとに1つ自動で撃ち落とす`);
    else if (s.kind === 'hull') L.push(`最大HPが${s.addHp}増える（どの向きに付けても同じ）`);
    else if (s.kind === 'flare') L.push(`半径${s.radius}に入った敵のミサイルを、全部まとめて撃ち落とす（${n1(s.cd ?? 0)}秒ごと・自動）`);
  } else if (it.part === 'engine') {
    L.push(`巡航速度 +${s.addSpeed ?? 0}（機体だけの速さ ${FRAME.speed} → ${FRAME.speed + (s.addSpeed ?? 0)}）`);
    if (s.fuelMul) L.push(`燃料のもち ×${s.fuelMul}${s.fuelMul >= 1 ? '（燃料が長もち）' : '（燃料の減りが早い）'}`);
    if (s.turnMul) L.push(`旋回の速さ ×${s.turnMul}`);
    if (s.accelMul) L.push(`加速・減速 ×${s.accelMul}（止まる・切り返すのが速い）`);
    if (it.weight < 1) L.push(`重さ ${it.weight}kg と軽い`);
  } else if (it.part === 'booster') {
    if (s.warp) { L.push(`ブーストを押すと${n1(s.warpCharge ?? 2)}秒エネルギーをため、狙った所へ瞬間移動する（最大 ${s.warp}）`); L.push(`PCはマウスの位置へ。スマホはブーストボタンを押したまま引っぱった方向へ（引っぱるほど遠く。引っぱらなければ機首の向きへ最大距離）`); L.push(`ためている間は、行き先（輪）とルート（点線）が出る。狙いを動かせば行き先も変わる。もう一度押すとやめる`); L.push(`エネルギー ${WARP_COST} を使い、使ったあと ${WARP_CD}秒は使えない。壁・小惑星の手前で止まり、止められている間はためられない`); L.push('ブースト中の加速はない（ワープ専用）'); }
    if (s.dash) L.push(`ブーストを押すと、進んでいる方向へ一瞬で飛び出す（速さ ${s.dash}・エネルギー ${s.dashCost ?? DASH_COST}）。押し続けても加速しない`);
    if (s.phase) L.push(`ダッシュした瞬間から${n1(s.phase)}秒間は無敵（攻撃をすり抜ける）`);
    if (s.kick) L.push(`ブーストを押した瞬間に速さ${s.kick}まで一気に加速する（エネルギー ${KICK_COST}）。押し続けるとふつうのブースト`);
    if (s.ramB) L.push(`ブースト中は、ぶつかった相手に威力${n1(s.ramB)}を与えて押し返す`);
    if (s.bguard) L.push(`ブースト中は受けるダメージを${pct(s.bguard)}減らす`);
    if (s.cruise) L.push('ブースト中は武器を撃てない（そのかわり、とても速い）');
    if (s.boost) L.push(`ブースト中の速さ ×${s.boost}`);
    if (s.drain) L.push(`ブースト中のエネルギー消費 毎秒${s.drain}（エネルギーは止めると回復）`);
    if (s.enRegen) L.push(`エネルギーの回復 ×${s.enRegen}`);
  } else if (it.part === 'cus' || it.part === 'chip') {
    if (s.addCus) { L.push(`付けたカスタム枠の下に、カスタム枠が${s.addCus}つ増える。増えた枠には別のカスタム部品を付けられる`); L.push('増えた枠には、カスタム増設ユニットは付けられない。外す時は、先に下の枠の部品を外す'); }
    if (s.turnMul) L.push(`旋回の速さ ×${s.turnMul}`);
    if (s.addEquipKg) L.push(`装備できる重さ +${s.addEquipKg}kg（基本 ${FRAME.equipKg}kg）`);
    if (s.radar) L.push(`レーダー（ミニマップ）の範囲 ×${s.radar}`);
    if (s.autoDmg) L.push(`半径${s.autoRange}の敵を自動で撃つ（威力 ${n1(s.autoDmg)}・${n1(s.autoCd ?? 0)}秒ごと）。向きに関係なく撃つ`);
    if (s.regen) L.push(`応急修理: 戦闘中でない時（攻撃した・受けたあと8秒たつと）、HPが毎秒${n1(s.regen)}回復。最大HPの${REGEN_CAP * 100}%までしか戻らず、1回の出撃で直せるのは最大HPの${REGEN_POOL * 100}%まで（拠点に戻るとまた使える）`);
    if (s.magnet) L.push(`半径${s.magnet}のドロップ品を自動で回収（0.5秒ごと）`);
    if (s.dmgMul) L.push(`全部の武器の威力 ×${s.dmgMul}`);
    if (s.rofMul) L.push(`全部の武器の撃つ間隔 ×${s.rofMul}（速く撃てる）`);
    if (s.enRegen) L.push(`ブーストのエネルギー回復 ×${s.enRegen}`);
    if (s.jam) L.push(`敵の追跡ミサイルは、${s.jam}より近づくまで追ってこない`);
    if (s.luck) L.push(`敵が落とす部品のレアリティが上がりやすい（+${s.luck}）`);
    if (s.options) L.push(`機体の両横に子機が${s.options}つつく。武器を撃っている間、子機も光弾を撃つ（威力 ${n1(s.dmg ?? 0)}・${n1(s.cd ?? 0)}秒ごと）`);
    if (s.orbit) L.push(`半径${s.radius}を3枚の刃が回り、触れた相手を切る（威力 ${n1(s.orbit)}・同じ相手には0.45秒に1回）`);
    if (s.overdrive) L.push(`HPが40%を下回ると、全部の武器の威力 ×${s.overdrive}・撃つ間隔 ×0.8`);
    if (s.leech) L.push(`与えたダメージの${pct(s.leech)}だけHPが回復する（1回の出撃で最大HPの30%まで。拠点に戻るとまた使える）`);
    if (s.crit) L.push(`弾・ビーム・刃が${pct(s.crit)}の確率で会心（2倍のダメージ）になる`);
    if (s.adren) L.push(`敵を倒すと、ブーストのエネルギーが35回復し、${n1(s.adren)}秒間 速さ ×${ADREN_MUL}`);
    if (s.addSlots) L.push(`戦利品・物資保管庫 +${s.addSlots}マス`);
    if (s.addCargo) L.push(`戦利品・物資保管庫 +${s.addCargo}kg`);
    if (s.addBankSlots) L.push(`メモリーバンク +${s.addBankSlots}マス`);
    if (s.addBank) L.push(`メモリーバンク +${s.addBank}kg`);
    if (s.addTankSlots) L.push(`貯蔵タンク +${s.addTankSlots}マス`);
    if (s.addTank) L.push(`貯蔵タンク +${s.addTank}kg`);
  } else if (it.use) {
    const u = it.use;
    L.push(u.kind === 'heal' ? (u.amount >= 999 ? 'HPを全回復する' : `HPを${u.amount}回復する`) : u.kind === 'fuel' ? `燃料を${u.amount}%補給する（積んでいる燃料の量まで）` : u.kind === 'shield' ? '割れたバリアも含めて、バリアをすぐ全回復する' : 'ブーストのエネルギーを満タンにする');
    L.push(`使い方: 持ち物で選んで「使う」、または画面の使うボタン（PCは1〜4キー）。${u.kind === 'heal' ? '使ったあと6秒' : '使ったあと3秒'}は同じ種類を使えない`);
    if (u.kind !== 'energy') L.push('戦闘中（攻撃した・受けたあと8秒）は使えない');
    if (u.kind === 'heal' || u.kind === 'fuel') L.push(`拠点の外では${u.kind === 'heal' ? '修理キット' : '燃料缶'}は3回まで（大小あわせて）。拠点に戻ると回数が戻る`);
    L.push('戦利品・物資保管庫・メモリーバンクのどれに入っていても使える');
  } else if (isAmmo(it.id)) {
    const users = Object.values(ITEMS).filter(x => x.stats?.ammo === it.id).map(x => x.name);
    if (users.length) L.push(`使う武器: ${users.join('・')}`);
    L.push('貯蔵タンクに入れておくと、撃つたびに1つずつ減る');
  }
  return L;
}

/** その部品を付けるならこの枠（空いている枠を優先） */
export function slotFor(key: string): Slot | null {
  const eq = S.prof?.equip; if (!eq) return null;
  const c = SLOTS.filter(s => fitsSlot(key, s) && slotOpen(eq, s)); if (!c.length) return null;
  return c.find(s => !eq[s]) ?? c[0];
}
/** 今の装備と比べて、付けると何が変わるか */
export function compare(key: string, forSlot?: Slot): HTMLElement | null {
  const it = item(key), eq = S.prof?.equip; if (!it?.part || !eq) return null;
  const on = SLOTS.find(s => eq[s] === key);
  if (on && !forSlot) return el('p', { class: 'note ion' }, `✓ いま「${SLOT_JA[on]}」に付けています`);
  const slot = forSlot ?? slotFor(key); if (!slot) return null;
  const cur = eq[slot], lv = S.prof.lv ?? 1, a = shipStats(eq, lv), b = shipStats({ ...eq, ...(on ? { [on]: cur } : {}), [slot]: key }, lv);   // 枠から枠へ動かす時は入れ替え
  const rows: [string, string, string, boolean][] = [];   // 名前・今・付けた後・良くなるか
  const add = (ja: string, x: number, y: number, f = (v: number) => n1(v), lowGood = false) => { if (Math.abs(x - y) > 1e-6) rows.push([ja, f(x), f(y), lowGood ? y < x : y > x]); };
  if (it.part === 'atk') {
    const ci = cur ? item(cur) : undefined, d0 = ci ? dps(ci) * a.dmgMul / a.rofMul : 0, d1 = dps(it) * b.dmgMul / b.rofMul;
    if (d0 || d1) add('この枠の毎秒ダメージ', d0, d1, v => String(Math.round(v)));
    const r0 = ci?.stats ? (ci.stats.speed ?? 0) * (ci.stats.life ?? 0) : 0, r1 = it.stats ? (it.stats.speed ?? 0) * (it.stats.life ?? 0) : 0;
    if (r0 || r1) add('射程', r0, r1, v => String(Math.round(v)));
  }
  const K: [keyof ShipStats, string, ((v: number) => string)?, boolean?][] = [
    ['speed', '巡航速度', v => String(Math.round(v))], ['boostSpeed', 'ブースト中の速さ', v => String(Math.round(v))], ['drain', 'ブーストの消費', v => String(Math.round(v)), true],
    ['turn', '旋回', v => n1(v)], ['accel', '加速', x2], ['enRegen', 'エネルギー回復', x2], ['fuelEff', '燃料のもち', x2],
    ['hp', '最大HP', v => String(Math.round(v))], ['shield', 'バリアの耐久', v => String(Math.round(v))], ['regen', 'HP回復（毎秒）', v => n1(v)],
    ['dmgMul', '武器の威力', x2], ['rofMul', '撃つ間隔', x2, true], ['magnet', '自動回収の範囲', v => String(Math.round(v))], ['autoDmg', '自動砲塔の威力', v => n1(v)],
    ['jam', 'ミサイルに追われない距離', v => String(Math.round(v))], ['luck', 'レア運', v => n1(v)], ['radar', 'レーダー範囲', v => String(Math.round(v / 100))],
    ['cargoSlots', '保管庫のマス', v => String(v)], ['cargoCap', '保管庫の重さ', v => `${v}kg`], ['bankSlots', 'メモリーバンクのマス', v => String(v)], ['bankCap', 'メモリーバンクの重さ', v => `${v}kg`],
    ['tankSlots', '貯蔵タンクのマス', v => String(v)], ['tankCap', '貯蔵タンクの重さ', v => `${v}kg`], ['equipCap', '装備の重量限界', v => `${v}kg`],
  ];
  for (const [k, ja, f, lg] of K) add(ja, a[k] as number, b[k] as number, f, lg);
  const d = DEF_DIR[slot];
  if (d !== undefined) add(`${DIR[d]}からのダメージ軽減`, a.guard[d], b.guard[d], v => pct(v));
  add('装備の重さ', a.equipKg, b.equipKg, v => `${n1(v)}kg`, true);
  const over = b.equipKg > b.equipCap + 1e-9;
  return el('div', { class: 'icmp' },
    el('b', {}, `「${SLOT_JA[slot]}」に付けると（今: ${cur ? itemName(cur) : '空き'}）`),
    rows.length ? el('div', { class: 'icg' }, ...rows.flatMap(([ja, x, y, good]) => [el('span', {}, ja), el('span', { class: 'icx' }, x), el('span', {}, '→'), el('b', { class: good ? 'up' : 'down' }, y)]))
      : el('p', { class: 'note' }, '機体の数値は変わりません（効果は上の「できること」）'),
    over ? el('p', { class: 'note safeng' }, `⚠ 重量限界（${b.equipCap}kg）を超えるので、このままでは付けられません`) : null);
}

/** 素材などの使い道（これを材料にする物）と作り方 */
function usesOf(key: string): HTMLElement[] {
  const base = item(key)?.base ?? key, out: HTMLElement[] = [];
  const uses = [...new Set(RECIPES.filter(r => r.need[base]).map(r => itemName(r.out)))];
  if (uses.length) out.push(el('p', { class: 'note' }, `🔧 材料になる物: ${uses.slice(0, 10).join('・')}${uses.length > 10 ? ` ほか${uses.length - 10}種` : ''}`));
  const r = RECIPES.find(x => x.out === base);
  if (r) out.push(el('p', { class: 'note' }, `🛠 作り方（ファブリケーター）: ${Object.entries(r.need).map(([d, n]) => `${itemName(d)}×${n}`).join('＋')}${r.n > 1 ? ` → ${r.n}個` : ''}`));
  return out;
}
/** 手に入る場所（ダンジョン・敵・ショップ） */
function whereFrom(key: string): HTMLElement | null {
  const base = item(key)?.base ?? key, places: string[] = [];
  const dk = (Object.keys(DUNGEON_LOOT) as DungeonKind[]);
  const inChest = dk.filter(k => DUNGEON_LOOT[k].chest.some(x => x.d === base)), inSp = dk.filter(k => DUNGEON_LOOT[k].special.some(x => x.d === base)), inBoss = dk.filter(k => DUNGEON_LOOT[k].boss.some(x => x.d === base)), inParts = dk.filter(k => DUNGEON_LOOT[k].parts.includes(base));
  if (inChest.length) places.push(`宝箱（${inChest.map(k => DUNGEON_LABEL[k]).join('・')}）`);
  if (inSp.length) places.push(`ダンジョンの敵（${inSp.map(k => DUNGEON_LABEL[k]).join('・')}）`);
  if (inBoss.length) places.push(`ボス（${inBoss.map(k => DUNGEON_LABEL[k]).join('・')}）`);
  if (inParts.length) places.push(`よく落ちるダンジョン（${inParts.map(k => DUNGEON_LABEL[k]).join('・')}）`);
  const ek = (Object.keys(ENEMY_LOOT) as (keyof typeof ENEMY_LOOT)[]).filter(k => ENEMY_LOOT[k].some(x => x.d === base));
  if (ek.length) places.push(`${ek.map(k => LOOT_KIND_JA[k]).join('・')}の敵`);
  if (item(key)?.part && !inParts.length) places.push('敵がまれに落とす');
  if (SHOP_ALWAYS.includes(base)) places.push(`ショップ（${shopPrice(base)} cr）`);
  else if (item(key)?.part && (ITEMS[base]?.price ?? 0) > 0) places.push('ショップの日替わり');
  if (RECIPES.some(r => r.out === base)) places.push('製作');
  return places.length ? el('p', { class: 'note' }, `📦 手に入る場所: ${places.join('、')}`) : null;
}

export function itemInfo(key: string): HTMLElement {
  const it = item(key); if (!it) return el('p', { class: 'note' }, key);
  const box = el('div', { class: 'iinfo' }), r = it.rarity;
  // 種類・レアリティ・重さ
  const tag = it.part ? (r === undefined ? el('span', { class: 'rar', style: 'background:#55606c' }, '標準品') : el('span', { class: 'rar', style: `background:${RARITY_COLOR[r]}` }, RARITY[r]))
    : el('span', { class: 'rar', style: 'background:#55606c' }, it.use ? '消耗品' : isAmmo(key) ? '弾薬' : key.startsWith('skin_') ? 'スキン' : '素材');
  box.append(el('div', { class: 'irow' }, tag, el('span', { class: 'note' }, `${it.part ? `${KIND_JA[it.part]}の部品　` : ''}重さ ${it.weight}kg`)));
  if (it.part && r !== undefined && r > 0) {   // レア度の安全レベル（足りないと撃墜された時に落とす）
    const ok = safeFor(r, S.prof?.lv ?? 1);
    box.append(el('p', { class: ok ? 'note safeok' : 'note safeng' }, ok ? `✓ 安全レベル ${RARITY_LV[r]}（撃墜されても落とさない）`
      : `⚠ 安全レベル ${RARITY_LV[r]}（いまLv${S.prof?.lv ?? 1}）: 撃墜されると、装備中でもメモリーバンクの中でも30%の確率で落としてしまう`));
  }
  box.append(el('p', { class: 'iplace' }, '📍 ' + placeOf(key)));
  if (it.desc) box.append(el('p', { class: 'idesc' }, it.desc));
  const ef = effectLines(it);
  if (ef.length) box.append(el('div', { class: 'ieff' }, el('b', {}, 'できること'), el('ul', {}, ...ef.map(x => el('li', {}, x)))));
  const cmp = compare(key); if (cmp) box.append(cmp);
  // 性能と個体値（0〜100）。レアリティごとの範囲の中で決まる
  const stats = it.stats ?? {};
  const lines = (Object.keys(STAT_JA) as (keyof typeof STAT_JA)[]).filter(k => typeof (stats as any)[k] === 'number');
  if (lines.length && it.iv) {
    const tb = el('div', { class: 'istats' });
    for (const k of lines) {
      const R = STAT_JA[k]!, v = (stats as any)[k] as number, iv = it.iv?.[k];
      const shown = k === 'guard' ? pct(v) : k === 'cd' ? `${v.toFixed(2)}${R.unit}` : `${v}${R.unit ?? ''}`;
      tb.append(el('span', {}, R.ja), el('b', {}, shown),
        iv === undefined ? el('small', { class: 'note' }, '—') : el('span', { class: 'ivbar', title: `個体値 ${iv}/100` }, el('i', { style: `width:${iv}%;background:${RARITY_COLOR[it.rarity ?? 0]}` }), el('em', {}, String(iv))));
    }
    box.append(el('b', { class: 'ish' }, '性能と個体値'), tb, el('p', { class: 'note' }, '個体値（0〜100）が高いほど性能が良い。レアリティごとに範囲があり（コモン0〜19 … レジェンダリー80〜100）、上のレアリティは超えない。'));
  } else if (it.part && !it.iv) box.append(el('p', { class: 'note' }, '標準品: 個体値のない基本の性能。製作・ドロップ・ショップで手に入る物はレアリティと個体値が付く。'));
  box.append(...usesOf(key));
  const wf = whereFrom(key); if (wf) box.append(wf);
  if (it.price) box.append(el('p', { class: 'note' }, `💰 売値 ${sellPrice(key)} cr`));
  return box;
}

/** 部品を付ける・付け替える前の確認: 変わる数値を見せて、ボタンで決める */
export function confirmEquip(key: string, slot: Slot, run: () => void, opt?: { main?: string; note?: string; alt?: { label: string; run: () => void } }) {
  const eq = S.prof?.equip ?? {}, cur = eq[slot], it = item(key); if (!it) return;
  const box = document.getElementById('sheetBody')!; box.textContent = '';
  const r = it.rarity, over = (() => { const lv = S.prof.lv ?? 1, b = shipStats({ ...eq, [slot]: key }, lv); return b.equipKg > b.equipCap + 1e-9; })();
  box.append(el('div', { class: 'eqc' },
    el('h3', {}, cur ? '部品を付け替えますか？' : '部品を付けますか？'),
    el('div', { class: 'eqswap' },
      el('div', { class: 'eqp' }, el('small', {}, '今'), el('b', {}, cur ? itemName(cur) : '空き')),
      el('span', { class: 'eqar' }, '→'),
      el('div', { class: 'eqp new', style: r !== undefined ? `border-color:${RARITY_COLOR[r]}` : '' }, el('small', {}, `付けた後（${SLOT_JA[slot]}）`), el('b', {}, `${itemName(key)}${r !== undefined ? `［${RARITY[r]}］` : ''}`))),
    compare(key, slot) ?? el('p', { class: 'note' }, '機体の数値は変わりません'),
    opt?.note ? el('p', { class: 'note' }, opt.note) : null,
    el('div', { class: 'acts' },
      el('button', { class: 'pri', disabled: over, onclick: () => { document.getElementById('sheet')!.classList.add('hide'); run(); } }, opt?.main ?? (cur ? '入れ替える' : '付ける')),
      opt?.alt ? el('button', { disabled: over, onclick: () => { document.getElementById('sheet')!.classList.add('hide'); opt.alt!.run(); } }, opt.alt.label) : null,
      el('button', { class: 'ghost', onclick: () => document.getElementById('sheet')!.classList.add('hide') }, 'やめる'))));
  document.getElementById('sheet')!.classList.remove('hide');
}
