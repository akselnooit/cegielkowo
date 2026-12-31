/**
 * Who may play on a device. Every child has a village, and a family shares one account: there everybody just takes
 * their own. On the phone of somebody else, an aunt for example, a grown-up has to say yes first, because a child
 * could spoil the village of another one.
 */

import type { Look } from "@/lib/avatar";

/** Somebody who can play on this device. As everywhere there is only the name of the village. */
export interface Profile {
  village: number;
  name: string;
  look: Look;
  /** Belongs to another account and is a guest here. */
  isGuest: boolean;
}

/**
 * A page says for whom it was opened. Somebody else may play on the device since then, and what the page still has to
 * tell must not end up in their village.
 */
export const PLAYER_HEADER = "x-player";
export const OTHER_PLAYER = "other-player";

/** Enough for a big family. Every one of them takes a place in the world. */
export const MOST_PROFILES = 6;

const HOUR = 3_600_000;
/** A guest who may play today is still there at bedtime, and gone the next day. */
export const VISIT_HOURS = 16;

/** Until when a guest may play, or null for good. */
export function visitUntil(isForGood: boolean, now: Date): Date | null {
  return isForGood ? null : new Date(now.getTime() + VISIT_HOURS * HOUR);
}

/** After so many wrong answers in a row a child is guessing, and there is a break. */
export const MOST_MISSES = 3;
export const BREAK_MINUTES = 10;

/** Wrong answers that still count. They are forgotten after a while. */
export function missesLeft(misses: number, changedAt: Date, now: Date): number {
  return now.getTime() - changedAt.getTime() < BREAK_MINUTES * 60_000 ? misses : 0;
}
