#!/bin/sh
# Keeps a copy of all villages for every one of the last 14 days. Cron runs it at night.
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p backups

file="backups/$(date +%F).sql.gz"
docker compose exec -T database pg_dump --username cegielkowo --clean --if-exists cegielkowo | gzip > "$file.new"
# An empty or broken copy must never replace a good one.
gzip -t "$file.new"
[ "$(gzip -dc "$file.new" | tail -n 5 | grep -c 'dump complete')" -ge 1 ]
mv "$file.new" "$file"
find backups -name '*.sql.gz' -mtime +14 -delete
