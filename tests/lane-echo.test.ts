import { describe, expect, it } from "vitest";
import { LaneEcho } from "@/lib/lane-echo";
import { createGame, stepGame, type GameState, type Lane, type LevelOptions } from "@/lib/lane-game";
import type { LaneSight } from "@/lib/together";

const DT = 1 / 60;
const options: LevelOptions = { level: 5, squad: 14, weapon: "blaster", seed: 42 };

function sightOf(game: GameState): LaneSight {
  const { level, weapon, seed, squad: first } = options;
  const state = game.status === "playing" ? "playing" : game.status;
  return { level, weapon, seed, first, squad: game.squad, power: 0, time: game.time, lane: game.targetLane, state };
}
const creatures = (game: GameState) => game.entities.filter(({ kind, hp }) => kind === "creature" && hp > 0);

describe("the level of a friend, played again on this device", () => {
  it("stays close to the real one with only a few numbers over the line", () => {
    const game = createGame(options);
    const echo = new LaneEcho();
    let seen = sightOf(game);
    let apart = 0;
    let compared = 0;
    for (let step = 1; step < 60 * 30 && game.status === "playing"; step++) {
      if (step % 90 === 0) game.targetLane = ((step / 90) % 3) as Lane;
      stepGame(game, DT);
      // Ten signs a second, and a picture in between.
      if (step % 6 === 0) seen = sightOf(game);
      const drawn = echo.follow(seen, ((step % 6) * DT));
      expect(Math.abs(drawn.time - game.time)).toBeLessThan(0.05);
      expect(Math.abs(drawn.squad - game.squad)).toBeLessThan(12);
      apart += Math.abs(creatures(drawn).length - creatures(game).length);
      compared++;
    }
    expect(compared).toBeGreaterThan(600);
    expect(apart / compared).toBeLessThan(1);
  });

  it("catches up with a level that has long begun, over a few pictures", () => {
    const game = createGame(options);
    for (let step = 0; step < 60 * 25 && game.status === "playing"; step++) stepGame(game, DT);
    const late = { ...sightOf(game), state: "playing" as const, squad: 9 };
    const echo = new LaneEcho();
    for (let picture = 0; picture < 4; picture++) echo.follow(late, 0);
    const drawn = echo.follow(late, 0);
    expect(drawn.time).toBeGreaterThan(late.time - 0.05);
    expect(drawn.status).toBe("playing");
    expect(drawn.squad).toBeGreaterThan(0);
  });

  it("ends when the friend says so, waits while they rest, and begins anew with them", () => {
    const echo = new LaneEcho();
    const sight = { ...sightOf(createGame(options)), time: 4 };
    expect(echo.follow(sight, 0).status).toBe("playing");
    const before = echo.follow({ ...sight, state: "resting" }, 5).time;
    expect(echo.follow({ ...sight, state: "resting" }, 9).time).toBe(before);
    expect(echo.follow({ ...sight, state: "won", squad: 30 }, 0)).toMatchObject({ status: "won", squad: 30, entities: [] });
    const anew = echo.follow({ ...sight, seed: 43, time: 0 }, 0);
    expect(anew).toMatchObject({ status: "playing" });
    expect(anew.time).toBeLessThan(0.1);
  });
});
