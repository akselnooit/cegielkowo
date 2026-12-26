import { describe, expect, it } from "vitest";
import { ALL_CHOICES, LOOK_CHOICES, LOOK_PARTS, changedLook, parseLook, randomLook } from "@/lib/avatar";
import { ACTS, ACT_SECONDS, EMOTES, canWalkDuring, poseAt, type ActId, type Pose } from "@/lib/avatar-moves";

const numbersOf = ({ lift, roll, spin, lean, arms, legs }: Pose) => [
  lift,
  // A full turn ends where it began.
  Math.sin(roll),
  Math.sin(spin),
  lean,
  ...[...arms, ...legs].flatMap(({ front, side }) => [front, side]),
];
const furthest = (a: Pose, b: Pose) => {
  const [first, second] = [numbersOf(a), numbersOf(b)];
  return Math.max(...first.map((value, i) => Math.abs(value - second[i])));
};

describe("the look of a figure", () => {
  it("is different for most players and the same every time", () => {
    const looks = Array.from({ length: 30 }, (_, seed) => JSON.stringify(randomLook(seed)));
    expect(new Set(looks).size).toBeGreaterThan(27);
    expect(randomLook(7)).toEqual(randomLook(7));
    for (const part of LOOK_PARTS) {
      const used = new Set(Array.from({ length: 200 }, (_, seed) => randomLook(seed)[part]));
      expect(used.size).toBe(LOOK_CHOICES[part]);
    }
  });

  it("goes round through all choices in both directions", () => {
    const look = randomLook(1);
    for (const part of LOOK_PARTS) {
      let next = look;
      for (let i = 0; i < ALL_CHOICES[part]; i++) next = changedLook(next, part, 1);
      expect(next).toEqual(look);
      expect(changedLook(changedLook(look, part, -1), part, 1)).toEqual(look);
    }
  });

  it("is read back, and refused when something is missing or unknown", () => {
    const look = randomLook(3);
    expect(parseLook({ ...look, name: "Ala" })).toEqual(look);
    for (const value of [null, {}, { ...look, hat: 99 }, { ...look, skin: -1 }, { ...look, hair: 1.5 }, { hat: 1 }]) {
      expect(parseLook(value)).toBeNull();
    }
  });
});

describe("the moves of a figure", () => {
  const FRAME = 1 / 60;

  it("flow without a jerk, standing and walking, from start to end", () => {
    for (const act of ACTS) {
      for (const pace of canWalkDuring(act) ? [0, 1] : [0]) {
        let before = poseAt(0, pace, null, 0, 0);
        for (let t = 0; t <= ACT_SECONDS[act] + 0.1; t += FRAME) {
          const now = poseAt(t * 9 * pace, pace, act, t, t);
          expect(furthest(before, now), `${act} at ${t.toFixed(2)}`).toBeLessThan(0.55);
          before = now;
        }
      }
    }
  });

  it("do what their names say", () => {
    const most = (act: ActId, value: (pose: Pose) => number) => {
      const values: number[] = [];
      for (let t = 0; t < ACT_SECONDS[act]; t += FRAME) values.push(value(poseAt(0, 0, act, t, 0)));
      return Math.max(...values);
    };
    // The right hand waves high above the shoulder, the left one hangs.
    expect(most("wave", ({ arms }) => arms[1].side)).toBeGreaterThan(2.4);
    expect(most("wave", ({ arms }) => arms[0].side)).toBeLessThan(0.3);
    expect(most("jump", ({ lift }) => lift)).toBeGreaterThan(0.9);
    // Arms over the head and legs apart at the same moment.
    expect(most("jacks", ({ arms, legs }) => Math.min(arms[0].side, arms[1].side) + legs[0].side)).toBeGreaterThan(3);
    // Once around, high enough not to touch the ground with the head.
    expect(most("flip", ({ roll }) => roll)).toBeCloseTo(2 * Math.PI, 1);
    const upsideDown = poseAt(0, 0, "flip", ACT_SECONDS.flip / 2, 0);
    expect(Math.abs(upsideDown.roll - Math.PI)).toBeLessThan(0.1);
    expect(upsideDown.lift).toBeGreaterThan(1.5);
    expect(most("dance", ({ spin }) => spin)).toBeCloseTo(2 * Math.PI, 1);
  });

  it("swing arms and legs against each other while walking, and hardly at all while standing", () => {
    const walking = poseAt(Math.PI / 2, 1, null, 0, 0);
    expect(Math.sign(walking.arms[0].front)).toBe(-Math.sign(walking.legs[0].front));
    expect(Math.abs(walking.legs[0].front)).toBeGreaterThan(0.5);
    expect(poseAt(Math.PI / 2, 0, null, 0, 0).legs[0].front).toBe(0);
  });

  it("come with friendly pictures only", () => {
    expect(new Set(EMOTES).size).toBe(EMOTES.length);
    expect(EMOTES.join("")).not.toMatch(/💩|🖕|😡|🔫|💀/u);
  });
});
