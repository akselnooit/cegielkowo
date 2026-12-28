import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HillLink, type HillListener } from "@/components/malinka/hill-link";
import { randomLook } from "@/lib/avatar";
import { createBrains } from "@/lib/malinka-bots";
import { Match, tripleOf } from "@/lib/malinka-match";
import { FIRST_HILL_RECORD } from "@/lib/malinka-record";
import { FLAG, HANDS, type HillMessage, type HillPerson, type Own, type Pose } from "@/lib/malinka-words";

/** Stands in for the line of the browser. */
class FakeSource {
  static all: FakeSource[] = [];
  readyState = 1;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly path: string) {
    FakeSource.all.push(this);
  }
  close() {
    this.readyState = 2;
  }
}
const sent: { steps: unknown[]; acts: unknown[]; epoch: number }[] = [];
let answer = 200;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "Date"] });
  FakeSource.all = [];
  sent.length = 0;
  answer = 200;
  vi.stubGlobal("EventSource", FakeSource);
  vi.stubGlobal("fetch", async (_: string, { body }: { body: string }) => {
    sent.push(JSON.parse(body));
    return { status: answer };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const ala: HillPerson = { village: 1, name: "Wioska", look: randomLook(1), launcher: "launcher-classic", rank: 1 };
const pose = (who: number, x: number, z: number, more: { turn?: number; flags?: number } = {}): Pose => [who, x * 100, 0, z * 100, (more.turn ?? 0) * 1000, 0, 0, more.flags ?? FLAG.stands, HANDS.indexOf("flake")];
const own = (more: Partial<Own> = {}): Own => ({ drives: 3, warmth: 100, jacket: 0, helmet: false, wrench: false, money: 800, long: null, short: { id: "flake", loaded: 14, spare: 56 }, throws: [], held: "short", hasCannon: false, chance: null, canShop: true, shot: 0, epoch: 1, purse: [], ...more });

function open() {
  const link = new HillLink();
  const heard: string[] = [];
  const listener: HillListener = {
    hello: () => heard.push("hello"),
    happening: ({ type }) => heard.push(type),
    own: () => heard.push("own"),
    people: () => heard.push("people"),
    scores: () => heard.push("scores"),
    paid: () => heard.push("paid"),
    record: () => heard.push("record"),
    asleep: () => heard.push("asleep"),
    broke: (isOver) => heard.push(isOver ? "over" : "broke"),
  };
  link.listen(listener);
  link.open();
  const hear = (message: HillMessage) => FakeSource.all.at(-1)!.onmessage!({ data: JSON.stringify(message) });
  const match = new Match(5, 0.3, createBrains());
  const hello = (time = 10) =>
    hear({
      type: "hello",
      seat: "key",
      you: 3,
      record: FIRST_HILL_RECORD,
      best: null,
      picture: { seed: 5, level: 1, time, phase: "ride", until: 24, round: 0, game: 1, wins: [0, 0], attackers: 0, people: match.fighters.map(({ who }) => (who === 3 ? ala : null)), drivers: match.fighters.map(({ who }) => (who === 3 ? 3 : null)), scores: match.fighters.map(({ score }) => score), snowmen: [], cannon: { state: "carried", by: 1 }, drops: [], clouds: [] },
    });
  const tick = (time: number, poses: Pose[], happenings: Extract<HillMessage, { type: "tick" }>["happenings"] = [], news?: Own) => hear({ type: "tick", time, poses, happenings, ...(news ? { own: news } : {}) });
  return { link, heard, hear, hello, tick };
}

describe("the line to a match", () => {
  it("shows the others a moment late, on the way between two pictures", () => {
    const { link, hello, tick } = open();
    hello(10);
    tick(10, [pose(1, 0, 0)]);
    vi.advanceTimersByTime(200);
    tick(10.2, [pose(1, 1, 0, { turn: 1 })]);
    expect(link.now).toBeCloseTo(10.2, 3);
    const seen = link.figure(1)!;
    // An eighth of a second ago it was on its way.
    expect(seen.x).toBeCloseTo(((link.seenAt - 10) / 0.2) * 1, 2);
    expect(seen.x).toBeGreaterThan(0.2);
    expect(seen.speedX).toBeCloseTo(5, 1);
    expect(seen).toMatchObject({ who: 1, team: 0, hands: "flake" });
    // Without news it goes on for a moment and then stops.
    vi.advanceTimersByTime(900);
    expect(link.figure(1)!.x).toBeLessThan(2);
    expect(link.figure(1)!.speedX).toBe(0);
  });

  it("does not let anybody glide who was put somewhere else", () => {
    const { link, hello, tick } = open();
    hello(10);
    tick(10, [pose(1, 0, 0)]);
    vi.advanceTimersByTime(100);
    tick(10.1, [pose(1, 20, 30)]);
    expect(link.figure(1)).toMatchObject({ x: 0, z: 0 });
    vi.advanceTimersByTime(60);
    expect(link.figure(1)).toMatchObject({ x: 20, z: 30, speedX: 0 });
  });

  it("knows at once where the own figure stands when a round begins, and which steps count from now on", () => {
    const { link, hello, tick } = open();
    hello(24);
    tick(24, [pose(3, -14, -55, { turn: 0.5 })], [], own());
    vi.advanceTimersByTime(66);
    // The match has put everybody on their places; what it knows about the hands comes after that in the same word.
    tick(24.066, [pose(3, -7, -56, { turn: 0 })], [
      { type: "placed", who: 3, at: tripleOf({ x: -7, y: 0, z: -56 }), turn: 0, epoch: 2 },
      { type: "phase", phase: "buying", until: 36, round: 1, game: 1, wins: [0, 0], attackers: 0 },
    ]);
    expect(link.placeOf(3)).toEqual({ x: -7, y: 0, z: -56, turn: 0, epoch: 2 });
    expect(link.phase).toBe("buying");
    expect(link.placeOf(8)).toBeNull();
  });

  it("remembers what has happened: snowmen, the cannon, what lies around and who steers whom", () => {
    const { link, hello, tick, heard } = open();
    hello(40);
    tick(40, [pose(1, 4, 5), pose(3, 0, 0)]);
    tick(40.07, [pose(3, 0, 0)], [
      { type: "out", who: 1, by: 6, with: "flake", head: true, helper: null },
      { type: "dropped", id: 7, arm: "gale", at: [4, 0, 5] },
      { type: "cannon", by: null, at: [4, 0, 5] },
      { type: "driver", who: 2, driver: 3 },
    ]);
    expect(link.snowmen.get(1)).toMatchObject({ x: 4, z: 5 });
    expect(link.figure(1)).toBeNull();
    expect(link.cannon).toEqual({ state: "lying", at: { x: 4, y: 0, z: 5 } });
    expect(link.drops).toHaveLength(1);
    expect(link.driverOf(2)).toEqual(ala);
    expect(link.driverOf(4)).toBeNull();
    tick(40.14, [pose(3, 0, 0)], [{ type: "taken", id: 7, who: 3 }, { type: "phase", phase: "buying", until: 60, round: 2, game: 1, wins: [0, 1], attackers: 0 }]);
    expect(link.drops).toEqual([]);
    expect(link.snowmen.size).toBe(0);
    expect(heard).toEqual(["hello", "out", "dropped", "cannon", "driver", "taken", "phase"]);
  });

  it("knows which figure the player steers, wherever in the team the robot stands that they go on with", () => {
    for (const robot of [1, 4]) {
      const { link, hello, tick } = open();
      hello(40);
      const all = [pose(1, 4, 5), pose(3, 0, 0), pose(4, 8, 5)];
      tick(40, all);
      expect(link.mine).toBe(3);
      const others = all.filter(([who]) => who !== 3);
      tick(40.07, others, [{ type: "out", who: 3, by: 6, with: "flake", head: true, helper: null }]);
      expect(link.mine).toBeNull();
      // The own place still belongs to the player while they steer somebody else.
      tick(40.14, others, [{ type: "driver", who: robot, driver: 3 }]);
      expect(link.mine).toBe(robot);
      tick(40.21, others.filter(([who]) => who !== robot), [
        { type: "out", who: robot, by: 6, with: "flake", head: false, helper: null },
        { type: "driver", who: robot, driver: null },
      ]);
      expect(link.mine).toBeNull();
    }
  });

  it("follows the clock of the match, however long some words are on their way", () => {
    const { link, hello, tick } = open();
    hello(100);
    let time = 100;
    for (let i = 0; i < 200; i++) {
      vi.advanceTimersByTime(66);
      time += 0.066;
      // Every word takes 20 to 80 milliseconds.
      tick(time - 0.02 - ((i * 13) % 7) * 0.01, [pose(1, 0, 0)]);
      const late = time - link.now;
      if (i > 60) {
        expect(late).toBeGreaterThan(-0.001);
        expect(late).toBeLessThan(0.06);
      }
    }
  });

  it("sends a few words a second, a shot at once, and never two words at the same time", async () => {
    const { link, hello } = open();
    hello(10);
    const step = [10, 0, 0, 0, 0, 0, 0, 0] as const;
    for (let frame = 0; frame < 60; frame++) {
      vi.advanceTimersByTime(1000 / 60);
      if (frame % 4 === 0) link.step([...step]);
      link.flush();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(sent.length).toBeGreaterThan(11);
    expect(sent.length).toBeLessThan(18);
    sent.length = 0;
    link.act({ do: "reload" });
    link.flush(true);
    link.act({ do: "use" });
    link.flush(true);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    link.flush(true);
    expect(sent).toHaveLength(2);
    expect(sent[1].acts).toEqual([{ do: "use" }]);
  });

  it("forgets steps from before the figure was put somewhere else", () => {
    const { link, hello } = open();
    hello(10);
    link.step([10, 0, 0, 0, 0, 0, 0, 0]);
    link.restart(4);
    link.step([10.1, 1, 0, 0, 0, 0, 0, 0]);
    link.flush(true);
    expect(sent).toMatchObject([{ epoch: 4, steps: [[10.1, 1, 0, 0, 0, 0, 0, 0]] }]);
  });

  it("tells whether the browser tries again by itself, and comes back to a new place when the old one is gone", async () => {
    const { link, hello, heard } = open();
    hello(10);
    FakeSource.all[0].readyState = 0;
    FakeSource.all[0].onerror!();
    expect(link.isThere).toBe(false);
    hello(12);
    expect(link.isThere).toBe(true);
    answer = 410;
    link.act({ do: "use" });
    link.flush(true);
    await vi.advanceTimersByTimeAsync(1);
    // Nobody knows the old key any more.
    expect(FakeSource.all).toHaveLength(2);
    FakeSource.all[1].readyState = 2;
    FakeSource.all[1].onerror!();
    expect(heard).toEqual(["hello", "broke", "hello", "over"]);
  });

  it("closes itself when the place was given to a robot", () => {
    const { link, hello, hear, heard } = open();
    hello(10);
    hear({ type: "asleep" });
    expect(heard).toEqual(["hello", "asleep"]);
    expect(link.isThere).toBe(false);
    expect(FakeSource.all[0].readyState).toBe(2);
  });
});
