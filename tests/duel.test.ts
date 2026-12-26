import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import {
  ATTACKS,
  ATTACK_IDS,
  FULL_LIFE,
  GHOST_TIME,
  HEALTHY,
  POINTS,
  barracksFor,
  harmOf,
  isBehind,
  lifeNow,
  reached,
  type AttackId,
} from "@/lib/duel";
import { parseWord, type LiveMessage, type Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { HIGHEST_FLOOR } from "@/lib/village";
import { LiveWorld } from "@/server/live";

const at = (x: number, z = 0, heading = 0): Step => ({ x, z, heading, speed: 0 });
const someone = (x: number, z = 0) => ({ step: at(x, z) });

describe("the rules of a fight", () => {
  it("have one attack for every step of the barracks, each stronger than the one before", () => {
    expect(ATTACK_IDS.map(barracksFor)).toEqual([1, 2, 3, 4, 5]);
    expect(ATTACK_IDS).toHaveLength(HIGHEST_FLOOR);
    const harms = ATTACK_IDS.map((attack) => ATTACKS[attack].harm);
    expect([...harms].sort((a, b) => a - b)).toEqual(harms);
    // Nobody is beaten at once, not even by the best attack from behind.
    for (const attack of ATTACK_IDS) expect(harmOf(attack, at(0, -1), at(0, 0, 0)), attack).toBeLessThan(FULL_LIFE / 1.9);
  });

  it("reach the closest one, or everybody around", () => {
    const [near, nearer, far] = [someone(2), someone(-1), someone(30)];
    expect(reached("sword", at(0), [near, nearer, far])).toEqual([nearer]);
    expect(reached("spin", at(0), [near, nearer, far])).toEqual([nearer, near]);
    expect(reached("bolt", at(0), [someone(8), far])).toHaveLength(1);
    expect(reached("sword", at(0), [far])).toEqual([]);
  });

  it("hurt more from behind", () => {
    // Heading 0 looks along +z.
    expect(isBehind(at(0, -1), at(0, 0, 0))).toBe(true);
    expect(isBehind(at(0, 1), at(0, 0, 0))).toBe(false);
    expect(isBehind(at(1, 0), at(0, 0, 0))).toBe(false);
    expect(isBehind(at(0, 1), at(0, 0, Math.PI))).toBe(true);
    expect(harmOf("sword", at(0, -1), at(0, 0, 0))).toBeGreaterThan(harmOf("sword", at(0, 1), at(0, 0, 0)));
  });

  it("give life back little by little, and all of it to a ghost", () => {
    expect(lifeNow(HEALTHY)).toBe(FULL_LIFE);
    expect(lifeNow({ life: 40, since: 0 })).toBe(40);
    expect(lifeNow({ life: 40, since: 3_000 })).toBe(40);
    const later = [5, 8, 12, 40].map((seconds) => lifeNow({ life: 40, since: seconds * 1000 }));
    expect([...later].sort((a, b) => a - b)).toEqual(later);
    expect(later[0]).toBeGreaterThan(40);
    expect(later[3]).toBe(FULL_LIFE);
    expect(lifeNow({ life: 0, since: GHOST_TIME - 1 })).toBe(0);
    expect(lifeNow({ life: 0, since: GHOST_TIME })).toBe(FULL_LIFE);
  });
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A world with a list of the points that were written down. */
function world() {
  const points: [number, number][] = [];
  const live = new LiveWorld(Date.now, () => [], (playerId, amount) => points.push([playerId, amount]));
  const come = (playerId: number, realm: RealmId, step: Step, barracks = 1) => {
    const heard: LiveMessage[] = [];
    const all: LiveMessage[] = [];
    const visitor = { village: playerId, name: `Wioska ${playerId}`, look: randomLook(playerId), slot: 0, realm, barracks };
    const { key } = live.join(playerId, visitor, (message) => {
      all.push(message);
      if (message.type !== "here") heard.push(message);
    })!;
    live.hear(key, { step });
    const { you } = heard[0] as Extract<LiveMessage, { type: "hello" }>;
    return {
      who: you,
      hello: heard[0] as Extract<LiveMessage, { type: "hello" }>,
      all,
      take: () => heard.splice(0),
      say: (word: unknown) => live.hear(key, parseWord(word)!),
    };
  };
  return { live, points, come };
}

describe("fighting in the world", () => {
  it("looks like a greeting to everybody who is not a hero, also to the one who is hit", () => {
    const { come, points } = world();
    const child = come(1, "home", at(1));
    const princess = come(2, "palace", at(20));
    const hero = come(3, "arena", at(0), HIGHEST_FLOOR);
    for (const one of [child, princess, hero]) one.take();
    for (const attack of ATTACK_IDS) hero.say({ attack });
    const greetings = child.take();
    expect(greetings).toHaveLength(ATTACK_IDS.length);
    expect(greetings.every(({ type }) => type === "act" || type === "emote")).toBe(true);
    expect(princess.take()).toEqual(greetings);
    for (let i = 0; i < 40 && points.length === 0; i++) {
      vi.advanceTimersByTime(1_000);
      hero.say({ attack: "sword" });
    }
    expect(points).toEqual([[3, POINTS.other]]);
    vi.advanceTimersByTime(1_000);
    const late = come(4, "home", at(5));
    const told = JSON.stringify([child.all, princess.all, late.all]);
    expect(told).toContain('"here"');
    for (const secret of ["life", "harm", "health", "attack", "attacks", "won", "arena", "realm", "barracks", "slot"]) {
      expect(told, secret).not.toContain(`"${secret}"`);
    }
    expect(JSON.stringify([child.all, late.all])).not.toContain('"kin"');
    // A princess finds only herself among the princesses.
    const listed = princess.all.flatMap((message) => (message.type === "here" ? message.here : []));
    expect(new Set(listed.filter(({ kin }) => kin).map(({ village }) => village))).toEqual(new Set([2]));
  });

  it("pays more for another hero, takes points from nobody and lets the beaten one walk on as a ghost", () => {
    const { come, points } = world();
    const ala = come(1, "arena", at(0));
    const ola = come(2, "arena", at(1.5));
    expect(ola.hello.people).toMatchObject([{ kin: true, health: { life: FULL_LIFE } }]);
    ola.take();
    let strikes = 0;
    while (points.length === 0 && strikes < 50) {
      vi.advanceTimersByTime(ATTACKS.sword.pause);
      ala.say({ attack: "sword" });
      strikes++;
    }
    expect(strikes).toBeGreaterThan(5);
    expect(points).toEqual([[1, POINTS.hero]]);
    expect(POINTS.hero).toBeGreaterThan(POINTS.other);
    const lives = ola.take().flatMap((message) => (message.type === "attack" ? message.hits.map(({ life }) => life) : []));
    expect(lives.at(-1)).toBe(0);
    expect([...lives].sort((a, b) => b - a)).toEqual(lives);

    // A ghost walks, but it does not hit and is not hit.
    ola.say({ step: at(1) });
    ola.say({ attack: "sword" });
    vi.advanceTimersByTime(1_000);
    ala.take();
    ala.say({ attack: "sword" });
    expect(ala.take()).toMatchObject([{ type: "attack", who: ala.who, hits: [] }]);
    vi.advanceTimersByTime(GHOST_TIME);
    ola.say({ attack: "sword" });
    expect(ala.take()).toMatchObject([{ type: "steps" }, { type: "attack", who: ola.who, hits: [{ who: ala.who }] }].slice(-1));
  });

  it("needs better barracks for better attacks, a pause between two, and a hero", () => {
    const { come } = world();
    const hero = come(1, "arena", at(0), 2);
    const child = come(2, "home", at(1));
    const strikes = (attack: AttackId, times = 1) => {
      hero.take();
      for (let i = 0; i < times; i++) hero.say({ attack });
      return hero.take().filter(({ type }) => type === "attack").length;
    };
    expect(ATTACK_IDS.map((attack) => strikes(attack))).toEqual([1, 1, 0, 0, 0]);
    vi.advanceTimersByTime(5_000);
    expect(strikes("sword", 5)).toBe(1);
    hero.take();
    child.say({ attack: "sword" });
    expect(hero.take()).toEqual([]);
  });

  it("is no way to get rich in an hour with somebody who just stands there", () => {
    const { come, points } = world();
    const hero = come(1, "arena", at(0), HIGHEST_FLOOR);
    const child = come(2, "home", at(1));
    for (let second = 0; second < 3_600; second++) {
      vi.advanceTimersByTime(1_000);
      if (second % 5 === 0) child.say({ step: at(1) });
      if (second % 5 === 0) hero.say({ step: at(0) });
      for (const attack of ATTACK_IDS) hero.say({ attack });
    }
    const sum = points.reduce((all, [, amount]) => all + amount, 0);
    expect(sum).toBeGreaterThan(60);
    expect(sum).toBeLessThanOrEqual(3_600_000 / GHOST_TIME);
  });
});
