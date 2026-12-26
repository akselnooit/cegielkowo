/** What the rounds of all games pay, and what gold buys. */

/** Gold for upgrades and bricks for the village. */
export interface Wallet {
  gold: number;
  bricks: number;
}

export type Reward = Wallet;

export const EMPTY_WALLET: Wallet = { gold: 0, bricks: 0 };

/** Bricks for a won round of any game. They never grow, so that the village takes its time. */
export const ROUND_BRICKS = 10;

/** The gold of a lost round stops growing after this many losses in a row. */
const MOST_LOSSES_PAID = 5;

/**
 * Every round pays, a lost one too: less, but more the further the player got. The gold also grows with
 * every loss in a row, so that whoever is stuck without upgrades can soon buy enough of them.
 */
export function roundReward(level: number, won: boolean, progress: number, lossesBefore = 0): Reward {
  const full = 20 + level * 5;
  if (won) return { gold: full, bricks: ROUND_BRICKS };
  const reached = Math.min(1, Math.max(0, progress));
  const losses = Math.min(MOST_LOSSES_PAID, lossesBefore + 1);
  return {
    gold: Math.round(full * (0.5 + 0.4 * reached) * losses),
    bricks: Math.round(ROUND_BRICKS * (0.3 + 0.3 * reached)),
  };
}

export function addReward(wallet: Wallet, reward: Reward): Wallet {
  return { gold: wallet.gold + reward.gold, bricks: wallet.bricks + reward.bricks };
}

/** Every next step of an upgrade costs a little more. */
export function upgradePrice(owned: number): number {
  return 15 + owned * 10;
}

/** Pays for the next step of an upgrade, or returns null when there is not enough gold. */
export function payForUpgrade(wallet: Wallet, owned: number): Wallet | null {
  const price = upgradePrice(owned);
  return wallet.gold < price ? null : { ...wallet, gold: wallet.gold - price };
}
