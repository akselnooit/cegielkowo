# Rules for people and agents who work on this game

## The players
- Small children who cannot read yet, on phones. Pictures and numbers instead of words, big buttons, nothing that
  needs two hands. Every button has a label for screen readers.
- Nobody dies, nothing is lost for good, and no trick brings children back: stores simply wait when they are full.
- The village grows slowly on purpose. Before changing what something pays or costs, work out how long it takes
  now and afterwards, and keep it in a test.

## Privacy
- This repository is public. No names, addresses, host names, tokens or other private details in code, tests,
  commits or issues.
- The game keeps the number of a Telegram account and nothing else about a person: which villages belong to it, and
  which others a grown-up has let in, but no names or ages of children. Players see villages of others, never whose they
  are. Texts of players are limited to names of villages, and those are checked
  (`src/lib/village-name.ts`). There is no chat.

## Code
- Everything is in English except the texts for players in `src/i18n/pl.ts`. File names use `kebab-case`.
- Rules live in `src/lib` as plain functions without drawing, network or clock, and have tests. The server never
  trusts numbers from a device; it plays the move again.
- Comments say why, not what. No `TODO`: work to do is a GitHub issue.
- A change of the database is a new migration: edit `src/server/db/schema.ts`, then `npm run db:generate`.

## Working
- `main` is always released. Work on a branch and open a pull request; CI has to be green before it is merged.
- Run `npm run typecheck`, `npm run lint` and `npm test`, and look at the change in a browser at 375x812.
- Never connect a self-hosted runner to this repository: anybody can open a pull request here.
