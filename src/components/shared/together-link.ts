import { LiveLine } from "@/components/shared/live-line";
import type { Companion, Sights, TogetherGame, TogetherMessage } from "@/lib/together";

/** At most this often a device shows where it is in the game, in milliseconds. */
const SIGHT_PAUSE = 90;
/** Also when nothing changes the server hears now and then that somebody is still there. */
const SIGN_OF_LIFE = 8_000;

/** Somebody beside the player, with the moment of the last sign of them. */
export interface Fellow<Game extends TogetherGame> extends Companion<Sights[Game]> {
  heardAt: number;
}

interface Listener {
  /** Somebody comes, goes or moves. */
  change: () => void;
  /** The player sits down, or somebody sits down beside them. */
  meet: () => void;
}

/** The line to the few others who play the same game right now. */
export class TogetherLink<Game extends TogetherGame> extends LiveLine<TogetherMessage<Sights[Game]>> {
  private readonly near = new Map<number, Fellow<Game>>();
  private self: Companion<Sights[Game]> | null = null;
  private told = "";
  private toldAt = 0;
  private talking = false;
  private listener: Listener | null = null;

  constructor(readonly game: Game) {
    super(`/api/together?game=${game}`);
  }

  /** Tells what happens, until the function that comes back is called. */
  listen(listener: Listener): () => void {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  /** How others see the player; null while there is no connection. */
  get you(): Companion<Sights[Game]> | null {
    return this.self;
  }

  /** The others, in the order of their places. */
  get others(): Fellow<Game>[] {
    return [...this.near.values()].sort((a, b) => a.place - b.place);
  }

  /** The numbers of the meadows or roads where the others are. */
  get courses(): number[] {
    return this.others.flatMap(({ sight }) => (sight && "course" in sight ? sight.course : []));
  }

  /**
   * Where somebody plays who was here before the player, or null. Only the later one moves, or two who
   * come at the same time would simply change places.
   */
  get hostCourse(): number | null {
    const { self } = this;
    const host = this.others.find(({ who, sight }) => self && who < self.who && sight && "course" in sight);
    return (host?.sight as { course: number } | undefined)?.course ?? null;
  }

  protected hear(message: TogetherMessage<Sights[Game]>): void {
    if (message.type === "hello") {
      this.sitDown(message.seat);
      this.self = message.you;
      for (const other of message.others) this.welcome(other);
      this.listener?.meet();
    } else if (message.type === "joined") {
      this.welcome(message.companion);
      this.listener?.meet();
    } else if (message.type === "left") {
      this.near.delete(message.who);
    } else {
      for (const [who, sight] of message.sights) {
        const other = this.near.get(who);
        if (!other) continue;
        // The first sight of somebody is a meeting as well: only now it is known where they play.
        const isNew = other.sight === null;
        Object.assign(other, { sight, heardAt: performance.now() });
        if (isNew) this.listener?.meet();
      }
    }
    this.listener?.change();
  }

  private welcome(other: Companion<Sights[Game]>): void {
    this.near.set(other.who, { ...other, heardAt: performance.now() });
  }

  protected forget(): void {
    this.near.clear();
    this.self = null;
    this.told = "";
    this.listener?.change();
  }

  /** Shows the others where the player is, as often as it is worth it. */
  show(sight: Sights[Game]): void {
    const now = performance.now();
    if (!this.isSeated || this.talking || now - this.toldAt < SIGHT_PAUSE) return;
    // Alone at the table there is nobody to show anything to but the next one who comes.
    const text = JSON.stringify(sight);
    const pause = this.near.size === 0 ? 1_000 : 0;
    if (now - this.toldAt < (text === this.told ? SIGN_OF_LIFE : pause)) return;
    this.told = text;
    this.toldAt = now;
    this.talking = true;
    void this.say({ sight }).finally(() => {
      this.talking = false;
    });
  }
}
