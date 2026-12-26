import { ATTACKS, barracksFor, type AttackId } from "@/lib/duel";
import { MOST_HERE, type LiveMessage, type LiveWord, type Person, type Present, type Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { followed, freshTrail, isInVillage, type Trail } from "@/lib/travel";
import { Arena, type Standing } from "@/server/arena";
import { Balls } from "@/server/balls";
import { addPoints } from "@/server/board";
import { GameRooms } from "@/server/rooms";
import { Seats, shownOf, type Seat, type Visitor } from "@/server/seats";

/** Steps go out together this often: smooth to look at, and gentle to the batteries. */
const STEP_PAUSE = 120;
/** The list of those who play does not have to be right to the moment. */
const LIST_PAUSE = 400;
/** Whoever has not been on foot for so long begins anew. */
const TRAIL_MEMORY = 3_600_000;

interface Place extends Seat<LiveMessage> {
  /** Null as long as the player looks at the world from above. */
  step: Step | null;
  /** How the figure got here. */
  trail: Trail | null;
}

/** Everybody who is in the world right now. */
export class LiveWorld {
  private readonly seats: Seats<LiveMessage, Place>;
  private readonly moved = new Set<Place>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listTimer: ReturnType<typeof setTimeout> | null = null;
  /** Where every player was last on foot; nobody gets anywhere without walking or jumping. */
  private readonly trails = new Map<number, Trail>();
  private readonly arena: Arena;
  private readonly balls: Balls<Place>;

  constructor(
    private readonly clock: () => number = Date.now,
    /** Those who play a game at the moment and are not in the world. */
    private readonly inGames: () => ReturnType<GameRooms["players"]> = () => [],
    /** Writes down the points of a hero. */
    private readonly onPoints: (playerId: number, points: number) => void = () => {}
  ) {
    this.seats = new Seats(clock, (seat) => {
      this.goHome(seat);
      this.announceList();
    });
    this.arena = new Arena(clock);
    this.balls = new Balls(clock, (seat, dancers, playing) => seat.send({ type: "ball", dancers, playing }));
  }

  /** Gives a device a seat. It hears everything from now on, and with its key it can speak. */
  join(playerId: number, visitor: Visitor, send: Place["send"]): { key: string; leave: () => void } | null {
    const seat = this.seats.take({ playerId, visitor, send }, { step: null, trail: null });
    if (!seat) return null;
    this.forgetTheSilent();
    send({ type: "hello", seat: seat.key, you: seat.who, people: this.people(visitor.realm) });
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
    if ("endBall" in word) {
      this.balls.leave(seat, true);
      return true;
    }
    if (!this.seats.mayTalk(seat)) return true;
    if ("step" in word) this.walk(seat, word.step);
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
    // Whoever comes into the world starts at home. Anywhere else they have to have been before their line broke.
    const last = this.trails.get(playerId);
    const before = arrived ? last : seat.trail;
    const startsAnew = !before || (arrived && isInVillage(step, visitor.slot));
    const trail = startsAnew ? freshTrail(step, now, last?.jumpedAt) : followed(before, step, now);
    if (!trail) return;
    seat.trail = trail;
    this.trails.set(playerId, trail);
    // At a ball one dances on the spot.
    if (!this.balls.isDancing(seat)) seat.step = step;
    if (arrived) {
      this.tell((realm) => ({ type: "joined", person: this.personOf(seat, realm)! }), seat);
      this.announceList();
    } else {
      this.announce(seat);
    }
    if (visitor.realm === "palace") {
      this.balls.meet(seat, this.seats.all().filter((other) => other !== seat && other.visitor.realm === "palace"));
    }
  }

  private strike(seat: Place, attack: AttackId): void {
    const { who, playerId, visitor, step } = seat;
    if (visitor.realm !== "arena" || !step || visitor.barracks < barracksFor(attack)) return;
    const standing = this.seats.all().flatMap((other): Standing[] =>
      // Nobody disturbs a ball.
      other.step && !this.balls.isDancing(other)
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

  /**
   * Everybody who plays right now, each player once: on foot before in a game, and in a game before just
   * looking. Only somebody in the same realm learns who else is there, and hears about those first.
   */
  everybody(realm: RealmId = "home"): Present[] {
    const seats = this.seats.all();
    const list = new Map<number, Present>();
    const add = (playerId: number, visitor: Visitor, more: Pick<Present, "doing" | "who">) => {
      if (!list.has(playerId)) list.set(playerId, { ...shownOf(visitor), ...more, ...this.kinship(visitor, realm) });
    };
    for (const { playerId, visitor, step, who } of seats) if (step) add(playerId, visitor, { doing: "walking", who });
    for (const { playerId, visitor, game } of this.inGames()) add(playerId, visitor, { doing: game, who: null });
    for (const { playerId, visitor } of seats) add(playerId, visitor, { doing: "looking", who: null });
    return [...list.values()].sort((a, b) => Number(b.kin ?? 0) - Number(a.kin ?? 0));
  }

  private kinship(visitor: Visitor, realm: RealmId): { kin?: true } {
    return realm !== "home" && visitor.realm === realm ? { kin: true } : {};
  }

  /** Tells everybody in the world soon who is playing. */
  announceList(): void {
    this.listTimer ??= setTimeout(() => {
      this.listTimer = null;
      this.tell((realm) => {
        const here = this.everybody(realm);
        return { type: "here", count: here.length, here: here.slice(0, MOST_HERE) };
      });
    }, LIST_PAUSE);
  }

  private personOf({ who, playerId, visitor, step }: Place, realm: RealmId): Person | null {
    if (!step) return null;
    const health = realm === "arena" ? { health: this.arena.healthOf(playerId) } : {};
    return { who, ...shownOf(visitor), step, ...this.kinship(visitor, realm), ...health };
  }

  /** Tells everybody the same, or everybody what is meant for their realm. */
  private tell(message: LiveMessage | ((realm: RealmId) => LiveMessage), except?: Place): void {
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
    this.balls.leave(seat, false);
    seat.step = null;
    const now = this.clock();
    for (const [playerId, { at }] of this.trails) if (now - at > TRAIL_MEMORY) this.trails.delete(playerId);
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
  const world: LiveWorld = new LiveWorld(
    Date.now,
    () => rooms.players(),
    // A fight goes on when the database is away for a moment; only these points are lost then.
    (playerId, points) => void addPoints(playerId, points).catch((error) => console.error("points were not saved", error))
  );
  return { world, rooms };
}

export function liveWorld(): LiveWorld {
  return (globalThis.__cegielkowoLive ??= open()).world;
}

export function gameRooms(): GameRooms {
  return (globalThis.__cegielkowoLive ??= open()).rooms;
}
