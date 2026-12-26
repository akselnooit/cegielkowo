/**
 * Rules of the family snake game, free of any drawing so that they can be tested. The field is a square
 * around (0, 0) with x to the right and z towards the player's eyes. Every snake has points: they decide
 * how long it is and who eats whom. Headings are angles from the x axis towards z, times are in seconds.
 */

import { createRandom } from "@/lib/random";
import {
  NO_SNAKE_UPGRADES,
  extraStartPoints,
  foodReach,
  speedFactor,
  type SnakeUpgrades,
} from "@/lib/snake-upgrades";

export type PowerId = "pierce" | "swap" | "hypnosis" | "magnet" | "speed";
export type FoodKind = "fruit" | "coin" | "creature";

export const POWERS: readonly PowerId[] = ["pierce", "swap", "hypnosis", "magnet", "speed"];
export const FIELD = 27;
export const HUNT_SECONDS = 60;
export const FOOD_VALUE: Record<FoodKind, number> = { fruit: 1, coin: 2, creature: 3 };
/** Seconds a power works; swapping sizes happens at once. */
export const POWER_SECONDS: Record<PowerId, number> = {
  pierce: 7,
  swap: 0,
  hypnosis: 7,
  magnet: 9,
  speed: 6,
};

const PLAYER_SPEED = 6.6;
const BOSS_SPEED = 4.7;
const BOSS_FLIGHT_SPEED = 8;
const MAGNET_REACH = 9;
const FOOD_COUNT = 42;
const MAX_LINKS = 70;
/** Lives of the player in one round. Whoever is eaten hatches again, half as big. */
export const LIVES = 3;
const SMALLEST_START = 5;
const SAFE_HATCHING = 3;
const BOSS_REST = 1.7;
const ROCK_REFILL = 14;
const RIVAL_RETURN = 4;

export interface Point {
  x: number;
  z: number;
}

export interface Snake {
  id: number;
  /** A friend is the snake of somebody else, who only passes by: no rule of this file ever meets one. */
  kind: "player" | "rival" | "boss" | "friend";
  points: number;
  /** Head first. */
  links: Point[];
  heading: number;
  goal: number;
  /** Seconds until it looks around again. */
  thinking: number;
  /** Seconds it has been after the player; it loses interest after a while. */
  chasing: number;
  hearts: number;
  /** Seconds after a bite in which the boss runs and cannot be bitten again. */
  resting: number;
}

export interface Food extends Point {
  id: number;
  kind: FoodKind;
  heading: number;
}

export interface Rock extends Point {
  id: number;
  radius: number;
  power: PowerId | null;
  refill: number;
}

export type SnakeEvent =
  | { type: "ate"; at: Point; food: FoodKind }
  | { type: "power"; at: Point; power: PowerId }
  | { type: "used"; at: Point; power: PowerId }
  | { type: "swallowed"; at: Point; snake: Snake; gain: number }
  | { type: "cut"; at: Point; snake: Snake }
  | { type: "hatched"; at: Point }
  | { type: "bossCame"; at: Point }
  | { type: "bitten"; at: Point; hearts: number }
  | { type: "won" }
  | { type: "lost" };

export interface SnakeState {
  level: number;
  status: "playing" | "won" | "lost";
  time: number;
  player: Snake;
  rivals: Snake[];
  boss: Snake | null;
  upgrades: SnakeUpgrades;
  lives: number;
  /** Until this time nobody can eat the player: right after hatching. */
  safeUntil: number;
  /** Points the player needs before the boss can be bitten. */
  bossNeeds: number;
  bossHearts: number;
  foods: Food[];
  rocks: Rock[];
  held: Record<PowerId, number>;
  active: Record<PowerId, number>;
  returning: number[];
  nextId: number;
  random: () => number;
  /** What happened between two steps, such as a power being used. */
  pending: SnakeEvent[];
}

export interface RoundOptions {
  level: number;
  seed: number;
  upgrades?: SnakeUpgrades;
  /** The number of the meadow: the rocks stand in the same places for everybody with the same one. */
  course?: number;
  /** Friends begin side by side, each at a place of their own from 0 to 2. */
  place?: number;
}

/** From the middle of the meadow to where friends begin. */
const STARTS = [0, -3.4, 3.4];

/** Rivals get a little quicker from round to round, but never as quick as the player. */
function rivalSpeed(level: number): number {
  return Math.min(5.6, 4.2 + level * 0.12);
}

/** One heart more in every round. */
export function bossHearts(level: number): number {
  return 2 + level;
}

export function pointsForBoss(level: number): number {
  return 60 + level * 8;
}

export function linkCount(points: number): number {
  return Math.min(MAX_LINKS, 3 + points);
}

export function snakeRadius(snake: Pick<Snake, "points" | "kind">): number {
  return snake.kind === "boss" ? 1.05 : 0.42 + Math.min(0.4, snake.points * 0.005);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function headOf(snake: Snake): Point {
  return snake.links[0];
}

function headingTo(from: Point, to: Point): number {
  return Math.atan2(to.z - from.z, to.x - from.x);
}

/** The place behind a rock, on the side turned away from the camera. */
export function hiddenPlace(rock: Rock): Point {
  return { x: rock.x, z: rock.z - rock.radius - 0.4 };
}

function noPowers(): Record<PowerId, number> {
  return { pierce: 0, swap: 0, hypnosis: 0, magnet: 0, speed: 0 };
}

function between(state: SnakeState, low: number, high: number): number {
  return low + state.random() * (high - low);
}

function createSnake(state: SnakeState, kind: Snake["kind"], points: number, at: Point): Snake {
  const heading = Math.atan2(-at.z, -at.x || 0.01);
  const snake: Snake = {
    id: state.nextId++,
    kind,
    points,
    links: [],
    heading,
    goal: heading,
    thinking: 0,
    chasing: 0,
    hearts: 0,
    resting: 0,
  };
  const gap = snakeRadius(snake) * 1.05;
  const count = kind === "boss" ? 26 : linkCount(points);
  for (let i = 0; i < count; i++) {
    snake.links.push({
      x: at.x - Math.cos(heading) * gap * i,
      z: at.z - Math.sin(heading) * gap * i,
    });
  }
  return snake;
}

/** A free place on the field: clear of the rocks and, if asked, well away from the player. */
function freePlace(state: SnakeState, awayFromPlayer: number): Point {
  let place = { x: 0, z: 0 };
  for (let i = 0; i < 40; i++) {
    place = { x: between(state, -FIELD + 1.5, FIELD - 1.5), z: between(state, -FIELD + 1.5, FIELD - 1.5) };
    const clear = state.rocks.every((rock) => distance(rock, place) > rock.radius + 1);
    if (clear && distance(place, headOf(state.player)) >= awayFromPlayer) break;
  }
  return place;
}

function addFood(state: SnakeState, at?: Point): void {
  const roll = state.random();
  state.foods.push({
    ...(at ?? freePlace(state, 3)),
    id: state.nextId++,
    kind: at ? (roll < 0.5 ? "coin" : "fruit") : roll < 0.62 ? "fruit" : roll < 0.84 ? "coin" : "creature",
    heading: state.random() * Math.PI * 2,
  });
}

function pickPower(state: SnakeState): PowerId {
  // Powers the player does not hold yet come first, so all five turn up.
  const missing = POWERS.filter(
    (power) => state.held[power] === 0 && state.rocks.every((rock) => rock.power !== power)
  );
  const choice = missing.length > 0 ? missing : POWERS;
  return choice[Math.floor(state.random() * choice.length)];
}

function placeRocks(state: SnakeState, random: () => number): void {
  // One rock per cell of a loose grid, with the middle left free for the start.
  const cells = [-17, -1, 16];
  for (const cx of cells) {
    for (const cz of cells) {
      if (cx === -1 && cz === -1) continue;
      state.rocks.push({
        id: state.nextId++,
        x: cx - 3.5 + random() * 7,
        z: cz - 3.5 + random() * 7,
        radius: 1.5 + random() * 0.5,
        power: null,
        refill: 0,
      });
    }
  }
  for (const rock of state.rocks) {
    if (state.random() < 0.65) rock.power = pickPower(state);
    else rock.refill = between(state, 4, ROCK_REFILL);
  }
}

/** Rivals stop growing a little below what the boss takes, so the player can outgrow them all. */
function rivalLimit(state: SnakeState): number {
  return Math.round(state.bossNeeds * 0.85);
}

function addRival(state: SnakeState): void {
  const own = state.player.points;
  // Some are always small enough to eat, a few are bigger than the player.
  const points = state.random() < 0.67
    ? between(state, 2, Math.max(4, own * 0.85))
    : between(state, own + 2, own * 1.3 + 3 + state.level);
  state.rivals.push(
    createSnake(state, "rival", Math.round(Math.min(points, rivalLimit(state))), freePlace(state, state.time === 0 ? 17 : 13))
  );
}

export function createRound({ level, seed, upgrades = NO_SNAKE_UPGRADES, course, place = 0 }: RoundOptions): SnakeState {
  const state = {
    level,
    status: "playing",
    time: 0,
    rivals: [],
    boss: null,
    upgrades,
    lives: LIVES,
    safeUntil: SAFE_HATCHING,
    bossNeeds: pointsForBoss(level),
    bossHearts: bossHearts(level),
    foods: [],
    rocks: [],
    held: noPowers(),
    active: noPowers(),
    returning: [],
    nextId: 1,
    random: createRandom(seed),
    pending: [],
  } as Omit<SnakeState, "player"> as SnakeState;
  const points = SMALLEST_START + extraStartPoints(upgrades.start);
  state.player = createSnake(state, "player", points, { x: STARTS[place] ?? 0, z: 0 });
  state.player.heading = state.player.goal = -Math.PI / 2;
  placeRocks(state, course === undefined ? state.random : createRandom(course));
  for (let i = 0; i < FOOD_COUNT; i++) addFood(state);
  for (let i = 0; i < 6 + Math.min(level, 3); i++) addRival(state);
  return state;
}

/** The nearest snake whose size the player could take over. */
export function swapPartner(state: SnakeState): Snake | null {
  let best: Snake | null = null;
  for (const rival of state.rivals) {
    if (rival.points <= state.player.points) continue;
    if (!best || distance(headOf(rival), headOf(state.player)) < distance(headOf(best), headOf(state.player))) {
      best = rival;
    }
  }
  return best;
}

export function canUsePower(state: SnakeState, power: PowerId): boolean {
  if (state.status !== "playing" || state.held[power] === 0 || state.active[power] > 0) return false;
  return power !== "swap" || swapPartner(state) !== null;
}

export function applyPower(state: SnakeState, power: PowerId): boolean {
  if (!canUsePower(state, power)) return false;
  state.held[power]--;
  if (power === "swap") {
    const partner = swapPartner(state)!;
    const own = state.player.points;
    setPoints(state.player, partner.points);
    setPoints(partner, own);
    state.pending.push({ type: "used", power, at: { ...headOf(partner) } });
  } else {
    state.active[power] = POWER_SECONDS[power];
  }
  state.pending.push({ type: "used", power, at: { ...headOf(state.player) } });
  return true;
}

export function setPoints(snake: Snake, points: number): void {
  snake.points = Math.max(1, points);
  const count = linkCount(snake.points);
  if (snake.links.length > count) snake.links.length = count;
  while (snake.links.length < count) snake.links.push({ ...snake.links[snake.links.length - 1] });
}

function turnTowards(snake: Snake, rate: number, dt: number): void {
  const way = Math.atan2(Math.sin(snake.goal - snake.heading), Math.cos(snake.goal - snake.heading));
  snake.heading += Math.sign(way) * Math.min(Math.abs(way), rate * dt);
}

function pushOut(point: Point, from: Point, reach: number): boolean {
  const gap = distance(point, from);
  if (gap >= reach) return false;
  const angle = gap > 0.001 ? headingTo(from, point) : 0;
  point.x = from.x + Math.cos(angle) * reach;
  point.z = from.z + Math.sin(angle) * reach;
  return true;
}

function moveSnake(state: SnakeState, snake: Snake, speed: number, turnRate: number, dt: number): void {
  turnTowards(snake, turnRate, dt);
  const head = headOf(snake);
  const radius = snakeRadius(snake);
  head.x += Math.cos(snake.heading) * speed * dt;
  head.z += Math.sin(snake.heading) * speed * dt;
  for (const rock of state.rocks) {
    if (pushOut(head, rock, rock.radius + radius * 0.8) && snake.kind !== "player") {
      // Slide on around the rock instead of leaning on it.
      snake.goal = headingTo(rock, head) + (Math.PI / 2) * (snake.id % 2 === 0 ? 1 : -1);
      snake.thinking = Math.max(snake.thinking, 0.35);
    }
  }
  const edge = FIELD - radius;
  head.x = Math.min(edge, Math.max(-edge, head.x));
  head.z = Math.min(edge, Math.max(-edge, head.z));
  followHead(snake);
}

/** Pulls the body after the head, every link as far behind the one before it as it was. */
export function followHead(snake: Snake): void {
  const gap = snakeRadius(snake) * 1.05;
  for (let i = 1; i < snake.links.length; i++) {
    const link = snake.links[i];
    const before = snake.links[i - 1];
    const far = distance(link, before);
    if (far <= gap) continue;
    link.x = before.x + ((link.x - before.x) / far) * gap;
    link.z = before.z + ((link.z - before.z) / far) * gap;
  }
}

function touches(head: Point, reach: number, snake: Snake): number {
  const radius = snakeRadius(snake);
  // Links follow each other at a fixed gap, so a head this far away cannot touch any of them.
  if (distance(head, snake.links[0]) > reach + radius * (snake.links.length * 1.1 + 2)) return -1;
  for (let i = 0; i < snake.links.length; i++) {
    if (distance(head, snake.links[i]) < reach + radius * 0.8) return i;
  }
  return -1;
}

function nearest<T extends Point>(from: Point, items: readonly T[], limit: number): T | null {
  let best: T | null = null;
  let bestGap = limit;
  for (const item of items) {
    const gap = distance(from, item);
    if (gap < bestGap) {
      best = item;
      bestGap = gap;
    }
  }
  return best;
}

function thinkRival(state: SnakeState, rival: Snake, dt: number): void {
  rival.thinking -= dt;
  if (rival.thinking > 0) return;
  rival.thinking = between(state, 0.3, 0.6);
  const head = headOf(rival);
  const others = [state.player, ...state.rivals].filter((snake) => snake !== rival);
  const danger = others.find(
    (snake) => snake.points > rival.points && distance(headOf(snake), head) < 3.6
  );
  if (danger) {
    rival.goal = headingTo(headOf(danger), head) + between(state, -0.5, 0.5);
    return;
  }
  const sight = 5.6 + Math.min(state.level, 8) * 0.35;
  const prey = others.find((snake) => {
    if (snake.points >= rival.points || distance(headOf(snake), head) > sight) return false;
    return snake.kind !== "player" || (rival.chasing < 3 && !isSafe(state));
  });
  if (prey) {
    rival.goal = headingTo(head, headOf(prey));
    // After a chase it needs a rest, which gives the player a way out.
    if (prey.kind === "player" && (rival.chasing += rival.thinking) >= 3) rival.chasing = 9;
    return;
  }
  rival.chasing = Math.max(0, rival.chasing - rival.thinking);
  const food = nearest(head, state.foods, 14);
  rival.goal = food ? headingTo(head, food) : headingTo(head, { x: 0, z: 0 });
}

/** How fast the snake of the player is right now. */
export function playerSpeed(state: SnakeState): number {
  return PLAYER_SPEED * speedFactor(state.upgrades.speed) * (state.active.speed > 0 ? 1.6 : 1);
}

/** Whether nobody can eat the player right now. */
export function isSafe(state: SnakeState): boolean {
  return state.time < state.safeUntil || state.active.pierce > 0;
}

/** Whether the player has what it takes to bite the boss. */
export function readyForBoss(state: SnakeState): boolean {
  return state.player.points >= state.bossNeeds;
}

function moveBoss(state: SnakeState, boss: Snake, dt: number): void {
  boss.resting = Math.max(0, boss.resting - dt);
  boss.thinking -= dt;
  const head = headOf(boss);
  const player = headOf(state.player);
  if (boss.thinking <= 0) {
    boss.thinking = 0.35;
    if (boss.resting > 0) {
      const away = headingTo(player, head);
      const wall = Math.max(Math.abs(head.x), Math.abs(head.z)) > FIELD - 5;
      boss.goal = wall ? headingTo(head, { x: 0, z: 0 }) : away;
    } else if (readyForBoss(state)) {
      boss.goal += between(state, -0.9, 0.9);
      if (Math.max(Math.abs(head.x), Math.abs(head.z)) > FIELD - 5) boss.goal = headingTo(head, { x: 0, z: 0 });
    } else {
      // It comes for the player, but takes a breath now and then.
      boss.goal =
        Math.floor(state.time) % 9 < 6 ? headingTo(head, player) : headingTo(player, head);
    }
  }
  const speed = boss.resting > 0 ? BOSS_FLIGHT_SPEED : BOSS_SPEED;
  moveSnake(state, boss, speed, 2.6, dt);
}

function moveFood(state: SnakeState, dt: number): void {
  const head = headOf(state.player);
  const reach = Math.max(state.active.magnet > 0 ? MAGNET_REACH : 0, foodReach(state.upgrades.reach));
  for (const food of state.foods) {
    const gap = distance(food, head);
    if (gap < reach) {
      const step = Math.min(gap, 11 * dt);
      const way = headingTo(food, head);
      food.x += Math.cos(way) * step;
      food.z += Math.sin(way) * step;
    } else if (food.kind === "creature") {
      food.x += Math.cos(food.heading) * 1.1 * dt;
      food.z += Math.sin(food.heading) * 1.1 * dt;
      const wall = Math.max(Math.abs(food.x), Math.abs(food.z)) > FIELD - 1.2;
      if (wall || state.rocks.some((rock) => pushOut(food, rock, rock.radius + 0.4))) {
        food.heading = headingTo(food, { x: 0, z: 0 }) + between(state, -1, 1);
      }
    }
  }
}

function eatFood(state: SnakeState, events: SnakeEvent[]): void {
  const eaten = new Set<number>();
  for (const snake of [state.player, ...state.rivals]) {
    const head = headOf(snake);
    const reach = snakeRadius(snake) + (snake.kind === "player" ? 0.55 : 0.35);
    for (const food of state.foods) {
      if (eaten.has(food.id) || distance(head, food) > reach) continue;
      eaten.add(food.id);
      if (snake.kind === "player") {
        setPoints(snake, snake.points + FOOD_VALUE[food.kind]);
        events.push({ type: "ate", at: { x: food.x, z: food.z }, food: food.kind });
      } else if (snake.points < rivalLimit(state)) {
        setPoints(snake, snake.points + 1);
      }
    }
  }
  if (eaten.size === 0) return;
  state.foods = state.foods.filter((food) => !eaten.has(food.id));
  while (state.foods.length < FOOD_COUNT) addFood(state);
}

function findPowers(state: SnakeState, dt: number, events: SnakeEvent[]): void {
  const head = headOf(state.player);
  for (const rock of state.rocks) {
    if (rock.power) {
      const place = hiddenPlace(rock);
      if (distance(head, place) > snakeRadius(state.player) + 0.75) continue;
      state.held[rock.power]++;
      events.push({ type: "power", power: rock.power, at: place });
      rock.power = null;
      rock.refill = ROCK_REFILL;
    } else {
      rock.refill -= dt;
      if (rock.refill <= 0) rock.power = pickPower(state);
    }
  }
}

function cutSnake(state: SnakeState, snake: Snake, at: number, events: SnakeEvent[]): void {
  // Always leave the head with a bit of body, and always take something off.
  const keep = Math.min(snake.links.length - 2, Math.max(3, at));
  if (keep < 3) return;
  const place = { ...snake.links[Math.min(at, snake.links.length - 1)] };
  const lost = snake.links.slice(keep);
  const share = keep / snake.links.length;
  for (let i = 0; i < Math.min(12, lost.length); i++) {
    addFood(state, { ...lost[Math.floor((i * lost.length) / Math.min(12, lost.length))] });
  }
  setPoints(snake, Math.floor(snake.points * share));
  events.push({ type: "cut", at: place, snake });
}

function loseLife(state: SnakeState, events: SnakeEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.status = "lost";
    events.push({ type: "lost" });
    return;
  }
  const points = Math.max(SMALLEST_START, Math.floor(state.player.points / 2));
  events.push({ type: "hatched", at: { ...headOf(state.player) } });
  setPoints(state.player, points);
  state.safeUntil = state.time + SAFE_HATCHING;
}

function meet(state: SnakeState, events: SnakeEvent[]): void {
  const { player } = state;
  const head = headOf(player);
  const reach = snakeRadius(player);
  const swallowed = new Set<number>();
  const hypnotised = state.active.hypnosis > 0;

  for (const rival of state.rivals) {
    const touched = touches(head, reach, rival);
    if (touched >= 0 && player.points > rival.points) {
      const gain = Math.min(6, Math.max(2, Math.round(rival.points / 3)));
      swallowed.add(rival.id);
      setPoints(player, player.points + gain);
      events.push({ type: "swallowed", at: { ...headOf(rival) }, snake: rival, gain });
      continue;
    }
    if (touched >= 0 && rival.points > player.points) {
      if (state.active.pierce > 0) {
        cutSnake(state, rival, touched, events);
        continue;
      }
      const link = rival.links[touched];
      if (touched > 0) pushOut(head, link, reach + snakeRadius(rival) * 0.8);
    }
    if (rival.points > player.points && !hypnotised && !isSafe(state)) {
      if (touches(headOf(rival), snakeRadius(rival) * 0.8, player) >= 0) {
        loseLife(state, events);
        if (state.status === "lost") return;
      }
    }
  }

  if (!hypnotised) {
    for (const eater of state.rivals) {
      if (swallowed.has(eater.id)) continue;
      for (const prey of state.rivals) {
        if (prey === eater || swallowed.has(prey.id) || eater.points <= prey.points) continue;
        if (touches(headOf(eater), snakeRadius(eater) * 0.6, prey) < 0) continue;
        swallowed.add(prey.id);
        setPoints(eater, Math.min(rivalLimit(state), eater.points + Math.round(prey.points / 4)));
      }
    }
  }
  if (swallowed.size > 0) {
    state.rivals = state.rivals.filter((rival) => !swallowed.has(rival.id));
    for (let i = 0; i < swallowed.size; i++) state.returning.push(RIVAL_RETURN + i);
  }

  const { boss } = state;
  if (!boss) return;
  if (readyForBoss(state)) {
    if (boss.resting > 0 || touches(head, reach, boss) < 0) return;
    boss.hearts--;
    boss.resting = BOSS_REST;
    boss.thinking = 0;
    boss.links.length = Math.max(8, boss.links.length - 2);
    events.push({ type: "bitten", at: { ...headOf(boss) }, hearts: boss.hearts });
    if (boss.hearts <= 0) {
      state.status = "won";
      events.push({ type: "won" });
    }
  } else if (!hypnotised && !isSafe(state) && touches(headOf(boss), snakeRadius(boss) * 0.8, player) >= 0) {
    loseLife(state, events);
  }
}

/** Moves the game on by `dt` seconds and tells what happened, for the picture and the sounds. */
export function stepSnakes(state: SnakeState, dt: number): SnakeEvent[] {
  const events = state.pending.splice(0);
  if (state.status !== "playing") return events;
  state.time += dt;
  for (const power of POWERS) state.active[power] = Math.max(0, state.active[power] - dt);

  moveSnake(state, state.player, playerSpeed(state), 6.5, dt);
  const hypnotised = state.active.hypnosis > 0;
  for (const rival of state.rivals) {
    if (hypnotised) {
      // They only turn on the spot, slowly and dizzily.
      rival.goal = rival.heading + 1.2;
      moveSnake(state, rival, 0.8, 2.4, dt);
    } else {
      thinkRival(state, rival, dt);
      moveSnake(state, rival, rivalSpeed(state.level), 3.2, dt);
    }
  }
  if (state.boss) {
    if (hypnotised) {
      state.boss.goal = state.boss.heading + 1.2;
      state.boss.resting = Math.max(0, state.boss.resting - dt);
      moveSnake(state, state.boss, 0.8, 2, dt);
    } else {
      moveBoss(state, state.boss, dt);
    }
  } else if (state.time >= HUNT_SECONDS) {
    const { x, z } = headOf(state.player);
    const place = { x: x > 0 ? -FIELD + 3 : FIELD - 3, z: z > 0 ? -FIELD + 3 : FIELD - 3 };
    state.boss = createSnake(state, "boss", state.bossNeeds, place);
    state.boss.hearts = state.bossHearts;
    events.push({ type: "bossCame", at: place });
  }

  moveFood(state, dt);
  eatFood(state, events);
  findPowers(state, dt, events);
  meet(state, events);

  state.returning = state.returning.map((left) => left - dt);
  for (const left of state.returning) if (left <= 0) addRival(state);
  state.returning = state.returning.filter((left) => left > 0);
  return events;
}
