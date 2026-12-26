/** What gold buys for the snake. Every step counts, and there is no last one. */

export type SnakeUpgradeId = "speed" | "start" | "reach";
export type SnakeUpgrades = Record<SnakeUpgradeId, number>;

export const SNAKE_UPGRADES: readonly SnakeUpgradeId[] = ["speed", "start", "reach"];
export const NO_SNAKE_UPGRADES: SnakeUpgrades = { speed: 0, start: 0, reach: 0 };

/** How many times faster the snake is. It comes closer and closer to 1.6, so it can always be steered. */
export function speedFactor(owned: number): number {
  return 1 + (0.6 * owned) / (owned + 8);
}

export function extraStartPoints(owned: number): number {
  return owned * 3;
}

/** How far around the head food comes by itself, without the magnet. */
export function foodReach(owned: number): number {
  return (9 * owned) / (owned + 7);
}
