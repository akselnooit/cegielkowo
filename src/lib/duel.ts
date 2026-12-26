/**
 * Fighting for points. Only heroes attack, but they may attack everybody. Whoever is not a hero never
 * notices: for them a hero just waves and jumps. Whoever is beaten walks on as a ghost for a moment and
 * loses nothing.
 */

import type { ActId } from "@/lib/avatar-moves";
import type { Step } from "@/lib/live";
import { turnBetween } from "@/lib/walking";

export type AttackId = "sword" | "spin" | "bolt" | "leap" | "storm";

interface Attack {
  /** What it takes from somebody's life. */
  harm: number;
  /** How far it goes, from the middle of one figure to the middle of the other. */
  reach: number;
  /** It hits everybody around and not only the closest one. */
  wide: boolean;
  /** Milliseconds until it can be used again. */
  pause: number;
  /** What everybody who is not a hero sees instead. */
  looksLike: { act: ActId } | { emote: number };
}

/** One attack for every step of the barracks, each better than the one before. */
export const ATTACKS: Record<AttackId, Attack> = {
  sword: { harm: 12, reach: 2.4, wide: false, pause: 800, looksLike: { act: "wave" } },
  spin: { harm: 15, reach: 2.8, wide: true, pause: 1_600, looksLike: { act: "dance" } },
  bolt: { harm: 18, reach: 9, wide: false, pause: 2_400, looksLike: { emote: 0 } },
  leap: { harm: 28, reach: 3.4, wide: true, pause: 3_600, looksLike: { act: "flip" } },
  storm: { harm: 34, reach: 6.5, wide: true, pause: 6_000, looksLike: { act: "jacks" } },
};
export const ATTACK_IDS = Object.keys(ATTACKS) as AttackId[];

/** Everybody has the same life, whatever they have built. */
export const FULL_LIFE = 100;
/** Milliseconds without a hit after which life comes back, and how much of it every second. */
const CALM = 4_000;
const HEALING = 5;
/** So long somebody who was beaten is a ghost, who neither hits nor can be hit. */
export const GHOST_TIME = 20_000;
/** From behind it hurts more. */
export const SURPRISE = 1.5;

/** Points for beating somebody. A hero can defend themselves, so that is worth more. */
export const POINTS = { hero: 3, other: 1 } as const;

export function isAttack(value: unknown): value is AttackId {
  return ATTACK_IDS.includes(value as AttackId);
}

/** The step of the barracks an attack takes, from 1. */
export function barracksFor(attack: AttackId): number {
  return ATTACK_IDS.indexOf(attack) + 1;
}

/** How somebody was after their last hit, and how many milliseconds ago that was. */
export interface Health {
  life: number;
  since: number;
}
export const HEALTHY: Health = { life: FULL_LIFE, since: 0 };

/** The life somebody has now; 0 is a ghost. */
export function lifeNow({ life, since }: Health): number {
  if (life <= 0) return since < GHOST_TIME ? 0 : FULL_LIFE;
  return Math.min(FULL_LIFE, life + (Math.max(0, since - CALM) / 1000) * HEALING);
}

type Place = Pick<Step, "x" | "z">;

/** Those whom an attack reaches, the closest first; only that one unless the attack is a wide one. */
export function reached<Someone extends { step: Place }>(attack: AttackId, from: Place, others: readonly Someone[]): Someone[] {
  const { reach, wide } = ATTACKS[attack];
  const near = others
    .map((other) => ({ other, away: Math.hypot(other.step.x - from.x, other.step.z - from.z) }))
    .filter(({ away }) => away <= reach)
    .sort((a, b) => a.away - b.away)
    .map(({ other }) => other);
  return wide ? near : near.slice(0, 1);
}

/** Whether somebody stands behind another one, who looks the other way. */
export function isBehind(from: Place, target: Pick<Step, "x" | "z" | "heading">): boolean {
  const direction = Math.atan2(from.x - target.x, from.z - target.z);
  return Math.abs(turnBetween(target.heading, direction)) > (Math.PI * 2) / 3;
}

export function harmOf(attack: AttackId, from: Place, target: Pick<Step, "x" | "z" | "heading">): number {
  return Math.round(ATTACKS[attack].harm * (isBehind(from, target) ? SURPRISE : 1));
}
