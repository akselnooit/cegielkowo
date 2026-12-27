/** What stays with a player after the matches in Malinka: how far they have got, and what a round pays. */

import { fieldsOf, countOr } from "@/lib/values";
import type { Reward } from "@/lib/wallet";

export interface HillRecord {
  /** How good the robots are in the next match. It goes up with every match that is won, and down again after a lost one. */
  level: number;
  /** The highest level that was ever reached. Like everything below it never gets less. */
  best: number;
  matches: number;
  won: number;
  outs: number;
  helps: number;
  stars: number;
  /** The longest jump in half metres, because only whole numbers are kept. */
  jump: number;
}

export const FIRST_HILL_RECORD: HillRecord = { level: 1, best: 1, matches: 0, won: 0, outs: 0, helps: 0, stars: 0, jump: 0 };

export function parseHillRecord(value: unknown): HillRecord {
  const data = fieldsOf(value);
  const level = countOr(data.level, 1, 1);
  return {
    level,
    best: Math.max(level, countOr(data.best, 1, 1)),
    matches: countOr(data.matches, 0, 0),
    won: countOr(data.won, 0, 0),
    outs: countOr(data.outs, 0, 0),
    helps: countOr(data.helps, 0, 0),
    stars: countOr(data.stars, 0, 0),
    jump: countOr(data.jump, 0, 0),
  };
}

/** What somebody has done in one match. */
export interface MatchResult {
  won: boolean;
  /** The level of the robots in it. */
  level: number;
  outs: number;
  helps: number;
  stars: number;
  /** In metres. */
  jump: number;
}

/**
 * The record after a match. Whoever wins meets better robots the next time, and whoever loses a little easier
 * ones, so that a match stays close for everybody. A match on a lower level than one's own moves nothing up.
 */
export function afterMatch(record: HillRecord, { won, level, outs, helps, stars, jump }: MatchResult): HillRecord {
  const next = won ? Math.max(record.level, level + 1) : Math.max(1, record.level - 1);
  return {
    level: next,
    best: Math.max(record.best, next),
    matches: record.matches + 1,
    won: record.won + (won ? 1 : 0),
    outs: record.outs + outs,
    helps: record.helps + helps,
    stars: record.stars + stars,
    jump: Math.max(record.jump, Math.round(jump * 2)),
  };
}

/** The level of the robots when several people play together: in the middle between all of them. */
export function sharedLevel(levels: readonly number[]): number {
  return levels.length === 0 ? 1 : Math.max(1, Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length));
}

/** So many matches somebody has to win for every rank. Nobody ever loses one. */
const RANKS = [0, 1, 3, 6, 10, 15, 22, 32, 45, 65] as const;
export const RANK_COUNT = RANKS.length;

/** From 1 to 10. */
export function rankOf(won: number): number {
  return RANKS.filter((needed) => won >= needed).length;
}

/** Matches that are still missing for the next rank, or null for the highest one. */
export function winsToNextRank(won: number): number | null {
  const next = RANKS.find((needed) => needed > won);
  return next === undefined ? null : next - won;
}

/**
 * What a round pays, a lost one too, so that nobody has to stay until the end of a match. It is less than all
 * other games pay in the same time: the village shall not grow any faster because of this one.
 */
export const HILL_PAY: Record<"won" | "lost", Reward> = {
  won: { gold: 8, bricks: 3 },
  lost: { gold: 5, bricks: 2 },
};
