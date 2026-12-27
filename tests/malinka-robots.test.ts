import { beforeAll, describe, expect, it } from "vitest";
import { createBrains, helpFor, skillOf } from "@/lib/malinka-bots";
import { Match, SECONDS, type Happening, type Phase } from "@/lib/malinka-match";
import { hasRoom, tallness } from "@/lib/malinka-walking";

const STEP = 1 / 30;
/** Whole matches are played here. A slow computer may take its time for them. */
const PATIENCE = 30_000;

/** Robots play so many rounds among themselves. */
function play(seed: number, skill: number, rounds: number, onStep: (match: Match) => void = () => {}) {
  const match = new Match(seed, skill, createBrains());
  const heard: Happening[] = [];
  /** How long the computer has thought about each step, in milliseconds. */
  const thoughts: number[] = [];
  const ended = () => heard.filter(({ type }) => type === "ended").length;
  for (let i = 0; ended() < rounds && i < rounds * 30 * 170; i++) {
    const before = performance.now();
    match.step(STEP);
    thoughts.push(performance.now() - before);
    heard.push(...match.takeHappenings());
    onStep(match);
  }
  return { match, heard, thoughts };
}
const of = <Type extends Happening["type"]>(heard: readonly Happening[], type: Type) => heard.filter((one) => one.type === type) as Extract<Happening, { type: Type }>[];

describe("robots on the ski jump", { timeout: PATIENCE }, () => {
  let games: ReturnType<typeof play>[] = [];
  let all: Happening[] = [];
  beforeAll(() => {
    games = [11, 12].map((seed) => play(seed, 0.5, 9));
    all = games.flatMap(({ heard }) => heard);
  }, PATIENCE);

  it("end every round, sometimes with snowmen and sometimes with the cannon, and both sides win", () => {
    const ended = of(all, "ended");
    expect(ended).toHaveLength(18);
    const byAttack = games.flatMap(({ heard }) => {
      let attackers = 0;
      return heard.flatMap((one) => {
        if (one.type === "phase") attackers = one.attackers;
        return one.type === "ended" ? [one.winner === attackers] : [];
      });
    });
    const share = byAttack.filter(Boolean).length / byAttack.length;
    // Over hundreds of rounds it is about half. A few rounds can only tell that nobody has given up.
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.85);
    expect(new Set(ended.map(({ ending }) => ending)).size).toBeGreaterThanOrEqual(2);
    expect(of(all, "set").length).toBeGreaterThan(2);
    expect(new Set(of(all, "set").map(({ site }) => site))).toEqual(new Set(["a", "b"]));
  });

  it("use what they can buy: rifles, blizzards and flashes, and also jump from the hill now and then", () => {
    const arms = new Set(of(all, "shot").map(({ arm }) => arm));
    for (const arm of ["flake", "gale", "frost"] as const) expect(arms).toContain(arm);
    const thrown = new Set(of(all, "thrown").map(({ what }) => what));
    expect(thrown.size).toBeGreaterThanOrEqual(2);
    for (const { metres } of of(all, "jump")) expect(metres).toBeLessThan(150);
  });

  it("take a minute or two for a round, so that it is worth staying for the next one", () => {
    const lengths = games.flatMap(({ heard }) => {
      let [time, begun] = [0, 0];
      return heard.flatMap((one) => {
        if (one.type !== "phase") return [];
        time = one.until - SECONDS[one.phase as Phase];
        if (one.phase === "playing") begun = time;
        return one.phase === "over" ? [time - begun] : [];
      });
    });
    const average = lengths.reduce((sum, seconds) => sum + seconds, 0) / lengths.length;
    expect(average).toBeGreaterThan(20);
    expect(average).toBeLessThan(75);
  });

  it("think fast enough for a small server", () => {
    const longest = [...games[1].thoughts].sort((a, b) => b - a);
    const average = longest.reduce((sum, one) => sum + one, 0) / longest.length;
    // There are 33 ms for a step. One long step can be a hiccup of the computer, ten are a habit of the robots.
    expect(average).toBeLessThan(3);
    expect(longest[10]).toBeLessThan(120);
  });

  it("never get stuck in a wall and never stand still for long while there is something to do", () => {
    const rests = new Map<number, { x: number; z: number; since: number }>();
    /** Steps in a row that somebody has had no room. Whoever touches something is pushed out in the next one. */
    const tight = new Map<number, number>();
    let longest = 0;
    let tightest = 0;
    play(21, 0.6, 4, (match) => {
      if (match.phase !== "playing") {
        rests.clear();
        return;
      }
      for (const fighter of match.fighters) {
        const { x, y, z, crouch } = fighter.runner;
        if (fighter.warmth <= 0) continue;
        tight.set(fighter.who, hasRoom(x, y, z, tallness(crouch) - 0.05, 0.04) ? 0 : (tight.get(fighter.who) ?? 0) + 1);
        tightest = Math.max(tightest, tight.get(fighter.who)!);
        const rest = rests.get(fighter.who);
        if (!rest || Math.hypot(rest.x - x, rest.z - z) > 1.5) rests.set(fighter.who, { x, z, since: match.time });
        else if (fighter.team === match.attackers) longest = Math.max(longest, match.time - rest.since);
      }
    });
    expect(tightest).toBeLessThan(4);
    expect(longest).toBeLessThan(55);
  });

  it("help a beginner, and nobody who has won a few matches", () => {
    const helps = [1, 2, 3, 4, 5, 6, 20].map(helpFor);
    expect(helps).toEqual([...helps].sort((a, b) => b - a));
    expect(helps[0]).toBeCloseTo(0.15, 9);
    expect(helps.slice(-2)).toEqual([0, 0]);
  });

  it("get better with the level: they need less time to turn a rival into a snowman", () => {
    expect([1, 2, 5, 10, 30].map(skillOf)).toEqual([...[1, 2, 5, 10, 30].map(skillOf)].sort((a, b) => a - b));
    expect(skillOf(1)).toBeLessThan(0.3);
    expect(skillOf(200)).toBeLessThanOrEqual(1);
    const hits = (skill: number) => {
      const { heard } = play(31, skill, 5);
      return of(heard, "hit").filter(({ by }) => by >= 0).length / of(heard, "shot").length;
    };
    expect(hits(0.95)).toBeGreaterThan(hits(0.05));
  });
});
