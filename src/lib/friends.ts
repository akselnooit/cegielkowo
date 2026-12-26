/** Inviting a friend: whoever founds a village after opening the link of a player brings that player a gift. */

import type { Reward } from "@/lib/wallet";

/** One gift, about as much as five won rounds. */
export const FRIEND_GIFT: Reward = { gold: 100, bricks: 50 };
/** The link goes on working after so many friends, but it brings no more gifts, or it would build whole villages. */
export const MOST_FRIENDS = 10;

export function giftsWorth(gifts: number): Reward {
  return { gold: gifts * FRIEND_GIFT.gold, bricks: gifts * FRIEND_GIFT.bricks };
}

/** The code in the link of a player. It says nothing about who the player is. */
export function isInviteCode(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{12}$/.test(value);
}
