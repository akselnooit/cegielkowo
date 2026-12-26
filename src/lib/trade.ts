/**
 * Trade between two villages with a market. Every step of a market adds a wagon. While its owner plays,
 * every wagon brings a brick every two minutes; while nobody does, the wagons are slow and need a whole
 * day to fill the store of the market. Everything follows from the time, so nobody has to watch.
 */

import { HOURS_TO_FILL, storeSize } from "@/lib/village";

/** How long a wagon is on its way, there and back, while its owner plays. */
export const TRIP_SECONDS = 120;
/** How long a player still counts as playing after the last sign of life. */
export const PRESENCE_SECONDS = 100;
/** The book is kept in millionths of a brick, so that nothing gets lost between two looks at it. */
const PARTS = 1_000_000;
const HOUR = 3_600_000;

/** What the wagons of one village have brought. All times are in milliseconds. */
export interface TradeBook {
  /** Millionths of a brick, everything ever brought. */
  earned: number;
  /** Bricks already taken out of the store. */
  taken: number;
  /** Up to when the book is kept. */
  settledAt: number;
  /** The last sign of life of the owner. */
  seenAt: number;
}

/** Bricks an hour for a market at one of its steps. */
export function bricksPerHour(floor: number, playing: boolean): number {
  return playing ? (floor * 3600) / TRIP_SECONDS : storeSize("market", floor) / HOURS_TO_FILL;
}

/** The book kept up to a moment. The wagons stop while the store is full or nobody trades with the village. */
export function settled(book: TradeBook, floor: number, partners: number, now: number): TradeBook {
  if (now <= book.settledAt) return book;
  const next = { ...book, settledAt: now };
  if (floor < 1 || partners < 1) return next;
  const playing = Math.max(0, Math.min(now, book.seenAt + PRESENCE_SECONDS * 1000) - book.settledAt);
  const away = now - book.settledAt - playing;
  const brought = (playing * bricksPerHour(floor, true) + away * bricksPerHour(floor, false)) / HOUR;
  const room = (storeSize("market", floor) + book.taken) * PARTS - book.earned;
  next.earned = book.earned + Math.max(0, Math.min(room, Math.round(brought * PARTS)));
  return next;
}

/** Whole bricks waiting in the store. */
export function inStore(book: TradeBook): number {
  return Math.floor(book.earned / PARTS) - book.taken;
}

/** Trips the wagons have made together; the part after the point is the next one on its way. */
export function tripsMade(book: TradeBook): number {
  return book.earned / PARTS;
}

export function emptied(book: TradeBook): TradeBook {
  return { ...book, taken: book.taken + inStore(book) };
}
