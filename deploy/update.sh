#!/bin/sh
# Brings the newest release of the game to this server. Cron runs it every two minutes; it says something
# only when there was something new.
set -eu
cd "$(dirname "$0")"

exec 9> .update.lock
flock -n 9 || exit 0

running() { docker compose ps --quiet web | xargs -r docker inspect --format '{{.Image}}'; }

before=$(running)
docker compose pull --quiet web
docker compose up --detach --no-deps --quiet-pull web > .update.log 2>&1 || { cat .update.log; exit 1; }
after=$(running)
[ "$before" = "$after" ] && exit 0

echo "$(date -Is) updated to $after"
if [ -n "$before" ]; then docker image rm "$before" > /dev/null 2>&1 || true; fi
