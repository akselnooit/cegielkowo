import type { Tool } from "@/components/people/avatar-model";
import { ACT_SECONDS, EMOTES, canWalkDuring, type MoveId } from "@/lib/avatar-moves";
import type { Look } from "@/lib/avatar";
import type { Step } from "@/lib/live";
import { WALK_SPEED, turnBetween, walked, type Obstacle } from "@/lib/walking";
import type { Figure } from "@/components/people/people";

/** How long a picture stays over the head. */
export const EMOTE_SECONDS = 2.6;

/** Where the finger pushes: right and up are 1. */
export interface Stick {
  x: number;
  y: number;
}

/** The figure of the player on this device, moved by a finger or the keys. */
export class Walker {
  x: number;
  z: number;
  heading: number;
  speed = 0;
  /** Where the camera looks; it follows the figure by itself. */
  turn: number;
  stick: Stick | null = null;
  /** What somebody of a realm holds in the hand, and the life of a hero. */
  tool: Tool | null = null;
  life: number | null = null;
  private act: { id: MoveId; seconds: number } | null = null;
  private emote: { index: number; seconds: number } | null = null;

  constructor(
    { x, z, heading }: Pick<Step, "x" | "z" | "heading">,
    readonly name: string,
    public look: Look
  ) {
    this.x = x;
    this.z = z;
    this.heading = this.turn = heading;
  }

  /** Puts the figure somewhere else at once. */
  jump({ x, z, heading }: Pick<Step, "x" | "z" | "heading">): void {
    Object.assign(this, { x, z, heading, turn: heading, speed: 0 });
  }

  start(id: MoveId): void {
    this.act = { id, seconds: 0 };
    if (!canWalkDuring(id)) this.speed = 0;
  }

  show(index: number): void {
    this.emote = { index, seconds: 0 };
  }

  move(dt: number, obstacles: readonly Obstacle[]): void {
    this.steer(dt, WALK_SPEED);
    if (this.speed > 0) {
      const way = this.speed * dt;
      const at = walked(this, Math.sin(this.heading) * way, Math.cos(this.heading) * way, obstacles);
      this.x = at.x;
      this.z = at.z;
    }
    this.passTime(dt);
  }

  /** Turns to where the finger pushes, and gets faster or slower. */
  protected steer(dt: number, fastest: number): void {
    const push = this.stick ? Math.min(1, Math.hypot(this.stick.x, this.stick.y)) : 0;
    if (push > 0 && this.act && !canWalkDuring(this.act.id)) this.act = null;
    this.speed += (push * fastest - this.speed) * Math.min(1, dt * 9);
    if (this.speed < 0.02) this.speed = 0;
    if (this.stick && push > 0) {
      const goal = this.turn - Math.atan2(this.stick.x, this.stick.y);
      this.heading += turnBetween(this.heading, goal) * Math.min(1, dt * 11);
      // The camera comes round behind the figure. Whoever walks towards it is simply walking towards it.
      this.turn += Math.sin(turnBetween(this.turn, this.heading)) * 1.7 * push * dt;
    }
  }

  /** Whatever the figure does or shows comes to its end by itself. */
  protected passTime(dt: number): void {
    if (this.act && (this.act.seconds += dt) >= ACT_SECONDS[this.act.id]) this.act = null;
    if (this.emote && (this.emote.seconds += dt) >= EMOTE_SECONDS) this.emote = null;
  }

  get step(): Step {
    return { x: this.x, z: this.z, heading: this.heading, speed: this.speed };
  }

  get figure(): Figure {
    const { name, look, act, step, tool, life } = this;
    return { who: 0, name, look, ...step, act, emote: this.emote && EMOTES[this.emote.index], tool, life };
  }
}
