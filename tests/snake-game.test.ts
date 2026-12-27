import { describe, expect, it } from "vitest";
import {
  FIELD,
  HUNT_SECONDS,
  POWERS,
  POWER_SECONDS,
  applyPower,
  beatsBoss,
  bossLinks,
  canUsePower,
  createRound,
  distance,
  finalPoints,
  headOf,
  hiddenPlace,
  linkCount,
  pointsForBoss,
  snakeRadius,
  stepSnakes,
  type Snake,
  type SnakeEvent,
  type SnakeState,
} from "@/lib/snake-game";
import { bossLook } from "@/components/snakes/boss-looks";
import { FIRST_SNAKE_PROGRESS, finishHunt, parseSnakeProgress } from "@/lib/snake-progress";
import { roundReward, upgradePrice } from "@/lib/wallet";
import { extraStartPoints, foodReach, speedFactor } from "@/lib/snake-upgrades";

const DT = 1 / 60;

/** A meadow with nothing on it but the player, heading right, whom anybody may eat. */
function emptyMeadow(points = 10): SnakeState {
  const state = createRound({ level: 1, seed: 3 });
  state.rivals = [];
  state.rocks = [];
  state.foods = Array.from({ length: 42 }, (_, i) => ({ id: 1000 + i, kind: "fruit", x: -26, z: -26, heading: 0 }));
  state.safeUntil = 0;
  resize(state.player, points);
  lay(state.player, 0, 0);
  return state;
}

function resize(snake: Snake, points: number): void {
  snake.points = points;
  snake.links = Array.from({ length: linkCount(points) }, () => ({ x: 0, z: 0 }));
}

/** Puts a snake down in a straight line, looking right. */
function lay(snake: Snake, x: number, z: number): void {
  snake.links = snake.links.map((_, i) => ({ x: x - i * 0.45, z }));
  snake.heading = snake.goal = 0;
}

function rivalAt(state: SnakeState, points: number, x: number, z: number): Snake {
  const rival: Snake = { ...state.player, id: state.nextId++, kind: "rival", thinking: 99, links: [] };
  resize(rival, points);
  lay(rival, x, z);
  state.rivals.push(rival);
  return rival;
}

function run(state: SnakeState, seconds: number): SnakeEvent[] {
  const events: SnakeEvent[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...stepSnakes(state, DT));
  return events;
}

/** A meadow on which the time is just up. */
function duelWith(points: number, level = 1): SnakeState {
  const state = emptyMeadow(points);
  state.level = level;
  state.bossNeeds = state.boss.points = pointsForBoss(level);
  state.time = HUNT_SECONDS - DT / 2;
  return state;
}

describe("snake game rules", () => {
  it("makes the snake longer with every bite", () => {
    const state = emptyMeadow(10);
    state.foods.push({ id: 1, kind: "fruit", x: 1.5, z: 0, heading: 0 });
    state.foods.push({ id: 2, kind: "coin", x: 2.5, z: 0, heading: 0 });
    const events = run(state, 0.6);
    expect(events.filter((e) => e.type === "ate")).toHaveLength(2);
    expect(state.player.points).toBe(13);
    expect(state.player.links).toHaveLength(linkCount(13));
  });

  it("lets the player eat a smaller snake wherever it is touched", () => {
    const state = emptyMeadow(10);
    rivalAt(state, 6, 4, 0);
    const events = run(state, 0.4);
    expect(events.filter((e) => e.type === "swallowed")).toHaveLength(1);
    expect(state.player.points).toBe(12);
    expect(state.rivals).toHaveLength(0);
  });

  it("costs a life and half the size to be eaten, and ends the round with the last life", () => {
    const state = emptyMeadow(20);
    const eatPlayer = () => {
      state.rivals = [];
      state.safeUntil = 0;
      const { x, z } = headOf(state.player);
      rivalAt(state, 40, x - 1, z);
      return stepSnakes(state, DT);
    };
    expect(eatPlayer().some((e) => e.type === "hatched")).toBe(true);
    expect([state.lives, state.player.points, state.status]).toEqual([2, 10, "playing"]);
    expect(state.safeUntil).toBeGreaterThan(state.time);
    eatPlayer();
    expect(eatPlayer().some((e) => e.type === "lost")).toBe(true);
    expect([state.lives, state.status]).toEqual([0, "lost"]);
  });
});

describe("the boss", () => {
  it("has ten points more on every level, and is longer, thicker and looks different", () => {
    expect([1, 2, 3, 4, 5, 10].map(pointsForBoss)).toEqual([10, 20, 30, 40, 50, 100]);
    const radius = (level: number) => snakeRadius({ kind: "boss", points: pointsForBoss(level) });
    for (let level = 1; level < 100; level++) {
      expect(radius(level + 1)).toBeGreaterThan(radius(level));
      expect(bossLinks(pointsForBoss(level + 1))).toBeGreaterThanOrEqual(bossLinks(pointsForBoss(level)));
    }
    expect(bossLinks(pointsForBoss(10))).toBeGreaterThan(bossLinks(pointsForBoss(1)) * 2);
    const looks = Array.from({ length: 66 }, (_, i) => JSON.stringify(bossLook(i + 1)));
    expect(new Set(looks).size).toBe(66);
  });

  it("strolls on the side of the player, outside of the meadow, and goes around with the player", () => {
    for (const level of [1, 12]) {
      const state = duelWith(1, level);
      state.time = 0;
      const boss = createRound({ level, seed: 1 });
      [state.boss, state.prowl] = [boss.boss, boss.prowl];
      for (const [x, z, side] of [[0, -20, "far"], [20, 0, "right"], [0, 20, "near"], [-20, 0, "left"]] as const) {
        let beside = 0;
        for (let i = 0; i < 14 * 60; i++) {
          state.safeUntil = 99;
          lay(state.player, x, z);
          const before = { ...headOf(state.boss) };
          stepSnakes(state, DT);
          const head = headOf(state.boss);
          expect(distance(before, head)).toBeLessThan(0.5);
          const out = { far: -head.z, right: head.x, near: head.z, left: -head.x }[side];
          if (out > FIELD && distance(head, { x, z }) < 24) beside++;
          for (const link of state.boss.links) {
            expect(Math.max(Math.abs(link.x), Math.abs(link.z))).toBeGreaterThan(FIELD + snakeRadius(state.boss));
          }
        }
        expect(beside / 60).toBeGreaterThan(6);
      }
      expect([state.duel, state.lives]).toEqual([null, 3]);
    }
  });

  it("is eaten by whoever has as many points when the time is up", () => {
    for (const [points, level] of [[10, 1], [200, 1], [100, 10], [400, 40]]) {
      const state = duelWith(points, level);
      const events = run(state, 0.1);
      expect(events.filter((e) => e.type === "bossCame")).toHaveLength(1);
      expect(state.duel).toMatchObject({ phase: "facing", won: true });
      expect(headOf(state.player).z).toBeGreaterThan(headOf(state.boss).z);
      const rest = run(state, 6).map((e) => e.type);
      expect(rest.filter((type) => type === "clashed")).toHaveLength(1);
      expect(rest.at(-1)).toBe("won");
      expect([state.status, finalPoints(state)]).toEqual(["won", points]);
    }
  });

  it("eats a smaller snake, which hops out again and still has its points in the end", () => {
    for (const [points, level] of [[9, 1], [5, 30], [299, 30]]) {
      const state = duelWith(points, level);
      const events = run(state, 6).map((e) => e.type);
      expect(events.slice(-2)).toEqual(["popped", "lost"]);
      expect([state.status, finalPoints(state)]).toEqual(["lost", points]);
      expect(state.player.links.length).toBeGreaterThan(3);
    }
  });

  it("keeps the winner on the meadow, however long the other one is", () => {
    for (const [points, level] of [[400, 30], [299, 30]]) {
      const state = duelWith(points, level);
      const { boss } = createRound({ level, seed: 1 });
      state.boss = boss;
      while (state.status === "playing") {
        stepSnakes(state, DT);
        if (!state.duel) continue;
        const { x, z } = headOf(state.duel.won ? state.player : state.boss);
        expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(FIELD);
      }
    }
  });

  it("cannot be tricked once the two stand face to face", () => {
    const state = duelWith(9);
    state.held.speed = state.held.swap = 1;
    run(state, 0.1);
    for (const power of POWERS) expect(canUsePower(state, power)).toBe(false);
    state.player.goal = 2;
    run(state, 0.5);
    expect(headOf(state.player).x).toBe(0);
  });

  it("does not come when the last life is lost before", () => {
    const state = emptyMeadow(20);
    state.lives = 1;
    rivalAt(state, 40, headOf(state.player).x - 1, 0);
    run(state, 0.1);
    expect([state.status, state.duel, finalPoints(state)]).toEqual(["lost", null, 20]);
  });
});

describe("snake game powers", () => {
  it("gives a power that was hidden behind a rock, on the side away from the camera", () => {
    const state = emptyMeadow(10);
    const rock = { id: 5, x: 0, z: 2, radius: 1.6, power: "magnet" as const, refill: 0 };
    state.rocks = [rock];
    expect(hiddenPlace(rock).z).toBeLessThan(rock.z - rock.radius);
    const events = run(state, 0.1);
    expect(events.some((e) => e.type === "power")).toBe(true);
    expect(state.held.magnet).toBe(1);
    expect(state.rocks[0].power).toBeNull();
  });

  it("pierces through a bigger snake, cuts it and protects the player", () => {
    const state = emptyMeadow(10);
    const rival = rivalAt(state, 40, 6, 0);
    state.held.pierce = 1;
    expect(applyPower(state, "pierce")).toBe(true);
    const events = run(state, 0.3);
    expect(events.some((e) => e.type === "cut")).toBe(true);
    expect(rival.points).toBeLessThan(40);
    expect(state.lives).toBe(3);
  });

  it("swaps sizes with a bigger snake, and is kept when there is none", () => {
    const state = emptyMeadow(10);
    state.held.swap = 1;
    rivalAt(state, 4, 12, 12);
    expect(applyPower(state, "swap")).toBe(false);
    expect(state.held.swap).toBe(1);
    const rival = rivalAt(state, 33, 12, -12);
    expect(applyPower(state, "swap")).toBe(true);
    expect([state.player.points, rival.points]).toEqual([33, 10]);
    expect(state.player.links).toHaveLength(linkCount(33));
    expect(rival.links).toHaveLength(linkCount(10));
  });

  it("keeps hypnotised snakes from eating", () => {
    const state = emptyMeadow(10);
    rivalAt(state, 40, -1, 0);
    state.held.hypnosis = 1;
    applyPower(state, "hypnosis");
    run(state, 0.3);
    expect(state.lives).toBe(3);
  });

  it("pulls food with the magnet and speeds the snake up", () => {
    const state = emptyMeadow(10);
    state.foods.push({ id: 1, kind: "fruit", x: 3, z: 6, heading: 0 });
    state.held.magnet = 1;
    applyPower(state, "magnet");
    run(state, 1);
    expect(state.player.points).toBe(11);

    const way = (fast: boolean) => {
      const other = emptyMeadow(10);
      other.held.speed = 1;
      if (fast) applyPower(other, "speed");
      run(other, 1);
      return headOf(other.player).x;
    };
    expect(way(true)).toBeGreaterThan(way(false) * 1.4);
  });

  it("can be used once per find and stops after its time", () => {
    const state = emptyMeadow(10);
    for (const power of POWERS) expect(canUsePower(state, power)).toBe(false);
    state.held.speed = 1;
    applyPower(state, "speed");
    expect(applyPower(state, "speed")).toBe(false);
    run(state, POWER_SECONDS.speed + 0.1);
    expect(state.active.speed).toBe(0);
  });
});

describe("snake upgrades", () => {
  it("makes every step of every upgrade count, however many there are", () => {
    for (let owned = 0; owned < 60; owned++) {
      expect(speedFactor(owned + 1)).toBeGreaterThan(speedFactor(owned));
      expect(extraStartPoints(owned + 1)).toBeGreaterThan(extraStartPoints(owned));
      expect(foodReach(owned + 1)).toBeGreaterThan(foodReach(owned));
    }
    expect(speedFactor(1000)).toBeLessThan(1.6);
  });

  it("changes the snake in the round", () => {
    const upgrades = { speed: 4, start: 5, reach: 6 };
    const state = createRound({ level: 1, seed: 1, upgrades });
    expect(state.player.points).toBe(createRound({ level: 1, seed: 1 }).player.points + 15);
    const near = emptyMeadow(10);
    near.upgrades = upgrades;
    near.foods.push({ id: 1, kind: "fruit", x: 2, z: 3, heading: 0 });
    run(near, 0.8);
    expect(near.player.points).toBe(11);
    expect(headOf(near.player).x).toBeGreaterThan(5.8);
  });
});

describe("snake rounds", () => {
  /** Whole rounds are played here, which takes a while on a busy computer. */
  const LONG = 30_000;
  const heading = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.z - a.z, b.x - a.x);

  /** Goes for the nearest food and away from bigger snakes. */
  function steer(state: SnakeState): void {
    const head = headOf(state.player);
    const closest = <T extends { x: number; z: number }>(items: T[]) =>
      items.sort((a, b) => distance(a, head) - distance(b, head))[0];
    const danger = closest(state.rivals.filter((rival) => rival.points > state.player.points).map(headOf));
    if (danger && distance(danger, head) < 4.5) state.player.goal = heading(danger, head);
    else state.player.goal = heading(head, closest([...state.foods]));
  }

  function play(level: number, seed: number, owned: number): SnakeState {
    const state = createRound({ level, seed, upgrades: { speed: owned, start: owned, reach: owned } });
    for (let i = 0; state.status === "playing"; i++) {
      if (i % 20 === 0 && !state.duel) steer(state);
      stepSnakes(state, DT);
      if (state.duel) continue;
      for (const snake of [state.player, ...state.rivals]) {
        if (Math.max(Math.abs(headOf(snake).x), Math.abs(headOf(snake).z)) >= FIELD) throw new Error("left the meadow");
        if (snake.links.length !== linkCount(snake.points)) throw new Error("wrong length");
      }
    }
    return state;
  }

  it("take a minute and a short duel, never less when they are won", { timeout: LONG }, () => {
    for (let seed = 1; seed <= 10; seed++) {
      const state = play(1, seed, 0);
      expect(state.status).toBe("won");
      expect(state.time).toBeGreaterThan(HUNT_SECONDS);
      expect(state.time).toBeLessThan(HUNT_SECONDS + 6);
    }
  });

  const wins = (level: number, owned: number) =>
    [1, 2, 3, 4, 5, 6].filter((seed) => play(level, seed, owned).status === "won").length;

  it("can be won on the first levels without upgrades", { timeout: LONG }, () => {
    expect(wins(5, 0)).toBeGreaterThanOrEqual(3);
  });

  it("can be won further up with the upgrades that the gold pays for", { timeout: LONG }, () => {
    // The gold of ten won levels buys four steps of everything, see `roundReward` and `upgradePrice`.
    let gold = 0;
    for (let level = 1; level <= 10; level++) gold += roundReward(level, true, 1).gold;
    expect(3 * [0, 1, 2, 3].reduce((sum, owned) => sum + upgradePrice(owned), 0)).toBeLessThan(gold);
    expect(wins(10, 4)).toBeGreaterThanOrEqual(3);
  });

  it("cannot be won on level 30 without upgrades", { timeout: LONG }, () => {
    expect(beatsBoss(30, Math.max(...[1, 2, 3].map((seed) => finalPoints(play(30, seed, 0)))))).toBe(false);
  });

  it("starts the same from the same seed", () => {
    const places = (seed: number) => createRound({ level: 2, seed }).foods;
    expect(places(9)).toEqual(places(9));
    expect(places(9)).not.toEqual(places(10));
  });
});

describe("snake progress", () => {
  const saved = { level: 4, best: 88, upgrades: { speed: 2, start: 5, reach: 1 } };

  it("starts anew when nothing usable is stored, and reads back what was saved", () => {
    for (const value of [null, "", [], { level: 0, best: -4, upgrades: "none" }]) {
      expect(parseSnakeProgress(value)).toEqual(FIRST_SNAKE_PROGRESS);
    }
    expect(parseSnakeProgress(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("goes up a level only with a win on the current one, and remembers the best round", () => {
    const round = { level: 4, points: 90, seconds: 64 };
    expect(finishHunt(saved, { ...round, won: true }).progress).toEqual({ ...saved, level: 5, best: 90 });
    expect(finishHunt(saved, { ...round, won: false }).progress).toEqual({ ...saved, best: 90 });
    expect(finishHunt(saved, { ...round, level: 2, points: 9, won: true }).progress).toEqual(saved);
  });

  it("believes in a win only with enough points and after the whole time", () => {
    const round = { level: 4, won: true, points: 40, seconds: 64 };
    expect(finishHunt(saved, round)).toMatchObject({ progress: { level: 5 }, reward: roundReward(4, true, 1) });
    for (const cheat of [{ ...round, points: 39 }, { ...round, seconds: 20 }]) {
      const { progress, reward } = finishHunt(saved, cheat);
      expect(progress.level).toBe(4);
      expect(reward).toEqual(roundReward(4, false, cheat.seconds / HUNT_SECONDS));
    }
  });
});
