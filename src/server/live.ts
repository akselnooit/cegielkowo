import crypto from "node:crypto";
import type { LiveMessage, LiveWord, Person, Step } from "@/lib/live";

/** Steps go out together this often: smooth to look at, and gentle to the batteries. */
const STEP_PAUSE = 120;
/** A device tells that it is still there every few seconds; after this silence its figure goes home. */
const SILENCE = 30_000;
const MOST_SEATS = 300;
const MOST_SEATS_OF_A_PLAYER = 4;
/** Words a second somebody may say, and how many at once. */
const WORDS = 15;

type Visitor = Omit<Person, "who" | "step">;

interface Seat {
  who: number;
  playerId: number;
  visitor: Visitor;
  send: (message: LiveMessage) => void;
  /** Null as long as the player looks at the world from above. */
  step: Step | null;
  heardAt: number;
  words: number;
}

/**
 * Everybody who is in the world right now. It lives in memory: when the server restarts, the devices
 * simply come back.
 */
export class LiveWorld {
  private readonly seats = new Map<string, Seat>();
  private readonly moved = new Set<Seat>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private last = 0;

  constructor(private readonly clock: () => number = Date.now) {}

  /** Gives a device a seat. It hears everything from now on, and with its key it can speak. */
  join(playerId: number, visitor: Visitor, send: Seat["send"]): { key: string; leave: () => void } | null {
    const own = [...this.seats].filter(([, seat]) => seat.playerId === playerId);
    // A page that was closed without a word is replaced by the new one.
    if (own.length >= MOST_SEATS_OF_A_PLAYER) this.remove(own[0][0]);
    if (this.seats.size >= MOST_SEATS) return null;
    const key = crypto.randomBytes(18).toString("base64url");
    const seat: Seat = {
      who: ++this.last,
      playerId,
      visitor,
      send,
      step: null,
      heardAt: this.clock(),
      words: WORDS,
    };
    this.seats.set(key, seat);
    this.forgetTheSilent();
    send({ type: "hello", seat: key, you: seat.who, people: this.people() });
    return { key, leave: () => this.remove(key) };
  }

  /** What somebody says. False when nobody has this key any more. */
  hear(key: string, word: LiveWord): boolean {
    const seat = this.seats.get(key);
    if (!seat) return false;
    const now = this.clock();
    seat.words = Math.min(WORDS, seat.words + ((now - seat.heardAt) / 1000) * WORDS);
    seat.heardAt = now;
    if ("leave" in word) {
      this.goHome(seat);
      return true;
    }
    if (seat.words < 1) return true;
    seat.words--;
    if ("step" in word) {
      const arrived = seat.step === null;
      seat.step = word.step;
      if (arrived) this.tell({ type: "joined", person: this.personOf(seat)! }, seat);
      else this.announce(seat);
    } else if (seat.step) {
      const { who } = seat;
      this.tell("act" in word ? { type: "act", who, act: word.act } : { type: "emote", who, emote: word.emote }, seat);
    }
    return true;
  }

  people(): Person[] {
    return [...this.seats.values()].flatMap((seat) => this.personOf(seat) ?? []);
  }

  private personOf({ who, visitor, step }: Seat): Person | null {
    return step && { who, ...visitor, step };
  }

  private tell(message: LiveMessage, except?: Seat): void {
    for (const seat of this.seats.values()) if (seat !== except) seat.send(message);
  }

  private announce(seat: Seat): void {
    this.moved.add(seat);
    this.timer ??= setTimeout(() => this.sendSteps(), STEP_PAUSE);
  }

  private sendSteps(): void {
    this.timer = null;
    const steps = [...this.moved].flatMap((seat): [number, Step][] => (seat.step ? [[seat.who, seat.step]] : []));
    this.moved.clear();
    this.forgetTheSilent();
    if (steps.length === 0) return;
    for (const seat of this.seats.values()) {
      const others = steps.filter(([who]) => who !== seat.who);
      if (others.length > 0) seat.send({ type: "steps", steps: others });
    }
  }

  private forgetTheSilent(): void {
    const silentSince = this.clock() - SILENCE;
    for (const seat of this.seats.values()) if (seat.step && seat.heardAt < silentSince) this.goHome(seat);
  }

  private goHome(seat: Seat): void {
    if (!seat.step) return;
    seat.step = null;
    this.moved.delete(seat);
    this.tell({ type: "left", who: seat.who }, seat);
  }

  private remove(key: string): void {
    const seat = this.seats.get(key);
    if (!seat) return;
    this.seats.delete(key);
    this.goHome(seat);
  }
}

declare global {
  // The development server loads this module again after every change; the visitors stay.
  var __cegielkowoLive: LiveWorld | undefined;
}

export function liveWorld(): LiveWorld {
  return (globalThis.__cegielkowoLive ??= new LiveWorld());
}
