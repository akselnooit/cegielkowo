/**
 * Pure simulation rules for the arcade racing game. Everything stays deterministic from a seed,
 * non-lethal (obstacles bounce or spin without ending the race), and easy to steer with one thumb.
 */

import { MOST_RACE_COINS, type RaceSetup } from "@/lib/race-progress";
import {
  NO_RACE_UPGRADES,
  RACE_CAR_IDS,
  carSpec,
  engineFactor,
  nitroDurationFactor,
  type RaceCarId,
  type RaceUpgrades,
} from "@/lib/race-upgrades";
import { createRandom } from "@/lib/random";

export const TRACK_HALF = 5.4;
export const LANE_CENTERS: readonly number[] = [-3.6, -1.2, 1.2, 3.6];
export const CAR_HALF_X = 0.95;
export const CAR_HALF_Z = 2.0;
export const COUNTDOWN_SECONDS = 2.4;
export const MAX_AD_REFILLS = 3;

const MAX_STEER_X = TRACK_HALF - 0.9;
const CURB_X = TRACK_HALF - 1.35;
const TIRE_BOUND_X = TRACK_HALF - 1.1;
const BASE_SPEED = 33;
const GRAVITY = 26;
const JUMP_VY = 13.5;
const COMBO_WINDOW = 2.6;
const NITRO_DRAIN_BASE = 28;
const NITRO_MIN_START = 5;
const NITRO_BOOST_FACTOR = 1.42;
const PAD_BOOST_FACTOR = 1.32;
const STAR_BOOST_FACTOR = 1.45;
const MAGNET_RADIUS = 7;

export type TrackItemKind = "coin" | "boost" | "ramp" | "nitro" | "mystery" | "airStar";
export type ObstacleKind = "barrier" | "oil" | "cones" | "tire";
export type PowerKind = "magnet" | "shield" | "star";

export interface TrackItem {
  id: number;
  kind: TrackItemKind;
  x: number;
  y: number;
  z: number;
  taken: boolean;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  /** Sideways rolling speed in m/s; non-zero for rolling giant tires. */
  vx: number;
  z: number;
  hit: boolean;
  smashed: boolean;
}

export interface Racer {
  id: number;
  isPlayer: boolean;
  carId: RaceCarId;
  colorIndex: number;
  isBoss: boolean;
  x: number;
  z: number;
  y: number;
  vy: number;
  speed: number;
  slide: number;
  spin: number;
  finished: boolean;
  finishTime: number;
  boostFor: number;
  nitro: number;
  nitroOn: boolean;
  shieldFor: number;
  magnetFor: number;
  starFor: number;
  stunFor: number;
  /** Fraction of speed removed while stunned (0..1), scaled by car armor. */
  stunStrength: number;
  laneGoal: number;
  laneTimer: number;
  /** Seconds until a Boss rival can fire its next turbo surge. */
  bossBurstCd: number;
}

export type RaceEvent =
  | { type: "countdown"; value: 3 | 2 | 1 }
  | { type: "go" }
  | { type: "coin"; x: number; y: number; z: number; value: number; combo: number }
  | { type: "boost"; x: number; z: number }
  | { type: "jump"; x: number; z: number }
  | { type: "nitroPick"; x: number; z: number }
  | { type: "nitroStart"; x: number; z: number }
  | { type: "adRefill" }
  | { type: "mystery"; power: PowerKind | "jackpot"; x: number; y: number; z: number; coins: number }
  | { type: "overtake"; x: number; z: number; coins: number }
  | { type: "bump"; x: number; z: number }
  | { type: "oilSpin"; x: number; z: number }
  | { type: "rumbled"; x: number; z: number }
  | { type: "shieldSmash"; x: number; z: number }
  | { type: "finished"; place: number };

export interface RaceOptions {
  setup: RaceSetup;
  car: RaceCarId;
  upgrades?: RaceUpgrades;
  seed: number;
}

export interface RaceState {
  status: "countdown" | "racing" | "finished";
  setup: RaceSetup;
  upgrades: RaceUpgrades;
  countdown: number;
  lastCountdownTick: number;
  elapsed: number;
  racers: Racer[];
  items: TrackItem[];
  obstacles: Obstacle[];
  collected: number;
  combo: number;
  comboFor: number;
  adRefills: number;
  finishPlace: number;
  goal: number | null;
  turn: -1 | 0 | 1;
  passedRivals: number[];
  /** Rivals that have actually been ahead of the player so side-by-side starts never pay free overtakes. */
  rivalsAhead: number[];
  /** Cooldown throttling road-edge rumble sparks and sound. */
  rumbleCd: number;
  nextId: number;
  random: () => number;
}

const OBSTACLE_KINDS: readonly ObstacleKind[] = ["barrier", "oil", "cones", "tire"];

export function createRace({ setup, car, upgrades = NO_RACE_UPGRADES, seed }: RaceOptions): RaceState {
  const random = createRandom(seed);
  const racers: Racer[] = [];
  const total = setup.racers;
  const playerSlot = setup.isFinal ? 1 : Math.max(0, total - 2);

  const carChoices = RACE_CAR_IDS.filter((id) => id !== "coupe" || setup.cup === 1);
  for (let slot = 0; slot < total; slot++) {
    const isPlayer = slot === playerSlot;
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const startX = setup.isFinal
      ? col === 0
        ? -1.6
        : 1.6
      : col === 0
        ? -2.0 + (row % 2) * 0.4
        : 2.0 - (row % 2) * 0.4;
    const startZ = setup.isFinal ? 0 : (Math.ceil(total / 2) - 1 - row) * 7.2;
    const isBoss = setup.isFinal && !isPlayer;
    const rivalCar = isBoss
      ? RACE_CAR_IDS[Math.min(RACE_CAR_IDS.length - 1, Math.max(2, setup.cup + 1))]
      : carChoices[Math.floor(random() * carChoices.length)];

    racers.push({
      id: slot + 1,
      isPlayer,
      carId: isPlayer ? car : rivalCar,
      colorIndex: isPlayer ? 0 : ((slot + 1) % 6) + 1,
      isBoss,
      x: startX,
      z: startZ,
      y: 0,
      vy: 0,
      speed: 0,
      slide: 0,
      spin: 0,
      finished: false,
      finishTime: 0,
      boostFor: 0,
      nitro: isPlayer ? 35 : 0,
      nitroOn: false,
      shieldFor: 0,
      magnetFor: 0,
      starFor: 0,
      stunFor: 0,
      stunStrength: 0,
      laneGoal: startX,
      laneTimer: 0.6 + random() * 1.4,
      bossBurstCd: 3.5 + random() * 2.5,
    });
  }

  const race: RaceState = {
    status: "countdown",
    setup,
    upgrades,
    countdown: COUNTDOWN_SECONDS,
    lastCountdownTick: 4,
    elapsed: 0,
    racers,
    items: [],
    obstacles: [],
    collected: 0,
    combo: 0,
    comboFor: 0,
    adRefills: 0,
    finishPlace: total,
    goal: null,
    turn: 0,
    passedRivals: [],
    rivalsAhead: [],
    rumbleCd: 0,
    nextId: 1,
    random,
  };

  layTrack(race);
  return race;
}

function pick<T>(random: () => number, list: readonly T[]): T {
  return list[Math.floor(random() * list.length)];
}

function addObstacle(race: RaceState, kind: ObstacleKind, x: number, z: number): void {
  const vx = kind === "tire" ? (race.random() < 0.5 ? -1 : 1) * (2.6 + race.random() * 1.4) : 0;
  race.obstacles.push({ id: race.nextId++, kind, x, vx, z, hit: false, smashed: false });
}

function layTrack(race: RaceState): void {
  const { random, setup } = race;
  const endZ = setup.length - 40;
  // Slightly denser obstacles in higher cups and Finals while keeping at least two lanes passable.
  const doubleChance = Math.min(0.8, 0.55 + (setup.cup - 1) * 0.08 + (setup.isFinal ? 0.1 : 0));
  let z = 45;

  while (z < endZ) {
    const laneIdx = Math.floor(random() * LANE_CENTERS.length);
    const laneX = LANE_CENTERS[laneIdx];
    const roll = random();

    if (roll < 0.34) {
      // Sweeping coin arc encouraging active one-thumb steering across lanes.
      const targetIdx = (laneIdx + (random() < 0.5 ? 1 : 3)) % LANE_CENTERS.length;
      const targetX = LANE_CENTERS[targetIdx];
      const count = 4 + (random() < 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        race.items.push({
          id: race.nextId++,
          kind: "coin",
          x: laneX + (targetX - laneX) * t,
          y: 0.85,
          z: z + i * 3.4,
          taken: false,
        });
      }
      const blockCount = random() < doubleChance ? 2 : 1;
      for (let b = 0; b < blockCount; b++) {
        const blockIdx = (laneIdx + 2 + b * 1) % LANE_CENTERS.length;
        addObstacle(race, pick(random, OBSTACLE_KINDS), LANE_CENTERS[blockIdx], z + 6 + b * 5);
      }
    } else if (roll < 0.56) {
      // Jump ramp with an air star overhead and an obstacle underneath the jump arc.
      race.items.push({ id: race.nextId++, kind: "ramp", x: laneX, y: 0, z, taken: false });
      race.items.push({ id: race.nextId++, kind: "airStar", x: laneX, y: 2.8, z: z + 18, taken: false });
      if (random() < 0.88) {
        addObstacle(race, pick(random, ["barrier", "cones", "tire"] as const), laneX, z + 12);
      }
      if (random() < doubleChance) {
        const sideIdx = (laneIdx + 1) % LANE_CENTERS.length;
        addObstacle(race, pick(random, OBSTACLE_KINDS), LANE_CENTERS[sideIdx], z + 8);
      }
      const coinLane = LANE_CENTERS[(laneIdx + 2) % LANE_CENTERS.length];
      for (let i = 0; i < 3; i++) {
        race.items.push({ id: race.nextId++, kind: "coin", x: coinLane, y: 0.85, z: z + i * 4, taken: false });
      }
    } else if (roll < 0.74) {
      // Turbo pad with staggered obstacles flanking other lanes.
      race.items.push({ id: race.nextId++, kind: "boost", x: laneX, y: 0.05, z, taken: false });
      race.items.push({ id: race.nextId++, kind: "coin", x: laneX, y: 0.85, z: z + 10, taken: false });
      const blockCount = random() < doubleChance ? 2 : 1;
      for (let b = 0; b < blockCount; b++) {
        const blockIdx = (laneIdx + 1 + b * 2) % LANE_CENTERS.length;
        addObstacle(race, pick(random, OBSTACLE_KINDS), LANE_CENTERS[blockIdx], z + 12 + b * 4);
      }
    } else if (roll < 0.87) {
      // Nitro canister accompanied by a side coin and 1-2 obstacles.
      race.items.push({ id: race.nextId++, kind: "nitro", x: laneX, y: 0.9, z, taken: false });
      const sideIdx = (laneIdx + 1) % LANE_CENTERS.length;
      race.items.push({ id: race.nextId++, kind: "coin", x: LANE_CENTERS[sideIdx], y: 0.85, z: z + 5, taken: false });
      const blockCount = random() < doubleChance ? 2 : 1;
      for (let b = 0; b < blockCount; b++) {
        const blockIdx = (laneIdx + 2 + b * 1) % LANE_CENTERS.length;
        addObstacle(race, pick(random, OBSTACLE_KINDS), LANE_CENTERS[blockIdx], z + 8 + b * 5);
      }
    } else {
      // Rainbow mystery box guarded by offset hazards.
      race.items.push({ id: race.nextId++, kind: "mystery", x: laneX, y: 1.0, z, taken: false });
      const blockCount = random() < doubleChance ? 2 : 1;
      for (let b = 0; b < blockCount; b++) {
        const blockIdx = (laneIdx + 1 + b * 2) % LANE_CENTERS.length;
        addObstacle(race, pick(random, OBSTACLE_KINDS), LANE_CENTERS[blockIdx], z + 6 + b * 5);
      }
    }

    z += 20 + random() * 10;
  }
}

export function playerRacer(race: RaceState): Racer {
  return race.racers.find((racer) => racer.isPlayer) ?? race.racers[0];
}

export function playerPlace(race: RaceState): number {
  const player = playerRacer(race);
  if (race.status === "finished") return race.finishPlace;
  let ahead = 0;
  for (const racer of race.racers) {
    if (racer.id === player.id) continue;
    if (racer.finished && !player.finished) ahead++;
    else if (racer.z > player.z) ahead++;
  }
  return ahead + 1;
}

export type NitroActivation =
  | { status: "started"; events: RaceEvent[] }
  | { status: "already" | "empty" | "inactive"; events: [] };

/**
 * Starts nitro if racing and fuel remains. Only returns `"empty"` during active racing so
 * early taps during the countdown or finish screen never open the refill mini-commercial.
 */
export function activateNitro(race: RaceState): NitroActivation {
  if (race.status !== "racing") return { status: "inactive", events: [] };
  const player = playerRacer(race);
  if (player.nitroOn) return { status: "already", events: [] };
  if (player.nitro <= NITRO_MIN_START) return { status: "empty", events: [] };
  player.nitroOn = true;
  return { status: "started", events: [{ type: "nitroStart", x: player.x, z: player.z }] };
}

/** Refills nitro to 100% from the kid-safe in-game mini-commercial, capped per race. */
export function refillNitroFromAd(race: RaceState): RaceEvent[] {
  if (race.adRefills >= MAX_AD_REFILLS) return [];
  const player = playerRacer(race);
  race.adRefills++;
  player.nitro = 100;
  player.nitroOn = true;
  return [{ type: "adRefill" }];
}

function addCoins(race: RaceState, amount: number): number {
  const before = race.collected;
  race.collected = Math.min(MOST_RACE_COINS, race.collected + amount);
  return race.collected - before;
}

function stepRacerPhysics(racer: Racer, dt: number): void {
  if (racer.boostFor > 0) racer.boostFor = Math.max(0, racer.boostFor - dt);
  if (racer.shieldFor > 0) racer.shieldFor = Math.max(0, racer.shieldFor - dt);
  if (racer.magnetFor > 0) racer.magnetFor = Math.max(0, racer.magnetFor - dt);
  if (racer.starFor > 0) racer.starFor = Math.max(0, racer.starFor - dt);
  if (racer.stunFor > 0) racer.stunFor = Math.max(0, racer.stunFor - dt);

  if (racer.spin > 0) {
    racer.spin = Math.max(0, racer.spin - dt * Math.PI * 3.6);
  }

  if (racer.y > 0 || racer.vy !== 0) {
    racer.vy -= GRAVITY * dt;
    racer.y += racer.vy * dt;
    if (racer.y <= 0) {
      racer.y = 0;
      racer.vy = 0;
    }
  }
}

function updatePlayer(race: RaceState, player: Racer, dt: number, events: RaceEvent[]): void {
  const spec = carSpec(player.carId);
  const handle = spec.handling;
  const steerSpeed = 12 * handle;

  if (race.goal !== null) {
    const clampedGoal = Math.max(-MAX_STEER_X, Math.min(MAX_STEER_X, race.goal));
    const desired = Math.max(-steerSpeed, Math.min(steerSpeed, (clampedGoal - player.x) * 6.5));
    player.slide += (desired - player.slide) * Math.min(1, dt * 11);
  } else if (race.turn !== 0) {
    const desired = race.turn * steerSpeed;
    player.slide += (desired - player.slide) * Math.min(1, dt * 10);
  } else {
    player.slide += -player.slide * Math.min(1, dt * 9);
  }

  player.x = Math.max(-MAX_STEER_X, Math.min(MAX_STEER_X, player.x + player.slide * dt));

  if (player.nitroOn && player.starFor <= 0) {
    const drain = NITRO_DRAIN_BASE / (nitroDurationFactor(race.upgrades.nitro) * spec.nitro);
    player.nitro = Math.max(0, player.nitro - drain * dt);
    if (player.nitro <= 0) player.nitroOn = false;
  }

  let targetSpeed = BASE_SPEED * spec.speed * engineFactor(race.upgrades.engine);
  if (player.starFor > 0) targetSpeed *= STAR_BOOST_FACTOR;
  else if (player.nitroOn) targetSpeed *= NITRO_BOOST_FACTOR;
  else if (player.boostFor > 0) targetSpeed *= PAD_BOOST_FACTOR;

  if (player.stunFor > 0 && player.starFor <= 0) {
    const penalty = (player.stunStrength || 0.4) * (1 - spec.armor);
    targetSpeed *= 1 - penalty;
  }

  // Hugging the extreme road edge rumbles and gently slows grounded cars.
  const onCurb = Math.abs(player.x) > CURB_X && player.y === 0;
  if (onCurb) {
    targetSpeed *= 0.9;
    if (race.rumbleCd <= 0) {
      race.rumbleCd = 0.14;
      events.push({ type: "rumbled", x: player.x, z: player.z });
    }
  }

  player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 5.2);
  player.z += player.speed * dt;

  // Magnet draws nearby coins right into the player's car.
  if (player.magnetFor > 0) {
    for (const item of race.items) {
      if (item.taken || item.kind !== "coin") continue;
      const dz = item.z - player.z;
      const dx = item.x - player.x;
      if (dz > -2 && dz < MAGNET_RADIUS && dx * dx + dz * dz < MAGNET_RADIUS * MAGNET_RADIUS) {
        item.x += (player.x - item.x) * Math.min(1, dt * 11);
        item.z += (player.z - item.z) * Math.min(1, dt * 11);
      }
    }
  }

  // Pickups
  for (const item of race.items) {
    if (item.taken) continue;
    const dz = Math.abs(item.z - player.z);
    const dx = Math.abs(item.x - player.x);
    if (item.kind === "airStar") {
      if (dz < 3.4 && dx < 2.2 && player.y > 0.6) {
        item.taken = true;
        const gained = addCoins(race, 5);
        events.push({ type: "coin", x: item.x, y: item.y, z: item.z, value: gained, combo: Math.max(1, race.combo) });
      }
      continue;
    }

    const hitX = item.kind === "ramp" || item.kind === "boost" ? 1.8 : 1.7;
    const hitZ = item.kind === "ramp" || item.kind === "boost" ? 2.6 : 2.3;
    if (dz > hitZ || dx > hitX) continue;
    if (item.kind !== "ramp" && player.y > 1.8) continue;

    if (item.kind === "coin") {
      item.taken = true;
      race.combo = race.comboFor > 0 ? Math.min(5, race.combo + 1) : 1;
      race.comboFor = COMBO_WINDOW;
      const reward = race.combo >= 4 ? 2 : 1;
      const gained = addCoins(race, reward);
      events.push({ type: "coin", x: item.x, y: item.y, z: item.z, value: gained, combo: race.combo });
    } else if (item.kind === "boost") {
      item.taken = true;
      player.boostFor = 1.6;
      events.push({ type: "boost", x: item.x, z: item.z });
    } else if (item.kind === "ramp") {
      if (player.y < 0.35) {
        item.taken = true;
        player.vy = JUMP_VY;
        player.y = 0.05;
        player.boostFor = Math.max(player.boostFor, 0.9);
        events.push({ type: "jump", x: item.x, z: item.z });
      }
    } else if (item.kind === "nitro") {
      item.taken = true;
      player.nitro = Math.min(100, player.nitro + 40);
      events.push({ type: "nitroPick", x: item.x, z: item.z });
    } else if (item.kind === "mystery") {
      item.taken = true;
      const roll = race.random();
      if (roll < 0.28) {
        player.magnetFor = 6.5;
        events.push({ type: "mystery", power: "magnet", x: item.x, y: item.y, z: item.z, coins: 0 });
      } else if (roll < 0.56) {
        player.shieldFor = 7.0;
        events.push({ type: "mystery", power: "shield", x: item.x, y: item.y, z: item.z, coins: 0 });
      } else if (roll < 0.82) {
        player.starFor = 4.5;
        events.push({ type: "mystery", power: "star", x: item.x, y: item.y, z: item.z, coins: 0 });
      } else {
        const gained = addCoins(race, 12);
        events.push({ type: "mystery", power: "jackpot", x: item.x, y: item.y, z: item.z, coins: gained });
      }
    }
  }

  // Obstacles: never lethal, and jumping or shield/star bypasses them completely.
  for (const obs of race.obstacles) {
    if (obs.hit || obs.smashed) continue;
    const dz = Math.abs(obs.z - player.z);
    const dx = Math.abs(obs.x - player.x);
    if (dz > 2.0 || dx > 1.5) continue;
    if (player.y > 0.7) continue;

    if (player.shieldFor > 0 || player.starFor > 0) {
      obs.smashed = true;
      addCoins(race, 3);
      events.push({ type: "shieldSmash", x: obs.x, z: obs.z });
      continue;
    }

    obs.hit = true;
    if (obs.kind === "oil") {
      player.spin = Math.PI * 2;
      player.stunFor = 0.95;
      player.stunStrength = 0.38;
      player.slide = (race.random() < 0.5 ? -1 : 1) * 6.5;
      events.push({ type: "oilSpin", x: obs.x, z: obs.z });
    } else if (obs.kind === "cones") {
      player.stunFor = 0.65;
      player.stunStrength = 0.26;
      const bounceDir = player.x >= obs.x ? 1 : -1;
      player.slide = bounceDir * 4.5;
      events.push({ type: "bump", x: obs.x, z: obs.z });
    } else {
      player.stunFor = 0.95;
      player.stunStrength = 0.42;
      const bounceDir = player.x >= obs.x ? 1 : -1;
      player.slide = bounceDir * 5.8;
      events.push({ type: "bump", x: obs.x, z: obs.z });
    }
  }
}

function updateRival(race: RaceState, rival: Racer, player: Racer, dt: number): void {
  rival.laneTimer -= dt;
  const aheadObs = race.obstacles.find(
    (obs) => !obs.smashed && obs.z > rival.z && obs.z - rival.z < 18 && Math.abs(obs.x - rival.x) < 1.8
  );
  if (aheadObs) {
    const safeLane =
      LANE_CENTERS.find((lx) => Math.abs(lx - aheadObs.x) > 2.2) ?? (aheadObs.x > 0 ? -1.2 : 1.2);
    rival.laneGoal = safeLane;
    rival.laneTimer = 0.9;
  } else if (rival.laneTimer <= 0) {
    rival.laneGoal = pick(race.random, LANE_CENTERS);
    rival.laneTimer = 1.6 + race.random() * 2.0;
  }

  const desiredSlide = Math.max(-6.5, Math.min(6.5, (rival.laneGoal - rival.x) * 4.2));
  rival.slide += (desiredSlide - rival.slide) * Math.min(1, dt * 6);
  rival.x = Math.max(-MAX_STEER_X, Math.min(MAX_STEER_X, rival.x + rival.slide * dt));

  const spec = carSpec(rival.carId);
  const gap = player.z - rival.z;
  // Competitive Cup-scaling pace with balanced rubber-banding so dodging and nitro matter.
  const basePace = rival.isBoss
    ? BASE_SPEED * (1.07 + Math.min(0.1, race.setup.cup * 0.02))
    : BASE_SPEED * (0.98 + spec.speed * 0.04 + (rival.id % 3) * 0.03 + Math.min(0.08, (race.setup.cup - 1) * 0.025));
  const rubber = Math.max(-3.6, Math.min(5.8, gap * 0.085));
  let targetSpeed = basePace + rubber;
  if (rival.isBoss) {
    rival.bossBurstCd -= dt;
    if (rival.bossBurstCd <= 0) {
      rival.boostFor = 1.4;
      rival.bossBurstCd = 4.2 + race.random() * 2.2;
    }
  }
  if (rival.boostFor > 0) targetSpeed *= 1.18;
  if (rival.stunFor > 0) targetSpeed *= 0.82;

  rival.speed += (targetSpeed - rival.speed) * Math.min(1, dt * 4);
  rival.z += rival.speed * dt;

  // Rivals occasionally clip an obstacle they could not dodge, keeping the pack dynamic.
  for (const obs of race.obstacles) {
    if (!obs.smashed && rival.stunFor <= 0 && Math.abs(obs.z - rival.z) < 1.6 && Math.abs(obs.x - rival.x) < 1.35) {
      rival.stunFor = 0.45;
      break;
    }
  }

  for (const item of race.items) {
    if (!item.taken && item.kind === "boost" && Math.abs(item.z - rival.z) < 2 && Math.abs(item.x - rival.x) < 1.5) {
      rival.boostFor = 1.0;
    }
  }
}

export function stepRace(race: RaceState, dt: number): RaceEvent[] {
  const events: RaceEvent[] = [];
  if (race.status === "finished") return events;

  if (race.status === "countdown") {
    race.countdown -= dt;
    const tick = Math.ceil((race.countdown / COUNTDOWN_SECONDS) * 3);
    if (tick >= 1 && tick <= 3 && tick < race.lastCountdownTick) {
      race.lastCountdownTick = tick;
      events.push({ type: "countdown", value: tick as 1 | 2 | 3 });
    }
    if (race.countdown <= 0) {
      race.status = "racing";
      race.countdown = 0;
      events.push({ type: "go" });
    }
    return events;
  }

  race.elapsed += dt;
  if (race.rumbleCd > 0) race.rumbleCd = Math.max(0, race.rumbleCd - dt);
  if (race.comboFor > 0) {
    race.comboFor = Math.max(0, race.comboFor - dt);
    if (race.comboFor <= 0) race.combo = 0;
  }

  // Rolling giant tires sweep sideways across the track and bounce off the road edges.
  for (const obs of race.obstacles) {
    if (obs.smashed || obs.vx === 0) continue;
    obs.x += obs.vx * dt;
    if (obs.x > TIRE_BOUND_X) {
      obs.x = TIRE_BOUND_X;
      obs.vx = -Math.abs(obs.vx);
    } else if (obs.x < -TIRE_BOUND_X) {
      obs.x = -TIRE_BOUND_X;
      obs.vx = Math.abs(obs.vx);
    }
  }

  const player = playerRacer(race);
  const beforeZById = new Map<number, number>();
  for (const racer of race.racers) beforeZById.set(racer.id, racer.z);

  for (const racer of race.racers) {
    stepRacerPhysics(racer, dt);
    if (racer.isPlayer) {
      updatePlayer(race, racer, dt, events);
    } else {
      updateRival(race, racer, player, dt);
    }
    if (!racer.finished && racer.z >= race.setup.length) {
      racer.finished = true;
      // Interpolate crossing time within the tick so finish order matches who actually crossed first.
      const stepDist = racer.speed * dt;
      const overshoot = stepDist > 0 ? Math.min(1, Math.max(0, (racer.z - race.setup.length) / stepDist)) : 0;
      racer.finishTime = race.elapsed - dt * overshoot;
    }
  }

  // Soft car-to-car separation keeps packs readable and bouncy rather than clipping.
  for (let i = 0; i < race.racers.length; i++) {
    for (let j = i + 1; j < race.racers.length; j++) {
      const a = race.racers[i];
      const b = race.racers[j];
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      if (Math.abs(dx) < CAR_HALF_X * 1.9 && Math.abs(dz) < CAR_HALF_Z * 1.75) {
        const push = dx >= 0 ? 1 : -1;
        a.x = Math.max(-MAX_STEER_X, Math.min(MAX_STEER_X, a.x + push * dt * 5));
        b.x = Math.max(-MAX_STEER_X, Math.min(MAX_STEER_X, b.x - push * dt * 5));
      }
    }
  }

  // Reward every clean overtake of a rival that was genuinely ahead, once per rival.
  const playerBefore = beforeZById.get(player.id) ?? player.z;
  for (const rival of race.racers) {
    if (rival.isPlayer) continue;
    const rivalBefore = beforeZById.get(rival.id) ?? rival.z;
    if (rival.z > player.z + 0.5 && !race.rivalsAhead.includes(rival.id)) {
      race.rivalsAhead.push(rival.id);
    }
    if (
      race.rivalsAhead.includes(rival.id) &&
      playerBefore <= rivalBefore &&
      player.z > rival.z &&
      !race.passedRivals.includes(rival.id)
    ) {
      race.passedRivals.push(rival.id);
      player.nitro = Math.min(100, player.nitro + 12);
      const gained = addCoins(race, 3);
      events.push({ type: "overtake", x: player.x, z: player.z, coins: gained });
    }
  }

  if (player.finished) {
    // Break exact floating-point ties in the player's favor so HUD and podium stay fair.
    const place =
      1 +
      race.racers.filter((r) => !r.isPlayer && r.finished && r.finishTime < player.finishTime).length;
    race.finishPlace = Math.min(race.setup.racers, place);
    race.status = "finished";
    events.push({ type: "finished", place: race.finishPlace });
  }

  return events;
}
