import {
  MAX_RACE_UPGRADE,
  NO_RACE_UPGRADES,
  RACE_CARS,
  carSpec,
  coinBonusFactor,
  isRaceCarId,
  raceUpgradePrice,
  type RaceCarId,
  type RaceCarSpec,
  type RaceUpgradeId,
  type RaceUpgrades,
} from "@/lib/race-upgrades";
import { countOr, fieldsOf } from "@/lib/values";
import { ROUND_BRICKS } from "@/lib/wallet";

export type RaceTrackId = "sunset" | "neon" | "canyon" | "cosmic";
export const RACE_TRACKS: readonly RaceTrackId[] = ["sunset", "neon", "canyon", "cosmic"];

/** Upper bound accepted by the server for coins picked up on a single track. */
export const MOST_RACE_COINS = 250;

export type PosterKind = "final" | "car" | null;

export interface RaceProgress {
  races: number;
  wins: number;
  cups: number;
  money: number;
  car: RaceCarId;
  ownedCars: RaceCarId[];
  upgrades: RaceUpgrades;
}

export interface RaceSetup {
  cup: number;
  stage: 0 | 1 | 2;
  isFinal: boolean;
  racers: number;
  track: RaceTrackId;
  length: number;
}

export interface RacePay {
  base: number;
  factor: number;
  money: number;
  bricks: number;
}

export const FIRST_RACE_PROGRESS: RaceProgress = {
  races: 0,
  wins: 0,
  cups: 0,
  money: 0,
  car: "coupe",
  ownedCars: ["coupe"],
  upgrades: NO_RACE_UPGRADES,
};

function clampUpgrade(value: unknown): number {
  return Math.min(MAX_RACE_UPGRADE, countOr(value, 0, 0));
}

export function parseRaceProgress(value: unknown): RaceProgress {
  const data = fieldsOf(value);
  const ownedRaw = Array.isArray(data.ownedCars) ? data.ownedCars : [];
  const ownedSet = new Set<RaceCarId>(["coupe"]);
  for (const item of ownedRaw) {
    if (isRaceCarId(item)) ownedSet.add(item);
  }
  const ownedCars = Array.from(ownedSet);
  const car: RaceCarId = isRaceCarId(data.car) && ownedSet.has(data.car) ? data.car : "coupe";
  const upgradesRaw = fieldsOf(data.upgrades);
  return {
    races: countOr(data.races, 0, 0),
    wins: countOr(data.wins, 0, 0),
    cups: countOr(data.cups, 0, 0),
    money: countOr(data.money, 0, 0),
    car,
    ownedCars,
    upgrades: {
      engine: clampUpgrade(upgradesRaw.engine),
      nitro: clampUpgrade(upgradesRaw.nitro),
      bonus: clampUpgrade(upgradesRaw.bonus),
    },
  };
}

/** Cup cycle: 6 racers, then 7 or 8 racers, then a dramatic 2-racer Final duel. */
export function raceSetupFor(races: number): RaceSetup {
  const safeRaces = Math.max(0, Math.floor(races));
  const cup = Math.floor(safeRaces / 3) + 1;
  const stage = (safeRaces % 3) as 0 | 1 | 2;
  const isFinal = stage === 2;
  const racers = stage === 0 ? 6 : stage === 1 ? (cup % 2 === 1 ? 7 : 8) : 2;
  const track = RACE_TRACKS[safeRaces % RACE_TRACKS.length];
  const length = isFinal ? 1450 : 1250;
  return { cup, stage, isFinal, racers, track, length };
}

export function nextLockedCar(progress: RaceProgress): RaceCarSpec | null {
  const owned = new Set(progress.ownedCars);
  return RACE_CARS.find((car) => !owned.has(car.id)) ?? null;
}

/** Occasional full-screen collector poster shown on the first tap before starting a race. */
export function posterFor(progress: RaceProgress): PosterKind {
  if (raceSetupFor(progress.races).isFinal) return "final";
  const next = nextLockedCar(progress);
  if (next && (progress.races % 2 === 1 || progress.money >= next.price)) return "car";
  return null;
}

const NORMAL_PAY = [60, 45, 35, 25, 20, 20, 20, 20];

export function racePay(
  place: number,
  racers: number,
  isFinal: boolean,
  collected: number,
  upgrades: RaceUpgrades
): RacePay {
  const clampedPlace = Math.min(Math.max(1, Math.floor(place)), Math.max(1, racers));
  const placementCoins = isFinal ? (clampedPlace === 1 ? 120 : 50) : (NORMAL_PAY[clampedPlace - 1] ?? 20);
  const trackCoins = Math.min(MOST_RACE_COINS, Math.max(0, Math.floor(collected)));
  const base = placementCoins + trackCoins;
  const factor = coinBonusFactor(upgrades.bonus);
  const bricks =
    clampedPlace === 1 ? ROUND_BRICKS : clampedPlace === 2 ? 8 : clampedPlace === 3 ? 6 : 4;
  return {
    base,
    factor,
    money: Math.round(base * factor),
    bricks,
  };
}

export function finishRace(
  progress: RaceProgress,
  place: number,
  collected: number
): { progress: RaceProgress; pay: RacePay } | null {
  const setup = raceSetupFor(progress.races);
  if (!Number.isInteger(place) || place < 1 || place > setup.racers) return null;
  const pay = racePay(place, setup.racers, setup.isFinal, collected, progress.upgrades);
  return {
    pay,
    progress: {
      ...progress,
      races: progress.races + 1,
      wins: progress.wins + (place === 1 ? 1 : 0),
      cups: progress.cups + (setup.isFinal && place === 1 ? 1 : 0),
      money: progress.money + pay.money,
    },
  };
}

export function buyRaceCar(progress: RaceProgress, carId: RaceCarId): RaceProgress | null {
  if (progress.ownedCars.includes(carId)) return null;
  const spec = carSpec(carId);
  if (progress.money < spec.price) return null;
  return {
    ...progress,
    money: progress.money - spec.price,
    ownedCars: [...progress.ownedCars, carId],
    car: carId,
  };
}

export function selectRaceCar(progress: RaceProgress, carId: RaceCarId): RaceProgress | null {
  if (!progress.ownedCars.includes(carId)) return null;
  return { ...progress, car: carId };
}

export function buyRaceUpgrade(progress: RaceProgress, upgrade: RaceUpgradeId): RaceProgress | null {
  const owned = progress.upgrades[upgrade];
  if (owned >= MAX_RACE_UPGRADE) return null;
  const price = raceUpgradePrice(upgrade, owned);
  if (progress.money < price) return null;
  return {
    ...progress,
    money: progress.money - price,
    upgrades: { ...progress.upgrades, [upgrade]: owned + 1 },
  };
}

export function canAffordAnything(progress: RaceProgress): boolean {
  const next = nextLockedCar(progress);
  if (next && progress.money >= next.price) return true;
  return (["engine", "nitro", "bonus"] as const).some(
    (id) => progress.upgrades[id] < MAX_RACE_UPGRADE && progress.money >= raceUpgradePrice(id, progress.upgrades[id])
  );
}
