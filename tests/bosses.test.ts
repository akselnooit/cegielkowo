import { describe, expect, it } from "vitest";
import { bossOf, bossSize, type BossLook } from "@/lib/bosses";
import { createGame, stepGame } from "@/lib/lane-game";

const LEVELS = Array.from({ length: 1000 }, (_, i) => i + 1);
const PARTS = ["body", "top", "arms", "back"] as const;
const shapeOf = (look: BossLook) => PARTS.map((part) => look[part]).join(" ");
/** Degrees between two colours, the short way around the circle. */
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("bosses", () => {
  it("are the same for the same level, so that friends see the same one", () => {
    expect(bossOf(17)).toEqual(bossOf(17));
  });

  it("have another body, head, arms, back and colour than the one before", () => {
    for (const level of LEVELS) {
      const [now, next] = [bossOf(level), bossOf(level + 1)];
      for (const part of PARTS) expect(next[part], `level ${level}, ${part}`).not.toBe(now[part]);
      expect(apart(now.hue, next.hue)).toBeGreaterThan(90);
      expect(apart(now.hue, now.secondHue)).toBeGreaterThan(90);
    }
  });

  it("are all different for hundreds of levels, and later at least in their colours", () => {
    expect(new Set(LEVELS.slice(0, 420).map((level) => shapeOf(bossOf(level)))).size).toBe(420);
    expect(new Set(LEVELS.map((level) => JSON.stringify(bossOf(level)))).size).toBe(LEVELS.length);
    expect(apart(bossOf(1).hue, bossOf(421).hue)).toBeGreaterThan(5);
  });

  it("grow with every level, but never so much that nobody sees in which lane they are", () => {
    for (const level of LEVELS) expect(bossSize(level + 1)).toBeGreaterThan(bossSize(level));
    expect(bossSize(10)).toBeGreaterThan(bossSize(1) * 1.3);
    expect(bossSize(10_000)).toBeLessThan(4.4);
    for (const level of LEVELS) expect(bossOf(level + 1).points).toBeGreaterThanOrEqual(bossOf(level).points);
  });

  it("are announced once, when they come", () => {
    const state = createGame({ level: 3, squad: 500, weapon: "bow", seed: 1 });
    let came = 0;
    for (let i = 0; i < 60 * 90 && state.status === "playing"; i++) {
      came += stepGame(state, 1 / 60).filter((event) => event.type === "bossCame").length;
    }
    expect(came).toBe(1);
  });
});
