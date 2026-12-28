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
- **Village:** 81 plots and 25 kinds of buildings. The brickworks and the mine fill up by themselves, day and
  night. Inside the brickworks waits one more game. A building can be sold for 80% of its bricks, which makes room
  for another one.
- **World:** every player has one village. Zoom out far enough and the villages of all others appear around it.
- **Trade:** two villages with a market can trade. Wagons pulled by creatures drive between them and bring
  bricks: at most 100 a day while nobody plays, faster while somebody does.
- **Together:** up to three players of the same game see each other while they play: snakes on one meadow, cars on
  one road, nine lanes side by side, and figures beside the pets they look after. It is only there to be looked at;
  nobody can eat, push or beat anybody else.
- **Looks:** gold buys other snakes, cars, uniforms, snow launchers and hats. They change how things look and never how well one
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
- **Malinka:** behind the shooting range a chairlift goes up to the ski jump in Wisła-Malinka, for a snow battle of
  five against five in rounds. The attackers set up a snow cannon at the tower of the judges or at the lower station,
  the defenders keep them from it or switch it off. Launchers shoot snowballs that take warmth, and whoever has none
  left is a snowman until the next round. Nobody can talk or write there; six pictures are enough to agree on
  something, and the robots understand them too.
  - **Only from 13 years on.** Every visit begins with the date of birth. The device works out the age and forgets
    the date again; the server hears only yes or no and keeps even that only in memory. Whoever is too young is not
    asked again on this device for a day. The sign "13+" is on the building before anybody has paid for it.
  - **Robots** take every place nobody has, and give it back when somebody comes. They are made of metal, are called
    after the mountains around Wisła and have a square sign everywhere, people have their own face and a round one.
    They get better after a match that was won and easier after a lost one, and in the first matches those of the own
    team are the better ones.
  - **On a phone** two thumbs are the fastest, and one is enough: the launcher shoots by itself, and the stick can
    turn as well. With a mouse and keys everything is where people who play such games expect it.
  - From the track one can really jump: 120 metres to the K point, and whoever crouches and jumps at the right
    moment can beat the real record of the hill.
  - Every round pays a little, a lost one too, and less than the other games in the same time. Gold buys nothing that
    helps there, only paint for the launcher.
- **Little films:** when something happens for the first time or very seldom, one gets to see it: the first wagon to
  another village, a castle that puts itself together, a rocket that flies away and comes back, the way into both
  realms, the opening of a ball, and somebody who jumps from the ski jump before the ride. A hero who has beaten
  somebody sees it once more in slow motion, and on the ski jump the last hit of a round comes after its end. No film
  pays anything or is longer than nine seconds, a button makes it four times as fast, and the same one does not come
  again within the hour (a fight not within half a minute). There is no replay while another hero is close, and it
  ends at once when somebody attacks. Whoever has asked their device for less motion sees none of them.
  What is worth a film is in `src/lib/films.ts`, where the cameras go in `src/lib/film-shots.ts`.
- **Signing in:** with Telegram. The game keeps only the number of the account, no name and no picture.

The players cannot read yet, so everything is a picture or a number; only on the ski jump, where nobody is that
young, there are a few more words. All of them are Polish and live in [`src/i18n/pl.ts`](src/i18n/pl.ts); the code is English.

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
- **The server decides who is where and who was hit.** It follows every figure and does not believe anybody who is
  suddenly somewhere else, it counts life and points itself, and it tells everybody only what is meant for their realm.
- **A match runs on the server.** In Malinka the server plays every match itself, thirty steps a second, with the
  same rules as the devices (`src/lib/malinka-*.ts`, `src/server/live-malinka.ts`). A device moves its own figure and
  shoots at once and tells about it; the server checks every step for walls and speed, and it looks where everybody
  was at the moment the shooter saw them. Shots are not random numbers but follow from the number of the shot, so both
  sides see the same one. Robots find their way on a net that is woven from the map, so a new wall needs no other work.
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
