import type { Stick } from "@/components/people/walker";
import type { Spot } from "@/lib/cave-grid";
import {
  ARMS,
  CALM,
  SCOPED_PACE,
  armIn,
  canHold,
  firstKit,
  heatAt,
  heated,
  isThrow,
  kickAt,
  shotAngles,
  shotWay,
  spreadOf,
  type Aiming,
  type ArmId,
  type Held,
  type Kit,
  type Trigger,
} from "@/lib/malinka-arms";
import { TABLE } from "@/lib/malinka-ground";
import { STUMBLE } from "@/lib/malinka-match";
import { FLAG, type Own, type StepLine } from "@/lib/malinka-words";
import { eyeHeight, run, runnerAt, type Moment, type Runner } from "@/lib/malinka-walking";

/** For so long after the hands have done something the device knows better than the server what is in them. */
const TRUST = 0.55;
const HIGHEST_LOOK = 1.5;
/** Where one is gets written down so many seconds after the last time. */
const LINE_PAUSE = 1 / 15;

/** What the thumbs and the keys want. */
export interface Wants {
  stick: Stick | null;
  jumps: boolean;
  crouches: boolean;
  quiet: boolean;
}

/**
 * The figure of the player on this device. It moves and shoots at once, with the same rules as on the
 * server, so that nobody waits for the line. What the server says counts in the end.
 */
export class OwnFigure {
  who = 0;
  runner: Runner = runnerAt(0, 0, 0);
  turn = 0;
  tilt = 0;
  scoped = false;
  kit: Kit = firstKit();
  held: Held = "short";
  trigger: Trigger = CALM;
  readyAt = 0;
  reloadAt: number | null = null;
  slowUntil = 0;
  hasCannon = false;
  epoch = 0;
  /** The number of the last shot. */
  shot = 0;
  /** The figure the server has told about the last time. */
  private known: number | null = null;
  /** The height the eyes are drawn at: they go up a step softly. */
  private shownY = 0;
  /** Shots the server has not answered yet, and what they were shot with. */
  private waiting: { number: number; held: Held }[] = [];
  private heldAt = -Infinity;
  private quiet = false;
  private lineIn = 0;

  constructor(private readonly seedOf: (who: number, number: number) => number) {}

  /** Stands somewhere else, because a round begins or the server knows better. */
  place(who: number, at: Spot, turn: number, epoch: number, keepsLook: boolean): void {
    this.who = who;
    this.runner = { ...runnerAt(at.x, at.y, at.z), crouch: this.runner.crouch };
    this.shownY = at.y;
    this.epoch = epoch;
    if (keepsLook) return;
    this.turn = turn;
    this.tilt = 0;
    this.scoped = false;
  }

  /** Takes over what the server knows about the hands. */
  adopt(own: Own, now: number): void {
    // Every figure counts its own shots, and the server refuses numbers that are too far away from them.
    if (own.drives !== null && own.drives !== this.known) {
      this.known = own.drives;
      this.forget(own.shot);
    }
    this.waiting = this.waiting.filter(({ number }) => number > own.shot);
    if (own.shot > this.shot) this.shot = own.shot;
    const spent = (held: Held) => this.waiting.filter((shot) => shot.held === held).length;
    const isOther = this.kit.long?.id !== own.long?.id;
    this.kit = {
      long: own.long && { ...own.long, loaded: Math.max(0, own.long.loaded - spent("long")) },
      short: { ...own.short, loaded: Math.max(0, own.short.loaded - spent("short")) },
      jacket: own.jacket,
      helmet: own.helmet,
      wrench: own.wrench,
      throws: own.throws,
    };
    this.hasCannon = own.hasCannon;
    if (own.held === this.held && !isOther) return;
    if (now < this.heldAt + TRUST && canHold(this.kit, this.held, this.hasCannon) && !isOther) return;
    this.hold(own.held, now);
  }

  /** A new round, or another figure: nothing of the old one is left. */
  forget(shot: number): void {
    this.waiting = [];
    this.shot = shot;
    this.trigger = CALM;
    this.reloadAt = null;
    this.readyAt = 0;
    this.scoped = false;
    this.slowUntil = 0;
    this.heldAt = -Infinity;
  }

  get arm(): ArmId | null {
    return armIn(this.kit, this.held);
  }

  get loaded(): number {
    return this.held === "long" ? (this.kit.long?.loaded ?? 0) : this.held === "short" ? this.kit.short.loaded : 0;
  }

  get speed(): number {
    return Math.hypot(this.runner.speedX, this.runner.speedZ);
  }

  get eyes(): Spot {
    return { x: this.runner.x, y: this.shownY + eyeHeight(this.runner.crouch), z: this.runner.z };
  }

  look(aside: number, up: number): void {
    this.turn += aside;
    this.tilt = Math.min(HIGHEST_LOOK, Math.max(-HIGHEST_LOOK, this.tilt + up));
  }

  private get pace(): number {
    const { arm } = this;
    return (arm ? ARMS[arm].pace : 5.4) * (this.scoped ? SCOPED_PACE : 1);
  }

  /** One small step in time. */
  step(dt: number, now: number, { stick, jumps, crouches, quiet }: Wants, isFree: boolean): Moment[] {
    this.quiet = quiet;
    if (this.reloadAt !== null && now >= this.reloadAt) this.fill();
    const pace = now < this.slowUntil ? this.pace * STUMBLE.pace : this.pace;
    const wish = { ahead: stick?.y ?? 0, right: stick?.x ?? 0, turn: this.turn, pace, jumps, crouches, quiet };
    const moments = isFree ? run(this.runner, wish, dt) : [];
    const far = this.runner.y - this.shownY;
    // Falling and flying are shown as they are, only steps are made soft.
    this.shownY = !this.runner.stands || Math.abs(far) > 1 ? this.runner.y : this.shownY + far * Math.min(1, dt * 15);
    return moments;
  }

  /**
   * Whether the server has to hear now where the figure is. The judges measure a jump where it has ended, so
   * exactly that place has to arrive, and the one where it has begun as well.
   */
  isNews(dt: number, moments: readonly Moment[], before: number): boolean {
    const { runner } = this;
    const hasLanded = moments.some((moment) => moment.type === "landed" && moment.metres !== null);
    const hasLeftTable = before <= TABLE.z && runner.z > TABLE.z && !runner.stands;
    this.lineIn -= dt;
    if (!hasLanded && !hasLeftTable && this.lineIn > 0) return false;
    this.lineIn = LINE_PAUSE;
    return true;
  }

  line(at: number): StepLine {
    const { x, y, z, crouch } = this.runner;
    const fine = (value: number, by: number) => Math.round(value * by) / by;
    const flags = (this.scoped ? FLAG.scoped : 0) | (this.quiet ? FLAG.quiet : 0);
    return [fine(at, 1000), fine(x, 1000), fine(y, 1000), fine(z, 1000), fine(this.turn, 10_000), fine(this.tilt, 10_000), fine(crouch, 100), flags];
  }

  // Hands -------------------------------------------------------------------------------------------------------

  private hold(held: Held, now: number): void {
    this.held = held;
    this.reloadAt = null;
    this.scoped = false;
    this.trigger = CALM;
    this.readyAt = now + this.raiseSeconds;
  }

  get raiseSeconds(): number {
    const { arm } = this;
    return arm ? ARMS[arm].raise : 0.45;
  }

  take(held: Held, now: number): boolean {
    if (held === this.held || !canHold(this.kit, held, this.hasCannon)) return false;
    this.hold(held, now);
    this.heldAt = now;
    return true;
  }

  reload(now: number): number | null {
    const { arm } = this;
    const launcher = this.held === "long" ? this.kit.long : this.held === "short" ? this.kit.short : null;
    if (!arm || !launcher || this.reloadAt !== null || launcher.spare <= 0 || launcher.loaded >= ARMS[arm].holds) return null;
    this.scoped = false;
    this.reloadAt = Math.max(now, this.readyAt) + ARMS[arm].reload;
    return this.reloadAt - now;
  }

  private fill(): void {
    this.reloadAt = null;
    const slot = this.held === "long" ? "long" : "short";
    const launcher = this.kit[slot];
    if (!launcher) return;
    const missing = Math.min(launcher.spare, ARMS[launcher.id].holds - launcher.loaded);
    this.kit = { ...this.kit, [slot]: { ...launcher, loaded: launcher.loaded + missing, spare: launcher.spare - missing } };
  }

  /** Whether the launcher could shoot at this moment. */
  isReady(now: number): boolean {
    const { arm } = this;
    if (!arm || now < this.readyAt || now < this.trigger.at + ARMS[arm].pause) return false;
    return arm === "shovel" || this.loaded > 0;
  }

  get aiming(): Aiming {
    return { speed: this.speed, flies: !this.runner.stands, crouch: this.runner.crouch, scoped: this.scoped };
  }

  /** One shot: its number and the way every snowball of it goes. A stroke with the shovel has none. */
  shoot(now: number): { arm: ArmId; number: number; ways: Spot[] } | null {
    const { arm } = this;
    if (!arm || !this.isReady(now)) return null;
    this.reloadAt = null;
    const number = ++this.shot;
    if (arm === "shovel") {
      this.trigger = { heat: 0, at: now };
      return { arm, number, ways: [] };
    }
    const heat = heatAt(arm, this.trigger, now);
    this.trigger = heated(arm, this.trigger, now);
    this.waiting.push({ number, held: this.held });
    const slot = this.held === "long" ? "long" : "short";
    const launcher = this.kit[slot]!;
    this.kit = { ...this.kit, [slot]: { ...launcher, loaded: launcher.loaded - 1 } };
    const ways = shotAngles(arm, this.aiming, heat, this.seedOf(this.who, number)).map((angles) => shotWay(this.turn, this.tilt, angles));
    return { arm, number, ways };
  }

  /** After a throw the best launcher is in the hands again. */
  tossed(now: number): void {
    const { held } = this;
    if (!isThrow(held)) return;
    this.kit = { ...this.kit, throws: this.kit.throws.filter((what) => what !== held) };
    this.hold(this.kit.long ? "long" : "short", now);
    this.heldAt = now;
  }

  /** Where the next shot would go, in degrees from the middle, and how far around that place. */
  aim(now: number): { up: number; right: number; wide: number } {
    const { arm } = this;
    if (!arm || arm === "shovel") return { up: 0, right: 0, wide: 0.6 };
    const heat = heatAt(arm, this.trigger, now);
    return { ...kickAt(arm, heat), wide: spreadOf(arm, this.aiming, heat) };
  }
}
