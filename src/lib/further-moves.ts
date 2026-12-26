/** The dances of the ball and the attacks of the heroes, as poses. */

import type { ActId, Limb, MoveId, Pose } from "@/lib/avatar-moves";
import { BEAT_SECONDS } from "@/lib/ball";

interface Moment {
  /** The pose of somebody who does nothing special; the move changes it. */
  pose: Pose;
  /** From 0 at the start to 1 at the end. */
  t: number;
  seconds: number;
  /** Everything starts and ends softly: 0 at both ends and 1 in between. */
  strength: number;
  blend: (from: Limb, front: number, side: number) => Limb;
}

const { PI, sin, cos, abs, min, max } = Math;
const beats = (seconds: number) => seconds / BEAT_SECONDS;
const between = (t: number, from: number, to: number) => min(1, max(0, (t - from) / (to - from)));
const soft = (t: number) => (1 - cos(t * PI)) / 2;

function arms({ pose, blend }: Moment, [left, leftSide]: [number, number], [right, rightSide]: [number, number]): void {
  pose.arms = [blend(pose.arms[0], left, leftSide), blend(pose.arms[1], right, rightSide)];
}
function legs({ pose, blend }: Moment, [left, leftSide]: [number, number], [right, rightSide]: [number, number]): void {
  pose.legs = [blend(pose.legs[0], left, leftSide), blend(pose.legs[1], right, rightSide)];
}

export const FURTHER_MOVES: Record<Exclude<MoveId, ActId>, (moment: Moment) => void> = {
  // Twice around with the arms over the head like a ballerina.
  twirl: (moment) => {
    const { pose, t, seconds, strength } = moment;
    pose.spin = soft(t) * 4 * PI;
    pose.lift += (0.1 + abs(sin(beats(seconds) * PI)) * 0.08) * strength;
    arms(moment, [0.35, 2.7], [0.35, 2.7]);
    legs(moment, [0, 0.03], [0.7, 0.12]);
  },
  // From one side to the other, with both arms like grass in the wind.
  sway: (moment) => {
    const { pose, seconds, strength } = moment;
    const swing = sin(beats(seconds) * PI);
    pose.lean = swing * 0.24 * strength;
    pose.lift += abs(swing) * 0.05 * strength;
    arms(moment, [0.2, 1.7 - swing * 0.9], [0.2, 1.7 + swing * 0.9]);
    legs(moment, [0, 0.1 + max(0, swing) * 0.25], [0, 0.1 + max(0, -swing) * 0.25]);
  },
  // Claps over the head on every beat.
  clap: (moment) => {
    const { pose, seconds, strength } = moment;
    const open = abs(sin(beats(seconds) * PI));
    pose.lift += open * 0.1 * strength;
    arms(moment, [0.3, 3 - open * 0.95], [0.3, 3 - open * 0.95]);
  },
  // One leg after the other to the front.
  kick: (moment) => {
    const { pose, seconds, strength } = moment;
    const beat = beats(seconds);
    const high = abs(sin(beat * PI));
    const left = Math.floor(beat) % 2 === 0;
    pose.lift += high * 0.12 * strength;
    arms(moment, [left ? 0 : 0.9, 1.2], [left ? 0.9 : 0, 1.2]);
    legs(moment, [left ? high * 1.25 : 0, 0.05], [left ? 0 : high * 1.25, 0.05]);
  },
  // Turns left and right with the hands at the hips.
  wiggle: (moment) => {
    const { pose, seconds, strength } = moment;
    const beat = beats(seconds) * PI * 2;
    pose.spin = sin(beat) * 0.45 * strength;
    pose.lift += abs(sin(beat)) * 0.06 * strength;
    pose.lean = cos(beat) * 0.08 * strength;
    arms(moment, [-0.35 + sin(beat) * 0.3, 0.75], [-0.35 - sin(beat) * 0.3, 0.75]);
    legs(moment, [sin(beat) * 0.2, 0.14], [-sin(beat) * 0.2, 0.14]);
  },
  // A deep bow to the audience, and up again with a hop.
  bow: (moment) => {
    const { pose, t, strength } = moment;
    const down = soft(between(t, 0, 0.3)) - soft(between(t, 0.55, 0.75));
    pose.roll = down * 0.7;
    pose.lift += sin(between(t, 0.75, 1) * PI) * 0.3 * strength;
    arms(moment, [0.9 * down, 1 - down * 0.7], [-0.5 * down, 1.4]);
    // The legs stay upright while the body leans over them.
    legs(moment, [0.75 * down, 0.05], [0.6 * down, 0.05]);
  },

  // The sword goes up and comes down in front.
  sword: (moment) => {
    const { pose, t } = moment;
    const up = soft(between(t, 0, 0.35));
    const down = soft(between(t, 0.35, 0.6));
    arms(moment, [0.4, 0.3], [2.6 * up - 1.9 * down, 0.2]);
    pose.lean = -0.08 * up;
    legs(moment, [0.35 * down, 0.06], [-0.3 * down, 0.06]);
  },
  // Once around with the sword held out.
  spin: (moment) => {
    const { pose, t, strength } = moment;
    pose.spin = soft(t) * 4 * PI;
    pose.lift += 0.1 * strength;
    arms(moment, [0, 1.5], [0, 1.5]);
  },
  // Both arms to the front, and a short push back.
  bolt: (moment) => {
    const { pose, t } = moment;
    const shot = sin(between(t, 0.25, 0.6) * PI);
    pose.roll = -0.12 * shot;
    arms(moment, [1.5 + shot * 0.2, 0.05], [1.5 + shot * 0.2, 0.05]);
    legs(moment, [0.25, 0.1], [-0.3, 0.1]);
  },
  // High up with the sword over the head, and down onto the ground.
  leap: (moment) => {
    const { pose, t } = moment;
    pose.lift += sin(between(t, 0, 0.7) * PI) * 1.5;
    const strike = soft(between(t, 0.5, 0.72));
    arms(moment, [2.8 - 2.1 * strike, 0.2], [2.8 - 2.1 * strike, 0.2]);
    legs(moment, [0.7 - strike * 0.3, 0.2], [-0.5 + strike * 0.2, 0.2]);
  },
  // Floats with the arms wide open while the storm rages.
  storm: (moment) => {
    const { pose, seconds, strength } = moment;
    pose.lift += (0.35 + sin(seconds * 14) * 0.03) * strength;
    arms(moment, [0.2, 2.2 + sin(seconds * 9) * 0.25], [0.2, 2.2 - sin(seconds * 9) * 0.25]);
    legs(moment, [0.1, 0.25], [0.1, 0.25]);
  },
};
