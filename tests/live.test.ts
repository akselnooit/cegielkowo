import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { parseWord, type LiveMessage, type Step } from "@/lib/live";
import { LiveWorld } from "@/server/live";

const shown = (village: number) => ({ village, name: `Wioska ${village}`, look: randomLook(village) });
const visitor = (village: number) => ({ ...shown(village), slot: 0, realm: "home" as const, barracks: 0 });
const at = (x: number, z = 0): Step => ({ x, z, heading: 0, speed: 1 });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A device in the world, with everything it has heard. */
function device(world: LiveWorld, playerId: number) {
  const heard: LiveMessage[] = [];
  const seat = world.join(playerId, visitor(playerId), (message) => {
    // The list of those who play comes on its own time and has its own tests.
    if (message.type !== "here") heard.push(message);
  })!;
  const hello = heard[0] as Extract<LiveMessage, { type: "hello" }>;
  return {
    ...seat,
    who: hello.you,
    hello,
    heard,
    take: () => heard.splice(0),
    say: (word: unknown) => world.hear(seat.key, parseWord(word)!),
  };
}

describe("meeting in the world", () => {
  it("shows people only while they are on foot", () => {
    const world = new LiveWorld();
    const ala = device(world, 1);
    const ola = device(world, 2);
    expect(ola.hello.people).toEqual([]);
    ala.take();
    ola.take();

    ala.say({ step: at(3) });
    expect(ola.take()).toEqual([{ type: "joined", person: { who: ala.who, ...shown(1), step: at(3) } }]);
    expect(ala.take()).toEqual([]);
    expect(device(world, 3).hello.people.map(({ who }) => who)).toEqual([ala.who]);

    ala.say({ leave: true });
    expect(ola.take()).toEqual([{ type: "left", who: ala.who }]);
    expect(world.people()).toEqual([]);
  });

  it("sends many steps together, to everybody else", () => {
    const world = new LiveWorld();
    const [ala, ola, ula] = [1, 2, 3].map((id) => device(world, id));
    ala.say({ step: at(0) });
    ola.say({ step: at(9) });
    for (const one of [ala, ola, ula]) one.take();
    for (let i = 1; i <= 5; i++) ala.say({ step: at(i) });
    ola.say({ step: at(10) });
    expect(ula.heard).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(ula.take()).toEqual([{ type: "steps", steps: [[ala.who, at(5)], [ola.who, at(10)]] }]);
    expect(ola.take()).toEqual([{ type: "steps", steps: [[ala.who, at(5)]] }]);
    vi.advanceTimersByTime(5_000);
    expect(ula.take()).toEqual([]);
  });

  it("passes on moves and pictures, but only of somebody who is there", () => {
    const world = new LiveWorld();
    const [ala, ola] = [1, 2].map((id) => device(world, id));
    ala.say({ act: "flip" });
    ola.take();
    ala.say({ step: at(1) });
    ala.say({ act: "flip" });
    ala.say({ emote: 1 });
    expect(ola.take().slice(1)).toEqual([
      { type: "act", who: ala.who, act: "flip" },
      { type: "emote", who: ala.who, emote: 1 },
    ]);
  });

  it("says goodbye for a device that is closed or has gone silent", () => {
    const world = new LiveWorld();
    const [ala, ola, ula] = [1, 2, 3].map((id) => device(world, id));
    ala.say({ step: at(1) });
    ola.say({ step: at(2) });
    ula.take();
    ala.leave();
    expect(ula.take()).toEqual([{ type: "left", who: ala.who }]);
    expect(ala.say({ step: at(1) })).toBe(false);

    vi.advanceTimersByTime(40_000);
    ula.say({ step: at(5) });
    ula.say({ step: at(6) });
    vi.advanceTimersByTime(200);
    expect(ula.take()).toEqual([{ type: "left", who: ola.who }]);
    // Whoever speaks again is back.
    ola.say({ step: at(2) });
    expect(ula.take()).toMatchObject([{ type: "joined", person: { who: ola.who } }]);
  });

  it("does not let one device drown out all others", () => {
    const world = new LiveWorld();
    const [ala, ola] = [1, 2].map((id) => device(world, id));
    ala.say({ step: at(1) });
    ola.take();
    for (let i = 0; i < 200; i++) ala.say({ emote: 0 });
    expect(ola.take().length).toBeLessThanOrEqual(15);
    vi.advanceTimersByTime(1_000);
    ala.say({ emote: 0 });
    expect(ola.take()).toHaveLength(1);
  });

  it("gives a player a few seats at the most, and the newest pages keep theirs", () => {
    const world = new LiveWorld();
    const pages = Array.from({ length: 6 }, () => device(world, 1));
    expect(pages.map((page) => page.say({ step: at(0) }))).toEqual([false, false, true, true, true, true]);
  });

  it("tells nothing about a person but the village", () => {
    const world = new LiveWorld();
    const ala = device(world, 77);
    ala.say({ step: at(1) });
    const text = JSON.stringify(device(world, 2).hello.people);
    expect(Object.keys(world.people()[0]).sort()).toEqual(["look", "name", "step", "village", "who"]);
    expect(text).not.toContain(ala.key);
  });
});

describe("words from a device", () => {
  it("are cut down to what is needed", () => {
    expect(parseWord({ step: { x: 1.23456, z: -7.001, heading: 1, speed: 99, note: "hi" }, extra: 1 })).toEqual({
      step: { x: 1.23, z: -7, heading: 1, speed: 10 },
    });
    expect(parseWord({ act: "wave" })).toEqual({ act: "wave" });
    expect(parseWord({ emote: 0 })).toEqual({ emote: 0 });
  });

  it("are refused when they make no sense", () => {
    for (const word of [
      null,
      {},
      { act: "bite" },
      { emote: 99 },
      { emote: "👋" },
      { step: { x: "1", z: 0, heading: 0, speed: 0 } },
      { step: { x: NaN, z: 0, heading: 0, speed: 0 } },
      { step: { x: 1e9, z: 0, heading: 0, speed: 0 } },
      { leave: "yes" },
      { text: "hello" },
    ]) {
      expect(parseWord(word), JSON.stringify(word)).toBeNull();
    }
  });
});
