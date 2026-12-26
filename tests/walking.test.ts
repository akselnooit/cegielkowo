import { describe, expect, it } from "vitest";
import { createRandom } from "@/lib/random";
import { BODY, clearSight, turnBetween, walked, type Obstacle } from "@/lib/walking";

const house: Obstacle = { left: -1, right: 1, back: -1, front: 1, top: 2 };
/** How far somebody is from a building; 0 inside. */
const gapTo = ({ x, z }: { x: number; z: number }, { left, right, back, front }: Obstacle) =>
  Math.hypot(x - Math.min(right, Math.max(left, x)), z - Math.min(front, Math.max(back, z)));

describe("walking", () => {
  it("goes straight where nothing is in the way", () => {
    expect(walked({ x: 5, z: 5 }, 0.3, -0.2, [house])).toEqual({ x: 5.3, z: 4.8 });
  });

  it("stops at a wall and slides along it", () => {
    let at = { x: -0.5, z: 3 };
    for (let i = 0; i < 200; i++) at = walked(at, 0, -0.07, [house]);
    expect(at.z).toBeCloseTo(1 + BODY);
    for (let i = 0; i < 200; i++) at = walked(at, 0.05, -0.05, [house]);
    expect(at.x).toBeGreaterThan(1);
    expect(at.z).toBeLessThan(-1);
  });

  it("never ends inside a building, wherever one comes from", () => {
    const random = createRandom(5);
    const village = [house, { left: 1.4, right: 3, back: -2, front: 0.5, top: 3 }, { left: -3, right: 3, back: 2.2, front: 2.3, top: 0.5 }];
    let at = { x: -4, z: -4 };
    let direction = 0;
    for (let i = 0; i < 20_000; i++) {
      direction += (random() - 0.5) * 0.6;
      at = walked(at, Math.sin(direction) * 0.075, Math.cos(direction) * 0.075, village);
      if (Math.hypot(at.x, at.z) > 6) direction = Math.atan2(-at.x, -at.z);
      for (const building of village) expect(gapTo(at, building)).toBeGreaterThan(BODY - 0.02);
    }
  });

  it("leads out when something was built on top of somebody", () => {
    const at = walked({ x: 0.7, z: 0.1 }, 0, 0, [house]);
    expect(at).toEqual({ x: 1 + BODY, z: 0.1 });
  });

  it("turns on the shorter side", () => {
    expect(turnBetween(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-0.2);
    expect(turnBetween(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
    expect(turnBetween(1, 1 + 6 * Math.PI)).toBeCloseTo(0);
  });
});

describe("the sight of the camera", () => {
  it("ends at a wall, but goes over a low one and past the side", () => {
    const from = { x: 0, z: 4 };
    const back = Math.PI;
    expect(clearSight(from, back, 1, 0.2, 8, [house])).toBeCloseTo(3);
    expect(clearSight(from, back, 1, 0.2, 8, [{ ...house, top: 1.2 }])).toBe(8);
    expect(clearSight(from, 0, 1, 0.2, 8, [house])).toBe(8);
    expect(clearSight({ x: 1.5, z: 4 }, back, 1, 0.2, 8, [house])).toBe(8);
    expect(clearSight(from, back, 1, 0.2, 2, [house])).toBe(2);
  });
});
