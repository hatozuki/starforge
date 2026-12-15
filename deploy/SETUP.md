# 公開手順（GitHub ＋ Oracle の無料サーバー、月額0円）

できあがり:
- 画面: `https://ユーザー名.github.io/starforge/` （GitHub Pages）
- ゲームサーバー: `wss://自分の名前.duckdns.org/ws` （Oracle Cloud の無料VM）

PCでもスマホでも、画面のURLを開くだけで遊べます。

> GitHub Pages は画面のファイルしか置けないため、ゲームサーバーだけは無料VMで動かします。
> 料金が発生しないよう、Oracle は **Free Tier のまま** 使い、有料（Pay As You Go）へのアップグレードはしないでください。

---

## 手順1　GitHub にリポジトリを作る（約5分）
1. GitHub のアカウントを作る（無料）。
2. 右上の「＋」→「New repository」。名前は `starforge`、**Public** を選んで作成。
   （無料プランの GitHub Pages は Public のリポジトリで使えます）
3. 「uploading an existing file」をクリックし、このフォルダの中身をまるごとドラッグして「Commit changes」。
   （`node_modules` と `dist` はアップロードしない）

## 手順2　Oracle Cloud に無料VMを作る（約20分）
1. Oracle Cloud Free Tier に登録（ホームリージョンは東京か大阪）。カード情報は本人確認用で、請求はされません。
2. 「インスタンスの作成」
   - イメージ: Ubuntu 24.04
   - シェイプ: VM.Standard.A1.Flex（Arm）を **2 OCPU / 12GB 以内**（2026年8月から無料枠の上限）
   - 「容量不足」で作れないときは、時間をおいて再試行。
3. SSH キーを保存し、パブリックIPを控える。
4. ネットワーク → VCN → セキュリティ・リスト → イングレス・ルールに TCP 80 と 443（ソース 0.0.0.0/0）を追加。

## 手順3　無料のドメインを取る（約3分）
DuckDNS などで `自分の名前.duckdns.org` を作り、手順2のIPを登録する。

## 手順4　VMにゲームサーバーを入れる（約15分）
VMにSSHで入り、上から順に貼り付けます（`ユーザー名` と `自分の名前` は自分のものに）。
```sh
# ポートを開ける（Oracle の Ubuntu は初期状態で塞がれている）
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Node.js 22、SQLite、Caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs sqlite3 git build-essential debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy

# ゲームサーバーを置く
sudo useradd -r -s /usr/sbin/nologin starforge
sudo mkdir -p /var/lib/starforge && sudo chown starforge /var/lib/starforge
sudo git clone https://github.com/ユーザー名/starforge.git /opt/starforge
cd /opt/starforge && sudo npm ci && sudo npm run build:server
sudo cp deploy/starforge.service /etc/systemd/system/
sudo nano /etc/systemd/system/starforge.service      # ALLOWED_ORIGINS の「ユーザー名」を書き換える
sudo systemctl daemon-reload && sudo systemctl enable --now starforge
curl localhost:8080/health                            # {"tick":...} が返れば動いている

# HTTPS（証明書は自動）
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile                        # ドメインを 自分の名前.duckdns.org に
sudo systemctl reload caddy

# 毎朝4時のバックアップ
(sudo crontab -l 2>/dev/null; echo "0 4 * * * /opt/starforge/deploy/backup.sh") | sudo crontab -
```

## 手順5　GitHub Pages で画面を公開する（約3分）
1. リポジトリの Settings → Secrets and variables → Actions → **Variables** タブ → New repository variable
   - Name: `SERVER_URL`　Value: `wss://自分の名前.duckdns.org/ws`
2. Settings → Pages → Source を **GitHub Actions** にする。
3. Actions タブ →「画面を GitHub Pages に公開」→ Run workflow。
4. 数分後、`https://ユーザー名.github.io/starforge/` を開けば遊べます。スマホではホーム画面に追加すると全画面になります。

## 手順6（任意）　サーバーの自動更新
GitHub でコードを直したら、サーバーも自動で更新されるようにできます。
Settings → Secrets and variables → Actions → **Secrets** に次を登録:
- `SSH_HOST`: VMのIP　`SSH_USER`: `ubuntu`　`SSH_KEY`: 手順2で保存した秘密鍵の中身

登録しなければ、この自動更新はスキップされます。手で更新するときは VM で `sudo /opt/starforge/deploy/update.sh`。

---

## うまくいかないとき
| 症状 | 確かめること |
| --- | --- |
| 画面は開くが「接続が切れました」が続く | `SERVER_URL` が `wss://〜/ws` になっているか。VMで `curl localhost:8080/health` が返るか。`https://自分の名前.duckdns.org/health` がブラウザで開けるか |
| `/health` がブラウザで開けない | ポート80/443（手順2の4と手順4の最初）、Caddyfile のドメイン、DuckDNS のIP |
| 接続してすぐ切れる | `starforge.service` の `ALLOWED_ORIGINS` が `https://ユーザー名.github.io` と完全に一致しているか（末尾の / なし） |
| 画面が真っ白 | Actions タブでワークフローが緑になっているか。Settings → Pages の Source が GitHub Actions か |

## 自分のPCだけで試す
```sh
npm install
npm run build && npm start        # http://localhost:8080 （同じWi-Fiのスマホからは http://PCのIP:8080）
```
開発中は `npm run dev:server` と `npm run dev:client` を別々に起動し、http://localhost:5173 を開きます。
開発モードではチャットで `/tp`（近くのダンジョンへ移動）と `/give アイテムID 個数` が使えます。
