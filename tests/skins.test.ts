import { describe, expect, it } from "vitest";
import { ALL_CHOICES, BOUGHT_HATS, LOOK_CHOICES, randomLook } from "@/lib/avatar";
import { FIRST_GAME_STATE, applyMove, parseGameState } from "@/lib/games";
import {
  FIRST_CLOSET,
  SKIN_IDS,
  buySkin,
  hatToBuy,
  kindOf,
  ownsLook,
  ownsSkin,
  parseCloset,
  skinPrice,
  skinsOf,
  wearSkin,
  type SkinKind,
} from "@/lib/skins";
import { roundReward } from "@/lib/wallet";

const KINDS: SkinKind[] = ["snake", "car", "squad", "launcher", "hat"];
const purse = (gold: number) => ({ gold, bricks: 5 });
/** Won rounds of a level that pay for something. */
const rounds = (gold: number, level: number) => gold / roundReward(level, true, 1).gold;

describe("looks for gold", () => {
  it("take a few rounds for the first one, and a long time for all of them", () => {
    for (const kind of KINDS) {
      const prices = skinsOf(kind).map(skinPrice);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
      const first = prices.find((price) => price > 0)!;
      expect(rounds(first, 1)).toBeLessThan(4);
      // A round takes a minute or two, so even the finest one is a matter of one evening on a higher level.
      expect(rounds(Math.max(...prices), 10)).toBeLessThanOrEqual(10);
    }
    const everything = SKIN_IDS.reduce((sum, id) => sum + skinPrice(id), 0);
    expect(rounds(everything, 10)).toBeGreaterThan(80);
    expect(rounds(everything, 10)).toBeLessThan(150);
  });

  it("begin with one of every kind that belongs to everybody", () => {
    for (const kind of ["snake", "car", "squad", "launcher"] as const) {
      expect(skinPrice(skinsOf(kind)[0])).toBe(0);
      expect(FIRST_CLOSET.worn[kind]).toBe(skinsOf(kind)[0]);
    }
    expect(new Set(SKIN_IDS).size).toBe(SKIN_IDS.length);
  });

  it("are paid once, put on at once, and can be changed as often as one likes", () => {
    const bought = buySkin(FIRST_CLOSET, purse(100), "snake-candy")!;
    expect(bought.wallet).toEqual(purse(100 - skinPrice("snake-candy")));
    expect(bought.closet.worn).toEqual({ ...FIRST_CLOSET.worn, snake: "snake-candy" });
    expect(buySkin(bought.closet, purse(900), "snake-candy")).toBeNull();
    expect(buySkin(FIRST_CLOSET, purse(59), "snake-candy")).toBeNull();
    const back = wearSkin(bought.closet, "snake-classic")!;
    expect(back.worn.snake).toBe("snake-classic");
    expect(wearSkin(back, "snake-candy")!.worn.snake).toBe("snake-candy");
    expect(wearSkin(FIRST_CLOSET, "car-gold")).toBeNull();
  });

  it("change nothing in the game but the gold", () => {
    const rich = { ...FIRST_GAME_STATE, wallet: purse(1000) };
    const { state, reward } = applyMove(rich, { game: "closet", action: "buy", skin: "car-taxi" })!;
    expect(reward).toEqual({ gold: 0, bricks: 0 });
    expect({ ...state, wallet: rich.wallet, closet: rich.closet }).toEqual(rich);
    expect(applyMove(rich, { game: "closet", action: "wear", skin: "car-taxi" })).toBeNull();
    expect(applyMove(state, { game: "closet", action: "wear", skin: "car-classic" })!.state.wallet).toEqual(state.wallet);
    expect(parseGameState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("are read back from the database, and nothing that was not bought is worn", () => {
    expect(parseCloset(null)).toEqual(FIRST_CLOSET);
    expect(parseCloset({ owned: ["car-taxi", "car-ufo", "car-classic", 7], worn: { car: "car-taxi", snake: "car-taxi" } })).toEqual({
      owned: ["car-taxi"],
      worn: { ...FIRST_CLOSET.worn, car: "car-taxi" },
    });
    expect(parseCloset({ owned: [], worn: { car: "car-gold", squad: "toString" } })).toEqual(FIRST_CLOSET);
  });
});

describe("hats for gold", () => {
  it("come after those for everybody, and chance never deals one", () => {
    expect(skinsOf("hat")).toHaveLength(BOUGHT_HATS.length);
    for (let hat = 0; hat < ALL_CHOICES.hat; hat++) {
      const needed = hatToBuy({ hat });
      if (hat < LOOK_CHOICES.hat) expect(needed).toBeNull();
      else expect(needed).toBe(skinsOf("hat")[hat - LOOK_CHOICES.hat]);
    }
    for (let seed = 0; seed < 300; seed++) expect(ownsLook(FIRST_CLOSET, randomLook(seed))).toBe(true);
  });

  it("belong to the figure and not to what is worn in the games", () => {
    const { closet } = buySkin(FIRST_CLOSET, purse(500), "hat-pirate")!;
    expect(closet.worn).toEqual(FIRST_CLOSET.worn);
    expect(ownsSkin(closet, "hat-pirate")).toBe(true);
    expect(wearSkin(closet, "hat-pirate")).toBeNull();
    const look = { ...randomLook(1), hat: LOOK_CHOICES.hat + BOUGHT_HATS.indexOf("pirate") };
    expect(ownsLook(closet, look)).toBe(true);
    expect(ownsLook(FIRST_CLOSET, look)).toBe(false);
    expect(kindOf("hat-pirate")).toBe("hat");
  });
});
