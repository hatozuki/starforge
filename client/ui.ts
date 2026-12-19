// 格納庫（出撃準備）・製作・ショップ・取引所・コロシアム・飛行中の積荷パネル・チャット・お知らせ
import { type Cargo, sellPrice, rarityOdds, CHEST_SLOTS, FUEL_KG, KIND_JA, LOADOUT_SLOTS, RARITY, RARITY_COLOR, SLOTS, SLOT_JA, item, ITEMS, RECIPES, SHOP_ALWAYS, dailyShop, fuelKg, isAmmo, itemName, shipStats, shopPrice } from '../shared/defs';
import type { ChatRow, DmRow } from '../shared/protocol';
import { clearPick, paint, setupPick } from './pick';
import { S, el, stn as st } from './state';
import { icon } from './icons';
import { shipPanel } from './inv';
import { accsPage, cosShopPage, petTyping, petsPage, setFacGetter, skinsPage } from './growth';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
let tab = 'ship';
export const menuOpen = () => !$('#menu').classList.contains('hide');

/* ---------- お知らせ（ベル） ---------- */
/**
 * 運営からのお知らせ（新しい順）。更新のたびに一番上へ足す。d = 日付
 */
const NEWS: { d: string; t: string; m: string[] }[] = [
  { d: '2026-12-19', t: '図鑑に「部品」のページを追加', m: [
    '図鑑に「部品」タブを追加しました。攻撃・防御・カスタム・エンジン・ブースター・拡張チップの種類ごとに、全部の部品を見られます。',
    '部品を選ぶと、その部品を付けた機体が実際に動く様子をプレビューで見られます（ゲームの中と同じ演出。攻撃は的を撃ち、防御は撃たれた弾を受け止め、エンジン・ブースターは飛んでいる様子）。',
    'それぞれの部品の効果と、手に入れ方（初期装備・ショップ・よく落ちるダンジョン・敵の落とし物・週間ランキング）、作り方（製作の材料）も書いてあります。ダンジョンの名前を押すと、そのダンジョンのページへ移ります。',
  ] },
  { d: '2026-12-19', t: '新しい部品33種類を追加・火炎放射器を強化', m: [
    '火炎放射器: 射程を約2倍（約140 → 約280）にし、炎の見た目を作り直しました。青い口火から白→黄→橙→赤と色が変わりながら大きく広がり、火の粉と黒い煙を残します。',
    '新しい武器（9）: ビームレーザー（押している間照射）・ホーミングレーザー（曲がる4本）・クラスター砲（8つに割れる）・ナパーム弾（炎の海が残る）・グラビティボム（重力の渦で引き寄せる）・ガウスキャノン（飛ぶほど加速）・リッパーディスク（戻ってくるノコギリ）・ガトリングバルカン（押すほど速くなる）・ノヴァブラスト（全方位の衝撃波）。',
    '新しい防御（6）: デフレクター（弾を跳ね返す）・位相シールド（数秒に1回攻撃を消す）・カウンター装甲（強い一撃で爆発して反撃）・オーバーシールド（全方位の泡）・スパイク装甲（体当たり）・迎撃ドローン（弾を撃ち落とす）。',
    '新しいカスタム（6）: オプション（一緒に撃つ子機）・オービタルブレード（回る刃）・オーバードライブコア（ピンチで強くなる）・ドレインモジュール（吸収）・照準コンピューター（会心）・アドレナリン回路（倒すと加速）。',
    '新しいエンジン（6）とブースター（6）: エンジンごとに噴射の色と形が変わります（プラズマ・核融合・ソーラーセイル・反物質・ドリフト・オーバーチャージ）。ブースターはツインダッシュ・ラム・シールド・クルーズ・フェイズダッシュ（無敵の残像）・ロケット。',
    '新しい部品はダンジョンの種類ごとに出やすい物が決まっています（図鑑で確認できます）。ビームレーザー・ガトリングバルカン・ナパーム弾・オーバーシールド・オプション・プラズマエンジン・ロケットブースターは製作もできます。',
  ] },
  { d: '2026-12-19', t: 'チャットに「入力中」を表示・ボタン配置の不具合を修正', m: [
    'チャットで誰かが文字を打っている間、入力欄の上に「入力中…」と出るようにしました。公開チャットでは「〇〇 が入力中」と名前つき、個人チャットでは相手が打っている時に「入力中」とだけ出ます（打っている文字は送りません）。',
    'スマホで「PC版の画面で表示」をオンにしている時、ボタン配置の編集でメニューのボタンやアイテムの棚が画面の一部にしか置けず、指より遅れて動いていたのを直しました。どこにでも置けます。',
  ] },
  { d: '2026-12-19', t: 'スマホで星図の目的地がうまく選べない不具合を直しました', m: [
    '「PC版の画面で表示」をオンにしている時、星図を押した場所と選ばれる場所がずれていたのを直しました。オン・オフどちらでも、縦持ち・横持ちどちらでも、押した所がそのまま選ばれます。',
    'あわせて、PC版の画面の時に一覧などのスクロールが指より速く動いていたのと、持ち物をつかんでいる間に一覧がスクロールしてしまうことがあったのも直しました。',
  ] },
  { d: '2026-12-19', t: 'スマホでドラッグ&ドロップできない不具合を直しました', m: [
    'スマホで持ち物を押さえてつかみ、指を動かすと、途中で画面のスクロールに切り替わってドラッグが切れていたのを直しました。',
    '使い方: アイテムを少し（約0.2秒）押さえると枠が光ってつかめます。そのまま移したい欄・枠まで指を動かして離します。すぐに指を動かすと、これまでどおり画面のスクロールになります。',
  ] },
  { d: '2026-12-19', t: '星図にダンジョンのレベルの目安を表示', m: [
    'ダンジョンのレベルは Lv1〜10 です。いちばん近い拠点から離れるほど高くなります（約9000ごとに1上がる）。拠点の近くは Lv3 までなので、高いレベルを探す時は遠くへ。',
    '星図に、場所ごとのレベルを色（緑→黄→赤）と点線の境目、「LvN」の札で表示しました。上の「Lvの目安」ボタンで消せます。',
  ] },
  { d: '2026-12-19', t: 'ワープドライブで狙った所へ飛べるように', m: [
    'PC: ワープドライブをためている間、マウスカーソルの位置が行き先になります（最大距離より遠い時は最大距離まで）。行き先がどの向きでも見えるよう、カメラが少し引きます。',
    'スマホ: ブーストボタンを押したまま指を引っぱると、その方向が行き先になります。引っぱるほど遠くへ（ボタンから約130pxで最大距離）。引っぱらずに押すだけなら、これまでどおり機首の向きへ最大距離です。',
    'ためている間はいつでも狙いを変えられます。まわりのプレイヤーにも、あなたの行き先が見えます。',
  ] },
  { d: '2026-12-19', t: '画面の重なりを直しました', m: [
    '上のボタンの列が右上のレーダーや、となりのボタンの名前と重ならないようにしました（ランキングは「順位」、お知らせは「通知」と短く表示）。',
    '機体プレビューが枠の中いっぱいに広がるようにしました。横や縦に余裕があるときは、部品の枠を広げて大きく見やすくします。',
    '星図の下の操作の説明と、マークの見方が重ならないようにしました。',
  ] },
  { d: '2026-12-19', t: '保管箱の危険を目立つように知らせる', m: [
    '保管箱の偽装がほかのプレイヤーの攻撃で解けた時と、保管箱からアイテムを持っていかれた時に、⚠マークつきで知らせるようにしました。「あなたへのお知らせ」には赤い線を引いて残ります',
    'ログインしていない間に起きた場合も、次に入った時にまとめて届きます（これまでは、その場にいないと分かりませんでした）',
  ] },
  { d: '2026-12-19', t: '機体プレビュー・拡張チップ・アクセサリー編集の見た目を修正', m: [
    '機体プレビューが入れ物より大きくなって上下が切れていたのを、いつも全体が収まる大きさにしました。図が小さい時は「1.0kg」の表示を出さず、文字が重ならないようにしました',
    '拡張チップの下に長い説明が何行も出ていたのを、短い名前（例: 保管庫 重さ＋）だけにしました（説明は長押しや選んだ時のカードで見られます）',
    'アクセサリーの編集画面で「外す」ボタンを選んだアクセサリーの名前の横に移し、ボタンがはみ出して1つだけ下の行に回らないようにしました',
  ] },
  { d: '2026-12-19', t: 'スマホで PC版の画面にできる設定', m: [
    '設定の「画面表示」に「PC版の画面で表示」を追加しました（スマホ・タブレットだけ）。オンにすると、メニュー・持ち物・ペットなどの画面が PC版と同じ並び・同じ大きさのバランスのまま、スマホの画面に収まるように縮めて表示されます',
    '文字がつぶれたりボタンが押しにくくなったりしないよう、縮めるのは 0.72倍までにしています。ゲームの絵と操作（スティック・攻撃ボタン・ブースト）はスマホのままの大きさです',
  ] },
  { d: '2026-12-19', t: 'スマホの画質とUIを改善・アクセサリーの編集画面を見直し', m: [
    'スマホなど細かい画面では、ゲーム画面を端末の細かさに合わせて描くようにしました（ぼやけ・ギザギザが減ります）。重くならないよう画質の設定で上限を決め（低・中・高）、遅い端末では自動で少し下げます',
    'アクセサリーの編集画面を見直しました: ペットを少し小さく描いて大きなアクセサリーもはみ出しにくく、真ん中の目安線を追加。大きさ・回転は「−」「＋」で細かく合わせられ、数字を押すと元に戻ります。前／後ろの切り替えと重なり順（手前・奥）を分かりやすくしました',
    'スマホ: 画面上のボタンの名前を読みやすく（「順位」「通知」に短く）、登録のおすすめ表示がメニューや持ち物に重ならないように、エモート一覧が画面からはみ出さないように、縦持ちでもアクセサリーの編集画面が小さくならないように直しました',
    'スマホ: アクセサリー画面のカテゴリーを横にスクロールできる1行にして、一覧を広く見られるようにしました',
    'アクセサリーの編集画面で、選んだアクセサリーの操作部分やカテゴリーのボタンが押しつぶされて欠けていたのを直しました（スマホでは操作部分をコンパクトにして、一覧を見やすくしました）',
  ] },
  { d: '2026-12-19', t: 'アクセサリーを900種に・系統ごとに見られるように', m: [
    'アクセサリーのデザインを175種追加して、全225デザイン×4色（レア度）＝900種になりました。ステッキ・剣・槍・斧・銃・杖・盾・食べ物・飲み物・楽器・おもちゃ・道具・花・小物・帽子・めがね・首かざり・羽・そばに浮かぶ物 など',
    'アクセサリーに系統（帽子・頭／顔／首・胸／背中／そばに浮かぶ／武器／ステッキ・杖／食べ物・飲み物／楽器・おもちゃ／道具・小物／花）を付け、アクセサリー画面と付ける画面でカテゴリーごとに見られるようにしました',
    'アクセサリー画面を開く時に重かったのを直しました（見えている物から少しずつ描きます）',
    '1匹に付けられるアクセサリーを5つまでに増やしました',
    '新しいデザインのコモンはレベル報酬（Lv2〜100）、それ以外はトレーディングポストの日替わりに並びます。日替わりのアクセサリーは12個に増やしました',
  ] },
  { d: '2026-12-19', t: '売値アップ・好感度♥30まで・持たせるアクセサリー', m: [
    '素材やアイテムを店に売る時の値段を、少し（1.2倍に）上げました',
    'ペットの好感度は、実際に操作して遊んでいる時だけ上がるようにしました（止まったまま・放置している間は上がりません）',
    '好感度のレベルを♥30まで増やしました。好感度で解放されるエモートも♥1〜30に広げました',
    'ペットに持たせるアクセサリーを追加: 魔法のステッキ・勇者の剣・ビームサーベル・紋章の盾・三叉の槍・光線銃・星の弓・月の鎌・賢者の杖・花束・キャンディ・アイス・傘・ランタン・魔導書・旗・ギター・マイク・ティーカップ・プレゼント・スパナ・虫めがね・海賊帽・はちまき（25デザイン×4色）',
  ] },
  { d: '2026-12-19', t: 'ペットの好感度とエモートを追加', m: [
    'ペットに好感度（♥Lv1〜10）ができました。連れて歩いている間（放置していない時）1分ごとに上がり、一緒にダンジョンを攻略するとたくさん上がります。好感度はペットごとで、同じ形でも色（レア度）がちがえば別々。レア度が高いペットほど少し早く上がります',
    'ペットと一緒にするエモートを30種追加しました。エモートボタン（PCは T キー）で一覧を開いて使います。ペットが寄りそう・踊る・宙返り・ハイタッチ・お昼寝・ハートシャワー・花火 など。周りの人にも見えます',
    '手に入れ方: 18種は連れているペットの好感度（♥レベル）で解放、6種はプレイヤーのレベル報酬（Lv8〜70）、6種はトレーディングポストの「スキン・ペット」でいつでも買えます。レベル報酬とショップのエモートは、どのペットとでも使えます',
    'ペット画面で、そのペットの好感度と使えるエモートの数を見られます',
  ] },
  { d: '2026-12-19', t: 'ペットのアクセサリーを追加', m: [
    'ペットにアクセサリーを付けられるようになりました（100種: リボン・王冠・シルクハット・魔法使いの帽子・ネコ耳・天使の輪・蝶ネクタイ・マフラー・サングラス・ゴーグル・天使の羽・風船・ヘッドホン など25デザイン×4色）',
    'アウトフィッターの「ペット」で「アクセサリーを付ける」を押すと、大きく表示したペットの上でアクセサリーを指・マウスで好きな場所へ動かせます。大きさ・回転・左右反転・ペットの前か後ろかも変えられ、保存するとペットごとに残ります（1匹に4つまで）',
    '手に入れ方: コモンはレベル報酬（Lv2〜98、すでにそのレベルなら自動でもらえます）、レア・エピックはトレーディングポストの日替わり（毎日6つ）、レジェンダリーは実績の報酬です。集めた物はアウトフィッターの「アクセサリー」で見られます',
    'アクセサリーを付けたペットは、ほかのプレイヤーにもそのまま見えます',
  ] },
  { d: '2026-12-19', t: 'チャットの連続送信を修正', m: [
    '公開チャット・個人チャットで、続けてすぐに送ると2回目以降が消えて送られない不具合を直しました。続けて送った分は1秒ずつ間を空けて、順番に必ず送られます',
  ] },
  { d: '2026-12-19', t: 'アイテムをドラッグ&ドロップで動かせるように', m: [
    '持ち物・倉庫などのアイテムを、ドラッグ&ドロップで移動先の欄や装備の枠へ動かせるようになりました（PCはそのまま引っぱる。スマホは少し押さえて、アイテムが浮いてから引っぱる）',
    'これまでの「押して選ぶ → 移動先を押す」やり方もそのまま使えます。数の選択や、部品を付ける前の「どう変わるか」の確認も今まで通りです',
    '付けている部品を、ほかの付けている部品の上に動かす（押す・落とす）と、どう変わるかを見せたうえで「入れ替える（外れた部品は元の枠へ）」か「置き換える（外れた部品は保管庫へ）」を選べます。付けられない枠なら理由を表示します',
  ] },
  { d: '2026-12-19', t: '武器の演出を強化・ペット画面の修正', m: [
    'レールガン以外の武器も、発射・弾道・着弾の演出と音を武器ごとに作り直しました',
    '散弾砲: 前に広がる爆炎と煙、薬莢、「ドンッ」という重い音と装填音。フラック砲: 砲声と煙、炸裂すると火の玉・黒煙・飛び散る破片・衝撃波',
    'プラズマ砲: 砲口の衝撃波、光の粒を引く弾、着弾で紫の大きな炸裂。テスラ・イオン: 砲口から稲妻が走り、当たると四方に放電。火炎放射器: 火の粉と黒い煙。パルスビーム: 光の輪',
    'ふつうのレーザーも砲口の火花と着弾の火花・輪を追加。威力の大きい弾は衝撃波・薬莢・画面の揺れつき。ほかの人の発射・着弾も同じように見えます',
    'ペットの名前を入力している途中で、画面が描き直されて文字が消えてしまう不具合を直しました（日本語の変換中の Enter でも送られないようにしました）',
    'ペット画面を初めて開いた時に重かったのを直しました（ペットの絵を、見えている物から少しずつ描くようにしました）',
  ] },
  { d: '2026-12-19', t: 'レベルに見合わない部品の扱いを変更', m: [
    '安全レベルに届いていないレア度の部品は、撃墜されても必ず落とすのではなく、1つずつ30%の確率で落とすようになりました（装備中・メモリーバンクの中とも）',
  ] },
  { d: '2026-12-19', t: 'ペット30種追加・ペットに名前・ショップの品数アップ', m: [
    'ペットの種類を30種追加しました（全60種・300匹）: コアシェル・お掃除ディスク・ギョロメ魚・ソラウーパー・星狐・ヘルメットねこ・ロボわん・熱気球ポッド・鋼鉄ツェッペリン・星帆船・ちびロケット・スプートニク・ぷよアメーバ・ソラクマムシ・胞子ふわり・イナズマウナギ・星オウムガイ・星影コウモリ・隕石カタツムリ・ちびゴーレム・ひのたま・キノコ星人・タコ星人・ツノ星人・ボールハムスター・メカバチ・ガイドスフィア・ドリルモグラ・ホロちゃん・ソラペンギン',
    '新しいペットはそれぞれ5色（レア度）。スタンダードはレベル報酬（Lv3〜97、すでにそのレベルなら自動でもらえます）、ほかはショップの日替わりに並びます。性格と得意な動きもそれぞれあります',
    'ペットに名前をつけられるようになりました（アウトフィッターのペット画面、10文字まで）。名前はペットの下に表示され、ほかのプレイヤーにも見えます',
    'トレーディングポストの日替わりのスキンとペットを、それぞれ4つから6つに増やしました',
  ] },
  { d: '2026-12-19', t: 'セキュリティの点検と強化', m: [
    '個人チャットの本文を、サーバーに保存する時に暗号化するようにしました（AES-256-GCM）。保存データのバックアップが万一漏れても、本文は読めません',
    '個人チャットは、いま参加中の人か、前に個人チャットで話したことのある人にだけ送れるようにしました（知らない人への迷惑な送信や、番号を順に試して名前を調べることを防ぎます）',
    'サーバーとデータの保存先（データベース）のあいだの通信で、相手の証明書を必ず確かめるようにしました（なりすまし対策）',
    'ゲームとサーバーのあいだの通信（チャットを含む）は、これまで通りすべて暗号化（wss / TLS）されています',
  ] },
  { d: '2026-12-19', t: '個人チャットを追加', m: [
    'チャットに「公開」と「個人」の切り替えボタンを追加しました。個人チャットは相手を選んで、その人にだけ話せます',
    '相手は、個人チャットの一覧（●＝いま参加中）から選ぶか、公開チャットの名前を押す、または参加者一覧の 💬 ボタンで選べます',
    '相手がいない時に送っても残り、次に来た時に読めます（7日分を残します）。まだ読んでいない個人チャットは、チャットボタンの数字がピンクになり、タブに件数が出ます',
    '最後に個人チャットで話していた場合は、次にチャットを開いた時もその相手との個人チャットが開きます',
  ] },
  { d: '2026-12-19', t: 'レールガンを大幅に強化（見た目と音）', m: [
    'レールガンは押し続けると0.4秒エネルギーをためてから撃つようになりました。ため中は砲口に光が集まり、稲妻が走り、高くなっていく音が鳴ります',
    '撃つと一瞬で極太の光線が伸び、らせん状の光がほどけながら消えます。砲口と着弾点に衝撃波が出て、重い発射音とともに画面が揺れます（揺れは設定で切れます）。光線は岩や壁で止まります',
    '性能の調整: 威力 42→46、弾速アップ、連射の間隔 1.5秒→1.15秒＋ため0.4秒。ほかの人のレールガンも、ためと光線が見えます',
  ] },
  { d: '2026-12-19', t: 'ペットの種類・動き・性格を追加', m: [
    'ペットの種類を10種追加（全30種・150匹）: ミニ飛行船・ぜんまいロボ・星甲ガメ・星海マンタ・鉱石コガネ・星雲の精・アステロイドガニ・ちびソラクジラ・ホバー戦車・光虫ガ。レベル報酬（Lv4〜99で20匹）とショップ（日替わり）で手に入ります',
    'ペットに性格を追加（なかよし・やんちゃ・勇敢・おこりんぼ・はずかしがり・好奇心旺盛・のんびり）。ほかの人のペットと会うと、くっついて回る・追いかけっこ・けんか（にらみ合い→ぶつかり合い→負けた方は泣いて逃げる、ときどき仲直り）・機体の後ろに隠れてのぞく・周りを調べる・並んで昼寝 など、性格どおりにふるまいます',
    '形ごとの得意な動きを追加: 吸いこみビーム・墨はき・潮ふき・歯車カチカチ・はさみ振り・鱗粉まき・じっと見つめる・しっぽを追いかける・あくび・宙返り など。ペット画面の見本では、ほかのペットとのやり取りも見られます',
  ] },
  { d: '2026-12-19', t: 'ペットの描き直し・日替わりショップ', m: [
    'アップデート（サーバーの再起動）のたびに、ダンジョンの中（倒した敵・開けた宝箱）・ドロップ品・ロストボックスが消えていたのを直しました。これからは再起動してもそのまま残ります（これまでに消えてしまった分は戻せません。ごめんなさい）',
    '自己修復ナノマシンを見直し: 回復は毎秒0.6（個体値で前後）とゆっくりに。最大HPの40%までしか戻らず、1回の出撃で直せるのは最大HPの25%まで（拠点に戻るとまた使える）。しっかり回復するのは修理キットか拠点で',
    '持ち物で物を選んだ時の詳細カードが、HPや燃料が変わるたびに作り直されてちかちかしていたのを直しました（自己修復で回復中などに目立っていました）。カードがほかの欄の下に隠れて薄く見えることがあったのも直しました',
    '自己修復ナノマシンが回復していなかったのを直しました（戦闘が終わると＝攻撃した・受けたから8秒たつと、HPが毎秒回復します）',
    'ペット100種を描き直し: 金属の陰影・光るバイザーや目・パネル線・つやで、宇宙の世界に合う細かい絵に。高い解像度で描くので、くっきり見えます',
    'ペットの動きを改善: 速く飛んでもガクガクせず、なめらかについてきます。薄く透けて見えていたのも直しました',
    'ペットの新しい動き: 機体が止まると周りをうろうろ遊び、ときどきレアな動き（宙返り・ぐるっと一周・ダンス・昼寝・スキャン・ちびドラゴンの火吹き）。飛んでいる時もときどき前へ飛び出したり回転したり',
    'ほかのプレイヤーのペットが近くにいると、一緒にくるくる遊んで ♥ や ♪ を出します',
    'スキン・ペットのショップは日替わりに: 毎日 日本時間の0時に、スキン4種・ペット4匹がランダムに並びます',
    'スキンの細部を底上げ: 装甲板の継ぎ目・リベット・縁の陰・反射の筋・機首へ走る発光ラインを追加',
  ] },
  { d: '2026-12-19', t: '敵とダンジョンを大きく強化', m: [
    '新しい敵を14種類追加（全44種）: 巣母・酸エイ・トゲ種子・掃射ボット・要塞リング・エース機・小型空母・砲撃艇・回転ノコ・発破機・磁力機・ミラー実験体・追跡体・暴走コア・スペクター・群体・リーパー',
    '新しい攻撃: 曲がって挟みこむ弾・加速弾・花の弾幕・予告線のあとの狙撃・なぎ払いレーザー・多重リング・ばらまき・すき間のある弾の壁・破裂弾・手下を呼ぶ・予告つきの突進。赤い予告線が出たら横へよけよう',
    '今までの敵にも新しい攻撃と動き（すれ違いざまの連射・背後への回りこみ）を追加。敵の絵を陰影・発光つきの細かい絵に描き直し、回る・脈打つなどの動きも付けました',
    'ボスは体力が半分を切ると「本気モード」になり、新しい技（手下を呼ぶ・なぎ払い・弾の壁など）を使います',
    '敵とボスが壁や構造物を回りこんで追ってくるようになりました（ボスが柱などに引っかかって動けないのを修正）',
    'ダンジョンの地形を4種類追加（迷宮・浮島・隔壁・城塞）。同じ種類・同じレベルでも、ダンジョンごとに作りが違います（リセットしても同じダンジョンは同じ作り）',
    'ダンジョンのレベルに合わせて: 敵の体力・攻撃・連射の速さ・弾の速さ・動きが上がり、Lv4・Lv7から強い小隊が混ざり、小隊の人数も増えます。落とす物の量・確率・部品のレア度も高レベルほど上がり、宝箱に部品が入っていることも',
    '図鑑の敵の説明に、動き方・攻撃の種類・本気モードの技・出てくるレベルを追加',
  ] },
  { d: '2026-12-19', t: 'ペット100種・スキン100種を追加', m: [
    'ペットを100種類追加: ドローン・宇宙人・ロボット・宇宙生物（形20種 × 色違い5）が機体についてきます。見た目だけで、攻略や戦闘には何の効果もありません。ほかのプレイヤーにも見えます',
    'ペットは レベル報酬（Lv2〜99で30匹）・実績（30匹）・トレーディングポストの「スキン・ペット」（40匹）で手に入ります。アウトフィッターの「ペット」で連れて歩けます',
    'スキンを100種類追加（全300種）: スワロー・ランサー・ドラグーン・クリスタルウィング・イクリプス・セイバー・スカラベ・リヴァイアサン・セラフ・ツートン塗装。新しいエフェクト（イオンの輪・竜の火の粉・結晶片・黒い太陽のコロナ・溶岩・オーロラの帯・光の翼と花びら）付き',
    '新しいスキンは レベル報酬（Lv3〜96で30種）・新しい実績30個・トレーディングポストの「スキン・ペット」（40種）で手に入ります',
    'すでにそのレベル・実績に届いている人には、次に入った時に新しいスキン・ペットが自動で届きます',
  ] },
  { d: '2026-12-18', t: 'お知らせの切り替え', m: [
    'スマホの画面を見直し: ファブリケーターの「作る」ボタンが縦に潰れるのを直し（回数のボタンの下に横長で）、上に固定した説明を1行に。使うアイテムのボタン（修理など）が上のメニューに重なるので、初期の位置を画面の下中央へ。ショップも売る画面と同じカード表示に',
    'チャットの伏字が、ふつうの言葉まで伏せていたのを直しました（「見えた」「消えろ」の送りがな、「あ、なるほど」「しょうがいじゃない」「かたわら」「びっちり」のような言葉の一部など）。悪い言葉そのものは今まで通り伏せます',
    'レジェンダリー以上のスキンの弾の色が、レーザー以外の武器（レールガン・散弾・火炎放射器・プラズマ砲・電撃・パルス・フラック）では反映されていなかったのを直しました。どの武器でもスキンの色の弾になります（形は武器ごと）。レールガンなど光線の形の武器が機体カラーと混ざって濁った色になっていたのも直しました。撃った時の銃口の光もスキンの色に',
    'スキン画面のプレビューで、レジェンダリー以上のスキンは専用の曳光弾も見られるようにしました。設定の「遊び方」を今の仕様に合わせて書き直しました（キー一覧、セーフティの透明化、戦闘中の制限、使うアイテムの回数、ロストボックス、図鑑・マップ）',
    '別の端末から入り直した時や名前・色を変えた時に、ほかの人の画面の名前やスキンが古いまま残ることがあったのを直しました',
    '爆発・エンジン・スキンの光のエフェクトの周りに、薄い四角い枠や丸い枠が見えていたのを直しました（光の重ね方の修正と、光・煙・衝撃波の絵をふちまでなめらかに消えるように）',
    '作った・売った・倉庫へ移した直後に、ファブリケーターやショップの画面の個数がワンテンポ遅れて（次の操作まで古いまま）表示されていたのを直しました',
    'ミニマップを星図と同じ内容に: 施設の場所、ダンジョンの種類の形・入ったことのある印、自分の保管箱、目的地までの点線と旗、自分の向きの矢印が出るようになりました。保管箱・目的地・ピン・ロストボックスが範囲の外にある時は、ミニマップの端に色つきの矢印で方向が出ます',
    'プレイ中の端末を表示: 機体の名前、チャット、参加者の一覧に「PC」（パソコン）か「MO」（スマホ・タブレット）が付くようになりました',
    'セーフティの透明化を変更: 透明化してもセーフティの中心付近（ファブリケーターなど施設の輪のあたりまで）では姿が見え、そこより外側では見えません。境目ではだんだん薄く・濃くなります。透明化するまでの1分は今まで通りで、一度透明化したらセーフティを出るまで透明化中のままです',
    'スマホ: 撃墜後の小さなロストボックス表示がレーダーに重なるのを直しました。統合ボタンに入れた武器の元のボタンは、はじめから隠すようにしました（統合ボタンと重なって見えないように。設定 → 操作 で表示に戻せます）',
    '持ち物・倉庫・保管箱でアイテムを選んでいる時は、関係のない所を押すと選ぶのをやめて説明のカードも閉じるようにしました',
    '修理キット（大小あわせて）と燃料缶は、拠点の外ではそれぞれ3回まで使えます。拠点（セーフティ）に戻ると回数が戻ります。使うボタンに残りの回数が出ます',
    '左上の機体情報（HP・レベル・シールドなどの枠）のどこを押しても、レベル・実績の画面が開くようにしました',
    'アイテムの説明・付け替えの確認などの窓は、外側（暗い所）を押すと閉じるようにしました（PC・スマホ）',
    'お知らせの画面を「運営からのお知らせ」と「あなたへのお知らせ」のタブで切り替えて見られるようにしました。まだ見ていない方には赤い印が付きます',
  ] },
  { d: '2026-12-18', t: '弾のすり抜け対策・軽量化', m: [
    '弾のすり抜けを直しました: 撃った時に画面で見えていた相手の位置（通信の往復＋表示の遅れの分だけ前）で当たりを調べるように、補正の量を正しくしました',
    '自分の弾は、相手に重なった所ですぐ消えるようにしました（当たったのに通り抜けて見えることがなくなります）。当たった敵は一瞬白く光ります',
    '撃った瞬間に銃口が光るようにしました（使い回しの光なので軽い）',
    '描画の軽量化: 見えない背景の層を描かない、機体の性能の計算を必要な時だけにする など',
    '新しいカスタム部品「カスタム増設ユニット」: カスタム枠に付けると、その下にカスタム枠が2つ増え、別のカスタム部品を付けられます（増えた枠に増設ユニットは付けられません）。廃棄施設で出やすく、製作もできます',
    'ファブリケーターの説明・レアリティの確率・種類のボタンを、下までスクロールしても上に残るようにしました',
    'スマホのボタン配置の編集で、使うアイテムのボタン（修理・燃料・シールド・エネルギー）も動かせるようにしました。まとめて回収ボタンも「調べる」と一緒に動かせます',
    'キー配置にマウスのボタン（左・右クリック、ホイール押し、戻る・進むボタン）も割り当てられるようにしました。左・右クリックをほかの操作に割り当てると、そのクリックでは武器を撃ちません',
    'PCの移動のしかたから「マウス照準」をなくし、「マウス操作」（機首はマウスの方、Wで前進・Sで後退・A/Dで横へ）にまとめました。マウス照準を選んでいた人は、自動でマウス操作になります',
    'PC: 設定 → 操作 →「武器の割り当て」で、左クリック・右クリック・武器2キー・武器3キーと、新しい統合キー1・2（Z・V）ごとに撃つ武器を選べます。2つ以上選ぶと、1回のクリックやキーでまとめて撃ちます（スマホの統合ボタンと同じ）',
    '部品を付ける・付け替える時は、付けた後に何がどう変わるかを出し、「付ける／入れ替える」か「やめる」を選ぶようにしました（空いている枠に付ける時も）',
  ] },
  { d: '2026-12-18', t: '戦闘中の回復制限・火炎放射器・売る画面', m: [
    '戦闘中（攻撃した・攻撃を受けたあと8秒）は、修理キット・燃料缶・シールドセルを使えず、ドックでの修理・給油や施設も使えなくなりました。自己修復ナノマシンも戦闘が終わってから回復します',
    '火炎放射器の弾を炎の見た目にしました（白→橙→赤に広がって消える）。プラズマ砲・レールガン・テスラコイル・パルスビーム・フラック砲・散弾砲も、それぞれ見た目を変えました',
    '「売る」画面を1つずつのカードにして、名前・値段と「売る」ボタンを近くにまとめました',
    'アウトフィッターのスキン画面（PC）で、プレビューが崩れていたのを直しました（左に一覧・右にプレビュー）',
    'PCのキー配置の設定画面を作り直しました: キーボードの図でどのキーに何があるかが分かり、操作を「移動・戦闘・アイテム・画面」に分けて、変え方の説明も付けました',
  ] },
  { d: '2026-12-18', t: 'チャットの見直し・製作の個数', m: [
    '読んでいないチャットがあると、チャットボタンに赤い数字が出るようにしました（チャットを開くと消えます）',
    'ファブリケーターで作る回数を自由に選べるようにしました（−・＋・最大。今の材料で作れる回数まで、1回に50回まで）。必要な材料の数もその回数に合わせて出ます',
    'PCにもチャットボタンを付けました。チャットは24時間分を残し、チャットの画面でさかのぼって読めます',
    'チャットの不適切な言葉は「＊」で伏せて表示します',
    'チャット・撃墜ログ・お知らせの流れる表示を、画面中央の上から、左上の機体情報（HPなど）の下へ移しました',
  ] },
  { d: '2026-12-18', t: 'ワープドライブ・アイテムの説明・スキンとレベルの場所', m: [
    '新しいブースター「ワープドライブ」: ブーストを押すと約2秒ためて、機首の向きへ一定の距離を瞬間移動します。ためている間は行き先（輪）とルート（点線）が出て、画面も行き先が見えるように引きます。研究施設で出やすく、製作もできます',
    '持ち物で選んだアイテムの動かせるカードに、すべての説明を出すようにしました（「詳細」を押す必要はありません）',
    'アイテムの説明を全面的に見直し: 「できること」を実際の性能の数値で、部品は「今の装備と比べて付けると何がどう変わるか」、素材は使い道・作り方・手に入る場所を出します',
    'スキンの変更はアウトフィッター（拠点）の「スキン」タブへ移しました。レベル・実績は画面左上の「Lv」を押すと開きます（設定からは外しました）',
  ] },
  { d: '2026-12-18', t: 'フレアの演出・製作の表示の不具合', m: [
    '2回目以降の製作で、できた物の表示が出たり消えたりする不具合を直しました',
    'フレアが作動すると、機体の後ろから光る火の玉を左右へ連続でばらまき、煙の尾を引いて燃え尽きるようにしました（ミサイルを引きつけて防ぐ演出）',
  ] },
  { d: '2026-12-18', t: 'お知らせボタンと上のボタンの整理', m: [
    '上のボタンに「お知らせ」を追加し、確認していないお知らせがあると赤い印が出るようにしました',
    '「マップ」ボタンをなくしました。地図は右上のミニマップをタッチすると開きます（PCは Mキーでも）',
    'お知らせの画面が崩れる不具合を直し、ランキングや図鑑と同じ大きな画面にしました',
    'あなたへのお知らせは新しい20件だけ残し、まだ見ていない物に NEW を付けます',
  ] },
  { d: '2026-12-18', t: '図鑑・ダンジョンごとの素材・武器ボタンの統合', m: [
    'ダンジョンの種類ごとに、宝箱・中の敵が落とす特産素材・ボスの落とし物・出やすい部品が違うようになりました（例: 研究施設はプラズマや量子プロセッサ、軍事施設は魚雷やチタン装甲板）',
    '「図鑑」を追加: ダンジョンごとに何が出るか、敵ごとの落とし物と出る場所を見られます（PCは Bキー）',
    '地図でダンジョンをタップすると、そこで出る物が出ます',
    'スマホ: 設定 → 操作 → 「武器ボタンの統合」で好きな武器を1つのボタンにまとめられます。ボタン配置の編集で場所も変えられます',
    'ダンジョンの入口や保管箱の近くでも「まとめて回収」ボタンが出るように直しました',
    '撃墜された時のロストボックスの表示は、数秒たつとレーダーの下の小さな表示になります',
    '魚雷を強化しました（威力 70 → 110、爆発の範囲 130 → 170、弾が少し速く）',
  ] },
  { d: '2026-12-18', t: '製作した物は手元に入るように', m: [
    'ファブリケーターで作ったアイテム・部品は、手元の戦利品・物資保管庫に入るようにしました',
    '手元のマスや重さがいっぱいの時は、物資保管倉庫に入ります',
  ] },
  { d: '2026-12-18', t: 'ランキング報酬を新しいアイテムに対応', m: [
    '部品の報酬に、新しく増えた攻撃・防御・エンジン・ブースター・カスタム部品も出るようになりました',
    '報酬に修理キット・シールドセル・エネルギーセル・燃料缶・魚雷弾、上位には量子プロセッサやシールド発生器などの上級素材が入ります',
    '全順位で経験値（レベル）がもらえます。1位 3000 〜 参加賞 150',
    '1位と上位10%はスキンももらえます（持っていない柄を優先。参加者6人以上の週）',
    '1位は部品が2つになりました（参加者20人以上の週）',
  ] },
  { d: '2026-12-18', t: 'セーフティの透明化とシールド調整', m: [
    'セーフティに1分いると透明化し、ほかの人の画面から消えます。セーフティを出た瞬間に解除されます（自分の機体は半透明で表示）',
    '地図には「どこかのセーフティにいる」ことだけが出て、中のどこにいるかは出なくなりました',
    'バリアの耐久を半分にしました（標準 70 → 35、重バリア 110 → 55）',
  ] },
  { d: '2026-12-18', t: '部品とアイテムを大幅追加', m: [
    '攻撃部品を11種追加: 散弾砲・ツインレーザー・レールガン（貫通）・フラック砲（炸裂）・プラズマ砲・イオンブラスター（相手を一瞬止める）・テスラコイル（連鎖）・パルスビーム・火炎放射器・スウォームミサイル・魚雷',
    '防御部品を6種追加: 重バリア・反射シールド・吸収シールド・複合装甲（割れない）・迎撃レーザー（ミサイルと地雷を撃ち落とす）・船体補強材（HP+30）',
    'エンジン5種・ブースター4種を追加（軽量・省燃費・ベクタースラスター・高加速・イオンドライブ／省エネ・持久・アフターバーナー・ブリンクドライブ）',
    'カスタム部品を8種追加: 自動砲塔・自己修復ナノマシン・回収マグネット・火力増幅器・火器オーバークロック・エネルギー増幅器・ジャマー・サルベージスキャナ',
    '使うアイテムを追加: 修理キット・大型修理キット・燃料缶・シールドセル・エネルギーセル（画面のボタン、PCは1〜4キー）',
    '自分が置いた保管箱は、製作の時はどこにあっても材料として使えるようになりました（売る時は倉庫と持ち物だけ）',
    '撃墜された時のロストボックスの場所と、消えるまでの時間を地図・ミニマップ・画面上に出すようにしました',
    'ランキング・参加者一覧・チャットで、名前の横にレベルを出すようにしました',
    '地図に自分でピン（5色）とスタンプ（宝箱・ボス・拠点など9種）を置けるようにしました。地図をタップして選びます。遠くのピンは自機の周りに矢印で出ます',
    '撃墜ログを全員に共有: 誰が誰をどの武器で、どこで撃墜したかが画面右上に出ます（参加者一覧にも残ります）',
    '撃墜後の復活までを10秒にしました',
    'お知らせに日付を付け、過去の分も見返せるようにしました',
  ] },
  { d: '2026-12-18', t: '操作と回収', m: [
    '操作方法を追加: PC マウス照準・マウス操縦、スマホ ツインスティック・タップ移動、自動射撃（正面の敵／止まると撃つ。PCは X キー）',
    'ドロップ品と宝箱を開かずにまとめて回収するボタンを追加（PC は G キー）',
    'iPhone のホーム画面アプリで端が見切れる時のために、設定 → 画面表示 に「画面の端の補正」を追加',
  ] },
  { d: '2026-12-17', t: 'スキンと軽量化', m: [
    'スキンを全面的に作り直し、レア度ごとの特典（エフェクト・曳光弾・撃墜エフェクト・出撃ワープ・ミシックの進化）と輝く個体を追加',
    'スキン画面を見やすく作り直し、物資保管倉庫を20マスに増やしました',
    '画面の描画とサーバーを軽くし、通信とセキュリティを見直しました',
  ] },
];
const NEWS_ID = NEWS[0].d + NEWS[0].t;   // 新しいお知らせが来たらベルに印を出す
const logKey = 'sf_log';
const readLog = (): { at: number; m: string; a?: 1 }[] => { try { return JSON.parse(localStorage.getItem(logKey) || '[]'); } catch { return []; } };
/** あなたへのお知らせは新しい20件だけ残す（古い物から消す） */
const LOG_MAX = 20;
/** 危ない知らせ（保管箱）: 画面に大きく出して、お知らせに ⚠ と赤い線つきで残す */
export function alertLog(list: { at: number; m: string }[]) {
  for (const x of list) { feed(`⚠ ${x.m}`, 'bad'); pushLog(x.m, x.at, true); }
}
function pushLog(m: string, at = Date.now(), alert = false) {
  try { const l = readLog(); l.unshift(alert ? { at, m, a: 1 } : { at, m }); l.sort((a, b) => b.at - a.at); localStorage.setItem(logKey, JSON.stringify(l.slice(0, LOG_MAX))); localStorage.setItem('sf_unread', '1'); } catch { /* 保存できなくても続ける */ }
  markUnread();
}
/** 確認していないお知らせがあれば、お知らせ・メニューのボタンに印を出す */
export function markUnread() {
  const on = hasUnread();
  document.querySelectorAll('.bell').forEach(b => b.classList.toggle('dot', on));
  for (const id of ['newsBtn']) document.getElementById(id)?.classList.toggle('unread', on);
}
const fmtDate = (t: number) => new Date(t).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
let newsTab: 'ops' | 'mine' | '' = '';
const opsUnread = () => { try { return localStorage.getItem('sf_news_seen') !== NEWS_ID; } catch { return false; } };
const mineUnread = () => { try { return !!localStorage.getItem('sf_unread'); } catch { return false; } };
/** お知らせ: 「運営から」と「あなたへ」を切り替えて見る。見た方だけ既読になる */
export function renderNews(tab?: 'ops' | 'mine') {
  if (tab) newsTab = tab;
  else if (!newsTab || $('#news').classList.contains('hide')) newsTab = !opsUnread() && mineUnread() ? 'mine' : 'ops';   // 開いた時は、まだ見ていない方を先に
  const box = $('#newsBody'); box.textContent = '';
  const tb = (k: 'ops' | 'mine', label: string, dot: boolean) => el('button', { class: (newsTab === k ? 'on' : '') + (dot && newsTab !== k ? ' ndot' : ''), onclick: () => renderNews(k) }, label);
  box.append(el('div', { class: 'stabs ntabs' }, tb('ops', '運営からのお知らせ', opsUnread()), tb('mine', `あなたへのお知らせ`, mineUnread())));
  if (newsTab === 'ops') {
    for (const n of NEWS) box.append(el('div', { class: 'nnews' }, el('div', { class: 'nhead' }, el('time', {}, n.d.replace(/-/g, '/')), el('b', {}, n.t)), el('ul', {}, ...n.m.map(x => el('li', {}, x)))));
    try { localStorage.setItem('sf_news_seen', NEWS_ID); } catch { /* 無視 */ }
  } else {
    const l = readLog().slice(0, LOG_MAX), seenAt = Number(localStorage.getItem('sf_log_seen') || 0);
    box.append(el('p', { class: 'note' }, `新しい${LOG_MAX}件まで残します。`));
    if (!l.length) box.append(el('p', { class: 'note' }, 'まだありません。取引所での売買・コロシアムの結果・撃墜・レベルアップ・実績・手に入れたスキンや部品などが、日時つきでここに残ります。'));
    for (const x of l) box.append(el('div', { class: 'nrow' + (x.at > seenAt ? ' new' : '') + (x.a ? ' alert' : '') }, el('time', {}, fmtDate(x.at)), x.a ? el('b', { class: 'nwarn', 'aria-label': '危険' }, '⚠') : null, el('span', {}, x.m)));
    try { localStorage.removeItem('sf_unread'); localStorage.setItem('sf_log_seen', String(Date.now())); if (readLog().length > LOG_MAX) localStorage.setItem(logKey, JSON.stringify(readLog().slice(0, LOG_MAX))); } catch { /* 無視 */ }
  }
  box.scrollTop = 0;
  markUnread();
}
export const hasUnread = () => { try { return !!localStorage.getItem('sf_unread') || localStorage.getItem('sf_news_seen') !== NEWS_ID; } catch { return false; } };

export function feed(text: string, kind: '' | 'ok' | 'bad' | 'chat' = '') {
  const f = $('#feed'), d = el('div', { class: kind }, text); f.prepend(d);
  while (f.children.length > 6) f.lastElementChild!.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, kind === 'chat' ? 9000 : 5000);
  // あとで見返せるように、大事な知らせは日時つきで残す
  if (kind !== 'chat' && !text.startsWith('⚠') && /売れた|買われた|勝利|敗北|引き分け|撃墜|レベル|実績|スキン|部品を落とした|部品を手に入れた|報酬|ロストボックス|保管箱|持っていった/.test(text)) pushLog(text);
}

/* ---------- 共通の部品 ---------- */
const btn = (label: string, on: () => void, cls = '', disabled = false) => el('button', { class: cls, onclick: on, disabled }, label);
const row = (...kids: (Node | string | null | false)[]) => el('div', { class: 'mrow' }, ...kids);
/* ---------- 選択シート（アイテムをタップしたときの操作） ---------- */
/** key を渡すとアイテムの詳細（レアリティ・付ける場所・性能と個体値）も出す */
export function sheet(title: string, sub: string, actions: { label: string; run: (n: number) => void; max?: number; cls?: string }[], maxN = 1, key?: string) {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  let n = 1;
  body.append(el('h3', {}, title));
  if (key) body.append(itemInfo(key));
  if (sub) body.append(el('p', { class: 'note' }, sub));
  const qty = el('div', { class: 'qty' });
  if (maxN > 1) {
    const out = el('b', {}, '1');
    const set = (v: number) => { n = Math.max(1, Math.min(maxN, v)); out.textContent = String(n); };
    qty.append(el('span', {}, '数'), btn('−', () => set(n - 1)), out, btn('＋', () => set(n + 1)), btn('10', () => set(10)), btn('全部', () => set(maxN)));
    body.append(qty);
  }
  const acts = el('div', { class: 'acts' });
  for (const a of actions) acts.append(btn(a.label, () => { a.run(n); closeSheet(); }, a.cls ?? ''));
  acts.append(btn('やめる', closeSheet, 'ghost'));
  body.append(acts);
  s.classList.remove('hide');
}
export function closeSheet() { $('#sheet').classList.add('hide'); }
// 説明・確認の窓の外（暗い所）を押したら閉じる
setTimeout(() => { const sh = document.getElementById('sheet'); if (sh) sh.addEventListener('click', e => { if (e.target === sh) closeSheet(); }); }, 0);

/* ---------- ファブリケーター ---------- */
const FAB_CATS: [string, string, (d: string) => boolean][] = [
  ['all', 'すべて', () => true], ['atk', '攻撃', d => ITEMS[d].part === 'atk'], ['def', '防御', d => ITEMS[d].part === 'def'],
  ['move', 'エンジン・ブースター', d => ITEMS[d].part === 'engine' || ITEMS[d].part === 'booster'], ['cus', 'カスタム', d => ITEMS[d].part === 'cus'],
  ['chip', '拡張チップ', d => ITEMS[d].part === 'chip'], ['use', '使うアイテム', d => !!ITEMS[d].use], ['mat', '素材・弾薬', d => !ITEMS[d].part && !ITEMS[d].use],
];
let fabCat = 'all';
/** レシピごとに選んだ回数（描き直しても残す） */
const fabN = new Map<string, number>();
const CRAFT_MAX = 50;
const KIND_COLOR: Record<string, string> = { atk: '#ff7a6e', def: '#7fd4ff', cus: '#c9a8ff', engine: '#ffbe5a', booster: '#ffbe5a', chip: '#5be37d' };
/** 材料の持っている数（倉庫＋戦利品・物資保管庫＋メモリーバンク） */
function haveOf(d: string) {
  const y = S.you, st0 = S.prof.storage[d] ?? 0, c = y?.cargo[d] ?? 0, b = y?.safeHold[d] ?? 0, bx = S.prof.boxItems?.[d] ?? 0;
  return { all: st0 + c + b + bx, st: st0, hand: c + b, box: bx };
}
function renderFab(body: HTMLElement) {
  const odds = rarityOdds(1);
  const top = el('div', { class: 'fabtop' });   // 説明・確率・種類のボタンは、スクロールしても上に残す
  top.append(el('p', { class: 'note' }, '材料は 物資保管倉庫 → 自分が置いた保管箱（どこにあってもつながっています）→ 戦利品・物資保管庫 → メモリーバンク の順に使います。できた物は手元の戦利品・物資保管庫へ（手元がいっぱいなら物資保管倉庫へ）。部品は作ったときにレアリティと個体値が決まります。'),
    el('div', { class: 'odds' }, ...RARITY.map((r, i) => el('span', { style: `color:${RARITY_COLOR[i]}` }, `${r} ${odds[i]}%`))));
  const chips = el('div', { class: 'fabcats' });
  for (const [k, label] of FAB_CATS) chips.append(el('button', { class: k === fabCat ? 'on' : '', onclick: () => { fabCat = k; renderMenu(); } }, label));
  top.append(chips); body.append(top);
  const grid = el('div', { class: 'fabgrid' });
  const cat = FAB_CATS.find(c => c[0] === fabCat)!;
  for (const r of RECIPES.filter(r => cat[2](r.out))) {
    const it = ITEMS[r.out];
    // 今の材料で何回作れるか（1回の上限 CRAFT_MAX）
    const maxT = Math.min(CRAFT_MAX, ...Object.entries(r.need).map(([d, n]) => Math.floor(haveOf(d).all / n)));
    let k = Math.max(1, Math.min(Math.max(1, maxT), fabN.get(r.id) ?? 1));
    const matEls: [HTMLElement, string, number][] = [];
    const mats = el('div', { class: 'mats' }, ...Object.entries(r.need).map(([d, n]) => {
      const h = haveOf(d), b = el('b', {}), m = el('span', { class: 'mat', title: `${itemName(d)}: 倉庫${h.st}・保管箱${h.box}・手持ち${h.hand}` }, el('img', { src: icon(d, itemName(d)), alt: '' }), el('span', {}, itemName(d)), b);
      matEls.push([m, d, n]); return m;
    }));
    const out = el('b', { class: 'fnum' }), go = el('button', { class: 'pri' }) as HTMLButtonElement;
    const set = (v: number) => {
      k = Math.max(1, Math.min(Math.max(1, maxT), Math.round(v) || 1)); fabN.set(r.id, k);
      out.textContent = String(k);
      for (const [m, d, n] of matEls) { const h = haveOf(d).all, ok = h >= n * k; m.classList.toggle('short', !ok); (m.lastChild as HTMLElement).textContent = `${h}/${n * k}`; }
      go.textContent = `${k}回作る${r.n > 1 ? `（${r.n * k}個）` : ''}`; go.disabled = maxT < 1;
    };
    go.onclick = () => st('craft', { def: r.id, n: k });
    const stepper = el('div', { class: 'fqty' }, btn('−', () => set(k - 1)), out, btn('＋', () => set(k + 1)), btn('最大', () => set(maxT)));
    const open = () => sheet(`${it.name}${r.n > 1 ? ` ×${r.n}` : ''}`, (it.part ? `作るとレアリティと個体値が決まります（${RARITY.map((x, i) => `${x}${odds[i]}%`).join('・')}）。` : '') + (maxT > 0 ? `今の材料で${maxT}回まで作れます。` : '材料が足りません。'),
      maxT > 0 ? [{ label: '作る', run: (n: number) => st('craft', { def: r.id, n }), cls: 'pri' }] : [], Math.max(1, maxT), r.out);
    grid.append(el('div', { class: 'fabcard' + (maxT > 0 ? ' can' : '') },
      el('button', { class: 'fabhead', onclick: open, 'aria-label': `${it.name}の詳細` }, el('img', { src: icon(r.out, it.name), alt: '' }),
        el('div', {}, el('b', {}, `${it.name}${r.n > 1 ? ` ×${r.n}` : ''}`),
          el('div', { class: 'tags' }, it.part ? el('span', { class: 'kt', style: `color:${KIND_COLOR[it.part]};border-color:${KIND_COLOR[it.part]}` }, KIND_JA[it.part]) : el('span', { class: 'kt' }, isAmmo(r.out) ? '弾薬' : '素材'), el('small', {}, '詳細 ›')),
          el('small', { class: 'place' }, placeOf(r.out)))),
      el('p', { class: 'fdesc' }, it.desc ?? ''), mats,
      el('div', { class: 'fbtn' }, maxT > 0 ? stepper : el('small', { class: 'note' }, '材料が足りません'), go)));
    set(k);
  }
  body.append(grid);
}

/* ---------- アイテムの詳細（iteminfo.ts） ---------- */
import { itemInfo, placeOf } from './iteminfo';
export { itemInfo, placeOf };

/* ---------- 格納庫と拠点メニュー ---------- */
const TABS: [string, string][] = [['ship', 'アウトフィッター'], ['skin', 'スキン'], ['pet', 'ペット'], ['acc', 'アクセサリー'], ['craft', 'ファブリケーター'], ['shop', 'ショップ'], ['cos', 'スキン・ペット'], ['sell', '売る'], ['market', '取引所'], ['arena', 'コロシアム']];
/** 施設ごとに開けるタブ */
const FAC_TABS: Record<string, string[]> = { outfit: ['ship', 'skin', 'pet', 'acc'], fab: ['craft'], trade: ['shop', 'cos', 'sell', 'market'], arena: ['arena'] };
let facNow = '';
setFacGetter(() => (menuOpen() ? facNow : ''));
export function openMenu(fac: string, t?: string) {
  facNow = fac; const ok = FAC_TABS[fac] ?? [];
  tab = t && ok.includes(t) ? t : ok.includes(tab) ? tab : ok[0];
  if (!tab) return;
  $('#menu').classList.remove('hide');
  if (tab === 'market') st('market');
  renderMenu();
}
export function closeMenu() { $('#menu').classList.add('hide'); closeSheet(); clearPick(); }

export function renderMenu() {
  if (!menuOpen()) return;
  const tabs = $('#menuTabs'); tabs.textContent = '';
  for (const [k, label] of TABS) if (FAC_TABS[facNow]?.includes(k)) tabs.append(el('button', { class: k === tab ? 'on' : '', onclick: () => openMenu(facNow, k) }, label));
  $('#menuCredits').textContent = `${S.prof.credits.toLocaleString()} cr`;
  const body = $('#menuBody');
  if (tab === 'pet' && petTyping(body)) return;   // ペットの名前を入力している間は描き直さない（入力が消えないように）
  body.textContent = ''; body.className = 'pbody';
  if (tab === 'ship') return renderShipTab(body);
  if (tab === 'skin') return skinsPage(body, id => S.send({ t: 'act', k: 'skin', id }));
  if (tab === 'pet') return petsPage(body, id => S.send({ t: 'act', k: 'pet', id }));   // 連れて歩くペット（見た目だけ）
  if (tab === 'acc') return accsPage(body);   // ペットのアクセサリー（集めた物と手に入れ方）
  if (tab === 'cos') return cosShopPage(body);   // 機体の見た目（スキン）はアウトフィッターで変える
  const P = S.prof;
  if (tab === 'craft') {
    renderFab(body);
  } else if (tab === 'shop') {
    const today = dailyShop(P.shopDay || undefined), daily = new Set(today.slice(SHOP_ALWAYS.length));
    body.append(el('p', { class: 'note' }, `トレーディングポスト：品ぞろえは毎日（日本時間の0時）入れ替わります。★は今日だけの品。買った物は物資保管倉庫に入ります（${CHEST_SLOTS}マス。いっぱいなら戦利品・物資保管庫へ）。部品は買った時にレアリティと個体値が決まります。`));
    // 売る画面と同じく1つずつのカード（名前・値段・買うボタンを近くに）
    const grid = el('div', { class: 'sellgrid' });
    for (const id of today) {
      const it = ITEMS[id], price = shopPrice(id);
      grid.append(el('div', { class: 'scard', style: `--rc:${daily.has(id) ? '#ffd36a' : '#55606c'}` },
        el('button', { class: 'shead', onclick: () => sheet(it.name, it.part ? 'ショップで買う部品はコモン（個体値はランダム）。下は標準の性能です。' : '', [], 1, id), 'aria-label': `${it.name}の詳細` },
          el('img', { class: 'sicon', src: icon(id, it.name), alt: '' }),
          el('div', {}, el('b', {}, `${daily.has(id) ? '★ ' : ''}${it.name}`), el('small', {}, `${price} cr　${it.weight}kg${it.part ? `　${KIND_JA[it.part]}` : ''}`))),
        el('div', { class: 'sbtns' }, btn('買う', () => st('buy', { def: it.id, n: 1 }), 'pri', P.credits < price), isAmmo(it.id) ? btn('×10', () => st('buy', { def: it.id, n: 10 }), '', P.credits < price * 10) : null)));
    }
    body.append(grid);
  } else if (tab === 'sell') {
    // 物資保管倉庫と手持ち（戦利品・物資保管庫・メモリーバンク）の中身を、店に売るか取引所に出品する
    body.append(el('p', { class: 'note' }, '物資保管倉庫と、手持ち（戦利品・物資保管庫・メモリーバンク）の物を売れます。付けている部品は外してから。'));
    const y = S.you, groups: [string, string, Cargo][] = [['cargo', '戦利品・物資保管庫', y?.cargo ?? {}], ['safe', 'メモリーバンク', y?.safeHold ?? {}], ['storage', '物資保管倉庫', P.storage]];
    let any = false;
    for (const [from, label, c] of groups) {
      const list = Object.entries(c).filter(([, n]) => n > 0); if (!list.length) continue; any = true;
      body.append(el('h3', {}, label));
      // 1つずつのカードにして、名前・値段とボタンを近くにまとめる（横に離れてどれを売るか分からなくならないように）
      const grid = el('div', { class: 'sellgrid' });
      for (const [d, n] of list) {
        const it = item(d)!, rr = it.rarity, col = rr !== undefined ? RARITY_COLOR[rr] : '#55606c';
        grid.append(el('div', { class: 'scard', style: `--rc:${col}` },
          el('button', { class: 'shead', onclick: () => sheet(it.name, '', [], 1, d), 'aria-label': `${it.name}の詳細` },
            el('img', { class: 'sicon', src: icon(d, it.name), alt: '' }),
            el('div', {}, el('b', {}, it.name), el('small', {}, `${rr !== undefined ? `${RARITY[rr]}・` : ''}×${n}　${it.price ? `1個 ${sellPrice(d)} cr（全部で ${sellPrice(d) * n} cr）` : '売れない'}`))),
          el('div', { class: 'sbtns' },
            btn('売る', () => sheet(it.name, `店に売る（1個 ${sellPrice(d)} cr）`, [{ label: '売る', run: k => st('sell', { def: d, n: k, from }), cls: 'pri' }], n, d), 'pri', !it.price),
            btn('出品…', () => sheet(it.name, '取引所に出品する数', [{ label: '次へ', run: k => setTimeout(() => listPrompt(d, k, from), 0), cls: 'pri' }], n, d)))));
      }
      body.append(grid);
    }
    if (!any) body.append(el('p', { class: 'note' }, '売れる物がありません。'));
  } else if (tab === 'market') {
    body.append(row(el('span', { class: 'note' }, 'プレイヤー同士の取引所。出品は「売る」タブから。'), btn('更新', () => st('market'))));
    if (!S.market.length) body.append(el('p', { class: 'note' }, 'いまは出品がありません。'));
    for (const l of S.market) body.append(row(el('b', {}, `${itemName(l.def)} ×${l.qty}`), el('small', { class: 'desc' }, `出品: ${l.name}`), el('span', { class: 'qtyv' }, `${l.price} cr`),
      l.mine ? btn('取り下げ', () => st('cancel', { id: l.id })) : btn('買う', () => st('buyl', { id: l.id }), '', P.credits < l.price)));
  } else if (tab === 'arena') {
    body.append(el('p', { class: 'note' }, `コロシアム：持ち物を失わない対人戦。勝つと120クレジット。戦績 ${P.wins}勝 ${P.losses}敗`));
    body.append(el('p', { class: 'note' }, P.queued ? `${P.queued} の参加者を待っています…（拠点の中にいてください）` : '人数がそろうと自動で始まります。'));
    body.append(row(btn('1v1 に参加', () => st('queue', { mode: '1v1' }), 'pri'), btn('2v2 に参加', () => st('queue', { mode: '2v2' }), 'pri'), P.queued ? btn('やめる', () => st('unqueue')) : null));
  }
}

/** アウトフィッター: 機体プレビュー（付け替え）＋ 機体のセット10個 ＋ 燃料の補給量 */
function renderShipTab(body: HTMLElement) {
  const P = S.prof, s = shipStats(P.equip, P.lv);
  body.className = 'pbody outfit';
  const left = el('div', { class: 'hcol' }, ...shipPanel());
  const right = el('div', { class: 'hcol' });
  // 機体のセット: 部品ごとしまっておき、乗り換えると今の機体と入れ替わる
  const list = el('div', { class: 'sets' }), act = P.activeSet ?? 0;
  for (let i = 0; i < LOADOUT_SLOTS; i++) {
    const set = P.sets?.find(x => x.i === i), on = i === act, eq = on ? P.equip : set?.equip ?? {};
    const parts = SLOTS.filter(k => eq[k]), name = set?.name ?? `セット${i + 1}`;
    const icons = el('div', { class: 'ic' }, ...parts.map(k => el('img', { src: icon(eq[k]!, itemName(eq[k]!)), alt: itemName(eq[k]!), title: `${SLOT_JA[k]}: ${itemName(eq[k]!)}` })));
    list.append(el('div', { class: 'setrow' + (on ? ' on' : '') }, el('b', {}, String(i + 1)),
      el('div', {}, el('div', {}, name, on ? el('span', { class: 'badge' }, '乗っている機体') : null, !on && !parts.length ? el('span', { class: 'note' }, '　（空）') : null), icons),
      el('div', { class: 'acts2' },
        on ? el('span', { class: 'onmark' }, '搭乗中') : btn(document.body.classList.contains('phone') ? '乗る' : '乗り換える', () => st('loadSet', { n: i }), 'pri'),
        btn('名前', () => namePrompt(name, nm => st('nameSet', { n: i, name: nm }), `セット${i + 1}の名前`)))));
    // スマホは名前を長押しで変える
    const row = list.lastElementChild as HTMLElement; let tm = 0;
    row.onpointerdown = () => { tm = window.setTimeout(() => namePrompt(name, nm => st('nameSet', { n: i, name: nm }), `セット${i + 1}の名前`), 600); };
    row.onpointerup = row.onpointerleave = row.onpointercancel = () => clearTimeout(tm);
  }
  right.append(el('section', { class: 'hp' }, el('div', { class: 'phd' }, el('span', {}, '機体のセット'), el('span', { class: 'note' }, `${LOADOUT_SLOTS}枠`)),
    el('div', { class: 'pbx' }, el('p', { class: 'note' }, '乗り換えると、今付けている部品はそのままこのセットにしまわれ、選んだセットの部品が付きます（保管庫や倉庫は使いません）。空のセットに乗り換えると部品なしの機体になり、そこに付けた部品がそのセットになります。'), list)));
  // 燃料
  const fuel = el('input', { type: 'range', min: '0', max: '100', step: '10', value: String(P.fuelLoad), 'aria-label': '補給する燃料の量' }) as HTMLInputElement;
  const lbl = el('b', {}, `${P.fuelLoad}%（${fuelKg(P.fuelLoad).toFixed(1)}kg）`);
  fuel.oninput = () => { lbl.textContent = `${fuel.value}%（${fuelKg(Number(fuel.value)).toFixed(1)}kg）`; };
  fuel.onchange = () => st('fuel', { n: Number(fuel.value) });
  right.append(el('section', { class: 'hp' }, el('div', { class: 'phd' }, el('span', {}, '燃料の補給量')),
    el('div', { class: 'pbx' }, el('p', { class: 'note' }, `貯蔵タンク（${s.tankCap}kg）は弾薬と燃料で分け合います。満タンは${FUEL_KG}kg。`), el('div', { class: 'fuelset' }, lbl, fuel))));
  body.append(left, right);
  setupPick($('#menu'), renderMenu); paint();   // 装備の付け替えも、持ち物欄と同じ操作
}
/** 名前を入れる小さな画面 */
function namePrompt(def: string, done: (name: string) => void, sub: string) {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  const inp = el('input', { type: 'text', maxlength: '16', value: def, 'aria-label': '名前' }) as HTMLInputElement;
  body.append(el('h3', {}, 'セットの名前'), el('p', { class: 'note' }, sub), inp,
    el('div', { class: 'acts' }, btn('決定', () => { done(inp.value.trim() || def); closeSheet(); }, 'pri'), btn('やめる', closeSheet, 'ghost')));
  s.classList.remove('hide'); setTimeout(() => inp.select(), 50);
}
export function listPrompt(def: string, n: number, from = 'storage') {
  const s = $('#sheet'), body = $('#sheetBody'); body.textContent = '';
  const price = el('input', { type: 'number', min: '1', value: String(Math.max(1, (item(def)?.price ?? 10) * 2 * n)), class: 'num', 'aria-label': '価格' }) as HTMLInputElement;
  body.append(el('h3', {}, `${itemName(def)} ×${n} を出品`), el('p', { class: 'note' }, '売れると代金が自動で入ります（出品は10件まで）。'),
    el('div', { class: 'qty' }, el('span', {}, '価格（合計）'), price, el('span', {}, 'cr')),
    el('div', { class: 'acts' }, btn('出品する', () => { st('list', { def, n, price: Number(price.value), from }); closeSheet(); }, 'pri'), btn('やめる', closeSheet, 'ghost')));
  s.classList.remove('hide');
}

/* ---------- チャット ---------- */
/* ---------- チャット（24時間分を残し、さかのぼって読める） ---------- */
const chatLines: ChatRow[] = [];
const hhmm = (t: number) => new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
const dayOf = (t: number) => new Date(t).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
/** 端末の札（PC / MO）。記録が古くて分からない時は出さない */
const devTag = (d?: string) => d === 'PC' || d === 'MO' ? [el('b', { class: 'dvb ' + d.toLowerCase() }, d)] : [];
function chatRow(r: ChatRow) {
  const nm = el('span', { class: 'cn' + (r[5] && r[5] !== S.myAcc ? ' lk' : '') }, r[1]);
  if (r[5] && r[5] !== S.myAcc) { nm.title = `${r[1]} と個人チャット`; nm.onclick = () => dmWith(r[5]!, r[1]); }   // 名前を押すと、その人と個人チャット
  return el('div', { class: 'cl' + (r[1] === S.name ? ' me' : '') }, el('time', {}, hhmm(r[0])), ...devTag(r[4]), el('b', { class: 'lvb' }, `Lv${r[2]}`), nm, el('span', {}, r[3]));
}
// ---- 公開チャットと個人チャット ----
// mode と相手は端末に覚えておき、次に開いた時も同じ画面を出す
type ChatMode = 'pub' | 'dm';
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても動く */ } } };
let chatMode: ChatMode = ls.get('sf_chat_mode') === 'dm' ? 'dm' : 'pub';
let dmTo = Number(ls.get('sf_chat_to')) || 0, dmToName = ls.get('sf_chat_ton') ?? '';
const dmLines: DmRow[] = [];
/** 相手ごとの、まだ読んでいない個人チャットの数 */
const dmUnread = new Map<number, number>();
const chatOpen = () => !$('#chat').classList.contains('hide');
const partnerOf = (r: DmRow) => r[1] === S.myAcc ? r[3] : r[1];
const partnerName = (r: DmRow) => r[1] === S.myAcc ? r[4] : r[2];
function dmRow(r: DmRow) {
  const mine = r[1] === S.myAcc;
  return el('div', { class: 'cl dm' + (mine ? ' me' : '') }, el('time', {}, hhmm(r[0])), ...devTag(r[6]), el('span', { class: 'cn' }, mine ? 'あなた' : r[2]), el('span', {}, r[5]));
}
/** 話したことのある相手（新しい順）＋いま参加中の人 */
function partners() {
  const m = new Map<number, { name: string; at: number; on: boolean }>();
  for (const r of dmLines) { const p = partnerOf(r); m.set(p, { name: partnerName(r), at: r[0], on: false }); }
  for (const o of S.online) if (o[0] !== S.myAcc) { const e = m.get(o[0]); if (e) { e.on = true; e.name = o[1]; } else m.set(o[0], { name: o[1], at: 0, on: true }); }
  if (dmTo && !m.has(dmTo)) m.set(dmTo, { name: dmToName || '?', at: 0, on: false });
  return [...m.entries()].sort((a, b) => b[1].at - a[1].at || a[1].name.localeCompare(b[1].name, 'ja'));
}
function dmTotal() { let n = 0; for (const v of dmUnread.values()) n += v; return n; }
function renderChatHead() {
  $('#chPub').classList.toggle('on', chatMode === 'pub'); $('#chDm').classList.toggle('on', chatMode === 'dm');
  const n = dmTotal(); $('#chDm').textContent = n ? `個人 (${n})` : '個人';
  $('#chSub').textContent = chatMode === 'pub' ? '全員に届きます・24時間分を残しています' : '相手にだけ届きます・7日分を残しています';
  const bar = $('#chDmBar'); bar.classList.toggle('hide', chatMode !== 'dm');
  const sel = $('#chTo') as HTMLSelectElement; sel.textContent = '';
  sel.append(el('option', { value: '0' }, '— 話す相手を選ぶ —'));
  for (const [acc, p] of partners()) { const u = dmUnread.get(acc) ?? 0; const o = el('option', { value: String(acc) }, `${p.on ? '●' : '○'} ${p.name}${u ? `（未読${u}）` : ''}`) as HTMLOptionElement; if (acc === dmTo) o.selected = true; sel.append(o); }
  ($('#chatIn') as HTMLInputElement).placeholder = chatMode === 'pub' ? 'みんなへのメッセージ（Enterで送信）' : dmTo ? `${dmToName} へのメッセージ（Enterで送信）` : '先に相手を選んでください';
  ($('#chatIn') as HTMLInputElement).disabled = chatMode === 'dm' && !dmTo;
}
function renderChatLog() {
  renderChatHead(); renderTyping();
  const box = $('#chatLog'); box.textContent = ''; let day = '';
  if (chatMode === 'pub') {
    if (!chatLines.length) box.append(el('p', { class: 'note' }, 'まだ誰も話していません。'));
    for (const r of chatLines) { const d = dayOf(r[0]); if (d !== day) { day = d; box.append(el('div', { class: 'cday' }, d)); } box.append(chatRow(r)); }
  } else {
    if (!dmTo) box.append(el('p', { class: 'note' }, '上で話す相手を選んでください（●＝いま参加中）。公開チャットの名前を押しても、その人と個人チャットを始められます。'));
    else {
      const rows = dmLines.filter(r => partnerOf(r) === dmTo);
      if (!rows.length) box.append(el('p', { class: 'note' }, `${dmToName} とはまだ話していません。はじめての相手には、相手が参加中の時に送れます。一度話した相手には、いない時に送っても次に来た時に読めます。`));
      for (const r of rows) { const d = dayOf(r[0]); if (d !== day) { day = d; box.append(el('div', { class: 'cday' }, d)); } box.append(dmRow(r)); }
      dmUnread.delete(dmTo);
    }
  }
  box.scrollTop = box.scrollHeight; chatBadge();
}
function setMode(m: ChatMode) { chatMode = m; ls.set('sf_chat_mode', m); renderChatLog(); renderTyping(); ($('#chatIn') as HTMLInputElement).focus(); }
function setPartner(acc: number, name: string) { dmTo = acc; dmToName = name; ls.set('sf_chat_to', String(acc)); ls.set('sf_chat_ton', name); }
/** その人との個人チャットを開く */
export function dmWith(acc: number, name: string) {
  if (!acc || acc === S.myAcc) return;
  setPartner(acc, name); chatMode = 'dm'; ls.set('sf_chat_mode', 'dm');
  if (!chatOpen()) openChat(); else { renderChatLog(); ($('#chatIn') as HTMLInputElement).focus(); }
}
/** サーバーから届いた24時間分 */
export function setChatLog(list: ChatRow[]) { chatLines.length = 0; chatLines.push(...list); if (chatOpen() && chatMode === 'pub') renderChatLog(); }
/** まだ読んでいないチャットの数（チャットの画面を閉じている間に、ほかの人が話した分） */
let chatUnread = 0;
function chatBadge() { const b = document.getElementById('chatN'); if (!b) return; const n = chatUnread + dmTotal(); b.textContent = n > 99 ? '99+' : String(n); b.classList.toggle('hide', !n); b.classList.toggle('dmn', dmTotal() > 0); }
// ---- 入力中 ----
/** ほかの人の入力中（公開: アカウント → 名前と期限、個人: 送り主のアカウント → 期限）。送り直しが6秒届かなければ消す */
const pubTyping = new Map<number, { n: string; until: number }>(), dmTyping = new Map<number, number>();
const TYP_TTL = 6000;
export function onTyping(m: { a?: number; n?: string; f?: number; on: 0 | 1 }) {
  const until = Date.now() + TYP_TTL;
  if (m.f) { if (m.on) dmTyping.set(m.f, until); else dmTyping.delete(m.f); }
  else if (m.a) { if (m.on) pubTyping.set(m.a, { n: String(m.n ?? '?'), until }); else pubTyping.delete(m.a); }
  renderTyping();
}
function renderTyping() {
  const box = document.getElementById('chTyping'); if (!box) return;
  const now = Date.now();
  for (const [k, v] of pubTyping) if (v.until < now) pubTyping.delete(k);
  for (const [k, v] of dmTyping) if (v < now) dmTyping.delete(k);
  let t = '';
  if (chatMode === 'pub') {
    const ns = [...pubTyping.entries()].filter(([a]) => a !== S.myAcc).map(([, v]) => v.n);
    t = !ns.length ? '' : ns.length === 1 ? `${ns[0]} が入力中` : ns.length <= 3 ? `${ns.join('、')} が入力中` : `${ns.slice(0, 2).join('、')} ほか${ns.length - 2}人が入力中`;
  } else if (dmTo && dmTyping.has(dmTo)) t = '入力中';   // 個人チャットは相手が決まっているので「入力中」だけ
  const key = t; if (box.dataset.k === key) return; box.dataset.k = key;
  box.textContent = ''; if (t) box.append(t, el('i', {}, '.'), el('i', {}, '.'), el('i', {}, '.'));
}
setInterval(() => { if (chatOpen()) renderTyping(); }, 1000);
/** 新しい発言 */
export function addChatLine(at: number, name: string, lv: number, m: string, dev = '', acc?: number) {
  const seen = chatOpen() && chatMode === 'pub';
  if (acc) { pubTyping.delete(acc); renderTyping(); }   // 送ったので入力中は終わり
  if (!seen && name !== S.name) { chatUnread++; chatBadge(); }
  chatLines.push([at, name, lv, m, dev, acc]); const cut = Date.now() - 24 * 3600_000; while (chatLines.length && (chatLines[0][0] < cut || chatLines.length > 500)) chatLines.shift();
  if (!seen) return;
  const box = $('#chatLog'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.querySelector('.note')?.remove();
  const last = chatLines[chatLines.length - 2]; if (!last || dayOf(last[0]) !== dayOf(at)) box.append(el('div', { class: 'cday' }, dayOf(at)));
  box.append(chatRow([at, name, lv, m, dev, acc])); if (atEnd) box.scrollTop = box.scrollHeight;   // 読み返している時は勝手に下へ動かさない
}
/** 個人チャットの記録（入った時に7日分） */
export function setDmLog(list: DmRow[]) { dmLines.length = 0; dmLines.push(...list); if (chatOpen()) renderChatLog(); }
/** 個人チャットが届いた（自分が送った物も返ってくる）。戻り値: ほかの人から届いた物か */
export function addDm(r: DmRow): boolean {
  dmLines.push(r); while (dmLines.length > 600) dmLines.shift();
  const p = partnerOf(r), mine = r[1] === S.myAcc;
  if (!mine) { dmTyping.delete(r[1]); renderTyping(); }
  if (!dmTo && !mine) setPartner(p, partnerName(r));   // 相手を選んでいなければ、届いた人を相手にしておく
  if (p === dmTo) { dmToName = partnerName(r); ls.set('sf_chat_ton', dmToName); }
  const seen = chatOpen() && chatMode === 'dm' && p === dmTo;
  if (!mine && !seen) dmUnread.set(p, (dmUnread.get(p) ?? 0) + 1);
  if (seen) {
    const box = $('#chatLog'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.querySelector('.note')?.remove(); box.append(dmRow(r)); if (atEnd || mine) box.scrollTop = box.scrollHeight;
  } else if (chatOpen()) renderChatHead();
  chatBadge();
  return !mine;
}
export function setupChat() {
  const input = $('#chatIn') as HTMLInputElement;
  // 続けて送った時は、サーバーの間隔（1秒）を空けて順番に送る（すぐ送ると捨てられて消えてしまうため）
  const queue: object[] = []; let lastSent = 0, qTimer = 0;
  const flush = () => {
    qTimer = 0; if (!queue.length) return;
    const wait = lastSent + 1100 - Date.now(); if (wait > 0) { qTimer = window.setTimeout(flush, wait); return; }
    S.send(queue.shift()!); lastSent = Date.now(); if (queue.length) qTimer = window.setTimeout(flush, 1100);
  };
  // 自分の入力中を知らせる（中身は送らない）。文字がある間は4秒ごとに送り直し、消した・送った・閉じた・相手を変えた時に終わりを送る
  let typCh = -1, typSent = 0;   // typCh = 知らせている先（0=公開・アカウント=個人・-1=知らせていない）
  const typOff = () => { if (typCh >= 0) S.send({ t: 'typ', to: typCh, on: 0 }); typCh = -1; typSent = 0; };
  const typTick = () => {
    const ch = chatMode === 'dm' ? dmTo : 0, has = !!input.value.trim() && chatOpen() && document.activeElement === input && !(chatMode === 'dm' && !dmTo);
    if (!has) { typOff(); return; }
    if (ch !== typCh) typOff();
    if (typCh !== ch || Date.now() - typSent > 4000) { S.send({ t: 'typ', to: ch, on: 1 }); typCh = ch; typSent = Date.now(); }
  };
  input.addEventListener('input', typTick); input.addEventListener('blur', () => setTimeout(typTick, 0));
  setInterval(typTick, 1000);
  const send = () => {
    const m = input.value.trim(); if (!m) return;
    if (chatMode === 'dm' && !dmTo) return;
    if (queue.length >= 5) { feed('送信待ちのメッセージが多すぎます。少し待ってください', 'bad'); return; }
    queue.push(chatMode === 'dm' ? { t: 'dm', to: dmTo, m } : { t: 'chat', m });
    input.value = ''; typOff();
    if (!qTimer) flush();
  };
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter') { if (input.value.trim()) send(); else closeChat(); }
    if (e.key === 'Escape') closeChat();
  };
  $('#chatSend').onclick = () => { send(); input.focus(); };
  $('#chatClose').onclick = closeChat;
  $('#chPub').onclick = () => setMode('pub');
  $('#chDm').onclick = () => setMode('dm');
  ($('#chTo') as HTMLSelectElement).onchange = e => {
    const v = Number((e.target as HTMLSelectElement).value), p = partners().find(x => x[0] === v);
    if (v && p) setPartner(v, p[1].name); else { dmTo = 0; ls.set('sf_chat_to', '0'); }
    renderChatLog(); input.focus();
  };
}
export function closeChat() { ($('#chatIn') as HTMLInputElement).blur(); $('#chat').classList.add('hide'); }
/** 参加者が変わった時（個人チャットの相手の一覧の●を直す） */
export function chatOnline() { if (chatOpen() && chatMode === 'dm') renderChatHead(); }
export function openChat() {
  if (chatOpen()) { closeChat(); return; }   // もう一度押すと閉じる
  $('#chat').classList.remove('hide');
  // 公開チャットを開いたら公開の未読は消える。個人は相手の画面を見た分だけ消える
  if (chatMode === 'pub') chatUnread = 0;
  renderChatLog(); ($('#chatIn') as HTMLInputElement).focus();
}
