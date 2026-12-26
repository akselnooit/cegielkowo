import { ridePay, type RidePay } from "@/lib/car-game";
import { NO_CAR_UPGRADES, carUpgradePrice, type CarUpgradeId, type CarUpgrades } from "@/lib/car-upgrades";
import { countOr, fieldsOf } from "@/lib/values";

/**
 * How far a player has got with the cars. The money is only for this game: it is multiplied many times
 * over, and as shared gold it would make every upgrade of the other games free.
 */
export interface CarProgress {
  rides: number;
  /** The longest ride in whole metres. */
  best: number;
  money: number;
  upgrades: CarUpgrades;
}

export const FIRST_CAR_PROGRESS: CarProgress = { rides: 0, best: 0, money: 0, upgrades: NO_CAR_UPGRADES };

export function parseCarProgress(value: unknown): CarProgress {
  const data = fieldsOf(value);
  const owned = fieldsOf(data.upgrades);
  return {
    rides: countOr(data.rides, 0, 0),
    best: countOr(data.best, 0, 0),
    money: countOr(data.money, 0, 0),
    upgrades: {
      car: countOr(owned.car, 0, 0),
      sling: countOr(owned.sling, 0, 0),
      money: countOr(owned.money, 0, 0),
    },
  };
}

/** The progress after a ride, together with what the ride paid. */
export function finishRide(
  progress: CarProgress,
  distance: number,
  collected: number
): { progress: CarProgress; pay: RidePay } {
  const pay = ridePay(distance, collected, progress.upgrades);
  return {
    pay,
    progress: {
      ...progress,
      rides: progress.rides + 1,
      best: Math.max(progress.best, distance),
      money: progress.money + pay.money,
    },
  };
}

/** Buys the next step of an upgrade, or returns null when there is not enough money. */
export function buyCarUpgrade(progress: CarProgress, upgrade: CarUpgradeId): CarProgress | null {
  const owned = progress.upgrades[upgrade];
  const price = carUpgradePrice(upgrade, owned);
  if (progress.money < price) return null;
  return {
    ...progress,
    money: progress.money - price,
    upgrades: { ...progress.upgrades, [upgrade]: owned + 1 },
  };
}
