import { ATTACKS, barracksFor, type AttackId } from "@/lib/duel";
import type { LiveMessage, LiveWord, Person, Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { freshTrail, type Trail } from "@/lib/travel";
import type { Arena, Standing } from "@/server/arena";
import { Seats, shownOf, type Seat, type Visitor } from "@/server/seats";

/** Steps go out together this often: smooth to look at, and gentle to the batteries. */
const STEP_PAUSE = 120;
/** Whoever has not been on foot for so long begins anew. */
const TRAIL_MEMORY = 3_600_000;

export interface Place extends Seat<LiveMessage> {
  /** Null as long as the player is not on foot. */
  step: Step | null;
  /** How the figure got here. */
  trail: Trail | null;
}

/** Everybody who walks around in one place, the world above or the cave below: who is where, and who hits whom. */
export abstract class OnFoot {
  protected readonly seats: Seats<LiveMessage, Place>;
  private readonly moved = new Set<Place>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Where every player was last on foot; nobody gets anywhere without walking or jumping. */
  private readonly trails = new Map<number, Trail>();

  constructor(
    protected readonly clock: () => number,
    private readonly arena: Arena,
    /** Writes down the points of a hero. */
    private readonly onPoints: (playerId: number, points: number) => void
  ) {
    this.seats = new Seats(clock, (seat) => {
      this.goHome(seat);
      this.peopleChanged();
    });
  }

  /** Whether somebody who has just come may stand there, wherever they were before. */
  protected abstract isEntrance(step: Step, visitor: Visitor): boolean;
  /** The trail after a step, or null when nobody can have got there. */
  protected abstract follow(trail: Trail, step: Step, now: number): Trail | null;
  /** Somebody has come, gone, begun to walk or stopped. */
  protected abstract peopleChanged(): void;
  /** Whether somebody stays where they are, whatever their device says. */
  protected isHeld?(seat: Place): boolean;
  /** Whether something is between two places that no attack gets through. */
  protected isApart?(from: Step, to: Step): boolean;
  /** Somebody has just taken a step, or is gone. */
  protected hasWalked?(seat: Place): void;
  protected hasLeft?(seat: Place): void;
  protected endBall?(seat: Place): void;

  /** Gives a device a seat. It hears everything from now on, and with its key it can speak. */
  join(playerId: number, visitor: Visitor, send: Place["send"]): { key: string; leave: () => void } | null {
    const seat = this.seats.take({ playerId, visitor, send }, { step: null, trail: null });
    if (!seat) return null;
    this.forgetTheSilent();
    send({ type: "hello", seat: seat.key, you: seat.who, people: this.people(visitor.realm) });
    this.peopleChanged();
    return { key: seat.key, leave: () => this.seats.leave(seat.key) };
  }

  /** What somebody says. False when nobody has this key any more. */
  hear(key: string, word: LiveWord): boolean {
    const seat = this.seats.speaker(key);
    if (!seat) return false;
    if ("leave" in word) this.goHome(seat);
    else if ("endBall" in word) this.endBall?.(seat);
    else if (!this.seats.mayTalk(seat)) return true;
    else if ("step" in word) this.walk(seat, word.step);
    else if ("attack" in word) this.strike(seat, word.attack);
    else if (seat.step) {
      const { who } = seat;
      this.tell("act" in word ? { type: "act", who, act: word.act } : { type: "emote", who, emote: word.emote }, seat);
    }
    return true;
  }

  private walk(seat: Place, step: Step): void {
    const { playerId, visitor } = seat;
    const now = this.clock();
    const arrived = seat.step === null;
    // Whoever comes in starts at the entrance. Anywhere else they have to have been before their line broke.
    const last = this.trails.get(playerId);
    const before = arrived ? last : seat.trail;
    const startsAnew = !before || (arrived && this.isEntrance(step, visitor));
    const trail = startsAnew ? freshTrail(step, now, last?.jumpedAt) : this.follow(before, step, now);
    if (!trail) return;
    seat.trail = trail;
    this.trails.set(playerId, trail);
    if (!this.isHeld?.(seat)) seat.step = step;
    if (arrived) {
      this.tell((realm) => ({ type: "joined", person: this.personOf(seat, realm)! }), seat);
      this.peopleChanged();
    } else {
      this.announce(seat);
    }
    this.hasWalked?.(seat);
  }

  private strike(seat: Place, attack: AttackId): void {
    const { who, playerId, visitor, step } = seat;
    if (visitor.realm !== "arena" || !step || visitor.barracks < barracksFor(attack)) return;
    const standing = this.seats.all().flatMap((other): Standing[] =>
      other.step && !this.isHeld?.(other) && !this.isApart?.(step, other.step)
        ? [{ who: other.who, playerId: other.playerId, step: other.step, isHero: other.visitor.realm === "arena" }]
        : []
    );
    const done = this.arena.strike({ who, playerId, step, isHero: true }, attack, standing);
    if (!done) return;
    for (const other of this.seats.all()) {
      if (other.visitor.realm === "arena") other.send({ type: "attack", who, attack, hits: done.hits });
      // Everybody else sees somebody who greets them.
      else {
        const { looksLike } = ATTACKS[attack];
        other.send("act" in looksLike ? { type: "act", who, act: looksLike.act } : { type: "emote", who, emote: looksLike.emote });
      }
    }
    if (done.points === 0) return;
    seat.send({ type: "won", points: done.points });
    this.onPoints(playerId, done.points);
  }

  /** Everybody on foot, as somebody in a realm sees them. */
  people(realm: RealmId = "home"): Person[] {
    return this.seats.all().flatMap((seat) => this.personOf(seat, realm) ?? []);
  }

  protected kinship(visitor: Visitor, realm: RealmId): { kin?: true } {
    return realm !== "home" && visitor.realm === realm ? { kin: true } : {};
  }

  private personOf({ who, playerId, visitor, step }: Place, realm: RealmId): Person | null {
    if (!step) return null;
    const health = realm === "arena" ? { health: this.arena.healthOf(playerId) } : {};
    return { who, ...shownOf(visitor), step, ...this.kinship(visitor, realm), ...health };
  }

  /** Tells everybody the same, or everybody what is meant for their realm. */
  protected tell(message: LiveMessage | ((realm: RealmId) => LiveMessage), except?: Place): void {
    const written = new Map<RealmId, LiveMessage>();
    for (const seat of this.seats.all()) {
      if (seat === except) continue;
      if (typeof message !== "function") {
        seat.send(message);
        continue;
      }
      const { realm } = seat.visitor;
      const own = written.get(realm) ?? message(realm);
      written.set(realm, own);
      seat.send(own);
    }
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
    this.hasLeft?.(seat);
    seat.step = null;
    const now = this.clock();
    for (const [playerId, { at }] of this.trails) if (now - at > TRAIL_MEMORY) this.trails.delete(playerId);
    this.moved.delete(seat);
    this.tell({ type: "left", who: seat.who }, seat);
    this.peopleChanged();
  }
}
