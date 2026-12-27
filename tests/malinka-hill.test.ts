import { describe, expect, it } from "vitest";
import type { Spot } from "@/lib/cave-grid";
import { ARMS, FARTHEST } from "@/lib/malinka-arms";
import { FIELD, HILL_SIZE, K_POINT, ROAD, TABLE, TRACK, groundHeight, heightOn, isInStream, jumpLength, landingOf } from "@/lib/malinka-ground";
import { CHAIR_COUNT, CHAIR_GAP, LOOP, RIDE, TARGET_SPOTS, chairAt, rideAt } from "@/lib/malinka-lift";
import { findPath, lengthOf } from "@/lib/malinka-paths";
import { SITES, STARTS, isAtStart, middleOfSite, placeAt, siteAt, zoneAt } from "@/lib/malinka-places";
import { isClear } from "@/lib/malinka-sight";
import { SOLIDS } from "@/lib/malinka-solids";
import { CORNERS, PLANTS, POSTS, ROUTES } from "@/lib/malinka-tactics";
import { HALF, TALL, floorAt, hasRoom, run, runnerAt, type Runner, type Wish } from "@/lib/malinka-walking";

const wish = (more: Partial<Wish> = {}): Wish => ({ ahead: 1, right: 0, turn: 0, pace: 5.4, jumps: false, crouches: false, quiet: false, ...more });
const startOf = (side: "attack" | "defence", i = 0) => placeAt(...STARTS[side].places[i]);

/** Down the track from its top, until the judges have measured the jump. */
function jump(choose: (runner: Runner) => Partial<Wish>, dt = 1 / 60): { metres: number; seconds: number } {
  const runner = runnerAt(0, heightOn(TRACK, TRACK[0][0]), TRACK[0][0] - 1.5);
  for (let seconds = 0; seconds < 15; seconds += dt) {
    for (const moment of run(runner, wish(choose(runner)), dt)) if (moment.type === "landed" && moment.metres !== null) return { metres: moment.metres, seconds };
  }
  return { metres: 0, seconds: 15 };
}
/** Whoever jumps off exactly at the edge flies the farthest. */
const at = (z: number, more: Partial<Wish> = {}) => (runner: Runner) => ({ jumps: runner.stands && runner.z > z, ...more });

describe("a jump from the Malinka", () => {
  it("goes as far as on the real hill: K 120, HS 134, and the record of 144.5 metres can just be beaten", () => {
    expect([K_POINT, HILL_SIZE]).toEqual([120, 134]);
    const [falling, leaning, jumping] = [jump((r) => ({ ahead: r.z < -45 ? 1 : 0 })), jump(() => ({})), jump(at(-15))].map(({ metres }) => metres);
    const perfect = Math.max(...[-14.6, -14.5, -14.4, -14.3, -14.2, -14.1].map((z) => jump(at(z, { crouches: true })).metres));
    expect(falling).toBeGreaterThan(60);
    expect(leaning).toBeGreaterThan(falling + 10);
    expect(jumping).toBeGreaterThan(K_POINT);
    expect(jumping).toBeLessThan(HILL_SIZE);
    expect(perfect).toBeGreaterThan(144);
    expect(perfect).toBeLessThan(148);
  });

  it("is worth nothing when one jumps off too early", () => {
    const tooEarly = jump((runner) => ({ jumps: runner.z > -24 && runner.z < -23 }));
    expect(tooEarly.metres).toBeLessThan(jump(at(-15)).metres - 15);
  });

  it("is as long for the server as for a device that draws more pictures", () => {
    expect(Math.abs(jump(at(-15), 1 / 30).metres - jump(at(-15)).metres)).toBeLessThan(6);
  });

  it("is measured on the landing, and every place on it belongs to one length", () => {
    for (const metres of [60, 90, 120, 134, 145]) expect(jumpLength(landingOf(metres))).toBeCloseTo(metres, 5);
    expect(jumpLength(TABLE.z)).toBe(0);
  });

  it("takes a few seconds and not longer, because the others are waiting below", () => {
    expect(jump(at(-15)).seconds).toBeLessThan(7);
  });
});

describe("moving over the hill", () => {
  it("is quick to start and to stop, and a careful step is slow", () => {
    const speedAfter = (more: Partial<Wish>) => {
      const runner = runnerAt(0, groundHeight(0, 20), 20);
      for (let i = 0; i < 40; i++) run(runner, wish(more), 1 / 60);
      return Math.hypot(runner.speedX, runner.speedZ);
    };
    expect(speedAfter({})).toBeGreaterThan(5);
    expect(speedAfter({ quiet: true })).toBeLessThan(3);
    expect(speedAfter({ crouches: true })).toBeLessThan(2.5);
  });

  it("goes onto the podium after a jump and not without one", () => {
    const over = (jumps: boolean) => {
      const box = SOLIDS.find(({ is, top }) => is === "podium" && top > 0.7 && top < 0.9)!;
      const x = (box.left + box.right) / 2;
      const runner = runnerAt(x, groundHeight(x, box.back - 1.4), box.back - 1.4);
      for (let i = 0; i < 60; i++) run(runner, wish({ jumps }), 1 / 60);
      return runner.y - groundHeight(x, box.back - 1.4);
    };
    expect(over(false)).toBeLessThan(0.4);
    expect(over(true)).toBeGreaterThan(0.6);
  });

  it("never ends inside of a wall, below the snow or outside of the field, wherever somebody runs", () => {
    let turn = 0.4;
    for (const [i, start] of [startOf("attack"), startOf("defence"), ...CORNERS].entries()) {
      const runner = runnerAt(start.x, start.y, start.z);
      turn += 1.7 + i * 0.13;
      for (let step = 0; step < 420; step++) {
        if (step % 45 === 0) turn += Math.sin(step * 12.9 + i * 7.7) * 2.4;
        run(runner, wish({ turn, jumps: step % 70 < 3, crouches: step % 190 > 150 }), 1 / 60);
      }
      const { x, y, z, crouch } = runner;
      expect(x, `${i}`).toBeGreaterThanOrEqual(FIELD.left);
      expect(x).toBeLessThanOrEqual(FIELD.right);
      expect(z).toBeGreaterThanOrEqual(FIELD.back);
      expect(z).toBeLessThanOrEqual(FIELD.front);
      expect(y, `${i} at ${x}, ${z}`).toBeGreaterThan(groundHeight(x, z) - 0.05);
      expect(hasRoom(x, y, z, crouch > 0.5 ? TALL.crouched : TALL.upright - 0.02, 0.03), `${i} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
    }
  });
});

describe("the hill as a place to play", () => {
  const [attack, defence] = [startOf("attack"), startOf("defence")];
  const seconds = (from: Spot, to: Spot) => {
    const path = findPath(from, to);
    return path ? lengthOf(path) / ARMS.gale.pace : Infinity;
  };

  it("has a tunnel with a road below the outrun and a stream, as the real one has", () => {
    const middle = (ROAD.back + ROAD.front) / 2;
    expect(groundHeight(0, middle)).toBe(ROAD.level);
    expect(groundHeight(20, middle)).toBe(ROAD.level);
    // The outrun goes on over it, with room for everybody who walks below.
    const outrun = floorAt(0, middle, 1);
    expect(outrun.y).toBeCloseTo(0, 1);
    expect(outrun.solid).not.toBeNull();
    expect(hasRoom(4, ROAD.level, middle, TALL.upright)).toBe(true);
    let wet = 0;
    for (let x = FIELD.left; x < FIELD.right; x++) for (let z = FIELD.back; z < FIELD.front; z++) if (isInStream(x, z)) wet++;
    expect(wet).toBeGreaterThan(60);
  });

  it("lets both sides begin with room around everybody, and nobody can shoot from one start into the other", () => {
    for (const side of ["attack", "defence"] as const) {
      const spots = STARTS[side].places.map(([x, z]) => placeAt(x, z));
      for (const [i, spot] of spots.entries()) {
        expect(hasRoom(spot.x, spot.y, spot.z, TALL.upright)).toBe(true);
        expect(isAtStart(side, spot)).toBe(true);
        for (const other of spots.slice(i + 1)) expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThan(HALF * 6);
      }
    }
    for (const [x, z] of STARTS.attack.places) for (const [u, w] of STARTS.defence.places) expect(Math.hypot(x - u, z - w)).toBeGreaterThan(FARTHEST + 20);
  });

  it("brings the defenders to both sites a few seconds before the attackers", () => {
    for (const site of SITES) {
      const { x, z } = middleOfSite(site);
      const place = placeAt(x, z);
      const [first, second] = [seconds(defence, place), seconds(attack, place)];
      expect(first, site).toBeLessThan(second - 2);
      expect(second, site).toBeLessThan(24);
      expect(siteAt(place)).toBe(site);
    }
  });

  it("has several ways to each site, and every place the robots know can be reached on foot", () => {
    for (const site of SITES) {
      expect(ROUTES[site].length).toBeGreaterThanOrEqual(3);
      for (const spot of PLANTS[site]) expect(siteAt(spot)).toBe(site);
      for (const { by, gather } of ROUTES[site]) for (const spot of [...by, gather]) expect(findPath(attack, spot), JSON.stringify(spot)).not.toBeNull();
    }
    for (const spot of [...Object.values(POSTS).flat(), ...CORNERS]) {
      expect(hasRoom(spot.x, spot.y, spot.z, TALL.crouched), JSON.stringify(spot)).toBe(true);
      expect(findPath(defence, spot), JSON.stringify(spot)).not.toBeNull();
    }
  });

  it("has a name for every part, for those who play together", () => {
    const names = new Set<string>();
    for (let x = FIELD.left + 1; x < FIELD.right; x += 3) for (let z = FIELD.back + 1; z < FIELD.front; z += 3) names.add(zoneAt(placeAt(x, z)));
    expect(names.size).toBeGreaterThanOrEqual(12);
    const [a, b] = SITES.map((site) => middleOfSite(site)).map(({ x, z }) => zoneAt(placeAt(x, z)));
    expect(a).not.toBe(b);
  });
});

describe("the chairlift", () => {
  it("takes everybody from the valley to the top, softly at both ends and never backwards", () => {
    const [from, to] = [chairAt(rideAt(0)), chairAt(rideAt(1))];
    expect(to.y - from.y).toBeGreaterThan(15);
    expect(from.z - to.z).toBeGreaterThan(55);
    const metres = Array.from({ length: 101 }, (_, i) => rideAt(i / 100));
    expect(metres.every((value, i) => i === 0 || value >= metres[i - 1])).toBe(true);
    expect(metres[1] - metres[0]).toBeLessThan((RIDE.to - RIDE.from) / 200);
    expect(metres[100] - metres[99]).toBeLessThan((RIDE.to - RIDE.from) / 200);
    expect([rideAt(-1), rideAt(2)]).toEqual([RIDE.from, RIDE.to]);
  });

  it("goes round without a gap between two chairs", () => {
    expect(CHAIR_GAP * CHAIR_COUNT).toBeCloseTo(LOOP, 9);
    for (let way = 0; way < LOOP; way += 0.5) {
      const [here, next] = [chairAt(way), chairAt(way + 0.5)];
      expect(Math.hypot(next.x - here.x, next.y - here.y, next.z - here.z)).toBeLessThan(0.75);
    }
  });

  it("hangs high enough over the snow for everybody who runs below", () => {
    for (let way = 0; way < LOOP; way += 1) {
      const { x, y, z } = chairAt(way);
      if (z > -38 && z < 5) expect(y - 3.3 - groundHeight(x, z), `at ${z}`).toBeGreaterThan(TALL.upright);
    }
  });

  it("passes all the targets close enough to hit them, and none of them is behind a tree", () => {
    expect(TARGET_SPOTS.length).toBeGreaterThanOrEqual(10);
    for (const spot of TARGET_SPOTS) {
      const seen = Array.from({ length: 60 }, (_, i) => chairAt(rideAt(i / 60))).filter(({ x, y, z }) => {
        const eye = { x: x + 0.36, y: y - 2.08, z };
        return z > spot.z && Math.hypot(eye.x - spot.x, eye.y - spot.y, eye.z - spot.z) < 24 && isClear(eye, { ...spot, z: spot.z + 0.2 });
      });
      expect(seen.length, JSON.stringify(spot)).toBeGreaterThan(4);
    }
  });
});
