import { describe, expect, it } from "vitest";
import { FIRST_GAME_STATE } from "@/lib/games";
import { bringsAnything, parseMoveIn, readMoveInHash, withMoveIn } from "@/lib/move-in";
import { fullPrice } from "@/lib/village";

const luggage = {
  device: "device-0001",
  games: {
    wallet: { gold: 340, bricks: 57 },
    creatures: { level: 24, squad: 80, losses: 1, tamed: 900, upgrades: { power: 2 }, weapon: "blaster", muted: true },
    snakes: { level: 3, best: 90 },
    cars: { rides: 5, best: 210, money: 77, upgrades: { car: 1 } },
  },
  village: [
    { plot: 40, building: "castle", bricks: 200 },
    { plot: 41, building: "market", bricks: 5_000 },
    { plot: 42, building: "brickworks", bricks: 10 },
  ],
};

describe("moving in from the old app", () => {
  it("brings gold, bricks, levels and the village", () => {
    const brought = parseMoveIn(luggage)!;
    expect(brought.games.wallet).toEqual({ gold: 340, bricks: 57 });
    expect(brought.games.creatures).toMatchObject({ level: 24, squad: 80, weapon: "blaster" });
    expect(brought.village).toEqual([
      { plot: 40, building: "castle", bricks: 200, gathered: 0 },
      { plot: 41, building: "market", bricks: fullPrice("market"), gathered: 0 },
      { plot: 42, building: "brickworks", bricks: 10, gathered: 0 },
    ]);
    expect(bringsAnything(brought)).toBe(true);
  });

  it("adds gold and bricks, and keeps the better progress of every game", () => {
    const brought = parseMoveIn(luggage)!;
    const before = {
      ...FIRST_GAME_STATE,
      wallet: { gold: 10, bricks: 3 },
      snakes: { ...FIRST_GAME_STATE.snakes, level: 6 },
    };
    const after = withMoveIn(before, brought);
    expect(after.wallet).toEqual({ gold: 350, bricks: 60 });
    expect(after.creatures.level).toBe(24);
    expect(after.snakes.level).toBe(6);
    expect(after.cars.best).toBe(210);
  });

  it("is cut down to what is possible", () => {
    const greedy = parseMoveIn({
      device: "device-0002",
      games: { wallet: { gold: 1e12, bricks: 1e12 }, creatures: { level: 1e6, upgrades: { power: 1e6 } } },
      village: [
        { plot: 1, building: "mine", bricks: 5 },
        { plot: 1, building: "castle", bricks: 5 },
        { plot: 2, building: "mine", bricks: 5 },
        { plot: 99, building: "castle", bricks: 5 },
        { plot: 3, building: "bank", bricks: 5 },
        { plot: 4, building: "castle", bricks: -5 },
      ],
    })!;
    expect(greedy.games.wallet.gold).toBeLessThanOrEqual(20_000);
    expect(greedy.games.wallet.bricks).toBeLessThanOrEqual(5_000);
    expect(greedy.games.creatures.level).toBeLessThan(100);
    expect(greedy.village.map(({ plot, building }) => [plot, building])).toEqual([[1, "mine"]]);
  });

  it("is refused without a proper device, and is nothing when nothing was played", () => {
    for (const value of [null, {}, { ...luggage, device: "x" }, { ...luggage, device: 5 }, { ...luggage, device: "a b c d e f" }]) {
      expect(parseMoveIn(value)).toBeNull();
    }
    expect(bringsAnything(parseMoveIn({ device: "device-0003" })!)).toBe(false);
  });

  it("travels behind the # of the address, with every letter", () => {
    const text = JSON.stringify({ ...luggage, note: "Zażółć gęślą jaźń 🧱" });
    const packed = Buffer.from(text, "utf8").toString("base64url");
    expect(readMoveInHash(`#move-in=${packed}`)).toEqual(JSON.parse(text));
    for (const hash of ["", "#", "#move-in=", "#move-in=%%%", "#other=1", "#move-in=e30x"]) {
      expect(readMoveInHash(hash)).toBeNull();
    }
  });
});
