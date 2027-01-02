import { describe, expect, it } from "vitest";
import { MOST_BRICKS } from "@/lib/brickworks";
import { FIRST_GAME_STATE, applyMove, parseGameState, parseMove, type GameMove, type GameState } from "@/lib/games";
import { ROUND_BRICKS, roundReward, upgradePrice } from "@/lib/wallet";

const rich: GameState = { ...FIRST_GAME_STATE, wallet: { gold: 500, bricks: 20 } };
const level = { game: "creatures", action: "finish", level: 1, won: true, reached: 1, tamed: 12, staying: 9 } as const;

describe("the moves of a player", () => {
  it("pay what the game says and change only that game", () => {
    const won = applyMove(rich, level)!;
    expect(won.reward).toEqual(roundReward(1, true, 1));
    expect(won.state.wallet).toEqual({ gold: 500 + won.reward.gold, bricks: 20 + ROUND_BRICKS });
    expect(won.state.creatures).toMatchObject({ level: 2, squad: 9, tamed: 12 });
    expect(won.state.snakes).toBe(rich.snakes);

    const hunt = applyMove(rich, { game: "snakes", action: "finish", level: 1, won: false, points: 30, seconds: 30 })!;
    expect(hunt.state.snakes).toMatchObject({ level: 1, best: 30 });
    expect(hunt.reward.bricks).toBeGreaterThan(0);

    const ride = applyMove(rich, { game: "cars", action: "finish", metres: 120, collected: 4 })!;
    expect(ride.state.cars).toMatchObject({ rides: 1, best: 120 });
    expect(ride.state.wallet.gold).toBe(500);
    expect(ride.state.wallet.bricks).toBe(20 + ride.reward.bricks);

    const racing = applyMove(rich, { game: "race", action: "finish", place: 1, collected: 25 })!;
    expect(racing.state.race).toMatchObject({ races: 1, wins: 1 });
    expect(racing.state.wallet.bricks).toBe(20 + ROUND_BRICKS);
    expect(applyMove(rich, { game: "race", action: "finish", place: 7, collected: 0 })).toBeNull();

    expect(applyMove(rich, { game: "pets", action: "finish" })!.state.wallet.bricks).toBe(20 + ROUND_BRICKS);
    expect(applyMove(rich, { game: "brickworks", action: "finish", bricks: 7 })!.state.wallet.bricks).toBe(27);
  });

  it("buy upgrades for gold, and nothing without it", () => {
    for (const move of [
      { game: "creatures", action: "buy", upgrade: "power" },
      { game: "snakes", action: "buy", upgrade: "reach" },
    ] as const) {
      expect(applyMove(rich, move)!.state.wallet.gold).toBe(500 - upgradePrice(0));
      expect(applyMove(FIRST_GAME_STATE, move)).toBeNull();
    }
    expect(applyMove(rich, { game: "cars", action: "buy", upgrade: "car" })).toBeNull();
    const driver = { ...rich, cars: { ...rich.cars, money: 10 } };
    expect(applyMove(driver, { game: "cars", action: "buy", upgrade: "car" })!.state.cars).toMatchObject({
      money: 0,
      upgrades: { car: 1 },
    });

    expect(applyMove(rich, { game: "race", action: "buyCar", car: "muscle" })).toBeNull();
    expect(applyMove(rich, { game: "race", action: "selectCar", car: "muscle" })).toBeNull();
    const racer = { ...rich, race: { ...rich.race, money: 200 } };
    const withMuscle = applyMove(racer, { game: "race", action: "buyCar", car: "muscle" })!.state;
    expect(withMuscle.race).toMatchObject({ money: 50, car: "muscle", ownedCars: ["coupe", "muscle"] });
    expect(applyMove(withMuscle, { game: "race", action: "buyUpgrade", upgrade: "engine" })!.state.race).toMatchObject({
      money: 10,
      upgrades: { engine: 1 },
    });
  });

  it("do not skip levels, and starting over keeps gold and bricks", () => {
    expect(applyMove(rich, { ...level, level: 2 })).toBeNull();
    expect(applyMove(rich, { game: "snakes", action: "finish", level: 9, won: true, points: 1, seconds: 60 })).toBeNull();
    const far = { ...rich, creatures: { ...rich.creatures, level: 23, weapon: "blaster" as const } };
    const anew = applyMove(far, { game: "creatures", action: "restart" })!.state;
    expect(anew.creatures).toMatchObject({ level: 1, weapon: "blaster" });
    expect(anew.wallet).toEqual(rich.wallet);
  });
});

describe("moves from a request", () => {
  it("are read back exactly", () => {
    const moves: GameMove[] = [
      level,
      { game: "creatures", action: "buy", upgrade: "shield" },
      { game: "creatures", action: "weapon", weapon: "blaster" },
      { game: "creatures", action: "restart" },
      { game: "snakes", action: "finish", level: 3, won: false, points: 40, seconds: 12.5 },
      { game: "snakes", action: "buy", upgrade: "speed" },
      { game: "cars", action: "finish", metres: 300, collected: 12 },
      { game: "cars", action: "buy", upgrade: "money" },
      { game: "race", action: "finish", place: 2, collected: 45 },
      { game: "race", action: "buyCar", car: "formula" },
      { game: "race", action: "selectCar", car: "coupe" },
      { game: "race", action: "buyUpgrade", upgrade: "nitro" },
      { game: "pets", action: "finish" },
      { game: "brickworks", action: "finish", bricks: MOST_BRICKS },
      { game: "closet", action: "buy", skin: "snake-rainbow" },
      { game: "closet", action: "wear", skin: "car-classic" },
    ];
    for (const move of moves) expect(parseMove(JSON.parse(JSON.stringify({ ...move, extra: 1 })))).toEqual(move);
  });

  it("are refused when they make no sense", () => {
    for (const move of [
      null,
      "win",
      {},
      { game: "chess", action: "finish" },
      { ...level, level: 0 },
      { ...level, reached: 1.5 },
      { ...level, reached: "all" },
      { ...level, staying: 0 },
      { ...level, won: "yes" },
      { game: "creatures", action: "buy", upgrade: "toString" },
      { game: "creatures", action: "weapon", weapon: "sword" },
      { game: "snakes", action: "finish", level: 1, won: true, points: -5, seconds: 5 },
      { game: "cars", action: "finish", metres: 1e9, collected: 0 },
      { game: "race", action: "finish", place: 9, collected: 0 },
      { game: "race", action: "finish", place: 1, collected: 9999 },
      { game: "race", action: "buyCar", car: "tank" },
      { game: "race", action: "buyCar", car: "toString" },
      { game: "race", action: "selectCar", car: "__proto__" },
      { game: "race", action: "buyUpgrade", upgrade: "wings" },
      { game: "brickworks", action: "finish", bricks: MOST_BRICKS + 1 },
      { game: "brickworks", action: "finish", bricks: 0 },
      { game: "closet", action: "buy", skin: "toString" },
      { game: "closet", action: "sell", skin: "snake-rainbow" },
    ]) {
      expect(parseMove(move), JSON.stringify(move)).toBeNull();
    }
  });

  it("start from nothing when the stored state cannot be read", () => {
    for (const value of [null, 3, [], { wallet: { gold: -5, bricks: "x" }, cars: 1 }]) {
      expect(parseGameState(value)).toEqual(FIRST_GAME_STATE);
    }
    expect(parseGameState(JSON.parse(JSON.stringify(rich)))).toEqual(rich);
  });
});
