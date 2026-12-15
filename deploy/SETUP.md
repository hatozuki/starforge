# 公開手順（GitHub Pages ＋ Render ＋ Neon、月額0円）

| 役割 | 置き場所 | 料金 |
| --- | --- | --- |
| ゲーム画面 | GitHub Pages（`https://hatozuki.github.io/starforge/`） | 無料 |
| ゲームサーバー | Render の無料プラン | 無料 |
| データ（口座・倉庫・取引所） | Neon の無料 PostgreSQL | 無料・カード不要 |

**無料プランの約束ごと**：Render は15分間だれもいないと眠り、次にだれかが開いたとき1分ほどで起きます。
画面には「サーバーを起こしています…」と出て、起きたら自動でつながります。遊んでいる間は眠りません。
データはサーバーの中で動かしつつ、20秒ごとと終了時に Neon へ丸ごと保存するので、眠っても消えません。

---

## 手順1　Neon でデータベースを作る（約3分）
1. https://neon.com を開き「Sign up」→ **GitHub でログイン**。
2. 「Create project」。名前は `starforge`、リージョンは **AWS Asia Pacific (Singapore)**、Postgres のバージョンはそのまま。
3. できたら「Connect」ボタン → 表示された **接続文字列**（`postgresql://〜` で始まる1行）をコピーして、メモ帳などに貼っておく。
   （「Pooled connection」はオフのままで大丈夫です）

## 手順2　Render でゲームサーバーを作る（約5分）
1. https://render.com を開き「Get Started」→ **GitHub でログイン**。
2. 右上「New +」→ **Blueprint** → リポジトリ `hatozuki/starforge` を選ぶ（出てこなければ「Configure account」で starforge へのアクセスを許可）。
3. 設定の確認画面で `DATABASE_URL` の入力欄に、手順1でコピーした接続文字列を貼り付けて「Apply」。
4. 数分でデプロイが終わります。画面上部に出る **サーバーのURL**（`https://starforge-〇〇〇〇.onrender.com`）をコピー。
5. そのURLの末尾に `/health` を付けてブラウザで開き、`{"tick":...}` と出れば動いています。

## 手順3　画面の接続先を登録する（約2分）
1. GitHub のリポジトリ → Settings → Secrets and variables → Actions → **Variables** タブ → New repository variable
   - Name: `SERVER_URL`
   - Value: `wss://starforge-〇〇〇〇.onrender.com/ws` （手順2のURLの `https://` を `wss://` にして、末尾に `/ws`）
2. Actions タブ →「画面を GitHub Pages に公開」→ Run workflow。
3. 緑になったら https://hatozuki.github.io/starforge/ を開いて遊べます。PCでもスマホでも同じURLです。

これで完了です。以後、GitHub の main を更新すると、画面（GitHub Actions）もサーバー（Render）も自動で更新されます。

---

## うまくいかないとき
| 症状 | 確かめること |
| --- | --- |
| 「サーバーを起こしています」が2分以上続く | Render の画面でサービスが「Live」か。Logs に赤いエラーが出ていないか。`/health` がブラウザで開けるか |
| `/health` は開けるのに画面からつながらない | `SERVER_URL` が `wss://〜.onrender.com/ws` になっているか。Render の Environment の `ALLOWED_ORIGINS` が `https://hatozuki.github.io` か |
| Render の Logs に「PostgreSQL」関係のエラー | `DATABASE_URL` が Neon の接続文字列（`postgresql://` で始まり `sslmode=require` を含む）か |
| データが戻っている | Render が急に止まった場合、最大20秒前の状態に戻ります（全員そろって戻るので、アイテムが増えたり片方だけ消えたりはしません） |

## データのバックアップ
Neon の中の `starforge_snapshots` 表に、最新（`latest`）と、日付つきのもの（`day-2026-12-15` など、8日分）が残ります。

## 自分のPCだけで試す
```sh
npm install
npm run build && npm start        # http://localhost:8080 （同じWi-Fiのスマホからは http://PCのIP:8080）
```
`DATABASE_URL` を設定しないときは、`starforge.db` というファイルに保存されます。
開発中は `npm run dev:server` と `npm run dev:client` を別々に起動し、http://localhost:5173 を開きます（チャットで `/tp` `/give` が使えます）。

## 別の方法
いつでも即座につながる（眠らない）形にしたくなったら、Oracle の無料VMで動かす方法もあります：[SETUP-oracle.md](SETUP-oracle.md)
