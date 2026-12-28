import { describe, expect, it } from "vitest";
import type { Spot } from "@/lib/cave-grid";
import {
  REALM_SCENES,
  TRADE_SCENES,
  around,
  buildingShot,
  fightAngle,
  fightShot,
  forestRoad,
  openTurn,
  realmShot,
  tradeShot,
  wagonAt,
  type Free,
  type Shot,
} from "@/lib/film-shots";
import { FILM_SECONDS } from "@/lib/films";
import { JUMP_SCENES, bowTo, hitSight, jumpSight, jumperAt, landedAt } from "@/lib/malinka-film";
import { TABLE, TRACK, groundHeight, heightOn, jumpLength } from "@/lib/malinka-ground";
import { VILLAGE_EDGE, WORLD_GAP, cellAt, measured, placeAlong, wagonRoute } from "@/lib/world";

const STEP = 1 / 30;
const momentsOf = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / STEP) }, (_, i) => from + i * STEP);
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** The furthest the camera goes between two pictures. */
const widestStep = (shots: readonly Pick<Shot, "eye">[]) => Math.max(...shots.slice(1).map(({ eye }, i) => gap(eye, shots[i].eye)));
const nothing: Free = (_from, _turn, _pitch, most) => most;

describe("the way of the first wagon", () => {
  // The closest village, one around the corner, and one far away.
  const ways = [[0, 1], [0, 2], [3, 22]].map(([from, to]) => measured(wagonRoute({ slot: from, plot: 40 }, { slot: to, plot: 12 })));

  it("shows the road where there is only forest beside it, and straight ahead", () => {
    for (const way of ways) {
      const forest = forestRoad(way);
      const places = [0, 7, 14, 21].map((metres) => placeAlong(way, (forest + metres) / way.length));
      for (const { x, z, heading } of places) {
        const { column, row } = cellAt({ x, z });
        expect(Math.max(Math.abs(x - column * WORLD_GAP), Math.abs(z - row * WORLD_GAP))).toBeGreaterThan(VILLAGE_EDGE);
        expect(heading).toBeCloseTo(places[0].heading, 5);
      }
    }
  });

  it("begins at the one market and ends at the other, and never goes back within a scene", () => {
    const { leaves, drives, arrives, stands } = TRADE_SCENES;
    for (const way of ways) {
      const forest = forestRoad(way);
      expect(wagonAt(way, forest, 0)).toBe(0);
      expect(wagonAt(way, forest, stands)).toBeCloseTo(way.length, 5);
      expect(wagonAt(way, forest, FILM_SECONDS.trade)).toBeCloseTo(way.length, 5);
      for (const [from, to] of [[leaves, drives], [drives, arrives], [arrives, FILM_SECONDS.trade]]) {
        const metres = momentsOf(from, to).map((seconds) => wagonAt(way, forest, seconds));
        expect(metres.every((metre, i) => i === 0 || metre >= metres[i - 1] - 1e-9)).toBe(true);
        const shots = momentsOf(from, to).map((seconds) => tradeShot(way, forest, { home: 0, away: 0 }, seconds, true));
        // Smooth within a scene, and always above the ground.
        expect(widestStep(shots)).toBeLessThan(0.9);
        expect(Math.min(...shots.map(({ eye }) => eye.y))).toBeGreaterThan(0.8);
      }
    }
  });
});

describe("the camera in the village", () => {
  it("moves smoothly around a building and comes closer", () => {
    for (const isUpright of [true, false]) {
      const shots = momentsOf(0, FILM_SECONDS.castle).map((seconds) => buildingShot({ x: 5, z: -3 }, 4, 0.4, seconds / FILM_SECONDS.castle, isUpright));
      expect(widestStep(shots)).toBeLessThan(0.5);
      expect(gap(shots.at(-1)!.eye, shots.at(-1)!.look)).toBeLessThan(gap(shots[0].eye, shots[0].look));
      expect(Math.min(...shots.map(({ eye }) => eye.y))).toBeGreaterThan(5);
    }
  });

  it("stays over the path while it comes down to the hero, because there are houses on both sides", () => {
    for (const seconds of momentsOf(0, REALM_SCENES.meets)) {
      const { eye, look } = realmShot({ x: 0, z: 3.3 }, 0, seconds, FILM_SECONDS.arena, true);
      if (eye.y < 4) expect(Math.abs(eye.z - 3.3)).toBeLessThan(1.6);
      expect(eye.y).toBeGreaterThan(0.6);
      expect(eye.x).toBeGreaterThan(look.x + 2);
    }
  });

  it("looks from the front, and from the side when something tall is in the way", () => {
    const place = { x: 0, y: 1, z: 0 };
    expect(openTurn([place], 0.6, 11, nothing)).toBe(0);
    const tower: Free = (_from, turn, _pitch, most) => (Math.abs(turn) < 0.6 ? 2 : most);
    expect(Math.abs(openTurn([place], 0.6, 11, tower))).toBeGreaterThan(0.6);
    // With towers everywhere one still sees something.
    expect(Number.isFinite(openTurn([place], 0.6, 11, () => 1))).toBe(true);
  });
});

describe("the camera around a fight", () => {
  const winner = { x: 0, y: 0, z: 0 };
  const other = { x: 1.4, y: 0, z: 1.4 };

  it("goes low around both of them when there is room, and over the roofs when there is none", () => {
    const low = fightAngle(winner, other, true, nothing);
    const high = fightAngle(winner, other, true, (_from, _turn, pitch, most) => (pitch < 0.7 ? 1.5 : most));
    expect(low.pitch).toBeLessThan(0.4);
    expect(high.pitch).toBeGreaterThan(0.7);
  });

  it("takes the side on which nothing is in the way", () => {
    // Everything to the left of the line between them is a wall.
    const behind = Math.atan2(-other.x, -other.z);
    const free: Free = (_from, turn, _pitch, most) => (Math.sin(turn - behind) > 0 ? 1 : most);
    expect(fightAngle(winner, other, true, free)).toMatchObject({ side: -1 });
  });

  it("has both of them in the picture from the first to the last moment", () => {
    for (const far of [1.6, 4, 9]) {
      const target = { x: far, y: 0, z: 0 };
      for (const isUpright of [true, false]) {
        const angle = fightAngle(winner, target, isUpright, nothing);
        const shots = momentsOf(0, 4).map((seconds) => fightShot(winner, target, angle, seconds / 4, isUpright));
        expect(widestStep(shots)).toBeLessThan(0.6);
        for (const { eye, look, fov } of shots) {
          expect(eye.y).toBeGreaterThan(1);
          // Half of what one sees to the sides; the phone is a tall one.
          const half = Math.atan(Math.tan((fov / 2) * (Math.PI / 180)) * (isUpright ? 0.462 : 1.7));
          for (const { x, z } of [winner, target]) {
            const turn = Math.atan2(x - eye.x, z - eye.z) - Math.atan2(look.x - eye.x, look.z - eye.z);
            // A figure is as wide as its arms reach.
            const wide = 0.3 / Math.hypot(x - eye.x, z - eye.z);
            expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) + wide).toBeLessThan(half);
          }
        }
      }
    }
  });
});

describe("the film of the ski jump", () => {
  it("shows a good jump, faster and faster down the track and down to the valley", () => {
    const { leaves, lands } = JUMP_SCENES;
    const jumps = momentsOf(0, FILM_SECONDS.jump).map(jumperAt);
    expect(jumps.every(({ z }, i) => i === 0 || z >= jumps[i - 1].z)).toBe(true);
    expect(jumperAt(leaves).z).toBeCloseTo(TABLE.z, 1);
    expect(jumpLength(jumperAt(lands).z)).toBeGreaterThan(110);
    expect(jumpLength(jumperAt(lands).z)).toBeLessThan(134);
    for (const seconds of momentsOf(leaves, lands)) {
      const { x, y, z, flies } = jumperAt(seconds);
      expect(flies).toBe(true);
      expect(y).toBeGreaterThanOrEqual(groundHeight(x, z));
    }
  });

  it("never sinks into the hill or into the track, and gets to the chair of the player", () => {
    const seat = { x: -32, y: 4, z: 6 };
    const eyes = momentsOf(0, FILM_SECONDS.jump).map((seconds) => {
      const { eye } = jumpSight(seconds);
      if (eye.z < TABLE.z && Math.abs(eye.x) < 3.5) expect(eye.y).toBeGreaterThan(heightOn(TRACK, eye.z) + 1);
      expect(eye.y).toBeGreaterThan(groundHeight(eye.x, eye.z) + 0.6);
      return { eye: bowTo(eye, seat, landedAt(seconds, FILM_SECONDS.jump)) };
    });
    expect(widestStep(eyes)).toBeLessThan(1.8);
    expect(landedAt(FILM_SECONDS.jump, FILM_SECONDS.jump)).toBe(1);
    expect(gap(eyes.at(-1)!.eye, seat)).toBeLessThan(0.6);
  });

  it("goes with the snowball from the one who has thrown it to the one who is hit", () => {
    const [by, beaten] = [{ x: 0, y: 3, z: -20 }, { x: 4, y: 0, z: 12 }];
    const all = (_from: Spot, to: Spot) => to;
    const before = hitSight(by, beaten, -1.2, all);
    const after = hitSight(by, beaten, 0.9, all);
    expect(gap(before.eye, by)).toBeLessThan(4);
    expect(gap(after.eye, beaten)).toBeLessThan(6);
    // Whoever has thrown is still on the other side of the picture.
    expect(gap(after.eye, by)).toBeLessThan(gap(beaten, by));
  });
});

describe("a place around another one", () => {
  it("is in front, to the right and above", () => {
    const middle = { x: 1, y: 2, z: 3 };
    expect(gap(around(middle, 0, 0, 5), { x: 1, y: 2, z: 8 })).toBeLessThan(1e-9);
    expect(gap(around(middle, Math.PI / 2, 0, 5), { x: 6, y: 2, z: 3 })).toBeLessThan(1e-9);
    expect(gap(around(middle, 0, Math.PI / 2, 5), { x: 1, y: 7, z: 3 })).toBeLessThan(1e-9);
  });
});
