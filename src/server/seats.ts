import crypto from "node:crypto";
import type { Look } from "@/lib/avatar";
import type { RealmId } from "@/lib/realms";

/** Everything others learn about a player. */
export interface Shown {
  village: number;
  name: string;
  look: Look;
}

/** What the server knows about a player who is there. */
export interface Visitor extends Shown {
  /** The place of the village in the world. */
  slot: number;
  realm: RealmId;
  /** The finished steps of the barracks of a hero. */
  barracks: number;
}

export function shownOf({ village, name, look }: Visitor): Shown {
  return { village, name, look };
}

/** A device that listens. */
export interface Seat<Message> {
  /** Whoever knows it may speak for this seat. */
  key: string;
  /** A number for this visit only. */
  who: number;
  playerId: number;
  visitor: Visitor;
  send: (message: Message) => void;
  heardAt: number;
  words: number;
}

/** After this silence somebody who was there is taken to be gone. */
const SILENCE = 30_000;
const MOST_SEATS = 300;
const MOST_SEATS_OF_A_PLAYER = 4;
/** Words a second somebody may say, and how many at once. */
const WORDS = 15;

/**
 * The devices on one line and their keys. Whoever knows a key may speak for its seat, so that a step costs
 * no look into the database. It all lives in memory: after a restart the devices simply come back.
 */
export class Seats<Message, S extends Seat<Message>> {
  private readonly byKey = new Map<string, S>();
  private last = 0;

  constructor(
    private readonly clock: () => number,
    private readonly onLeft: (seat: S) => void,
    /** For a game that is quicker than walking around, a device has to say more. */
    private readonly wordsASecond = WORDS
  ) {}

  /** Gives a device a seat, or null when all are taken. */
  take(
    from: Pick<S, "playerId" | "visitor" | "send">,
    more: Omit<S, keyof Seat<Message>>
  ): S | null {
    const own = [...this.byKey].filter(([, seat]) => seat.playerId === from.playerId);
    // A page that was closed without a word is replaced by the new one.
    if (own.length >= MOST_SEATS_OF_A_PLAYER) this.leave(own[0][0]);
    if (this.byKey.size >= MOST_SEATS) return null;
    const key = crypto.randomBytes(18).toString("base64url");
    const seat = { ...from, ...more, key, who: ++this.last, heardAt: this.clock(), words: this.wordsASecond } as unknown as S;
    this.byKey.set(key, seat);
    return seat;
  }

  all(): S[] {
    return [...this.byKey.values()];
  }

  /** The seat of a key, which has just given a sign of life, or null when nobody has this key any more. */
  speaker(key: string): S | null {
    const seat = this.byKey.get(key);
    if (!seat) return null;
    const now = this.clock();
    seat.words = Math.min(this.wordsASecond, seat.words + ((now - seat.heardAt) / 1000) * this.wordsASecond);
    seat.heardAt = now;
    return seat;
  }

  /** Counts one more word. False for somebody who talks too much. */
  mayTalk(seat: S): boolean {
    if (seat.words < 1) return false;
    seat.words--;
    return true;
  }

  isSilent(seat: S): boolean {
    return seat.heardAt < this.clock() - SILENCE;
  }

  leave(key: string): void {
    const seat = this.byKey.get(key);
    if (!seat) return;
    this.byKey.delete(key);
    this.onLeft(seat);
  }
}
