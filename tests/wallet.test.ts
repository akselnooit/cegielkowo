import { describe, expect, it } from "vitest";
import { EMPTY_WALLET, ROUND_BRICKS, addReward, payForUpgrade, roundReward, upgradePrice } from "@/lib/wallet";

describe("what a round pays", () => {
  it("pays gold and bricks for every round, lost ones too, and most for a win", () => {
    for (let level = 1; level < 12; level++) {
      const start = roundReward(level, false, 0);
      const close = roundReward(level, false, 0.9);
      const won = roundReward(level, true, 1);
      for (const kind of ["gold", "bricks"] as const) {
        expect(start[kind]).toBeGreaterThan(0);
        expect(close[kind]).toBeGreaterThan(start[kind]);
        expect(won[kind]).toBeGreaterThan(close[kind]);
      }
      expect(won.bricks).toBe(ROUND_BRICKS);
      expect(roundReward(level + 1, true, 1).gold).toBeGreaterThan(won.gold);
    }
  });

  it("pays more gold, but no more bricks, for every loss in a row, up to a limit", () => {
    const losses = [0, 1, 2, 3, 4].map((before) => roundReward(23, false, 0.5, before));
    for (let i = 1; i < losses.length; i++) {
      expect(losses[i].gold).toBeGreaterThan(losses[i - 1].gold);
      expect(losses[i].bricks).toBe(losses[0].bricks);
    }
    expect(roundReward(23, false, 0.5, 40)).toEqual(losses[4]);
    expect(roundReward(23, true, 1, 4)).toEqual(roundReward(23, true, 1));
  });

  it("lets the first win buy an upgrade right away", () => {
    expect(payForUpgrade(addReward(EMPTY_WALLET, roundReward(1, true, 1)), 0)).not.toBeNull();
  });

  it("takes the price of an upgrade in gold and refuses when there is too little", () => {
    const wallet = { gold: 30, bricks: 7 };
    expect(payForUpgrade(wallet, 0)).toEqual({ gold: 30 - upgradePrice(0), bricks: 7 });
    expect(payForUpgrade(wallet, 2)).toBeNull();
  });
});
