import { describe, expect, it } from "vitest";
import { FLAG, HANDS, parseHillWord, spotOfPose, type StepLine } from "@/lib/malinka-words";
import { tripleOf } from "@/lib/malinka-match";

const step: StepLine = [12.345, 1.5, 0.2, 30.25, 3.1, -0.2, 0.5, FLAG.scoped];

describe("what a device may say in a match", () => {
  it("is where its figure is, and what its hands do", () => {
    const word = parseHillWord({ steps: [step], acts: [{ do: "shoot", at: 12.3, turn: 1, tilt: 0.1, number: 4 }, { do: "take", held: "shovel" }, { do: "buy", good: "gale" }, { do: "reload" }, { do: "paint" }], epoch: 3 });
    expect(word?.steps).toEqual([{ at: 12.345, x: 1.5, y: 0.2, z: 30.25, turn: 3.1, tilt: -0.2, crouch: 0.5, scoped: true, quiet: false, epoch: 3 }]);
    expect(word?.acts.map((act) => act.do)).toEqual(["shoot", "take", "buy", "reload", "paint"]);
    expect(parseHillWord({})).toEqual({ steps: [], acts: [] });
  });

  it("is nothing at all when any part of it makes no sense", () => {
    const broken = (at: number, value: unknown) => step.map((old, i) => (i === at ? value : old));
    const bad = [
      { steps: "all" },
      { steps: [step.slice(1)] },
      ...step.map((_, at) => ({ steps: [broken(at, "x")] })),
      ...step.map((_, at) => ({ steps: [broken(at, null)] })),
      { steps: [broken(1, 900)] },
      { steps: [broken(3, -90)] },
      { steps: [broken(6, 4)] },
      { steps: [broken(7, 1.5)] },
      { steps: Array.from({ length: 25 }, () => step) },
      { steps: [], epoch: -1 },
      { acts: [{}] },
      { acts: [{ do: "fly" }] },
      { acts: [{ do: "shoot", at: 1, turn: 1, tilt: 0.1 }] },
      { acts: [{ do: "shoot", at: Infinity, turn: 1, tilt: 0.1, number: 1 }] },
      { acts: [{ do: "shoot", at: 1, turn: 1, tilt: 9, number: 1 }] },
      { acts: [{ do: "buy", good: "shovel" }] },
      { acts: [{ do: "buy", good: "toString" }] },
      { acts: [{ do: "take", held: "constructor" }] },
      { acts: [{ do: "steer", who: 10 }] },
      { acts: [{ do: "signal", what: "words", at: [0, 0, 0] }] },
      { acts: [{ do: "signal", what: "a", at: [0, 0] }] },
      { acts: Array.from({ length: 41 }, () => ({ do: "use" })) },
    ];
    for (const word of bad) expect(parseHillWord(word), JSON.stringify(word)).toBeNull();
  });

  it("has no room for words of a player", () => {
    const word = parseHillWord({ acts: [{ do: "signal", what: "thanks", at: [1, 2, 3], text: "hello", name: "x" }] });
    expect(word?.acts).toEqual([{ do: "signal", what: "thanks", at: [1, 2, 3] }]);
  });

  it("tells places in whole centimetres", () => {
    expect(tripleOf({ x: 1.23456, y: -0.001, z: 44.999 })).toEqual([1.23, -0, 45]);
    expect(spotOfPose([3, 123, -400, 2550, 0, 0, 0, 0, 0])).toEqual({ x: 1.23, y: -4, z: 25.5 });
    expect(new Set(HANDS).size).toBe(HANDS.length);
  });
});
