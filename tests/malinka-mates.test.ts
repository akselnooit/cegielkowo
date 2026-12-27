import { describe, expect, it } from "vitest";
import { FULL_WARMTH } from "@/lib/malinka-arms";
import { createBrains } from "@/lib/malinka-bots";
import { Match, SECONDS } from "@/lib/malinka-match";
import { siteAt } from "@/lib/malinka-places";

const STEP = 1 / 30;

describe("robots and people", () => {
  it("go on without somebody who only stands there, even when that one carries the cannon", () => {
    const match = new Match(5, 0.3, createBrains());
    const me = match.enter({ key: "ala" }, 0)!;
    for (let i = 0; i < 30 * 60 * 5; i++) {
      match.step(STEP);
      match.takeHappenings();
    }
    expect(me.driver).toBe(me.who);
    expect(match.round).toBeGreaterThan(2);
    expect(match.wins[0] + match.wins[1]).toBe(match.round - (match.phase === "over" ? 0 : 1));
  });

  it("go together where a person of their team has asked them to go", () => {
    let near = 0;
    let rounds = 0;
    const match = new Match(8, 0.5, createBrains());
    const me = match.enter({ key: "ala" }, 0)!;
    let called = -1;
    for (let i = 0; i < 30 * 60 * 6 && rounds < 3; i++) {
      match.step(STEP);
      match.takeHappenings();
      if (match.phase !== "playing" || match.attackers !== me.team) continue;
      if (called !== match.round && match.time > match.until - SECONDS.playing + 0.5) {
        called = match.round;
        match.signal(me.who, "b", { x: 0, y: 0, z: 0 });
      }
      if (match.time > match.until - SECONDS.playing + 24 && called === match.round) {
        called = -2 - match.round;
        rounds++;
        near += match.standing(me.team).filter((mate) => mate !== me && mate.runner.x < -8).length + (match.standing(me.team).length <= 1 ? 1 : 0);
      }
    }
    // The site B is in the west.
    expect(rounds).toBeGreaterThan(0);
    expect(near).toBeGreaterThan(0);
  });

  it("begin every round with all their warmth", () => {
    const match = new Match(41, 0.5, createBrains());
    while (match.round < 4) {
      match.step(STEP);
      match.takeHappenings();
      if (match.phase === "buying") expect(match.fighters.every(({ warmth }) => warmth === FULL_WARMTH)).toBe(true);
      if (match.cannon.state === "set") expect(siteAt(match.cannon.at)).toBe(match.cannon.site);
    }
  });
});
