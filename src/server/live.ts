import { MOST_HERE, type LiveMessage, type LiveWord, type Person, type Present, type Step } from "@/lib/live";
import { GameRooms } from "@/server/rooms";
import { Seats, type Seat, type Visitor } from "@/server/seats";

/** Steps go out together this often: smooth to look at, and gentle to the batteries. */
const STEP_PAUSE = 120;
/** The list of those who play does not have to be right to the moment. */
const LIST_PAUSE = 400;

interface Place extends Seat<LiveMessage> {
  /** Null as long as the player looks at the world from above. */
  step: Step | null;
}

/** Everybody who is in the world right now. */
export class LiveWorld {
  private readonly seats: Seats<LiveMessage, Place>;
  private readonly moved = new Set<Place>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    clock: () => number = Date.now,
    /** Those who play a game at the moment and are not in the world. */
    private readonly inGames: () => ReturnType<GameRooms["players"]> = () => []
  ) {
    this.seats = new Seats(clock, (seat) => {
      this.goHome(seat);
      this.announceList();
    });
  }

  /** Gives a device a seat. It hears everything from now on, and with its key it can speak. */
  join(playerId: number, visitor: Visitor, send: Place["send"]): { key: string; leave: () => void } | null {
    const seat = this.seats.take({ playerId, visitor, send }, { step: null });
    if (!seat) return null;
    this.forgetTheSilent();
    send({ type: "hello", seat: seat.key, you: seat.who, people: this.people() });
    this.announceList();
    return { key: seat.key, leave: () => this.seats.leave(seat.key) };
  }

  /** What somebody says. False when nobody has this key any more. */
  hear(key: string, word: LiveWord): boolean {
    const seat = this.seats.speaker(key);
    if (!seat) return false;
    if ("leave" in word) {
      this.goHome(seat);
      return true;
    }
    if (!this.seats.mayTalk(seat)) return true;
    if ("step" in word) {
      const arrived = seat.step === null;
      seat.step = word.step;
      if (arrived) {
        this.tell({ type: "joined", person: this.personOf(seat)! }, seat);
        this.announceList();
      } else {
        this.announce(seat);
      }
    } else if (seat.step) {
      const { who } = seat;
      this.tell("act" in word ? { type: "act", who, act: word.act } : { type: "emote", who, emote: word.emote }, seat);
    }
    return true;
  }

  people(): Person[] {
    return this.seats.all().flatMap((seat) => this.personOf(seat) ?? []);
  }

  /** Everybody who plays right now, each player once: on foot before in a game, and in a game before just looking. */
  everybody(): Present[] {
    const seats = this.seats.all();
    const list = new Map<number, Present>();
    const add = (playerId: number, { village, name, look }: Visitor, more: Pick<Present, "doing" | "who">) => {
      if (!list.has(playerId)) list.set(playerId, { village, name, look, ...more });
    };
    for (const { playerId, visitor, step, who } of seats) if (step) add(playerId, visitor, { doing: "walking", who });
    for (const { playerId, visitor, game } of this.inGames()) add(playerId, visitor, { doing: game, who: null });
    for (const { playerId, visitor } of seats) add(playerId, visitor, { doing: "looking", who: null });
    return [...list.values()];
  }

  /** Tells everybody in the world soon who is playing. */
  announceList(): void {
    this.listTimer ??= setTimeout(() => {
      this.listTimer = null;
      const here = this.everybody();
      this.tell({ type: "here", count: here.length, here: here.slice(0, MOST_HERE) });
    }, LIST_PAUSE);
  }

  private personOf({ who, visitor, step }: Place): Person | null {
    return step && { who, ...visitor, step };
  }

  private tell(message: LiveMessage, except?: Place): void {
    for (const seat of this.seats.all()) if (seat !== except) seat.send(message);
  }

  private announce(seat: Place): void {
    this.moved.add(seat);
    this.timer ??= setTimeout(() => this.sendSteps(), STEP_PAUSE);
  }

  private sendSteps(): void {
    this.timer = null;
    const steps = [...this.moved].flatMap((seat): [number, Step][] => (seat.step ? [[seat.who, seat.step]] : []));
    this.moved.clear();
    this.forgetTheSilent();
    if (steps.length === 0) return;
    for (const seat of this.seats.all()) {
      const others = steps.filter(([who]) => who !== seat.who);
      if (others.length > 0) seat.send({ type: "steps", steps: others });
    }
  }

  private forgetTheSilent(): void {
    for (const seat of this.seats.all()) if (seat.step && this.seats.isSilent(seat)) this.goHome(seat);
  }

  private goHome(seat: Place): void {
    if (!seat.step) return;
    seat.step = null;
    this.moved.delete(seat);
    this.tell({ type: "left", who: seat.who }, seat);
    this.announceList();
  }
}

declare global {
  // The development server loads this module again after every change; the visitors stay.
  var __cegielkowoLive: { world: LiveWorld; rooms: GameRooms } | undefined;
}

function open() {
  const rooms: GameRooms = new GameRooms(Date.now, () => world.announceList());
  const world: LiveWorld = new LiveWorld(Date.now, () => rooms.players());
  return { world, rooms };
}

export function liveWorld(): LiveWorld {
  return (globalThis.__cegielkowoLive ??= open()).world;
}

export function gameRooms(): GameRooms {
  return (globalThis.__cegielkowoLive ??= open()).rooms;
}
