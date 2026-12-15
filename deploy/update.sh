#!/bin/sh
# サーバーを最新にして再起動する（GitHub Actions からも呼ばれる）
set -e
cd /opt/starforge
git pull --ff-only
npm ci
npm run build:server
systemctl restart starforge
echo "updated: $(git log -1 --format='%h %s')"
