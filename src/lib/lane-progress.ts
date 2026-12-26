import { FIRST_SQUAD, type WeaponId } from "@/lib/lane-game";
import { NO_ARMY_UPGRADES, type ArmyUpgradeId, type ArmyUpgrades } from "@/lib/lane-upgrades";
import { countOr, fieldsOf } from "@/lib/values";
import { payForUpgrade, roundReward, type Reward, type Wallet } from "@/lib/wallet";

/** How far a player has got with the creatures. The squad is the one the current level starts with. */
export interface LaneProgress {
  level: number;
  squad: number;
  /** Lost rounds in a row on the current level. */
  losses: number;
  tamed: number;
  upgrades: ArmyUpgrades;
  weapon: WeaponId;
}

export const FIRST_LANE_PROGRESS: LaneProgress = {
  level: 1,
  squad: FIRST_SQUAD,
  losses: 0,
  tamed: 0,
  upgrades: NO_ARMY_UPGRADES,
  weapon: "bow",
};

export function parseLaneProgress(value: unknown): LaneProgress {
  const data = fieldsOf(value);
  const owned = fieldsOf(data.upgrades);
  return {
    level: countOr(data.level, 1, 1),
    squad: countOr(data.squad, 1, FIRST_SQUAD),
    losses: countOr(data.losses, 0, 0),
    tamed: countOr(data.tamed, 0, 0),
    upgrades: {
      power: countOr(owned.power, 0, 0),
      soldiers: countOr(owned.soldiers, 0, 0),
      shield: countOr(owned.shield, 0, 0),
    },
    weapon: data.weapon === "blaster" ? "blaster" : "bow",
  };
}

export interface LaneResult {
  /** The level that was played. */
  level: number;
  won: boolean;
  /** The part of the level that was passed, from 0 to 1. */
  reached: number;
  tamed: number;
  /** Soldiers who go on to the next level. */
  staying: number;
}

/**
 * The progress after a level, together with what the level paid. A level played on another device in the
 * meantime still pays, but it does not take the player back.
 */
export function finishLevel(
  progress: LaneProgress,
  { level, won, reached, tamed, staying }: LaneResult
): { progress: LaneProgress; reward: Reward } {
  const current = level === progress.level;
  const next = { ...progress, tamed: progress.tamed + tamed };
  if (current && won) Object.assign(next, { level: level + 1, squad: staying, losses: 0 });
  if (current && !won) next.losses = progress.losses + 1;
  return { progress: next, reward: roundReward(level, won, reached, current ? progress.losses : 0) };
}

/** Buys the next step of an upgrade, or returns null when there is not enough gold. */
export function buyArmyUpgrade(
  progress: LaneProgress,
  wallet: Wallet,
  upgrade: ArmyUpgradeId
): { progress: LaneProgress; wallet: Wallet } | null {
  const owned = progress.upgrades[upgrade];
  const paid = payForUpgrade(wallet, owned);
  if (!paid) return null;
  return { wallet: paid, progress: { ...progress, upgrades: { ...progress.upgrades, [upgrade]: owned + 1 } } };
}

/** Back to level 1 without squad and upgrades. Only the chosen weapon stays. */
export function startOver({ weapon }: LaneProgress): LaneProgress {
  return { ...FIRST_LANE_PROGRESS, weapon };
}
