import type { Figure } from "@/components/people/people";
import { EMOTE_SECONDS } from "@/components/people/walker";
import { ACT_SECONDS, EMOTES, type ActId } from "@/lib/avatar-moves";
import type { LiveMessage, LiveWord, Person, Step } from "@/lib/live";
import { turnBetween } from "@/lib/walking";

/** At most this often a device tells where its figure is, in milliseconds. */
const STEP_PAUSE = 130;
/** Also somebody who stands still says now and then that they are still there. */
const SIGN_OF_LIFE = 8_000;
/** Others are drawn a little ahead of their last step, but never further than this many seconds. */
const LONGEST_GUESS = 0.35;
/** Whoever walks says so all the time. After this many silent seconds the legs stand still as well. */
const LOST = 1.5;

interface Other extends Person {
  /** Where they are drawn. */
  x: number;
  z: number;
  heading: number;
  heardAt: number;
  act: { id: ActId; seconds: number } | null;
  emote: { index: number; seconds: number } | null;
}

/** The line to everybody else who is in the world right now. */
export class LiveLink {
  private source: EventSource | null = null;
  private seat: string | null = null;
  private readonly others = new Map<number, Other>();
  private told: Step | null = null;
  private toldAt = 0;
  private talking = false;

  open(): void {
    if (this.source) return;
    // The browser connects again by itself whenever the line breaks; then there is a new seat.
    this.source = new EventSource("/api/live");
    this.source.onmessage = (event) => this.hear(JSON.parse(event.data) as LiveMessage);
    this.source.onerror = () => {
      this.seat = this.told = null;
      this.others.clear();
    };
  }

  close(): void {
    this.source?.close();
    this.source = null;
    this.seat = this.told = null;
    this.others.clear();
  }

  private hear(message: LiveMessage): void {
    if (message.type === "hello") {
      this.seat = message.seat;
      this.told = null;
      this.others.clear();
      for (const person of message.people) this.welcome(person);
    } else if (message.type === "joined") {
      this.welcome(message.person);
    } else if (message.type === "left") {
      this.others.delete(message.who);
    } else if (message.type === "steps") {
      for (const [who, step] of message.steps) {
        const other = this.others.get(who);
        if (other) Object.assign(other, { step, heardAt: performance.now() });
      }
    } else {
      const other = this.others.get(message.who);
      if (!other) return;
      if (message.type === "act") other.act = { id: message.act, seconds: 0 };
      else other.emote = { index: message.emote, seconds: 0 };
    }
  }

  private welcome(person: Person): void {
    const { x, z, heading } = person.step;
    this.others.set(person.who, { ...person, x, z, heading, heardAt: performance.now(), act: null, emote: null });
  }

  private async say(word: LiveWord): Promise<void> {
    if (!this.seat) return;
    try {
      const response = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seat: this.seat, ...word }),
        // The last word when the page is closed has to arrive as well.
        keepalive: "leave" in word,
      });
      if (response.status !== 410) return;
      this.close();
      this.open();
    } catch {
      // The line itself notices that the connection is gone.
    }
  }

  /** Tells where the figure of the player is, as often as it is worth it. */
  walk(step: Step): void {
    const now = performance.now();
    if (!this.seat || this.talking || now - this.toldAt < STEP_PAUSE) return;
    const { told } = this;
    const moved =
      !told ||
      Math.hypot(step.x - told.x, step.z - told.z) > 0.05 ||
      Math.abs(turnBetween(told.heading, step.heading)) > 0.06 ||
      (step.speed === 0) !== (told.speed === 0);
    if (!moved && now - this.toldAt < SIGN_OF_LIFE) return;
    this.told = step;
    this.toldAt = now;
    this.talking = true;
    void this.say({ step }).finally(() => {
      this.talking = false;
    });
  }

  act(act: ActId): void {
    void this.say({ act });
  }

  emote(emote: number): void {
    void this.say({ emote });
  }

  /** The figure goes home, but the device keeps watching the world from above. */
  leave(): void {
    if (this.told) void this.say({ leave: true });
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
      other.heading += turnBetween(other.heading, step.heading) * share;
      if (other.act && (other.act.seconds += dt) >= ACT_SECONDS[other.act.id]) other.act = null;
      if (other.emote && (other.emote.seconds += dt) >= EMOTE_SECONDS) other.emote = null;
      const { who, name, look, x, z, heading, act, emote } = other;
      return { who, name, look, x, z, heading, speed: silent > LOST ? 0 : step.speed, act, emote: emote && EMOTES[emote.index] };
    });
  }
}
