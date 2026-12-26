import { describe, expect, it } from "vitest";
import { drawnBeside } from "@/lib/car-company";
import { CAR_HALF, ROAD_HALF } from "@/lib/car-game";

const SIDES = [-1, 1] as const;

describe("cars of friends on the same road", () => {
  it("wait on both sides of the slingshot, inside of the road", () => {
    const [left, right] = SIDES.map((side) => drawnBeside({ at: 0, x: 0 }, { at: 0, x: 0 }, side));
    expect(left.x).toBeLessThan(-2 * CAR_HALF);
    expect(right.x).toBe(-left.x);
    expect(right.x + CAR_HALF).toBeLessThan(ROAD_HALF);
    expect(left.at).toBeGreaterThan(0);
  });

  it("are where they really are as soon as they are on their way and nobody is beside them", () => {
    for (const side of SIDES) expect(drawnBeside({ at: 10, x: 0 }, { at: 90, x: 2.2 }, side)).toEqual({ at: 90, x: 2.2 });
  });

  it("never stand inside of the own car, wherever both drive", () => {
    for (const side of SIDES) {
      for (let own = -4; own <= 4; own += 0.5) {
        for (let x = -4; x <= 4; x += 0.25) {
          const place = drawnBeside({ at: 200, x: own }, { at: 200, x }, side);
          expect(Math.abs(place.x - own)).toBeGreaterThanOrEqual(2 * CAR_HALF);
          expect(Math.abs(place.x)).toBeLessThan(ROAD_HALF + 1.7);
        }
      }
    }
  });

  it("overtake without jumping", () => {
    let before = drawnBeside({ at: 200, x: 0.3 }, { at: 180, x: 0.5 }, 1);
    for (let at = 180; at < 220; at += 0.25) {
      const now = drawnBeside({ at: 200, x: 0.3 }, { at, x: 0.5 }, 1);
      expect(Math.abs(now.x - before.x)).toBeLessThan(0.25);
      before = now;
    }
  });
});
