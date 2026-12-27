import { describe, expect, it } from "vitest";
import { ARMS, FULL_WARMTH, filled, type ArmId } from "@/lib/malinka-arms";
import { groundHeight } from "@/lib/malinka-ground";
import {
  DISARM_SECONDS,
  HALF_ROUNDS,
  Match,
  PLANT_SECONDS,
  ROUNDS_TO_WIN,
  SECONDS,
  teamOf,
  type Fighter,
  type Happening,
  type Phase,
} from "@/lib/malinka-match";
import { FIRST_MONEY, lossMoney, winMoney } from "@/lib/malinka-money";
import { middleOfSite, placeAt } from "@/lib/malinka-places";
import { chestOf, headOf } from "@/lib/malinka-shots";
import { runnerAt, type Wish } from "@/lib/malinka-walking";

const STEP = 1 / 30;
const nothing: Wish = { ahead: 0, right: 0, turn: 0, pace: 5, jumps: false, crouches: false, quiet: true };

/** A match in which no robot does anything, so that a test decides what happens. */
function quietMatch(seed = 3) {
  const match = new Match(seed, 0.5, () => ({ think: () => nothing, wakeUp: () => {} }));
  const heard: Happening[] = [];
  const wait = (seconds: number) => {
    for (let time = 0; time < seconds - 1e-9; time += STEP) {
      match.step(STEP);
      heard.push(...match.takeHappenings());
    }
  };
  const until = (phase: Phase) => {
    for (let i = 0; match.phase !== phase && i < 30 * 200; i++) wait(STEP);
    expect(match.phase).toBe(phase);
  };
  const take = () => heard.splice(0);
  const put = (fighter: Fighter, x: number, z: number, turn = 0) => {
    const { y } = placeAt(x, z);
    fighter.runner = runnerAt(x, y, z);
    fighter.turn = turn;
    fighter.trail = { x, y, z, at: match.time, slack: 3 };
  };
  /** Looks at the head or at the chest of somebody and shoots. */
  const shootAt = (by: Fighter, victim: Fighter, part: "head" | "body" = "body") => {
    const [eyes, goal] = [match.eyesOf(by), part === "head" ? headOf(victim.runner) : chestOf(victim.runner)];
    by.turn = Math.atan2(goal.x - eyes.x, goal.z - eyes.z);
    by.tilt = Math.atan2(goal.y - eyes.y, Math.hypot(goal.x - eyes.x, goal.z - eyes.z));
    return match.fire(by);
  };
  const [attack, defence] = [match.fighters.slice(0, 5), match.fighters.slice(5)];
  /** Some are snowed in by one of the others, on a lane where nobody else stands. */
  const snowIn = (victims: Fighter[], by: Fighter) => {
    const { x, z } = by.runner;
    for (const victim of victims) {
      if (victim.warmth <= 0) continue;
      put(by, 16, 32);
      put(victim, 16, 38);
      wait(STEP * 2);
      by.kit = { ...by.kit, short: filled("flake") };
      while (victim.warmth > 0) {
        victim.kit = { ...victim.kit, jacket: 0, helmet: false };
        shootAt(by, victim, "head");
        wait(0.3);
      }
      put(victim, 30, -50);
    }
    put(by, x, z);
  };
  return { match, heard, wait, until, take, put, shootAt, snowIn, attack, defence };
}
const carrier = (match: Match) => match.fighters[(match.cannon as { by: number }).by];
const typesOf = (heard: readonly Happening[]) => heard.map(({ type }) => type);

describe("a match on the ski jump", () => {
  it("has five on each side from the first moment on, robots where nobody else is", () => {
    const { match } = quietMatch();
    expect(match.fighters.map(({ team }) => team)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
    expect(match.fighters.every((fighter) => match.isRobot(fighter) && fighter.warmth === FULL_WARMTH)).toBe(true);
    const ala = match.enter({ key: "ala" })!;
    const ola = match.enter({ key: "ola" })!;
    // People are spread over both teams.
    expect(teamOf(ala.who)).not.toBe(teamOf(ola.who));
    expect(match.isRobot(ala)).toBe(false);
    expect(match.guests).toEqual([ala, ola].sort((a, b) => a.who - b.who));
    match.leave(ala.who);
    expect(match.isRobot(ala)).toBe(true);
    expect(match.fighters).toHaveLength(10);
  });

  it("has room for ten people and not for eleven, and friends can change sides before it begins", () => {
    const { match, until } = quietMatch();
    const places = Array.from({ length: 10 }, (_, i) => match.enter({ key: String(i) })!.who);
    expect(new Set(places).size).toBe(10);
    expect(match.enter({ key: "late" })).toBeNull();
    expect(match.canSwap(places[0])).toBe(false);
    match.leave(places[1]);
    const other = teamOf(places[1]);
    const mate = places.find((who) => teamOf(who) !== other)!;
    const next = match.swap(mate)!;
    expect(teamOf(next)).toBe(other);
    expect(match.fighters[next].guest).not.toBeNull();
    expect(match.fighters[mate].guest).toBeNull();
    until("playing");
    expect(match.swap(next)).toBeNull();
  });

  it("goes from the lift over the shop into the round, and time wins it for the defenders", () => {
    const { match, until, wait, take } = quietMatch();
    expect(match.phase).toBe("ride");
    until("buying");
    expect(match.round).toBe(1);
    expect(match.time).toBeCloseTo(SECONDS.ride, 0);
    until("playing");
    take();
    wait(SECONDS.playing + 0.1);
    expect(match.phase).toBe("over");
    expect(match.wins).toEqual([0, 1]);
    expect(take()).toContainEqual(expect.objectContaining({ type: "ended", winner: 1, ending: "time" }));
    until("buying");
    expect(match.round).toBe(2);
    expect(match.fighters[0].money).toBe(FIRST_MONEY + lossMoney(1));
    expect(match.fighters[5].money).toBe(FIRST_MONEY + winMoney("time"));
  });

  it("swaps the sides after half of it, with the money from the beginning, and is over after seven won rounds", () => {
    const { match, until, attack, defence, snowIn } = quietMatch();
    for (let round = 1; round <= 6; round++) {
      until("playing");
      // Each side wins three times.
      const [losers, winner] = round % 2 === 0 ? [attack, defence[0]] : [defence, attack[0]];
      snowIn(losers, winner);
      expect(match.phase).toBe("over");
    }
    expect(match.wins).toEqual([3, 3]);
    expect(match.attackers).toBe(0);
    until("buying");
    expect(match.round).toBe(HALF_ROUNDS + 1);
    expect(match.attackers).toBe(1);
    expect(match.fighters.every(({ money, kit }) => money === FIRST_MONEY && kit.long === null && kit.jacket === 0)).toBe(true);
    for (let round = 0; round < 4; round++) {
      until("playing");
      snowIn(defence, attack[0]);
    }
    expect(match.wins).toEqual([ROUNDS_TO_WIN, 3]);
    until("finished");
    expect(match.winner).toBe(0);
    until("buying");
    expect([match.game, match.round, ...match.wins]).toEqual([2, 1, 0, 0]);
    expect(match.fighters.every(({ score }) => score.outs === 0)).toBe(true);
  });
});

describe("the snow cannon", () => {
  it("is carried by one of the attackers, set up on a site only, and snows everything in when nobody stops it", () => {
    const { match, until, wait, take, put } = quietMatch();
    until("playing");
    const who = carrier(match);
    expect(teamOf(who.who)).toBe(match.attackers);
    expect(match.use(who)).toBe(false);
    const { x, z } = middleOfSite("a");
    put(who, x, z);
    expect(match.chance(who)).toBe("plant");
    expect(match.use(who)).toBe(true);
    wait(PLANT_SECONDS - 0.2);
    expect(match.cannon.state).toBe("carried");
    wait(0.3);
    expect(match.cannon).toMatchObject({ state: "set", site: "a", by: who.who });
    expect(match.phase).toBe("planted");
    const money = who.money;
    expect(money).toBe(FIRST_MONEY + 300);
    take();
    // Even without any attacker left the cannon goes on.
    wait(SECONDS.planted + 0.1);
    expect(match.wins).toEqual([1, 0]);
    const heard = take();
    expect(typesOf(heard)).toContain("boom");
    expect(heard).toContainEqual(expect.objectContaining({ type: "ended", winner: 0, ending: "burst" }));
    // Whoever has stayed beside it is a snowman, and that was nobody's doing.
    expect(heard).toContainEqual(expect.objectContaining({ type: "out", who: who.who, by: null, with: "cannon" }));
  });

  it("can be switched off, faster with a wrench, and that wins the round", () => {
    for (const hasWrench of [false, true]) {
      const { match, until, wait, put, attack, defence, snowIn } = quietMatch();
      until("playing");
      const who = carrier(match);
      const { x, z } = middleOfSite("b");
      put(who, x, z);
      match.use(who);
      wait(PLANT_SECONDS + 0.1);
      const [hero] = defence;
      snowIn(attack, hero);
      // Without anybody left to guard it, it still has to be done.
      expect(match.phase).toBe("planted");
      hero.kit = { ...hero.kit, wrench: hasWrench };
      const { at } = match.cannon as { at: { x: number; z: number } };
      put(hero, at.x + 0.8, at.z);
      expect(match.chance(hero)).toBe("disarm");
      expect(match.use(hero)).toBe(true);
      const seconds = hasWrench ? DISARM_SECONDS.wrench : DISARM_SECONDS.bare;
      wait(seconds - 0.2);
      expect(match.phase).toBe("planted");
      wait(0.3);
      expect(match.cannon.state).toBe("disarmed");
      expect(match.wins).toEqual([0, 1]);
      expect(hero.score.stars).toBe(1);
    }
  });

  it("does not wait for anybody: whoever walks away or shoots has to begin anew", () => {
    const { match, until, wait, put } = quietMatch();
    until("playing");
    const who = carrier(match);
    const { x, z } = middleOfSite("a");
    put(who, x, z);
    match.use(who);
    wait(1);
    expect(who.work).not.toBeNull();
    match.fire(who);
    expect(who.work).toBeNull();
    match.use(who);
    wait(PLANT_SECONDS - 0.5);
    expect(match.cannon.state).toBe("carried");
  });

  it("lies in the snow when its carrier is out, and only an attacker takes it along", () => {
    const { match, until, wait, put, defence, snowIn } = quietMatch();
    until("playing");
    const who = carrier(match);
    snowIn([who], defence[0]);
    expect(match.cannon.state).toBe("lying");
    const { at } = match.cannon as { at: { x: number; z: number } };
    put(defence[1], at.x, at.z);
    wait(0.2);
    expect(match.cannon.state).toBe("lying");
    const mate = match.standing(match.attackers)[0];
    put(mate, at.x, at.z);
    wait(0.2);
    expect(match.cannon).toEqual({ state: "carried", by: mate.who });
    // Or somebody hands it over.
    expect(match.passCannon(mate)).toBe(true);
    expect(match.cannon.state).toBe("lying");
  });
});

describe("warmth", () => {
  it("is all that is taken: whoever has none is a snowman, and back again in the next round", () => {
    const { match, until, take, attack, defence, snowIn } = quietMatch();
    until("playing");
    take();
    snowIn([defence[0]], attack[0]);
    expect(defence[0].warmth).toBe(0);
    expect(attack[0].score).toMatchObject({ outs: 1, heads: 1 });
    expect(attack[0].money).toBe(FIRST_MONEY + ARMS.flake.bonus);
    expect(defence[0].score.snowed).toBe(1);
    expect(match.canAct(defence[0])).toBe(false);
    until("buying");
    expect(match.fighters.every(({ warmth }) => warmth === FULL_WARMTH)).toBe(true);
  });

  it("is never taken from friends", () => {
    const { until, put, shootAt, attack } = quietMatch();
    until("playing");
    put(attack[0], 0, 38);
    put(attack[1], 0, 43);
    expect(shootAt(attack[0], attack[1], "head")).toBe(true);
    expect(attack[1].warmth).toBe(FULL_WARMTH);
  });

  it("counts for a helper who has taken a good part of it", () => {
    const { match, until, wait, put, shootAt, attack, defence } = quietMatch();
    until("playing");
    put(defence[0], 0, 44);
    put(attack[0], 0, 38);
    put(attack[1], 2, 38);
    shootAt(attack[1], defence[0]);
    wait(0.3);
    shootAt(attack[1], defence[0]);
    wait(0.3);
    shootAt(attack[0], defence[0], "head");
    expect(defence[0].warmth).toBe(0);
    expect(match.fighters[attack[1].who].score).toMatchObject({ outs: 0, helps: 1 });
  });

  it("stays with whoever hides behind a wall", () => {
    const { match, until, put, attack, defence, shootAt } = quietMatch();
    until("playing");
    put(attack[0], 0, 55);
    put(defence[0], 0, 0);
    expect(groundHeight(0, 0)).toBeGreaterThan(2);
    put(defence[1], 0, 27);
    defence[1].runner = runnerAt(0, -4, 27);
    shootAt(attack[0], defence[1]);
    expect(defence[1].warmth).toBe(FULL_WARMTH);
    expect(match.fighters[defence[1].who].hurtBy.size).toBe(0);
  });
});

describe("what a launcher does", () => {
  const armed = (arm: ArmId) => {
    const all = quietMatch();
    all.until("playing");
    const [who] = all.attack;
    who.kit = { ...who.kit, long: filled(arm) };
    all.match.take(who, "long");
    all.put(who, 0, 38);
    who.turn = Math.PI / 2;
    return { ...all, who };
  };

  it("holds a number of snowballs and has to be filled up", () => {
    const { match, wait, who } = armed("gale");
    wait(1);
    let shots = 0;
    for (let i = 0; i < 300; i++) {
      if (match.fire(who)) shots++;
      wait(STEP);
    }
    expect(shots).toBe(ARMS.gale.holds);
    expect(match.reload(who)).toBe(true);
    expect(match.reload(who)).toBe(false);
    wait(ARMS.gale.reload - 0.2);
    expect(who.kit.long!.loaded).toBe(0);
    wait(0.3);
    expect(who.kit.long).toMatchObject({ loaded: ARMS.gale.holds, spare: ARMS.gale.spare - ARMS.gale.holds });
  });

  it("cannot shoot before it is out, and not faster than it can", () => {
    const { match, wait, who } = armed("icicle");
    expect(match.fire(who)).toBe(false);
    wait(ARMS.icicle.raise + 0.05);
    expect(match.fire(who)).toBe(true);
    wait(0.6);
    expect(match.fire(who)).toBe(false);
    wait(ARMS.icicle.pause - 0.6);
    expect(match.fire(who)).toBe(true);
  });

  it("lies in the snow when its owner is out, and whoever has none picks it up", () => {
    const { match, take, wait, put, who, defence, snowIn } = armed("frost");
    take();
    snowIn([who], defence[0]);
    const [drop] = match.drops;
    expect(drop.what.id).toBe("frost");
    expect(who.kit.long).toBeNull();
    put(defence[1], drop.at.x, drop.at.z);
    wait(1);
    expect(match.drops).toEqual([]);
    expect(defence[1].kit.long?.id).toBe("frost");
    expect(defence[1].held).toBe("long");
  });

  it("can be bought before the round and for a moment after, at the start only", () => {
    const { match, until, wait, put, attack } = quietMatch();
    until("buying");
    const [who] = attack;
    who.money = 9000;
    expect(match.buy(who, "gale")).toBe(true);
    expect(match.buy(who, "gale")).toBe(false);
    expect(match.buy(who, "frost")).toBe(false);
    expect(who.money).toBe(9000 - ARMS.gale.price);
    expect(who.held).toBe("long");
    until("playing");
    expect(match.buy(who, "helmet")).toBe(true);
    const { x, z } = who.runner;
    put(who, 0, 20);
    expect(match.buy(who, "jacket")).toBe(false);
    put(who, x, z);
    wait(11);
    expect(match.buy(who, "jacket")).toBe(false);
  });

  it("is kept into the next round by whoever stays warm", () => {
    const { match, until, attack, defence, snowIn, who } = armed("gale");
    match.fire(who);
    snowIn([attack[1]], defence[0]);
    until("buying");
    expect(who.kit.long).toEqual(filled("gale"));
    expect(attack[1].kit.long).toBeNull();
  });
});

describe("somebody on a device", () => {
  const joined = () => {
    const all = quietMatch();
    const me = all.match.enter({ key: "ala" }, 0)!;
    all.until("playing");
    const rival = all.defence[0];
    all.put(me, 0, 38);
    all.put(rival, 0, 44);
    let number = 0;
    const step = (x: number, z: number, more: { at?: number; epoch?: number; y?: number } = {}) =>
      all.match.report(me.who, { at: more.at ?? all.match.time, x, y: more.y ?? placeAt(x, z).y, z, turn: 0, tilt: 0, crouch: 0, scoped: false, quiet: false, epoch: more.epoch ?? me.epoch });
    const shoot = (at = all.match.time, z = rival.runner.z) => {
      const [eyes, goal] = [all.match.eyesOf(me), chestOf({ ...rival.runner, z })];
      return all.match.shoot(me.who, { at, turn: Math.atan2(goal.x - eyes.x, goal.z - eyes.z), tilt: Math.atan2(goal.y - eyes.y, Math.hypot(goal.x - eyes.x, goal.z - eyes.z)), number: ++number });
    };
    return { ...all, me, rival, step, shoot };
  };

  it("hits whom they have seen, although that one has gone on in the meantime", () => {
    const { match, wait, put, me, rival } = joined();
    wait(0.5);
    const seenAt = match.time;
    const { z } = rival.runner;
    put(rival, 5, 44);
    wait(0.15);
    // The device has shown the rival where they were a moment ago.
    expect(me.warmth).toBe(FULL_WARMTH);
    const { x } = rival.runner;
    const [eyes, goal] = [match.eyesOf(me), chestOf({ x: 0, y: 0, z, crouch: 0 })];
    expect(x).toBe(5);
    match.shoot(me.who, { at: seenAt - 0.02, turn: Math.atan2(goal.x - eyes.x, goal.z - eyes.z), tilt: Math.atan2(goal.y - eyes.y, goal.z - eyes.z), number: 40 });
    expect(rival.warmth).toBeLessThan(FULL_WARMTH);
  });

  it("can send several shots at once over a slow line, but not more than the launcher can shoot", () => {
    const { match, wait, me, shoot } = joined();
    wait(1);
    const now = match.time;
    const { pause } = ARMS.flake;
    expect([now - pause * 3, now - pause * 2, now - pause, now].map((at) => shoot(at))).toEqual([true, true, true, true]);
    expect(me.kit.short.loaded).toBe(ARMS.flake.holds - 4);
    // More of them for the same moment, or from the future, are not possible.
    expect([shoot(now), shoot(now + 5), shoot(now + 9)]).toEqual([false, false, false]);
    wait(pause);
    expect(shoot()).toBe(true);
  });

  it("does not lose the snow in the launcher when a shot arrives a little early", () => {
    const { match, wait, me, shoot } = joined();
    wait(0.5);
    me.kit = { ...me.kit, short: { id: "flake", loaded: 0, spare: 20 } };
    match.reload(me);
    wait(ARMS.flake.reload - 0.15);
    expect(shoot()).toBe(true);
    expect(me.kit.short).toEqual({ id: "flake", loaded: ARMS.flake.holds - 1, spare: 20 - ARMS.flake.holds });
  });

  it("runs as fast as everybody and not faster, and never through a wall", () => {
    const { match, wait, take, put, me, step } = joined();
    put(me, 15, 52);
    take();
    for (let i = 1; i <= 20; i++) {
      wait(0.1);
      expect(step(15, 52 - i * 0.5)).toBe(true);
    }
    expect(me.runner.z).toBeCloseTo(42, 5);
    expect(match.speedOf(me)).toBeCloseTo(5, 0);
    wait(0.1);
    // Suddenly somewhere else: back to where they were, and the device hears about it.
    expect(step(15, 20)).toBe(false);
    expect(me.runner.z).toBeCloseTo(42, 5);
    wait(STEP);
    expect(take()).toContainEqual(expect.objectContaining({ type: "placed", who: me.who, epoch: me.epoch }));
    // Up in the air or below the snow nobody can stand either.
    wait(1);
    expect(step(15, 42, { y: 12 })).toBe(false);
    wait(STEP);
    expect(step(15, 42, { y: -2 })).toBe(false);
    // Ten times as fast as everybody else does not work for long.
    wait(1);
    let refused = 0;
    for (let i = 1; i <= 7; i++) {
      wait(0.1);
      if (!step(15, 42 + i * 2)) refused++;
    }
    expect(refused).toBeGreaterThan(0);
    expect(me.runner.z).toBeLessThan(55);
  });

  it("is not moved by steps from before it was put somewhere else, and hears about it again when it does not listen", () => {
    const { match, wait, take, me, step } = joined();
    wait(0.2);
    const old = me.epoch;
    step(0, -20);
    expect(me.epoch).toBe(old + 1);
    take();
    expect(step(0, 37.8, { epoch: old })).toBe(true);
    expect(me.runner.z).toBeCloseTo(38, 5);
    wait(1.2);
    take();
    step(0, 37.6, { epoch: old });
    wait(STEP);
    expect(take()).toContainEqual(expect.objectContaining({ type: "placed", who: me.who, epoch: me.epoch }));
    // Steps in the wrong order, or from the future, change nothing.
    expect(step(0, 37.5, { at: match.time + 60 })).toBe(true);
    expect(me.runner.z).toBeCloseTo(38, 5);
    expect(step(0, 37.7)).toBe(true);
    expect(me.runner.z).toBeCloseTo(37.7, 5);
    expect(step(0, 37.2, { at: match.time - 0.1 })).toBe(true);
    expect(me.runner.z).toBeCloseTo(37.7, 5);
  });

  it("goes on with a robot of the own team once it is a snowman, until the round is over", () => {
    const { match, until, attack, defence, me, snowIn } = joined();
    expect(match.steer(me.who, attack[1].who)).toBe(false);
    snowIn([me], defence[1]);
    expect(match.driven(me.who)).toBeNull();
    expect(match.steer(me.who, defence[2].who)).toBe(false);
    const robot = match.standing(0)[0];
    expect(match.steer(me.who, robot.who)).toBe(true);
    expect(match.driven(me.who)).toBe(robot);
    expect(match.isRobot(robot)).toBe(false);
    // What they do with it counts for them.
    snowIn([defence[3]], robot);
    expect(me.score.outs).toBe(1);
    expect(robot.score.outs).toBe(0);
    until("buying");
    expect(match.driven(me.who)).toBe(me);
    expect(match.isRobot(robot)).toBe(true);
  });

  it("comes into the middle of a round: at first the robot plays on, and one can take its place at once", () => {
    const { match, until } = quietMatch();
    until("playing");
    const late = match.enter({ key: "ola" })!;
    expect(match.driven(late.who)).toBeNull();
    expect(match.isRobot(late)).toBe(true);
    expect(match.steer(late.who, late.who)).toBe(true);
    expect(match.driven(late.who)).toBe(late);
    const other = match.enter({ key: "ela" })!;
    until("buying");
    expect(match.driven(other.who)).toBe(other);
  });
});
