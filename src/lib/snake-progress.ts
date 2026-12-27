import { HUNT_SECONDS, beatsBoss } from "@/lib/snake-game";
import { NO_SNAKE_UPGRADES, type SnakeUpgradeId, type SnakeUpgrades } from "@/lib/snake-upgrades";
import { countOr, fieldsOf } from "@/lib/values";
import { payForUpgrade, roundReward, type Reward, type Wallet } from "@/lib/wallet";

/** How far a player has got with the snakes. */
export interface SnakeProgress {
  level: number;
  best: number;
  upgrades: SnakeUpgrades;
}

export const FIRST_SNAKE_PROGRESS: SnakeProgress = { level: 1, best: 0, upgrades: NO_SNAKE_UPGRADES };

export function parseSnakeProgress(value: unknown): SnakeProgress {
  const data = fieldsOf(value);
  const owned = fieldsOf(data.upgrades);
  return {
    level: countOr(data.level, 1, 1),
    best: countOr(data.best, 0, 0),
    upgrades: {
      speed: countOr(owned.speed, 0, 0),
      start: countOr(owned.start, 0, 0),
      reach: countOr(owned.reach, 0, 0),
    },
  };
}

export interface SnakeResult {
  /** The level that was played. */
  level: number;
  won: boolean;
  points: number;
  seconds: number;
}

/**
 * The progress after a round, together with what it paid. The boss only comes when the time is up, and only
 * the points decide who eats whom, so a win without either does not count as one.
 */
export function finishHunt(
  progress: SnakeProgress,
  { level, won: saysWon, points, seconds }: SnakeResult
): { progress: SnakeProgress; reward: Reward } {
  const won = saysWon && seconds >= HUNT_SECONDS && beatsBoss(level, points);
  return {
    progress: {
      ...progress,
      best: Math.max(progress.best, points),
      level: won && level === progress.level ? level + 1 : progress.level,
    },
    reward: roundReward(level, won, seconds / HUNT_SECONDS),
  };
}

/** Buys the next step of an upgrade, or returns null when there is not enough gold. */
export function buySnakeUpgrade(
  progress: SnakeProgress,
  wallet: Wallet,
  upgrade: SnakeUpgradeId
): { progress: SnakeProgress; wallet: Wallet } | null {
  const owned = progress.upgrades[upgrade];
  const paid = payForUpgrade(wallet, owned);
  if (!paid) return null;
  return { wallet: paid, progress: { ...progress, upgrades: { ...progress.upgrades, [upgrade]: owned + 1 } } };
}
