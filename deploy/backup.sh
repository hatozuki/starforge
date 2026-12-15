#!/bin/sh
# 毎朝4時に実行（crontab: 0 4 * * * /opt/starforge/deploy/backup.sh）
# 動いたままのDBを安全にコピーし、7日より古いものを消す。
set -e
DB=/var/lib/starforge/starforge.db
DIR=/var/lib/starforge/backups
mkdir -p "$DIR"
sqlite3 "$DB" ".backup '$DIR/starforge-$(date +%F).db'"
find "$DIR" -name 'starforge-*.db' -mtime +7 -delete
