/** What money buys between two rides. Every step counts, and there is no last one. */

export type CarUpgradeId = "car" | "sling" | "money";
export type CarUpgrades = Record<CarUpgradeId, number>;

export const CAR_UPGRADES: readonly CarUpgradeId[] = ["car", "sling", "money"];
export const NO_CAR_UPGRADES: CarUpgrades = { car: 0, sling: 0, money: 0 };

/** Prices grow by a part of themselves, because the money of a ride is multiplied too. */
const PRICES: Record<CarUpgradeId, { first: number; growth: number }> = {
  car: { first: 10, growth: 1.15 },
  sling: { first: 10, growth: 1.15 },
  money: { first: 30, growth: 1.6 },
};

export function carUpgradePrice(upgrade: CarUpgradeId, owned: number): number {
  const { first, growth } = PRICES[upgrade];
  return Math.round(first * growth ** owned);
}

/** Metres per second of a car shot from the fully stretched slingshot. */
export function launchSpeed(owned: number): number {
  return 27 + (53 * owned) / (owned + 14);
}

/** How long the car keeps its speed; a better car rolls further from the same shot. */
export function rollTime(owned: number): number {
  return 8 + (30 * owned) / (owned + 14);
}

/** Twice the money with the first step, then 4, 6, 8 and so on. */
export function moneyFactor(owned: number): number {
  return owned === 0 ? 1 : owned * 2;
}
