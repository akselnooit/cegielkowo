# Cegiełkowo

A calm browser game for small children, made for phones first. Play a few short games, earn bricks, build a
village and trade with the villages of others.

- **Games:** creatures on three lanes, hungry snakes, cars shot from a slingshot, and dogs and cats to look
  after. Every round pays bricks, a lost one too. Nobody ever dies, and the pet game cannot be lost.
- **Village:** 81 plots and 22 kinds of buildings. The brickworks and the mine fill up by themselves, day and
  night. Inside the brickworks waits one more game.
- **World:** every player has one village. Zoom out far enough and the villages of all others appear around it.
- **Trade:** two villages with a market can trade. Wagons pulled by creatures drive between them and bring
  bricks: at most 100 a day while nobody plays, faster while somebody does.
- **On foot:** every player has a figure to dress up and can walk through the own village and those of others.
  Whoever is there at the same time can meet: wave, jump, do jumping jacks and somersaults, and send each other
  pictures. There is no text chat.
- **Signing in:** with Telegram. The game keeps only the number of the account, no name and no picture.

The players cannot read yet, so everything is a picture or a number. The words that are there are Polish and
live in [`src/i18n/pl.ts`](src/i18n/pl.ts); the code is English.

## Working on it

Node.js 22 or newer is all it takes. Without `DATABASE_URL` the game brings its own database.

```bash
npm install
npm run dev        # http://localhost:4383, with test players instead of Telegram
npm run typecheck
npm run lint
npm test
```

## How it is built

| Part | Where |
| :--- | :--- |
| Rules of the games, the village, trade and the world. Plain functions, tested without a browser | `src/lib` |
| Drawing (three.js) and everything the player touches | `src/components` |
| Players, villages and trade in PostgreSQL; signing in; the Telegram bot | `src/server` |
| Pages and the API | `src/app` |

- **One set of rules, two places.** The device plays a move at once, so nobody waits. The server plays the same
  move again with the same functions, and what the server says counts. Moves wait on the device while there is no
  connection, and each has a number, so none counts twice.
- **Time instead of timers.** Stores and wagons are worked out from the time that has passed. Nothing runs in the
  background, and nothing is lost when the server restarts.
- **Meeting without a game server.** Devices listen to a stream of events (`/api/live`) and tell where their figure
  is with small requests. Who is in the world lives only in memory.
- **Many villages, few draw calls.** All pieces of the same shape are drawn in one call. From far away villages
  turn into a map with one or two shapes for each building.

## Releasing it

Everything that is merged to `main` is tested, built into a container and picked up by the server by itself.
[`deploy/README.md`](deploy/README.md) says how to set up a server.
