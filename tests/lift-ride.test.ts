import { describe, expect, it } from "vitest";
import { DoorWalk, doorOf, frontOf, isNearDoor } from "@/components/village/door-walk";
import { Walker } from "@/components/people/walker";
import { randomLook } from "@/lib/avatar";
import { CAVE_SCORE, RIDE_SCORE } from "@/lib/cave-tunes";
import { CAVE_SECONDS, EARTH_SECONDS, JOLTS, UP_SECONDS, heightAt, paceAt, risenAt, shakeAt, sunkAt } from "@/lib/lift-ride";
import { fullPrice, stepPrice, type Village } from "@/lib/village";

const moments = (seconds: number) => Array.from({ length: 101 }, (_, i) => (seconds * i) / 100);
const isRising = (values: number[]) => values.every((value, i) => i === 0 || value >= values[i - 1] - 1e-9);

describe("the film of the lift", () => {
  it("goes down and down, faster at first, and ends at the ground of the cave", () => {
    const sunk = moments(EARTH_SECONDS).map(sunkAt);
    expect(isRising(sunk)).toBe(true);
    expect([sunk[0], sunk.at(-1)]).toEqual([0, 1]);
    expect(isRising(moments(EARTH_SECONDS).map(paceAt))).toBe(true);
    const height = moments(CAVE_SECONDS).map(heightAt);
    expect(isRising(height.map((value) => -value))).toBe(true);
    expect([height[0], height.at(-1)]).toEqual([1, 0]);
    // A soft landing: the last tenth of the time is only a little of the way.
    expect(heightAt(CAVE_SECONDS * 0.9)).toBeLessThan(0.03);
    expect(risenAt(UP_SECONDS)).toBe(1);
    expect(isRising(moments(UP_SECONDS).map(risenAt))).toBe(true);
  });

  it("shakes hard now and then, but never more than a little in between", () => {
    for (const seconds of moments(EARTH_SECONDS)) {
      expect(shakeAt(seconds)).toBeGreaterThanOrEqual(0);
      expect(shakeAt(seconds)).toBeLessThanOrEqual(1);
    }
    for (const { at, force } of JOLTS) {
      expect(at).toBeLessThan(EARTH_SECONDS);
      expect(shakeAt(at)).toBeGreaterThanOrEqual(force);
      expect(shakeAt(at + 0.9)).toBeLessThan(0.3);
    }
  });

  it("is short enough for somebody who just wants to build", () => {
    expect(EARTH_SECONDS + CAVE_SECONDS).toBeLessThan(12);
    expect(UP_SECONDS).toBeLessThan(4);
  });
});

describe("the music", () => {
  it("can be played round and round, in the order it is written", () => {
    for (const { sounds, beats, beatSeconds } of [RIDE_SCORE, CAVE_SCORE]) {
      expect(isRising(sounds.map(({ at }) => at))).toBe(true);
      expect(sounds.at(-1)!.at).toBeLessThan(beats);
      expect(sounds.every(({ pitch, length }) => pitch > 30 && length > 0)).toBe(true);
      expect(beatSeconds).toBeGreaterThan(0.2);
    }
  });

  it("is wild in the lift, and quiet with long breaks in the cave", () => {
    const voices = (score: typeof RIDE_SCORE) => new Set(score.sounds.map(({ voice }) => voice));
    expect(voices(RIDE_SCORE)).toContain("kick");
    expect([...voices(CAVE_SCORE)].sort()).toEqual(["bass", "chord", "melody"]);
    const busy = new Set(CAVE_SCORE.sounds.map(({ at }) => Math.floor(at / 4)));
    expect(busy.size).toBeLessThan(CAVE_SCORE.beats / 4 - 4);
  });
});

describe("the way into the mine", () => {
  const middle = { x: 90, z: -90 };
  const mine = (bricks: number): Village => [{ plot: 12, building: "mine", bricks, gathered: 0 }];

  it("is open as soon as the first step is built", () => {
    expect(doorOf("mine", [], middle)).toBeNull();
    expect(doorOf("mine", mine(stepPrice("mine", 1) - 1), middle)).toBeNull();
    const door = doorOf("mine", mine(stepPrice("mine", 1)), middle)!;
    expect(isNearDoor(frontOf(door), door)).toBe(false);
    expect(isNearDoor({ x: door.x + 1, z: door.z + 1.5 }, door)).toBe(true);
    // Every player gets there with two rounds of any game.
    expect(stepPrice("mine", 1)).toBeLessThanOrEqual(20);
    expect(fullPrice("mine")).toBeGreaterThan(stepPrice("mine", 1));
  });

  it("leads through the door and into the dark, and tells it once", () => {
    const door = doorOf("mine", mine(15), middle)!;
    for (const isSudden of [true, false]) {
      const walker = new Walker(frontOf(door), "Wioska", randomLook(1));
      let times = 0;
      const walk = new DoorWalk(door, () => times++, isSudden);
      let seconds = 0;
      for (; seconds < 6; seconds += 1 / 60) walk.move(walker, 1 / 60);
      expect(times).toBe(1);
      expect(walker.z).toBeLessThan(door.z);
      expect(walker.x).toBeCloseTo(door.x);
      expect(walker.speed).toBe(0);
    }
  });
});
