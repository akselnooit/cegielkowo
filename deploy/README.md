# The server

One machine with Docker runs three containers: the game, its database and Tailscale, which gives the game its own
address with HTTPS. The server fetches new releases by itself. GitHub has no way in, and that is on purpose: this
repository is public.

```
phone ── https://cegielkowo.<tailnet>.ts.net ── Tailscale Funnel ── game ── database
GitHub ── builds ──> ghcr.io/akselnooit/cegielkowo <── every two minutes ── server
```

## Setting it up

1. Copy this folder to the server, for example to `~/cegielkowo`, and create `.env` next to it:

   ```bash
   cd ~/cegielkowo
   umask 077
   echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
   echo "PUBLIC_URL=https://cegielkowo.<tailnet>.ts.net" >> .env
   ```

2. Give the game its address. Start the container, open the link it prints and approve the new machine:

   ```bash
   docker compose up -d address
   docker compose logs -f address
   ```

   Then turn off key expiry for this machine in the Tailscale admin console, or the game disappears after half a year.

3. Create a bot with [@BotFather](https://t.me/BotFather) (`/newbot`), add its token to `.env` and start everything:

   ```bash
   read -rs TOKEN && echo "TELEGRAM_BOT_TOKEN=$TOKEN" >> .env
   docker compose up -d
   ```

4. Let it update itself and keep copies (`crontab -e`):

   ```cron
   */2 * * * * $HOME/cegielkowo/update.sh >> $HOME/cegielkowo/update.log 2>&1
   40 3 * * * $HOME/cegielkowo/backup.sh >> $HOME/cegielkowo/backup.log 2>&1
   ```

5. Tell GitHub the address, so that a release waits until the server really runs it:

   ```bash
   gh secret set PUBLIC_URL
   ```

A change in this folder is copied to the server by hand. A release can only bring a new image, never new
permissions for the container.

## Bringing back a copy

```bash
docker compose stop web
gzip -dc backups/2027-01-31.sql.gz | docker compose exec -T database psql -U cegielkowo cegielkowo
docker compose start web
```
