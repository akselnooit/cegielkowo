/**
 * The level of somebody else, played once more on this device. A level follows from its number, the squad
 * and a seed, so only the lane, the time and the size of the squad have to come over the line, and the
 * creatures walk here just as they do there.
 */

import { createGame, stepGame, type GameState } from "@/lib/lane-game";
import { NO_ARMY_UPGRADES } from "@/lib/lane-upgrades";
import type { LaneSight } from "@/lib/together";

const STEP = 1 / 60;
/** Whoever comes in the middle of a level catches up over a few pictures and not in a single one. */
const MOST_STEPS = 900;
/** Without a new sign the echo goes on for so many seconds. */
const LONGEST_GUESS = 0.5;

export class LaneEcho {
  private game: GameState | null = null;
  private level = "";
  private seen: LaneSight | null = null;

  /** Goes on to where the other game is `silence` seconds after its last sign, and returns what is to be drawn. */
  follow(sight: LaneSight, silence: number): GameState {
    const { level, weapon, seed, first, power, squad, lane, state } = sight;
    const key = [level, weapon, seed, first, power].join(" ");
    if (!this.game || key !== this.level || sight.time < this.game.time - 1) {
      this.level = key;
      this.seen = null;
      this.game = createGame({ level, weapon, seed, squad: first, upgrades: { ...NO_ARMY_UPGRADES, power } });
    }
    const { game } = this;
    if (sight !== this.seen) {
      this.seen = sight;
      // The other device knows better how many are left.
      game.squad = squad;
      game.targetLane = lane;
    }
    if (state === "won" || state === "lost") {
      Object.assign(game, { status: state, squad, shots: [], entities: [] });
      return game;
    }
    const goal = sight.time + (state === "playing" ? Math.min(LONGEST_GUESS, silence) : 0);
    for (let step = 0; step < MOST_STEPS && game.time + STEP <= goal; step++) {
      stepGame(game, STEP);
      // How it ends is decided over there.
      if (game.status !== "playing") Object.assign(game, { status: "playing", squad: Math.max(1, squad) });
    }
    return game;
  }
}
