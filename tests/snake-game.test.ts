import { describe, expect, it } from "vitest";
import {
  POWERS,
  POWER_SECONDS,
  applyPower,
  bossHearts,
  canUsePower,
  createRound,
  distance,
  headOf,
  hiddenPlace,
  linkCount,
  pointsForBoss,
  stepSnakes,
  type Snake,
  type SnakeEvent,
  type SnakeState,
} from "@/lib/snake-game";
import { FIRST_SNAKE_PROGRESS, finishHunt, parseSnakeProgress } from "@/lib/snake-progress";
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

function bossAt(state: SnakeState, x: number, z: number): Snake {
  const boss = rivalAt(state, state.bossNeeds, x, z);
  state.rivals = [];
  boss.kind = "boss";
  boss.hearts = state.bossHearts;
  state.boss = boss;
  return boss;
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

  it("brings the boss after the hunt, with one heart more in every round", () => {
    const state = emptyMeadow(10);
    state.time = 59.9;
    expect(run(state, 0.3).some((e) => e.type === "bossCame")).toBe(true);
    expect(state.boss?.hearts).toBe(3);
    for (let level = 1; level < 30; level++) {
      expect(bossHearts(level + 1) - bossHearts(level)).toBe(1);
      expect(pointsForBoss(level + 1)).toBeGreaterThan(pointsForBoss(level));
    }
  });

  it("lets the boss be bitten only with enough points, one heart at a time", () => {
    const small = emptyMeadow(10);
    small.safeUntil = 99;
    bossAt(small, 3, 0);
    expect(run(small, 0.3).some((e) => e.type === "bitten")).toBe(false);

    const state = emptyMeadow(pointsForBoss(1));
    bossAt(state, 3, 0);
    expect(run(state, 0.3).filter((e) => e.type === "bitten")).toHaveLength(1);
    expect(state.boss?.hearts).toBe(2);
    for (let i = 0; i < 2; i++) {
      state.boss!.resting = 0;
      lay(state.boss!, headOf(state.player).x + 1, headOf(state.player).z);
      run(state, 0.05);
    }
    expect(state.status).toBe("won");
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
  const heading = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.z - a.z, b.x - a.x);

  /** Goes for the nearest food, away from bigger snakes and for the boss once it is big enough. */
  function steer(state: SnakeState): void {
    const head = headOf(state.player);
    const ready = state.player.points >= state.bossNeeds;
    const closest = <T extends { x: number; z: number }>(items: T[]) =>
      items.sort((a, b) => distance(a, head) - distance(b, head))[0];
    const danger = closest([
      ...state.rivals.filter((rival) => rival.points > state.player.points).map(headOf),
      ...(state.boss && !ready ? [headOf(state.boss)] : []),
    ]);
    if (danger && distance(danger, head) < 4.5) state.player.goal = heading(danger, head);
    else if (state.boss && ready) state.player.goal = heading(head, state.boss.links[4]);
    else state.player.goal = heading(head, closest([...state.foods]));
  }

  it("can be won by a careful player, and keeps everybody on the meadow", () => {
    let won = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const state = createRound({ level: 1, seed });
      for (let i = 0; state.status === "playing" && i < 60 * 150; i++) {
        if (i % 20 === 0) steer(state);
        stepSnakes(state, DT);
      }
      if (state.status === "won") won++;
      for (const snake of [state.player, ...state.rivals]) {
        expect(Math.max(Math.abs(headOf(snake).x), Math.abs(headOf(snake).z))).toBeLessThan(27);
        expect(snake.links).toHaveLength(linkCount(snake.points));
      }
    }
    expect(won).toBeGreaterThanOrEqual(7);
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
    const round = { level: 4, points: 90, seconds: 30 };
    expect(finishHunt(saved, { ...round, won: true }).progress).toEqual({ ...saved, level: 5, best: 90 });
    expect(finishHunt(saved, { ...round, won: false }).progress).toEqual({ ...saved, best: 90 });
    expect(finishHunt(saved, { ...round, level: 2, points: 9, won: true }).progress).toEqual(saved);
  });
});
