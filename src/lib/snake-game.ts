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
/** How far from the middle the boss crawls: outside of the hedge, where nobody can meet it. */
export const BOSS_PATH = FIELD + 4;
const PATH_CORNER = 7;
const PATH_STRAIGHT = (BOSS_PATH - PATH_CORNER) * 2;
const PATH_SIDE = PATH_STRAIGHT + (PATH_CORNER * Math.PI) / 2;
const PATH_LENGTH = PATH_SIDE * 4;
/** The trail of the boss has a place at least this often. */
const TRAIL_STEP = 0.4;
/** It turns round into a second lane further out, so that it never crawls over itself. */
const LANE = 3.4;
const BOSS_SPEED = 24;
/** Beside the player it takes its time, so that both can have a good look at each other. */
const BOSS_STROLL = 5;
const BOSS_PUSH = 12;
/** How far it strolls past the player before it turns round. */
const STROLL = 8;
/** Seconds until it looks again on which side the player is. */
const BOSS_LOOK = 1;
/** The camera sees further to the far side, so the boss likes to be there. */
const FAR_SIDE_BONUS = 8;
const MAGNET_REACH = 9;
const FOOD_COUNT = 42;
const MAX_LINKS = 70;
/** Lives of the player in one round. Whoever is eaten hatches again, half as big. */
export const LIVES = 3;
const SMALLEST_START = 5;
const SAFE_HATCHING = 3;
const ROCK_REFILL = 14;
/** The first bosses are so small that rivals below them would be no danger at all. */
const SMALLEST_RIVAL_LIMIT = 20;
const RIVAL_RETURN = 4;

/** The duel: both look at each other, rush together, and the bigger one eats the other. */
const DUEL_GAP = 5.5;
/** No further from the middle than this does the winner follow a long snake. */
const DUEL_EDGE = FIELD - 4;
const FACING_SECONDS = 1.8;
const RUSH = 26;
const EATING_SECONDS = 1.6;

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
}

/** The boss on its way around the meadow. */
export interface Prowl {
  /** How far along the way it is, see `pathPlace`. */
  way: number;
  speed: number;
  direction: 1 | -1;
  /** How far outside of the way, for turning round. */
  lane: number;
  /** The place on the way that is closest to the player. */
  goal: number;
  /** Where the head has been, the latest place first: the body goes the same way. */
  trail: Point[];
}

export interface Duel {
  phase: "facing" | "rushing" | "eating" | "over";
  /** Seconds since this phase began. */
  time: number;
  won: boolean;
  /** What the player brought to the duel; it counts for the round, whatever is left of the snake. */
  points: number;
  /** Links of the loser when the eating began. */
  links: number;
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
  /** The time is up, and the two stand face to face. */
  | { type: "bossCame"; at: Point }
  | { type: "clashed"; at: Point }
  | { type: "munch"; at: Point; snake: Snake }
  /** Nobody stays eaten: a small snake hops out again. */
  | { type: "popped"; at: Point }
  | { type: "won" }
  | { type: "lost" };

export interface SnakeState {
  level: number;
  status: "playing" | "won" | "lost";
  time: number;
  player: Snake;
  rivals: Snake[];
  /** It crawls around the meadow until the time is up. */
  boss: Snake;
  prowl: Prowl;
  duel: Duel | null;
  upgrades: SnakeUpgrades;
  lives: number;
  /** Until this time nobody can eat the player: right after hatching. */
  safeUntil: number;
  /** The points of the boss. Whoever has as many when the time is up eats it. */
  bossNeeds: number;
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

/** Ten more on every level: easy to count for children, and about what the upgrades of a level bring. */
export function pointsForBoss(level: number): number {
  return level * 10;
}

/** Whether a snake with so many points eats the boss of a level. */
export function beatsBoss(level: number, points: number): boolean {
  return points >= pointsForBoss(level);
}

export function linkCount(points: number): number {
  return Math.min(MAX_LINKS, 3 + points);
}

/** The boss grows longer and thicker with every level. */
export function bossLinks(points: number): number {
  return Math.min(60, 14 + Math.round(points * 0.3));
}

export function snakeRadius(snake: Pick<Snake, "points" | "kind">): number {
  if (snake.kind === "boss") return 0.85 + (0.85 * snake.points) / (snake.points + 100);
  return 0.42 + Math.min(0.4, snake.points * 0.005);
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
  };
  const gap = snakeRadius(snake) * 1.05;
  const count = kind === "boss" ? bossLinks(points) : linkCount(points);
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

/** Rivals stop growing a little below the boss, so the player can outgrow them all. */
function rivalLimit(state: SnakeState): number {
  return Math.max(SMALLEST_RIVAL_LIMIT, Math.round(state.bossNeeds * 0.85));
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
    duel: null,
    upgrades,
    lives: LIVES,
    safeUntil: SAFE_HATCHING,
    bossNeeds: pointsForBoss(level),
    foods: [],
    rocks: [],
    held: noPowers(),
    active: noPowers(),
    returning: [],
    nextId: 1,
    random: createRandom(seed),
    pending: [],
  } as Omit<SnakeState, "player" | "boss" | "prowl"> as SnakeState;
  const points = SMALLEST_START + extraStartPoints(upgrades.start);
  state.player = createSnake(state, "player", points, { x: STARTS[place] ?? 0, z: 0 });
  state.player.heading = state.player.goal = -Math.PI / 2;
  state.boss = createSnake(state, "boss", state.bossNeeds, { x: 0, z: 0 });
  state.prowl = startProwl(state.boss);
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
  if (state.status !== "playing" || state.duel || state.held[power] === 0 || state.active[power] > 0) return false;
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

/** Whether the player has what it takes to eat the boss. */
export function readyForBoss(state: SnakeState): boolean {
  return beatsBoss(state.level, finalPoints(state));
}

/**
 * A place on the way around the meadow, a square with round corners, and the direction there. It starts at
 * the far left corner and goes to the right along the far side first.
 */
export function pathPlace(way: number): Point & { heading: number } {
  const along = ((way % PATH_LENGTH) + PATH_LENGTH) % PATH_LENGTH;
  const turns = Math.floor(along / PATH_SIDE);
  const rest = along - turns * PATH_SIDE;
  const angle = Math.max(0, rest - PATH_STRAIGHT) / PATH_CORNER;
  const x = -BOSS_PATH + PATH_CORNER + Math.min(rest, PATH_STRAIGHT) + Math.sin(angle) * PATH_CORNER;
  const z = -BOSS_PATH + (1 - Math.cos(angle)) * PATH_CORNER;
  const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turns];
  return { x: x * cos - z * sin, z: x * sin + z * cos, heading: angle + (turns * Math.PI) / 2 };
}

/** The place on the way around that is closest to somebody on the meadow. */
function wayBeside({ x, z }: Point): number {
  const gaps = [FIELD + z - FAR_SIDE_BONUS, FIELD - x, FIELD - z, FIELD + x];
  const side = gaps.indexOf(Math.min(...gaps));
  const along = [x, z, -x, -z][side] + PATH_STRAIGHT / 2;
  return side * PATH_SIDE + Math.min(PATH_STRAIGHT, Math.max(0, along));
}

/** Where the boss is, winding from side to side a little. */
function prowlPlace(way: number, lane: number): Point {
  const { x, z, heading } = pathPlace(way);
  const out = lane + Math.sin(way * 0.55) * 0.5;
  return { x: x + Math.sin(heading) * out, z: z - Math.cos(heading) * out };
}

/** Lays the body of the boss along the way its head has come. */
function followTrail(boss: Snake, trail: Point[]): void {
  const gap = snakeRadius(boss) * 1.05;
  let at = 0;
  // Length of the trail up to its piece number `at`.
  let before = 0;
  for (let i = 0; i < boss.links.length; i++) {
    let piece = distance(trail[at], trail[at + 1]);
    while (before + piece < i * gap && at < trail.length - 2) {
      before += piece;
      at++;
      piece = distance(trail[at], trail[at + 1]);
    }
    const share = piece > 0 ? Math.min(1, (i * gap - before) / piece) : 0;
    boss.links[i].x = trail[at].x + (trail[at + 1].x - trail[at].x) * share;
    boss.links[i].z = trail[at].z + (trail[at + 1].z - trail[at].z) * share;
  }
  trail.length = Math.min(trail.length, at + 3);
}

/** It begins in front of the player, with its body already laid out along the way. */
function startProwl(boss: Snake): Prowl {
  const way = PATH_STRAIGHT / 2;
  const long = (boss.links.length + 1) * snakeRadius(boss) * 1.05;
  const trail = Array.from({ length: Math.ceil(long / TRAIL_STEP) + 2 }, (_, i) => prowlPlace(way - i * TRAIL_STEP, 0));
  followTrail(boss, trail);
  boss.heading = boss.goal = 0;
  return { way, speed: BOSS_STROLL, direction: 1, lane: 0, goal: way, trail };
}

/** It keeps to the side where the player is and strolls up and down there, outside of the hedge. */
function moveBoss(state: SnakeState, dt: number): void {
  const { boss, prowl } = state;
  boss.thinking -= dt;
  if (boss.thinking <= 0) {
    boss.thinking = BOSS_LOOK;
    prowl.goal = wayBeside(headOf(state.player));
  }
  // How far it is past the player, the shorter way around.
  const past = prowl.way - prowl.goal - PATH_LENGTH * Math.round((prowl.way - prowl.goal) / PATH_LENGTH);
  if (Math.abs(past) > STROLL) prowl.direction = past > 0 ? -1 : 1;
  const wanted = prowl.direction * (Math.abs(past) > STROLL * 1.6 ? BOSS_SPEED : BOSS_STROLL);
  prowl.speed += Math.sign(wanted - prowl.speed) * Math.min(BOSS_PUSH * dt, Math.abs(wanted - prowl.speed));
  const lane = prowl.direction > 0 ? 0 : LANE;
  prowl.lane += Math.sign(lane - prowl.lane) * Math.min(BOSS_STROLL * dt, Math.abs(lane - prowl.lane));
  prowl.way += prowl.speed * dt;

  const place = prowlPlace(prowl.way, prowl.lane);
  const last = headOf(boss);
  if (distance(last, place) > 0.001) boss.goal = headingTo(last, place);
  turnTowards(boss, 9, dt);
  // The first place of the trail goes along with the head until there is room for another one.
  prowl.trail[0] = place;
  if (distance(place, prowl.trail[1]) > TRAIL_STEP) prowl.trail.unshift({ ...place });
  followTrail(boss, prowl.trail);
}

/** Lays a snake down in bends behind its head, so that a long one still fits into the picture. */
function layInBends(snake: Snake, at: Point, heading: number): void {
  const gap = snakeRadius(snake) * 1.05;
  snake.heading = snake.goal = heading;
  let { x, z } = at;
  snake.links = snake.links.map((_, i) => {
    const link = { x, z };
    const way = heading + Math.sin((i / 14) * Math.PI * 2) * 1.8;
    x -= Math.cos(way) * gap;
    z -= Math.sin(way) * gap;
    return link;
  });
}

function startDuel(state: SnakeState, events: SnakeEvent[]): void {
  const { player, boss } = state;
  state.duel = { phase: "facing", time: 0, won: readyForBoss(state), points: player.points, links: 0 };
  // Everything else makes room for the two.
  state.rivals = [];
  state.returning = [];
  state.foods = [];
  state.rocks = [];
  state.active = noPowers();
  state.safeUntil = 0;
  layInBends(player, { x: 0, z: DUEL_GAP }, -Math.PI / 2);
  layInBends(boss, { x: 0, z: -DUEL_GAP }, Math.PI / 2);
  events.push({ type: "bossCame", at: { ...headOf(boss) } });
}

/** The end of a round. Nobody steers any more: only the points of the two decide. */
function stepDuel(state: SnakeState, duel: Duel, dt: number, events: SnakeEvent[]): void {
  const { player, boss } = state;
  const [winner, loser] = duel.won ? [player, boss] : [boss, player];
  duel.time += dt;
  if (duel.phase === "facing") {
    if (duel.time < FACING_SECONDS) return;
    duel.phase = "rushing";
    duel.time = 0;
  } else if (duel.phase === "rushing") {
    const heads = [headOf(player), headOf(boss)];
    const left = distance(heads[0], heads[1]) - snakeRadius(player) - snakeRadius(boss);
    const step = Math.min(left / 2, RUSH * duel.time * dt);
    for (const snake of [player, boss]) {
      headOf(snake).z += Math.sin(snake.heading) * step;
      followHead(snake);
    }
    if (left / 2 > step) return;
    duel.phase = "eating";
    duel.time = 0;
    duel.links = loser.links.length;
    events.push({ type: "clashed", at: { x: 0, z: (heads[0].z + heads[1].z) / 2 } });
  } else if (duel.phase === "eating") {
    // The winner crawls along the loser and takes it in, link by link.
    const keep = Math.max(1, Math.ceil(duel.links * (1 - duel.time / EATING_SECONDS)));
    while (loser.links.length > keep) {
      events.push({ type: "munch", at: loser.links.shift()!, snake: loser });
    }
    const head = headOf(winner);
    const next = headOf(loser);
    // The winner stays on the meadow; whatever lies further out is pulled in to it.
    const pull = Math.max(0, Math.abs(next.z) - DUEL_EDGE) * Math.sign(next.z);
    for (const link of loser.links) link.z -= pull;
    const far = distance(head, next);
    if (far > 0.05) {
      winner.goal = headingTo(head, next);
      turnTowards(winner, 9, dt);
      const step = Math.min(far, ((duel.links * snakeRadius(loser) * 1.05) / EATING_SECONDS + 4) * dt);
      head.x += ((next.x - head.x) / far) * step;
      head.z += ((next.z - head.z) / far) * step;
      followHead(winner);
    }
    if (duel.time < EATING_SECONDS) return;
    duel.phase = "over";
    if (!duel.won) {
      setPoints(player, SMALLEST_START);
      const side = head.x > 0 ? -1 : 1;
      layInBends(player, { x: head.x + side * 4.5, z: head.z + 1 }, side > 0 ? 0 : Math.PI);
      events.push({ type: "popped", at: { ...headOf(player) } });
    }
    state.status = duel.won ? "won" : "lost";
    events.push({ type: state.status });
  }
}

/** The points a round counts with. */
export function finalPoints(state: SnakeState): number {
  return state.duel?.points ?? state.player.points;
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
}

/** Moves the game on by `dt` seconds and tells what happened, for the picture and the sounds. */
export function stepSnakes(state: SnakeState, dt: number): SnakeEvent[] {
  const events = state.pending.splice(0);
  if (state.status !== "playing") return events;
  state.time += dt;
  if (state.duel) {
    stepDuel(state, state.duel, dt, events);
    return events;
  }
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
  moveBoss(state, dt);

  moveFood(state, dt);
  eatFood(state, events);
  findPowers(state, dt, events);
  meet(state, events);

  state.returning = state.returning.map((left) => left - dt);
  for (const left of state.returning) if (left <= 0) addRival(state);
  state.returning = state.returning.filter((left) => left > 0);
  if (state.status === "playing" && state.time >= HUNT_SECONDS) startDuel(state, events);
  return events;
}
