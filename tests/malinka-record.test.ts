import { describe, expect, it } from "vitest";
import { pl } from "@/i18n/pl";
import { HALF_ROUNDS, ROUNDS_TO_WIN, SECONDS } from "@/lib/malinka-match";
import { FIRST_HILL_RECORD, HILL_PAY, RANK_COUNT, afterMatch, parseHillRecord, rankOf, sharedLevel, winsToNextRank, type HillRecord, type MatchResult } from "@/lib/malinka-record";
import { BUILDING_IDS, fullPrice } from "@/lib/village";
import { ROUND_BRICKS, roundReward } from "@/lib/wallet";

const result = (more: Partial<MatchResult> = {}): MatchResult => ({ won: true, level: 1, outs: 4, helps: 2, stars: 1, jump: 0, ...more });

describe("how far somebody has got", () => {
  it("goes up with every match that is won, and the robots get easier after a lost one", () => {
    let record = FIRST_HILL_RECORD;
    for (const level of [1, 2, 3]) record = afterMatch(record, result({ level }));
    expect(record).toMatchObject({ level: 4, best: 4, matches: 3, won: 3, outs: 12, helps: 6, stars: 3 });
    record = afterMatch(record, result({ won: false, level: 4 }));
    expect(record).toMatchObject({ level: 3, best: 4, matches: 4, won: 3 });
    // Whoever only loses stays at the beginning and nowhere below.
    for (let i = 0; i < 9; i++) record = afterMatch(record, result({ won: false, level: 2 }));
    expect(record).toMatchObject({ level: 1, best: 4, won: 3 });
  });

  it("never loses anything that was reached", () => {
    let record: HillRecord = { ...FIRST_HILL_RECORD, jump: 250 };
    for (let i = 0; i < 40; i++) {
      const next = afterMatch(record, result({ won: i % 3 === 0, level: record.level, outs: i % 5, jump: 60 + i }));
      for (const key of ["best", "matches", "won", "outs", "helps", "stars", "jump"] as const) expect(next[key]).toBeGreaterThanOrEqual(record[key]);
      expect(rankOf(next.won)).toBeGreaterThanOrEqual(rankOf(record.won));
      record = next;
    }
    expect(afterMatch(record, result({ jump: 141.5 })).jump).toBe(283);
  });

  it("is not made by winning against easier robots of others", () => {
    const good = { ...FIRST_HILL_RECORD, level: 9, best: 9 };
    expect(afterMatch(good, result({ level: 2 })).level).toBe(9);
    // Whoever wins with better ones jumps ahead to their level.
    expect(afterMatch(FIRST_HILL_RECORD, result({ level: 6 })).level).toBe(7);
    expect([sharedLevel([1, 9]), sharedLevel([3]), sharedLevel([])]).toEqual([5, 3, 1]);
  });

  it("can be read again, whatever is in the database", () => {
    const record = afterMatch(FIRST_HILL_RECORD, result({ jump: 122.5 }));
    expect(parseHillRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
    for (const value of [null, undefined, 7, "x", [], { level: -3, won: "many", jump: 1.5 }]) expect(parseHillRecord(value)).toEqual(FIRST_HILL_RECORD);
    expect(parseHillRecord({ level: 5, best: 2 }).best).toBe(5);
  });

  it("has ranks with names, close together at first and far apart later", () => {
    expect(pl.malinka.ranks).toHaveLength(RANK_COUNT);
    expect([0, 1, 2, 3, 64, 65, 900].map(rankOf)).toEqual([1, 2, 2, 3, 9, 10, 10]);
    expect([0, 1, 64, 65].map(winsToNextRank)).toEqual([1, 2, 1, null]);
    const steps = Array.from({ length: 100 }, (_, won) => won).filter((won) => rankOf(won) > rankOf(won - 1));
    const gaps = steps.slice(1).map((won, i) => won - steps[i]);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
  });
});

describe("what the village gets", () => {
  /** Between two rounds one shops and looks at how it has ended. The robots need about 35 seconds for the round itself. */
  const minutesARound = (SECONDS.buying + 35 + SECONDS.over) / 60;
  const bricks = (HILL_PAY.won.bricks + HILL_PAY.lost.bricks) / 2;
  const gold = (HILL_PAY.won.gold + HILL_PAY.lost.gold) / 2;
  /** A round of any other game takes one to two minutes. */
  const others = { bricks: ROUND_BRICKS / 1.5, gold: roundReward(1, true, 1).gold / 1.5 };

  it("is something for every round, also for a lost one", () => {
    expect(HILL_PAY.lost.bricks).toBeGreaterThan(0);
    expect(HILL_PAY.won.bricks).toBeGreaterThan(HILL_PAY.lost.bricks);
    expect(HILL_PAY.won.gold).toBeGreaterThan(HILL_PAY.lost.gold);
  });

  it("is less than all other games pay in the same time, so that the village does not grow any faster", () => {
    expect(bricks / minutesARound).toBeLessThan(others.bricks / 2);
    expect(gold / minutesARound).toBeLessThan(others.gold / 2);
    // Even whoever wins every round in half of the time does not get more.
    expect(HILL_PAY.won.bricks / (minutesARound - 17.5 / 60)).toBeLessThan(others.bricks);
  });

  it("makes everything together a matter of many evenings", () => {
    const all = BUILDING_IDS.reduce((sum, id) => sum + fullPrice(id), 0);
    const hours = (all / bricks) * (minutesARound / 60);
    expect(all / others.bricks / 60).toBeGreaterThan(40);
    expect(hours).toBeGreaterThan(90);
  });

  it("comes while one plays, and a match does not take longer than a break", () => {
    const longest = ((HALF_ROUNDS + ROUNDS_TO_WIN) * minutesARound * 60 + SECONDS.ride + SECONDS.finished) / 60;
    expect(longest).toBeLessThan(14);
    expect(HALF_ROUNDS).toBe(ROUNDS_TO_WIN - 1);
  });
});
