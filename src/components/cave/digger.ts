import type { Figure } from "@/components/people/people";
import { Walker, type Stick } from "@/components/people/walker";
import type { Look } from "@/lib/avatar";
import type { Spot } from "@/lib/cave-grid";
import { CAVE_SPEED, moved, type BlockAt, type Motion } from "@/lib/cave-walking";
import type { Step } from "@/lib/live";
import { turnBetween } from "@/lib/walking";

export type CaveStep = Step & Spot;

/** Whoever walks towards something and does not get closer for so many seconds gives up. */
const PATIENCE = 0.6;
/** How far up and down the eye can look. */
const TILT = { lowest: -1.25, highest: 1.45, start: 0.3 };

/** The figure of the player in the cave: it walks like the one above, but also up, down and through water. */
export class Digger extends Walker {
  y: number;
  /** How steeply the eye looks down on the figure. */
  tilt = TILT.start;
  /** As long as somebody holds the button for it, the figure jumps whenever it can. */
  wantsUp = false;
  private rise = 0;
  private stands = true;
  /** The height the figure is drawn at: it goes up a step softly. */
  private shownY: number;
  /** A place to walk to by itself, and what to do there. */
  private goal: (Pick<Spot, "x" | "z"> & { near: number; then: () => void; closest: number; patience: number; stick: Stick }) | null = null;

  constructor(at: Pick<CaveStep, "x" | "y" | "z" | "heading">, name: string, look: Look) {
    super(at, name, look);
    this.tool = "pickaxe";
    this.y = this.shownY = at.y;
  }

  jump(to: Pick<CaveStep, "x" | "y" | "z" | "heading">): void {
    super.jump(to);
    Object.assign(this, { y: to.y, shownY: to.y, rise: 0, stands: false, goal: null, stick: null });
  }

  /** Stands somewhere without falling, as in a lift that moves. */
  carry({ x, y, z }: Spot, heading: number): void {
    Object.assign(this, { x, y, z, heading, turn: heading, speed: 0, shownY: y, rise: 0, stands: true, goal: null, stick: null });
  }

  /** Lets the player look around: to the side and up or down, in radians. */
  lookAround(aside: number, down: number): void {
    this.turn += aside;
    this.tilt = Math.min(TILT.highest, Math.max(TILT.lowest, this.tilt + down));
  }

  /** Goes to a place in a straight line until it is closer than `near`, and then does something. */
  goTo({ x, z }: Pick<Spot, "x" | "z">, near: number, then: () => void): void {
    this.goal = { x, z, near, then, closest: Infinity, patience: PATIENCE, stick: { x: 0, y: 0 } };
    this.stick = this.goal.stick;
  }

  private followGoal(dt: number): void {
    const { goal } = this;
    if (!goal) return;
    // A finger on the real stick counts more.
    if (this.stick !== goal.stick) {
      this.goal = null;
      return;
    }
    const away = Math.hypot(goal.x - this.x, goal.z - this.z);
    if (away < goal.closest - 0.05) Object.assign(goal, { closest: away, patience: PATIENCE });
    goal.patience -= dt;
    if (away <= goal.near || goal.patience <= 0) {
      this.goal = null;
      this.stick = null;
      if (away <= goal.near) goal.then();
      return;
    }
    const aside = this.turn - Math.atan2(goal.x - this.x, goal.z - this.z);
    goal.stick.x = Math.sin(aside);
    goal.stick.y = Math.cos(aside);
  }

  /** Whether the figure still walks to a place by itself. */
  get isOnItsWay(): boolean {
    return this.goal !== null;
  }

  /** Whether the player walks, and not the figure by itself. */
  get isPushed(): boolean {
    return !this.isOnItsWay && this.stick !== null;
  }

  /** One small step in time, and what happened in it. */
  tread(dt: number, blockAt: BlockAt): Motion {
    this.followGoal(dt);
    this.steer(dt, CAVE_SPEED);
    const way = this.speed * dt;
    const { x, y, z, rise, stands } = this;
    const { body, motion } = moved({ x, y, z, rise, stands }, Math.sin(this.heading) * way, Math.cos(this.heading) * way, this.wantsUp, dt, blockAt);
    this.x = body.x;
    this.y = body.y;
    this.z = body.z;
    this.rise = body.rise;
    this.stands = body.stands;
    this.shownY += (this.y - this.shownY) * Math.min(1, dt * (this.stands ? 16 : 40));
    this.passTime(dt);
    return motion;
  }

  /** Looks at something without walking there. */
  face({ x, z }: Pick<Spot, "x" | "z">): void {
    const goal = Math.atan2(x + 0.5 - this.x, z + 0.5 - this.z);
    if (Math.hypot(x + 0.5 - this.x, z + 0.5 - this.z) > 0.4) this.heading += turnBetween(this.heading, goal);
  }

  /** The height of the feet as they are drawn. */
  get height(): number {
    return this.shownY;
  }

  get step(): CaveStep {
    return { ...super.step, y: this.y };
  }

  get figure(): Figure {
    return { ...super.figure, y: this.shownY };
  }
}
