/**
 * Cars and upgrades available in the racing game garage. Money stays inside this game so that
 * multipliers never unbalance the other games or the village.
 */

export type RaceCarId = "coupe" | "muscle" | "formula" | "monster" | "hyper" | "rocket";
export type RaceUpgradeId = "engine" | "nitro" | "bonus";
export type RaceUpgrades = Record<RaceUpgradeId, number>;

export interface RaceCarSpec {
  id: RaceCarId;
  price: number;
  speed: number;
  nitro: number;
  handling: number;
  /** Fraction of obstacle slowdown absorbed by the car body. */
  armor: number;
  /** Five-star ratings shown as bars in the garage so children do not need to read numbers. */
  rating: { speed: number; nitro: number; handling: number };
}

export const RACE_CARS: readonly RaceCarSpec[] = [
  {
    id: "coupe",
    price: 0,
    speed: 1.0,
    nitro: 1.0,
    handling: 1.0,
    armor: 0,
    rating: { speed: 2, nitro: 2, handling: 3 },
  },
  {
    id: "muscle",
    price: 150,
    speed: 1.07,
    nitro: 1.08,
    handling: 1.02,
    armor: 0.1,
    rating: { speed: 3, nitro: 3, handling: 3 },
  },
  {
    id: "formula",
    price: 350,
    speed: 1.14,
    nitro: 1.12,
    handling: 1.15,
    armor: 0,
    rating: { speed: 4, nitro: 3, handling: 5 },
  },
  {
    id: "monster",
    price: 650,
    speed: 1.16,
    nitro: 1.18,
    handling: 1.08,
    armor: 0.35,
    rating: { speed: 4, nitro: 4, handling: 4 },
  },
  {
    id: "hyper",
    price: 1100,
    speed: 1.24,
    nitro: 1.24,
    handling: 1.18,
    armor: 0.15,
    rating: { speed: 5, nitro: 5, handling: 5 },
  },
  {
    id: "rocket",
    price: 1800,
    speed: 1.32,
    nitro: 1.32,
    handling: 1.22,
    armor: 0.25,
    rating: { speed: 5, nitro: 5, handling: 5 },
  },
];

export const RACE_CAR_IDS: readonly RaceCarId[] = RACE_CARS.map((car) => car.id);
export const RACE_UPGRADES: readonly RaceUpgradeId[] = ["engine", "nitro", "bonus"];
export const MAX_RACE_UPGRADE = 8;
export const NO_RACE_UPGRADES: RaceUpgrades = { engine: 0, nitro: 0, bonus: 0 };

const CAR_BY_ID: Record<RaceCarId, RaceCarSpec> = Object.fromEntries(
  RACE_CARS.map((car) => [car.id, car])
) as Record<RaceCarId, RaceCarSpec>;

export function isRaceCarId(value: unknown): value is RaceCarId {
  return typeof value === "string" && Object.hasOwn(CAR_BY_ID, value);
}

export function carSpec(id: RaceCarId): RaceCarSpec {
  return CAR_BY_ID[id];
}

/** First upgrade costs 40 coins so the opening race always unlocks something right away. */
export function raceUpgradePrice(_upgrade: RaceUpgradeId, owned: number): number {
  return Math.round(40 * 1.45 ** owned);
}

/** Smoothly raises top speed without turning late upgrades uncontrollable on a phone screen. */
export function engineFactor(owned: number): number {
  return 1 + (0.28 * owned) / (owned + 6);
}

/** Extends how long each nitro tank lasts. */
export function nitroDurationFactor(owned: number): number {
  return 1 + owned * 0.12;
}

/** Bonus multiplier applied to racing coins only; village bricks are never multiplied. */
export function coinBonusFactor(owned: number): number {
  return 1 + owned * 0.25;
}
