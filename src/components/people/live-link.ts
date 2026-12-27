import type { Tool } from "@/components/people/avatar-model";
import type { Figure } from "@/components/people/people";
import { EMOTE_SECONDS } from "@/components/people/walker";
import { LiveLine } from "@/components/shared/live-line";
import { ACT_SECONDS, EMOTES, type ActId, type MoveId } from "@/lib/avatar-moves";
import type { DanceId } from "@/lib/ball";
import { HEALTHY, lifeNow, type AttackId, type Health } from "@/lib/duel";
import type { LiveMessage, LiveWord, Person, Present, Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { turnBetween } from "@/lib/walking";

/** At most this often a device tells where its figure is, in milliseconds. */
const STEP_PAUSE = 130;
/** Also somebody who stands still says now and then that they are still there. */
const SIGN_OF_LIFE = 8_000;
/** Others are drawn a little ahead of their last step, but never further than this many seconds. */
const LONGEST_GUESS = 0.35;
/** Whoever walks says so all the time. After this many silent seconds the legs stand still as well. */
const LOST = 1.5;

/** What everybody of a realm holds in the hand. */
export const TOOLS: Record<RealmId, Tool | null> = { home: null, arena: "sword", palace: "wand" };

interface Other extends Person {
  /** Where they are drawn. */
  x: number;
  y?: number;
  z: number;
  heading: number;
  heardAt: number;
  act: { id: MoveId; seconds: number } | null;
  emote: { index: number; seconds: number } | null;
}

/** What happens to somebody in a realm and is more than a picture of the world. */
export type LiveEvent = Extract<LiveMessage, { type: "hello" | "attack" | "won" | "ball" | "act" | "edits" | "kit" }>;

/** The life of somebody a while after they told about it. */
const lifeOf = ({ life, since }: Health, heardAt: number, now: number) => lifeNow({ life, since: since + now - heardAt });

/** The line to everybody else who is in the world, or in the cave, right now. */
export class LiveLink extends LiveLine<LiveMessage> {
  private readonly others = new Map<number, Other>();
  /** How everybody else is, as far as heroes hear about it. */
  private readonly healths = new Map<number, { health: Health; heardAt: number }>();
  private told: Step | null = null;
  private toldAt = 0;
  private talking = false;
  private onList: ((here: Present[], count: number) => void) | null = null;
  private readonly followers = new Set<(event: LiveEvent) => void>();
  /** The number of the player during this visit, and how the player is. */
  me = 0;
  private own: { health: Health; at: number } = { health: HEALTHY, at: 0 };

  constructor(
    private readonly realm: RealmId,
    path = "/api/live"
  ) {
    super(path);
  }

  /** Tells who plays right now, whenever that changes. */
  listen(onList: (here: Present[], count: number) => void): void {
    this.onList = onList;
  }

  /** Tells what happens in the realm of the player, until the returned function is called. */
  follow(onEvent: (event: LiveEvent) => void): () => void {
    this.followers.add(onEvent);
    return () => void this.followers.delete(onEvent);
  }

  protected forget(): void {
    this.told = null;
    this.others.clear();
    this.healths.clear();
  }

  protected hear(message: LiveMessage): void {
    if (message.type === "here") {
      this.onList?.(message.here, message.count);
    } else if (message.type === "hello") {
      this.sitDown(message.seat);
      this.me = message.you;
      for (const person of message.people) this.welcome(person);
      this.pass(message);
    } else if (message.type === "joined") {
      this.welcome(message.person);
    } else if (message.type === "left") {
      this.others.delete(message.who);
    } else if (message.type === "steps") {
      for (const [who, step] of message.steps) {
        const other = this.others.get(who);
        if (other) Object.assign(other, { step, heardAt: performance.now() });
      }
    } else if (message.type === "emote") {
      const other = this.others.get(message.who);
      if (other) other.emote = { index: message.emote, seconds: 0 };
    } else {
      if (message.type === "act" || message.type === "attack") {
        const other = this.others.get(message.who);
        if (other) other.act = { id: message.type === "act" ? message.act : message.attack, seconds: 0 };
      }
      if (message.type === "edits") {
        // Whoever digs or builds swings the arm.
        const other = this.others.get(message.who);
        if (other) other.act = { id: "sword", seconds: 0 };
      }
      if (message.type === "attack") {
        const now = performance.now();
        for (const { who, life } of message.hits) {
          const hurt = { health: { life, since: 0 }, heardAt: now };
          if (who === this.me) this.own = { health: hurt.health, at: now };
          else this.healths.set(who, hurt);
        }
      }
      this.pass(message);
    }
  }

  private pass(event: LiveEvent): void {
    for (const follower of this.followers) follower(event);
  }

  /** The life of the player now, or null for somebody who is no hero. */
  get life(): number | null {
    return this.realm === "arena" ? lifeOf(this.own.health, this.own.at, performance.now()) : null;
  }

  /** Name and clothes of somebody on foot. */
  personOf(who: number): Pick<Person, "name" | "look"> | null {
    return this.others.get(who) ?? null;
  }

  private welcome(person: Person): void {
    const { x, y, z, heading } = person.step;
    const now = performance.now();
    this.others.set(person.who, { ...person, x, y, z, heading, heardAt: now, act: null, emote: null });
    if (person.health) this.healths.set(person.who, { health: person.health, heardAt: now });
  }

  private tell(word: LiveWord): Promise<void> {
    return this.say(word, "leave" in word);
  }

  /** Tells where the figure of the player is, as often as it is worth it. */
  walk(step: Step): void {
    const now = performance.now();
    if (!this.isSeated || this.talking || now - this.toldAt < STEP_PAUSE) return;
    const { told } = this;
    const moved =
      !told ||
      Math.hypot(step.x - told.x, step.z - told.z, (step.y ?? 0) - (told.y ?? 0)) > 0.05 ||
      Math.abs(turnBetween(told.heading, step.heading)) > 0.06 ||
      (step.speed === 0) !== (told.speed === 0);
    if (!moved && now - this.toldAt < SIGN_OF_LIFE) return;
    this.told = step;
    this.toldAt = now;
    this.talking = true;
    void this.tell({ step }).finally(() => {
      this.talking = false;
    });
  }

  act(act: ActId | DanceId): void {
    void this.tell({ act });
  }

  attack(attack: AttackId): void {
    void this.tell({ attack });
  }

  endBall(): void {
    void this.tell({ endBall: true });
  }

  emote(emote: number): void {
    void this.tell({ emote });
  }

  /** The figure goes home, but the device keeps watching the world from above. */
  leave(): void {
    if (this.told) void this.tell({ leave: true });
    this.told = null;
  }

  /** Moves everybody a little further and returns how they are to be drawn. */
  figures(dt: number): Figure[] {
    const now = performance.now();
    return [...this.others.values()].map((other) => {
      const { step } = other;
      const silent = (now - other.heardAt) / 1000;
      const ahead = Math.min(LONGEST_GUESS, silent) * step.speed;
      const goal = { x: step.x + Math.sin(step.heading) * ahead, z: step.z + Math.cos(step.heading) * ahead };
      const far = Math.hypot(goal.x - other.x, goal.z - other.z) > 12;
      const share = far ? 1 : Math.min(1, dt * 8);
      other.x += (goal.x - other.x) * share;
      other.z += (goal.z - other.z) * share;
      if (step.y !== undefined) other.y = (other.y ?? step.y) + (step.y - (other.y ?? step.y)) * share;
      other.heading += turnBetween(other.heading, step.heading) * share;
      if (other.act && (other.act.seconds += dt) >= ACT_SECONDS[other.act.id]) other.act = null;
      if (other.emote && (other.emote.seconds += dt) >= EMOTE_SECONDS) other.emote = null;
      const { who, name, look, x, y, z, heading, act, emote, kin = false } = other;
      const speed = silent > LOST ? 0 : step.speed;
      const known = this.healths.get(who);
      const life = this.realm === "arena" && known ? lifeOf(known.health, known.heardAt, now) : null;
      const tool = kin ? TOOLS[this.realm] : null;
      return { who, name, look, x, y, z, heading, speed, act, emote: emote && EMOTES[emote.index], kin, tool, life };
    });
  }
}
