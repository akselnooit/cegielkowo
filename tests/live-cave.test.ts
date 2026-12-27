import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { CAVE_JUMP_PAUSE, LIFT } from "@/lib/cave-travel";
import { placeAt } from "@/lib/cave-grid";
import { HEALTHY } from "@/lib/duel";
import { parseCaveWord, type LiveMessage, type Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { Arena } from "@/server/arena";
import { LiveWorld } from "@/server/live";
import { LiveCave } from "@/server/live-cave";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A place some blocks away from the lift. */
const at = (x: number, z = 0, y = LIFT.y): Step => ({ x: LIFT.x + x, y, z: LIFT.z + z, heading: 0, speed: 1 });

function below() {
  const points: [number, number][] = [];
  const arena = new Arena(Date.now);
  const cave: LiveCave = new LiveCave(Date.now, () => world.announceList(), (id, amount) => points.push([id, amount]), arena);
  const world: LiveWorld = new LiveWorld(Date.now, () => cave.players(), () => {}, arena);
  const come = (playerId: number, realm: RealmId = "home", step: Step | null = at(0), barracks = 1) => {
    const heard: LiveMessage[] = [];
    const visitor = { village: playerId, name: `Wioska ${playerId}`, look: randomLook(playerId), slot: 3, realm, barracks };
    const seat = cave.join(playerId, visitor, (message) => heard.push(message))!;
    const hello = heard[0] as Extract<LiveMessage, { type: "hello" }>;
    if (step) cave.hear(seat.key, { step });
    return { ...seat, visitor, hello, who: hello.you, take: () => heard.splice(0), say: (word: unknown) => cave.hear(seat.key, parseCaveWord(word)!) };
  };
  return { cave, world, points, arena, come };
}

describe("meeting in the cave", () => {
  it("shows the others with the height they are at", () => {
    const { come } = below();
    const ala = come(1);
    const ola = come(2);
    expect(ola.hello.people).toMatchObject([{ who: ala.who, step: at(0) }]);
    ola.take();
    ala.say({ step: at(2, 0, 19.5) });
    vi.advanceTimersByTime(200);
    expect(ola.take()).toEqual([{ type: "steps", steps: [[ala.who, at(2, 0, 19.5)]] }]);
    ala.leave();
    expect(ola.take()).toEqual([{ type: "left", who: ala.who }]);
  });

  it("is on the list of those who play above, and nobody up there meets those below", () => {
    const { world, come } = below();
    const ala = come(1);
    expect(world.everybody()).toMatchObject([{ village: 1, doing: "cave", who: null }]);
    expect(world.people()).toEqual([]);
    ala.leave();
    expect(world.everybody()).toEqual([]);
  });

  it("begins at the lift, and from there one walks or jumps now and then", () => {
    const { cave, come } = below();
    const ala = come(1);
    const where = () => cave.people()[0].step.x - LIFT.x;
    ala.say({ step: at(20) });
    expect(where()).toBe(20);
    // Nobody walks that far in a moment, but the first jump is free.
    ala.say({ step: at(300) });
    expect(where()).toBe(300);
    ala.say({ step: at(-300) });
    expect(where()).toBe(300);
    vi.advanceTimersByTime(CAVE_JUMP_PAUSE);
    ala.say({ step: at(-300) });
    expect(where()).toBe(-300);
    // Up and down again is always possible: that is what the lift is for.
    ala.say({ leave: true });
    ala.say({ step: at(0) });
    expect(where()).toBe(0);
  });

  it("falls as fast as it wants, because only the way over the ground counts", () => {
    const { cave, come } = below();
    const ala = come(1, "home", at(0, 0, 46));
    ala.say({ step: at(1, 0, 3) });
    expect(cave.people()[0].step.y).toBe(3);
  });

  it("understands only steps between the walls of the cave", () => {
    expect(parseCaveWord({ step: at(0) })).toEqual({ step: at(0) });
    expect(parseCaveWord({ act: "wave" })).toEqual({ act: "wave" });
    const { x, z, heading, speed } = at(0);
    for (const step of [{ x, z, heading, speed }, { ...at(0), y: -1 }, { ...at(0), y: 60 }, { ...at(0), x: -3 }, { ...at(0), z: 1200 }, { ...at(0), y: "1" }]) {
      expect(parseCaveWord({ step }), JSON.stringify(step)).toBeNull();
    }
  });
});

describe("digging where others are", () => {
  it("reaches only what is close, and only for somebody who is there", () => {
    const { cave, come } = below();
    const ala = come(1, "home", null);
    expect(cave.reachOf(ala.key, 1, 1)).toBe("gone");
    ala.say({ step: at(20) });
    const reach = cave.reachOf(ala.key, 1, 1) as (place: number) => boolean;
    const { x, y, z } = LIFT;
    expect(reach(placeAt(Math.floor(x) + 22, y, Math.floor(z)))).toBe(true);
    expect(reach(placeAt(Math.floor(x) + 60, y, Math.floor(z)))).toBe(false);
    // The key of somebody else is of no use.
    expect(cave.reachOf(ala.key, 2, 1)).toBe("gone");
    expect(cave.reachOf("nobody", 1, 1)).toBe("gone");
  });

  it("is not faster than fingers can be", () => {
    const { cave, come } = below();
    const ala = come(1);
    const dig = () => cave.reachOf(ala.key, 1, 10) !== "busy";
    expect(Array.from({ length: 8 }, dig).filter(Boolean)).toHaveLength(6);
    vi.advanceTimersByTime(1_000);
    expect(dig()).toBe(true);
    expect(dig()).toBe(false);
  });

  it("is seen by everybody else at once, and blocks that come back are told to their owner only", () => {
    const { cave, come } = below();
    const [ala, ola, ula] = [come(1), come(2), come(3)];
    for (const one of [ala, ola, ula]) one.take();
    cave.tellEdits(ala.key, 7, [[5, 0]]);
    cave.tellEdits(ala.key, 8, []);
    cave.tellKit(3, 7, { bag: { brick: 1 }, flag: null });
    expect(ala.take()).toEqual([]);
    expect(ola.take()).toEqual([{ type: "edits", who: ala.who, version: 7, edits: [[5, 0]] }]);
    expect(ula.take().map(({ type }) => type)).toEqual(["edits", "kit"]);
  });
});

describe("fighting in the cave", () => {
  it("works as above, and whoever just wants to build never notices", () => {
    const { come, points } = below();
    const child = come(1, "home", at(1));
    const hero = come(2, "arena", at(0), 5);
    const rival = come(3, "arena", at(1.5));
    for (const one of [child, hero, rival]) one.take();
    hero.say({ attack: "spin" });
    expect(child.take()).toEqual([{ type: "act", who: hero.who, act: "dance" }]);
    expect(rival.take()).toMatchObject([{ type: "attack", who: hero.who, attack: "spin", hits: [{}, {}] }]);
    for (let i = 0; i < 40 && points.length < 2; i++) {
      vi.advanceTimersByTime(1_700);
      hero.say({ attack: "spin" });
    }
    expect(points.map(([id]) => id)).toEqual([2, 2]);
    const told = JSON.stringify(child.take());
    for (const secret of ["life", "harm", "attack", "won"]) expect(told, secret).not.toContain(`"${secret}"`);
  });

  it("does not go through the floor", () => {
    const { come } = below();
    const hero = come(1, "arena", at(0));
    come(2, "home", at(0.5, 0, 5));
    hero.take();
    hero.say({ attack: "sword" });
    expect(hero.take()).toMatchObject([{ type: "attack", hits: [] }]);
  });

  it("goes on with the same life above and below", () => {
    const { world, arena, come } = below();
    const hero = come(1, "arena", at(0));
    const rival = come(2, "arena", at(1));
    hero.say({ attack: "sword" });
    expect(arena.healthOf(2).life).toBeLessThan(HEALTHY.life);
    rival.leave();
    const heard: LiveMessage[] = [];
    const seat = world.join(2, rival.visitor, () => {})!;
    world.hear(seat.key, { step: { x: 0, z: 0, heading: 0, speed: 0 } });
    world.join(1, hero.visitor, (message) => heard.push(message));
    const hello = heard[0] as Extract<LiveMessage, { type: "hello" }>;
    expect(hello.people[0].health!.life).toBeLessThan(HEALTHY.life);
  });
});
