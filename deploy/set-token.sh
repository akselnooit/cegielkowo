#!/bin/sh
# Asks for the token of the Telegram bot, tries it out and starts the game with it. The token is not shown
# and does not end up in the history of the shell.
set -eu
cd "$(dirname "$0")"
umask 077

printf 'Paste the token from @BotFather and press Enter: '
stty -echo 2> /dev/null || true
read -r token
stty echo 2> /dev/null || true
echo

if ! printf '%s' "$token" | grep -Eq '^[0-9]{6,}:[A-Za-z0-9_-]{30,}$'; then
  echo 'This does not look like a token. It looks like 123456789:AAE... Nothing has changed.'
  exit 1
fi
# The address with the token goes in through a file, so that it is not visible in the list of processes.
bot=$(printf 'url = "https://api.telegram.org/bot%s/getMe"' "$token" | curl -fsS -K - | sed -n 's/.*"username":"\([^"]*\)".*/\1/p') || true
if [ -z "$bot" ]; then
  echo 'Telegram does not know this token. Nothing has changed.'
  exit 1
fi

touch .env
grep -v '^TELEGRAM_BOT_TOKEN=' .env > .env.new || true
printf 'TELEGRAM_BOT_TOKEN=%s\n' "$token" >> .env.new
mv .env.new .env
docker compose up --detach web
echo "Done: players now sign in with @$bot."
