/** How a figure moves: walking, and everything one can do to greet others. Only angles and heights, no drawing. */

import { DANCES, DANCE_SECONDS, type DanceId } from "@/lib/ball";
import type { AttackId } from "@/lib/duel";
import { FURTHER_MOVES } from "@/lib/further-moves";

export type ActId = "wave" | "jump" | "jacks" | "flip" | "dance";
export const ACTS: readonly ActId[] = ["wave", "jump", "jacks", "flip", "dance"];

/** Everything a figure can do: greet others, dance at a ball and fight among heroes. */
export type MoveId = ActId | DanceId | AttackId;
/** How long everything takes, in seconds. */
export const ACT_SECONDS: Record<MoveId, number> = {
  wave: 1.8,
  jump: 0.8,
  jacks: 2.8,
  flip: 1.05,
  dance: 3.6,
  ...(Object.fromEntries(DANCES.map((dance) => [dance, DANCE_SECONDS])) as Record<DanceId, number>),
  sword: 0.5,
  spin: 0.8,
  bolt: 0.6,
  leap: 0.85,
  storm: 1.3,
};
/** For these one has to stand still; walking on ends them. */
const STANDING: readonly MoveId[] = ["jacks", "dance", ...DANCES];

/** Pictures to send to others. Friendly ones only. */
export const EMOTES = ["👋", "❤️", "😂", "😮", "👍", "🎉", "🤝", "🧱"] as const;

export function isAct(value: unknown): value is ActId {
  return ACTS.includes(value as ActId);
}

export function canWalkDuring(act: MoveId): boolean {
  return !STANDING.includes(act);
}

/** An arm or a leg: how far it is from hanging straight down, to the front and out to the side, in radians. */
export interface Limb {
  front: number;
  side: number;
}

export interface Pose {
  /** Height of the feet above the ground. */
  lift: number;
  /** The whole body around its middle, head first; a full turn is a somersault. */
  roll: number;
  /** An extra turn on the spot. */
  spin: number;
  /** To the side. */
  lean: number;
  /** Left and right. */
  arms: [Limb, Limb];
  legs: [Limb, Limb];
}

const { PI, sin, cos, abs } = Math;
/** Up and down again between 0 and 1, slow at the top. */
export const arc = (t: number) => sin(Math.min(1, Math.max(0, t)) * PI);
/** How long a figure takes to raise its arms for a move and to let them down again. */
const EASE_SECONDS = 0.17;
/** From 0 to 1, soft at both ends. */
export const soft = (t: number) => (1 - cos(Math.min(1, Math.max(0, t)) * PI)) / 2;

/**
 * The pose of a figure. `stride` grows with every step, `pace` is 0 while standing and 1 at full speed.
 * `seconds` counts from the start of the act.
 */
export function poseAt(stride: number, pace: number, act: MoveId | null, seconds: number, clock: number): Pose {
  const swing = sin(stride) * 0.75 * pace;
  const breath = sin(clock * 2.2) * 0.04 * (1 - pace);
  const pose: Pose = {
    lift: abs(cos(stride)) * 0.07 * pace,
    roll: 0,
    spin: 0,
    lean: 0,
    arms: [
      { front: -swing, side: 0.16 + breath },
      { front: swing, side: 0.16 + breath },
    ],
    legs: [
      { front: swing, side: 0.03 },
      { front: -swing, side: 0.03 },
    ],
  };
  if (!act) return pose;
  const t = seconds / ACT_SECONDS[act];
  if (t < 0 || t >= 1) return pose;
  // Everything starts and ends softly in the pose from before.
  const strength = Math.min(soft(seconds / EASE_SECONDS), soft((ACT_SECONDS[act] - seconds) / EASE_SECONDS));
  const blend = (from: Limb, front: number, side: number): Limb => ({
    front: from.front + (front - from.front) * strength,
    side: from.side + (side - from.side) * strength,
  });

  if (act === "wave") {
    pose.arms[1] = blend(pose.arms[1], 0.15, 2.45 + sin(seconds * 13) * 0.35);
    pose.lean = 0.06 * strength;
  } else if (act === "jump") {
    pose.lift += arc(t) * 1.05;
    pose.arms = [blend(pose.arms[0], 0.3, 2.5), blend(pose.arms[1], 0.3, 2.5)];
    pose.legs = [blend(pose.legs[0], 0.55, 0.1), blend(pose.legs[1], -0.35, 0.1)];
  } else if (act === "jacks") {
    // Four times: together, apart, together. Up in the air on the way between.
    const beat = t * 4 * 2 * PI;
    const apart = (1 - cos(beat)) / 2;
    pose.lift += abs(sin(beat)) * 0.22 * strength;
    pose.arms = [blend(pose.arms[0], 0, 0.1 + apart * 2.75), blend(pose.arms[1], 0, 0.1 + apart * 2.75)];
    pose.legs = [blend(pose.legs[0], 0, 0.02 + apart * 0.62), blend(pose.legs[1], 0, 0.02 + apart * 0.62)];
  } else if (act === "flip") {
    pose.lift += arc(t) * 1.7;
    pose.roll = soft((t - 0.12) / 0.76) * 2 * PI;
    const tucked = arc(t) ** 0.6;
    pose.arms = [blend(pose.arms[0], 0.5 + tucked * 1.1, 0.2), blend(pose.arms[1], 0.5 + tucked * 1.1, 0.2)];
    pose.legs = [blend(pose.legs[0], tucked * 1.6, 0.05), blend(pose.legs[1], tucked * 1.6, 0.05)];
  } else if (act !== "dance") {
    FURTHER_MOVES[act]({ pose, t, seconds, strength, blend });
  } else {
    const beat = seconds * 7;
    pose.lift += abs(sin(beat)) * 0.12 * strength;
    pose.lean = sin(beat) * 0.16 * strength;
    // Half of the dance on the spot, then once around.
    pose.spin = soft((t - 0.55) / 0.3) * 2 * PI;
    pose.arms = [
      blend(pose.arms[0], 0.5, 1.5 + sin(beat) * 0.9),
      blend(pose.arms[1], 0.5, 1.5 - sin(beat) * 0.9),
    ];
    pose.legs = [blend(pose.legs[0], sin(beat) * 0.35, 0.18), blend(pose.legs[1], -sin(beat) * 0.35, 0.18)];
  }
  return pose;
}
