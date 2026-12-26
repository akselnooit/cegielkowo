/** What gold buys for the squad of the lane game. Every step counts, and there is no last one. */

export type ArmyUpgradeId = "power" | "soldiers" | "shield";
export type ArmyUpgrades = Record<ArmyUpgradeId, number>;

export const ARMY_UPGRADES: readonly ArmyUpgradeId[] = ["power", "soldiers", "shield"];
export const NO_ARMY_UPGRADES: ArmyUpgrades = { power: 0, soldiers: 0, shield: 0 };

/** How many times stronger the stars are. */
export function powerFactor(owned: number): number {
  return 1 + owned * 0.12;
}

/** Soldiers who join at the start of every level, on top of those the squad already has. */
export function extraSoldiers(owned: number, squad: number): number {
  return Math.ceil(owned * Math.max(1, squad * 0.08));
}

/** The part of the usual loss that is left when a creature gets through. */
export function shieldFactor(owned: number): number {
  return 1 / (1 + owned * 0.25);
}
