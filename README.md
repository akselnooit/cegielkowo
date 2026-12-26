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
- **Together:** up to three players of the same game see each other while they play: snakes on one meadow, cars on
  one road, nine lanes side by side, and figures beside the pets they look after. It is only there to be looked at;
  nobody can eat, push or beat anybody else.
- **Looks:** gold buys other snakes, cars, uniforms and hats. They change how things look and never how well one
  plays.
- **Styles:** besides the usual one there is a pink world of dolls and a land of heroes with armour and crystals. A
  style changes every colour, building, creature and game, but only on the device that chose it: the server is not
  told, so nobody can see which style somebody else has.
- **Who plays:** beside the map is a list of everybody who plays right now. A touch shows where they are.
- **Friends:** a link or a QR code invites a friend. When the friend founds a village, a gift with gold and bricks
  waits for whoever sent the link. The game counts friends, but it does not write down who they are.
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
- **Meeting without a game server.** Devices listen to a stream of events (`/api/live` in the world,
  `/api/together` in a game) and tell where they are with small requests. Who is there lives only in memory.
- **Side by side, not one game.** Everybody plays by their own rules on their own device, and only a few numbers go
  to the others: the head of a snake, the place of a car, the lane of a squad. The rest is worked out again there,
  so a slow line never holds up a game.
- **One plan, three styles.** Buildings, cars and landscapes are put together from a few shapes and paints. A style
  (`src/lib/themes.ts`, `src/components/theme`) brings other shapes and paints and some decoration, so everything
  that is added to the game has all three looks from the start.
- **Many villages, few draw calls.** All pieces of the same shape are drawn in one call. From far away villages
  turn into a map with one or two shapes for each building.

## Releasing it

Everything that is merged to `main` is tested, built into a container and picked up by the server by itself.
[`deploy/README.md`](deploy/README.md) says how to set up a server.
