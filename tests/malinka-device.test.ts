import { describe, expect, it } from "vitest";
import { OwnFigure, type Wants } from "@/components/malinka/own-figure";
import { ARMS, filled, shotWay, wayOf } from "@/lib/malinka-arms";
import { createBrains } from "@/lib/malinka-bots";
import { TABLE, TRACK, heightOn } from "@/lib/malinka-ground";
import { Match, type Fighter, type Happening } from "@/lib/malinka-match";
import { findPath } from "@/lib/malinka-paths";
import { placeAt } from "@/lib/malinka-places";
import { chestOf } from "@/lib/malinka-shots";
import { CORNERS, PLANTS } from "@/lib/malinka-tactics";
import { runnerAt } from "@/lib/malinka-walking";
import { parseHillWord, type Act, type StepLine } from "@/lib/malinka-words";
import { turnBetween } from "@/lib/walking";

const FRAME = 1 / 60;
const STEP = 1 / 30;
const rest: Wants = { stick: null, jumps: false, crouches: false, quiet: false };

/** A match on the server and one device whose words take a while to get there. */
function online(seed: number, late: () => number) {
  const match = new Match(seed, 0.4, () => ({ think: () => ({ ahead: 0, right: 0, turn: 0, pace: 5, jumps: false, crouches: false, quiet: true }), wakeUp: () => {} }));
  const me = match.enter({ key: "ala" }, 0)!;
  while (match.phase !== "playing") match.step(STEP);
  match.takeHappenings();
  const own = new OwnFigure((who, number) => match.seedOf(who, number));
  own.place(me.who, me.runner, me.turn, me.epoch, false);
  own.forget(0);
  const corrections: Happening[] = [];
  const heard: Happening[] = [];
  const mail: { at: number; steps: StepLine[]; acts: Act[] }[] = [];
  let [time, steps, acts, arrives] = [match.time, [] as StepLine[], [] as Act[], 0];
  const flush = () => {
    // Words arrive in the order they were sent.
    arrives = Math.max(arrives, time + late());
    mail.push({ at: arrives, steps, acts });
    [steps, acts] = [[], []];
  };
  const frame = (wants: Wants) => {
    time += FRAME;
    const before = own.runner.z;
    const moments = own.step(FRAME, time, wants, true);
    if (own.isNews(FRAME, moments, before)) steps.push(own.line(time));
    if (steps.length > 0 || acts.length > 0) flush();
    while (match.time < time - 1e-9) match.step(STEP);
    while (mail.length > 0 && mail[0].at <= time) {
      const word = parseHillWord({ ...mail.shift()!, epoch: own.epoch })!;
      for (const step of word.steps) match.report(me.who, step);
      for (const act of word.acts) if (act.do === "shoot") match.shoot(me.who, act);
    }
    for (const happening of match.takeHappenings()) {
      heard.push(happening);
      if (happening.type === "placed" && happening.who === me.who) corrections.push(happening);
    }
    return moments;
  };
  const stand = (x: number, y: number, z: number, turn = 0) => {
    me.runner = runnerAt(x, y, z);
    me.trail = { x, y, z, at: match.time, slack: 3 };
    own.place(me.who, { x, y, z }, turn, me.epoch, false);
  };
  const shoot = () => {
    const shot = own.shoot(time);
    if (shot) {
      steps.push(own.line(time));
      acts.push({ do: "shoot", at: time - 0.13, turn: own.turn, tilt: own.tilt, number: shot.number });
    }
    return shot;
  };
  return { match, me, own, frame, corrections, heard, stand, shoot, time: () => time };
}

/** A line that takes a tenth of a second, and now and then much longer. */
const shaky = (seed: number) => {
  let count = seed;
  return () => (++count % 23 === 0 ? 0.32 : 0.05 + ((count * 7) % 10) * 0.006);
};

describe("a device and the server", () => {
  it("agree all the way through the hill, over a line that is anything but good", () => {
    const { me, own, frame, corrections } = online(3, shaky(1));
    const goals = [PLANTS.a[0], CORNERS[2], PLANTS.b[0], CORNERS[5], placeAt(0, 50)];
    let far = 0;
    for (const goal of goals) {
      const path = findPath(own.runner, goal)!;
      for (let i = 0; path.length > 0 && i < 60 * 35; i++) {
        const { x, z } = own.runner;
        while (path.length > 0 && Math.hypot(path[0].x - x, path[0].z - z) < 0.5) path.shift();
        if (path.length === 0) break;
        const way = Math.atan2(path[0].x - x, path[0].z - z);
        own.look(turnBetween(own.turn, way) * 0.3, 0);
        const off = turnBetween(own.turn, way);
        // Now and then a hop, as everybody does who runs a lot.
        frame({ ...rest, stick: { x: -Math.sin(off), y: Math.cos(off) }, jumps: i % 140 < 2 });
        far += Math.hypot(own.runner.x - x, own.runner.z - z);
      }
      for (let i = 0; i < 40; i++) frame(rest);
      expect(Math.hypot(me.runner.x - own.runner.x, me.runner.y - own.runner.y, me.runner.z - own.runner.z)).toBeLessThan(0.05);
    }
    expect(far).toBeGreaterThan(150);
    expect(corrections).toEqual([]);
  });

  it("measure the same jump", () => {
    // Whoever does not jump at all simply slides over the edge.
    for (const early of [0.05, 0.2, 0.35, 0.6, 0.9, -1]) {
      const { frame, own, corrections, heard, stand, me } = online(4, shaky(5));
      stand(0, heightOn(TRACK, TRACK[0][0]), TRACK[0][0] - 1.2);
      let metres = 0;
      for (let i = 0; i < 60 * 9 && metres === 0; i++) {
        const moments = frame({ ...rest, stick: { x: 0, y: 1 }, crouches: true, jumps: own.runner.stands && own.runner.z > TABLE.z - early });
        for (const moment of moments) if (moment.type === "landed" && moment.metres !== null) metres = moment.metres;
      }
      for (let i = 0; i < 30; i++) frame(rest);
      expect(metres).toBeGreaterThan(early < 0 ? 80 : 110);
      expect(corrections).toEqual([]);
      const jumps = heard.filter((happening) => happening.type === "jump");
      expect(jumps, `jumped ${early} m before the edge`).toHaveLength(1);
      expect(jumps[0]).toMatchObject({ who: me.who });
      // Within one picture somebody who lands goes on for a little while. The judges on the server have the last word.
      expect(Math.abs((jumps[0] as { metres: number }).metres - metres)).toBeLessThanOrEqual(1.5);
      expect(me.score.jump).toBe((jumps[0] as { metres: number }).metres);
    }
  });

  it("send every snowball the same way", () => {
    const { match, me, own, frame, heard, stand, shoot, time } = online(6, shaky(9));
    me.kit = { ...me.kit, long: filled("gale") };
    match.take(me, "long");
    stand(16, 0, 34);
    own.adopt({ drives: me.who, warmth: 100, jacket: 0, helmet: false, wrench: false, money: 0, long: filled("gale"), short: filled("flake"), throws: [], held: "long", hasCannon: false, chance: null, canShop: false, shot: 0, epoch: me.epoch, purse: [] }, time());
    for (let i = 0; i < 60; i++) frame(rest);
    // A wall is not needed: in the air a snowball ends after some metres, and that place tells the way.
    own.look(0, 0.5);
    for (let i = 0; i < 20; i++) frame(rest);
    const ways: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 60 * 2.2; i++) {
      const shot = shoot();
      if (shot) ways.push(...shot.ways);
      frame(rest);
    }
    for (let i = 0; i < 30; i++) frame(rest);
    const ends = heard.flatMap((happening) => (happening.type === "shot" && happening.who === me.who ? happening.ends : []));
    expect(ways.length).toBeGreaterThan(18);
    expect(ends).toHaveLength(ways.length);
    const { x, y, z } = own.eyes;
    ends.forEach(([ex, ey, ez], i) => {
      const far = Math.hypot(ex - x, ey - y, ez - z);
      const same = ((ex - x) * ways[i].x + (ey - y) * ways[i].y + (ez - z) * ways[i].z) / far;
      expect(Math.acos(Math.min(1, same)) * (180 / Math.PI), `shot ${i}`).toBeLessThan(0.12);
    });
    expect(own.kit.long!.loaded).toBe(me.kit.long!.loaded);
    expect(own.kit.long!.loaded).toBe(ARMS.gale.holds - ways.length);
  });

  it("count the shots of every figure for itself, so that one can shoot after going on with a robot, and again as oneself", () => {
    const { match, me, own, frame, time } = online(8, shaky(2));
    const [robot] = match.fighters.filter(({ who, team }) => team === me.team && who > me.who);
    const adopt = (drives: Fighter | null) => {
      const { kit, held, warmth, lastShot, epoch } = drives ?? me;
      own.adopt({ ...kit, drives: drives?.who ?? null, warmth, money: 0, held, hasCannon: false, chance: null, canShop: false, shot: lastShot, epoch, purse: [] }, time());
    };
    const fire = () => {
      for (let i = 0; i < 60; i++) frame(rest);
      const shot = own.shoot(time())!;
      return match.shoot(me.who, { at: time(), turn: 0, tilt: 0.5, number: shot.number });
    };
    me.lastShot = 150;
    robot.lastShot = 4;
    adopt(me);
    expect(fire()).toBe(true);
    me.warmth = 0;
    adopt(null);
    expect(match.steer(me.who, robot.who)).toBe(true);
    adopt(robot);
    expect(fire()).toBe(true);
    expect(robot.lastShot).toBe(5);
    // The other way around it is the same.
    robot.lastShot = 400;
    adopt(robot);
    robot.warmth = 0;
    me.warmth = 100;
    adopt(me);
    expect(fire()).toBe(true);
    expect(me.lastShot).toBe(152);
  });

  it("agree about whom one has hit", () => {
    const { match, me, own, frame, stand, shoot } = online(7, shaky(3));
    const rival = match.fighters[5];
    stand(16, 0, 34);
    rival.runner = runnerAt(16, 0, 46);
    for (let i = 0; i < 30; i++) frame(rest);
    const chest = chestOf(rival.runner);
    const eyes = own.eyes;
    own.look(turnBetween(own.turn, Math.atan2(chest.x - eyes.x, chest.z - eyes.z)), Math.atan2(chest.y - eyes.y, chest.z - eyes.z) - own.tilt);
    for (let i = 0; i < 20; i++) frame(rest);
    expect(shoot()).not.toBeNull();
    for (let i = 0; i < 30; i++) frame(rest);
    expect(rival.warmth).toBeLessThan(100);
    expect(me.score.harm).toBe(100 - rival.warmth);
  });

  it("aim straight ahead without a kick", () => {
    const [plain, turned] = [wayOf(1.2, 0.3), shotWay(1.2, 0.3, { up: 0, right: 0 })];
    expect(turned).toEqual(plain);
    // To the right the angle gets smaller, as everywhere.
    expect(shotWay(0, 0, { up: 0, right: 10 }).x).toBeLessThan(0);
    expect(createBrains()).toBeTypeOf("function");
  });
});
