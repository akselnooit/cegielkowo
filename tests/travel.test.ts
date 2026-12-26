import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import type { Step } from "@/lib/live";
import { JUMP_PAUSE, arrivalAt, followed, freshTrail, isInVillage, type Trail } from "@/lib/travel";
import { plotAt } from "@/lib/village";
import { WALK_SPEED } from "@/lib/walking";
import { WORLD_GAP, middleOf } from "@/lib/world";
import { LiveWorld } from "@/server/live";

describe("getting from one village to another", () => {
  it("arrives on a path and inside of the village", () => {
    for (const slot of [0, 1, 7]) {
      for (const luck of [0, 0.3, 0.7, 1]) {
        const place = arrivalAt(middleOf(slot), luck);
        expect(isInVillage(place, slot)).toBe(true);
        expect(isInVillage(place, slot + 1)).toBe(false);
        expect(plotAt(place.x - middleOf(slot).x, place.z - middleOf(slot).z)).toBeNull();
      }
    }
  });

  it("follows somebody who walks, also when the line is slow or was gone for a while", () => {
    let trail: Trail | null = freshTrail({ x: 0, z: 0 }, 0);
    for (let i = 1; i <= 300; i++) trail = trail && followed(trail, { x: i * WALK_SPEED * 0.13, z: 0 }, i * 130);
    expect(trail?.x).toBeCloseTo(300 * WALK_SPEED * 0.13);
    expect(followed(trail!, { x: trail!.x + 20, z: 0 }, trail!.at + 100)).not.toBeNull();
    expect(followed(trail!, { x: trail!.x + 60 * WALK_SPEED, z: 0 }, trail!.at + 60_000)).not.toBeNull();
  });

  it("lets nobody jump more often than every thirty seconds, or into the forest", () => {
    const start = freshTrail(arrivalAt(middleOf(0)), 0);
    const jumped = followed(start, arrivalAt(middleOf(3)), 100)!;
    expect(jumped.jumpedAt).toBe(100);
    expect(followed(jumped, arrivalAt(middleOf(0)), 10_000)).toBeNull();
    expect(followed(jumped, arrivalAt(middleOf(0)), 100 + JUMP_PAUSE)).not.toBeNull();
    expect(followed(start, { x: WORLD_GAP * 2.5, z: 0 }, 100)).toBeNull();
    // Many small jumps in a row are no way around it.
    let trail = jumped;
    for (let i = 0; i < 100; i++) trail = followed(trail, { x: trail.x + 6, z: trail.z }, trail.at + 10) ?? trail;
    expect(trail.x - jumped.x).toBeLessThan(40);
  });
});

describe("the server", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("believes nobody who is suddenly somewhere else", () => {
    const world = new LiveWorld();
    const visitor = { village: 1, name: "Wioska 1", look: randomLook(1), slot: 0, realm: "home" as const, barracks: 0 };
    const enter = () => world.join(1, visitor, () => {})!;
    let { key, leave } = enter();
    const go = (place: Pick<Step, "x" | "z">) => {
      world.hear(key, { step: { heading: 0, speed: 0, ...place } });
      return world.people()[0]?.step;
    };
    const [home, near, far] = [0, 1, 5].map((slot) => arrivalAt(middleOf(slot)));
    expect(go(home)).toMatchObject({ x: home.x, z: home.z });
    expect(go(near)).toMatchObject({ x: near.x });
    expect(go(far)).toMatchObject({ x: near.x });
    // A broken line changes nothing: one comes back where one was, or at home.
    leave();
    expect(world.people()).toEqual([]);
    ({ key, leave } = enter());
    expect(go(far)).toBeUndefined();
    expect(go(near)).toMatchObject({ x: near.x });
    world.hear(key, { leave: true });
    expect(go(home)).toMatchObject({ x: home.x });
    vi.advanceTimersByTime(JUMP_PAUSE);
    expect(go(far)).toMatchObject({ x: far.x });
  });
});
