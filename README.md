# Cegiełkowo

A calm browser game for small children, made for phones first. Play a few short games, earn bricks, build a
village and trade with the villages of others.

- **Games:** creatures on three lanes, hungry snakes, cars shot from a slingshot, and dogs and cats to look
  after. Every round pays bricks, a lost one too. Nobody ever dies, and the pet game cannot be lost.
  Every level with the creatures ends with another boss: `src/lib/bosses.ts` puts them together from the number of
  the level. The cars drive over hills, and every way down makes them fast again.
- **The boss of the snakes** crawls around the meadow with its number, bigger and in other colours on every level.
  When the minute is up, both snakes meet face to face: whoever has more points eats the other. The boss has ten
  points on level 1 and ten more on every next one. Whoever loses tries the same level again.
- **Village:** 81 plots and 24 kinds of buildings. The brickworks and the mine fill up by themselves, day and
  night. Inside the brickworks waits one more game. A building can be sold for 80% of its bricks, which makes room
  for another one.
- **World:** every player has one village. Zoom out far enough and the villages of all others appear around it.
- **Trade:** two villages with a market can trade. Wagons pulled by creatures drive between them and bring
  bricks: at most 100 a day while nobody plays, faster while somebody does.
- **Together:** up to three players of the same game see each other while they play: snakes on one meadow, cars on
  one road, nine lanes side by side, and figures beside the pets they look after. It is only there to be looked at;
  nobody can eat, push or beat anybody else.
- **Looks:** gold buys other snakes, cars, uniforms and hats. They change how things look and never how well one
  plays.
- **Realms:** two buildings open another world, and nothing in the game says so before they stand. Barracks lead to
  the land of heroes, a palace to the world of the princesses. Every realm has a style of its own for every colour,
  building, creature and game. Nobody outside of a realm can see who is in it.
- **Heroes** fight for points and have a board that keeps them for good. Every step of the barracks brings one more
  attack; the life is the same for everybody. They can attack everybody on foot, but whoever is no hero never
  notices: there a hero just waves, jumps or dances. Whoever is beaten walks on as a ghost for a moment, only heroes
  see that, and nobody loses anything.
- **Princesses** follow an arrow to each other. When two of them meet, a ball begins: music, a floor that lights up and
  six dances. Everybody dances for themselves, and others can join in.
- **Who plays:** beside the map is a list of everybody who plays right now. A touch shows where they are.
- **Friends:** a link or a QR code invites a friend. When the friend founds a village, a gift with gold and bricks
  waits for whoever sent the link. The game counts friends, but it does not write down who they are.
- **On foot:** every player has a figure to dress up and can walk through the own village and those of others.
  It starts at home and has to walk to the others, or jump there once in thirty seconds. Whoever is there at the
  same time can meet: wave, jump, do jumping jacks and somersaults, and send each other pictures. There is no text
  chat.
- **Cave:** every gold mine has a lift. It rides down through the earth, with music and shaking, into a cave of
  1000 x 1000 blocks under an artificial sun. It is one world for everybody: whoever walks there can dig and build,
  and everybody sees it at once. Blocks are not endless. What is dug out goes into the own bag, more of them cost
  bricks, and a block that somebody else takes away goes back to whoever has built it. A house and a fortress with
  open gates stand there already; nobody can break them, nor the walls of the cave. Heroes fight there as they do
  above, and whoever just builds never notices.
- **Little films:** when something happens for the first time or very seldom, one gets to see it: the first wagon to
  another village, a castle that puts itself together, a rocket that flies away and comes back, the way into both
  realms and the opening of a ball. A hero who has beaten somebody sees it once more in slow motion. No film
  pays anything or is longer than nine seconds, a button makes it four times as fast, and the same one does not come
  again within the hour (a fight not within half a minute). There is no replay while another hero is close, and it
  ends at once when somebody attacks. Whoever has asked their device for less motion sees none of them.
  What is worth a film is in `src/lib/films.ts`, where the cameras go in `src/lib/film-shots.ts`.
- **The story for somebody new:** before the first look at the own village three creatures tell what the game is
  about, in seven short scenes and well under a minute: play, build, trade, visit others, and look for a world that is
  hidden under the ground. They speak Polish with the voice of the phone, because the children cannot read; without a
  Polish voice they mumble, and the words are there to be read aloud. Everybody sees it once, and again from the sheet
  behind the name of the village. The scenes are in `src/lib/welcome.ts`.
- **Signing in:** with Telegram. The game keeps only the number of the account, no name and no picture.
- **Several children:** an account has room for six villages, one for every child. The button with the own face changes
  who plays, and nobody has to ask for that within a family.
- **A guest on another phone:** a child finds the own village by its figure or name on the phone of, say, an aunt. Then a
  grown-up has to read whose village it is and to solve two tasks (`src/lib/quiz.ts`) that nobody under 13 has learnt
  yet. The server makes and checks them, each can be answered once, and after three mistakes there is a break of ten
  minutes. The guest may play for 16 hours or for good. This keeps children from spoiling the villages of others; it
  does not keep out a grown-up who means harm.
- **With a controller:** everything can be played from the sofa, with two sticks and three buttons. A hand on the screen
  does what a finger does on a phone. [`controller/`](controller/README.md) tells how to build one; the keys of a
  keyboard do the same (`src/lib/controller.ts`).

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
  connection, and each has a number, so none counts twice. Every request says for which player the page was opened, so
  nothing ends up in the village of whoever plays on the device by now.
- **Time instead of timers.** Stores and wagons are worked out from the time that has passed. Nothing runs in the
  background, and nothing is lost when the server restarts.
- **Meeting without a game server.** Devices listen to a stream of events (`/api/live` in the world,
  `/api/together` in a game) and tell where they are with small requests. Who is there lives only in memory.
- **Side by side, not one game.** Everybody plays by their own rules on their own device, and only a few numbers go
  to the others: the head of a snake, the place of a car, the lane of a squad. The rest is worked out again there,
  so a slow line never holds up a game.
- **The server decides who is where and who was hit.** It follows every figure and does not believe anybody who is
  suddenly somewhere else, it counts life and points itself, and it tells everybody only what is meant for their realm.
- **Only changes are kept.** Hills, trees and buildings of the cave are worked out from the place alone
  (`src/lib/cave-ground.ts`), the same on every device and on the server. The database keeps the blocks somebody has
  dug or built, and a device asks only for the part it can see. So the ground must stay as it is after a release: a
  test holds its checksum.
- **One plan, three styles.** Buildings, cars and landscapes are put together from a few shapes and paints. A style
  (`src/lib/themes.ts`, `src/components/theme`) brings other shapes and paints and some decoration, so everything
  that is added to the game has all three looks from the start.
- **Many villages, few draw calls.** All pieces of the same shape are drawn in one call. From far away villages
  turn into a map with one or two shapes for each building.

## Releasing it

Everything that is merged to `main` is tested, built into a container and picked up by the server by itself.
[`deploy/README.md`](deploy/README.md) says how to set up a server.
