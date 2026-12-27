/**
 * The money of a match. It buys launchers and warm clothes for the next round, begins anew in every half and
 * has nothing to do with the gold and the bricks of the village.
 */

export const FIRST_MONEY = 800;
export const MOST_MONEY = 12_000;

/** How a round has ended. */
export type Ending = "out" | "time" | "burst" | "disarmed";

/** For a won round. Doing something with the cannon is worth more than only being faster. */
export function winMoney(ending: Ending): number {
  return ending === "burst" || ending === "disarmed" ? 3500 : 3250;
}

const LOST = { first: 1400, more: 500, most: 3400 };

/** For a lost round. It grows with every one in a row, so that nobody stays poor for long. `lost` counts this one too. */
export function lossMoney(lost: number): number {
  return Math.min(LOST.most, LOST.first + LOST.more * Math.max(0, lost - 1));
}

/** For whoever sets the cannon up or switches it off, and for a whole side that has set it up and lost all the same. */
export const CANNON_MONEY = { by: 300, side: 800 } as const;

export function earned(money: number, more: number): number {
  return Math.min(MOST_MONEY, money + more);
}
