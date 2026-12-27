import { MOST_HERE, type Present, type Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { followed, isInVillage, type Trail } from "@/lib/travel";
import { Arena } from "@/server/arena";
import { Balls } from "@/server/balls";
import { addPoints } from "@/server/board";
import { LiveCave } from "@/server/live-cave";
import { LiveMalinka } from "@/server/live-malinka";
import { hillBest, launcherOf, payRound, saveMatch } from "@/server/malinka";
import { OnFoot, type Place } from "@/server/on-foot";
import { GameRooms } from "@/server/rooms";
import { shownOf, type Visitor } from "@/server/seats";

/** The list of those who play does not have to be right to the moment. */
const LIST_PAUSE = 400;

/** Somebody who plays somewhere else than in the world. */
interface Elsewhere {
  playerId: number;
  visitor: Visitor;
  game: Exclude<Present["doing"], "walking" | "looking">;
}

/** Everybody who is in the world right now. */
export class LiveWorld extends OnFoot {
  private listTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly balls: Balls<Place>;

  constructor(
    clock: () => number = Date.now,
    /** Those who play a game or are in the cave at the moment and not in the world. */
    private readonly elsewhere: () => Elsewhere[] = () => [],
    onPoints: (playerId: number, points: number) => void = () => {},
    arena = new Arena(clock)
  ) {
    super(clock, arena, onPoints);
    this.balls = new Balls(clock, (seat, dancers, playing) => seat.send({ type: "ball", dancers, playing }));
  }

  /** Everybody starts at home. */
  protected isEntrance(step: Step, visitor: Visitor): boolean {
    return isInVillage(step, visitor.slot);
  }

  protected follow(trail: Trail, step: Step, now: number): Trail | null {
    return followed(trail, step, now);
  }

  /** At a ball one dances on the spot, and nobody disturbs it. */
  protected isHeld(seat: Place): boolean {
    return this.balls.isDancing(seat);
  }

  protected hasWalked(seat: Place): void {
    if (seat.visitor.realm !== "palace") return;
    this.balls.meet(seat, this.seats.all().filter((other) => other !== seat && other.visitor.realm === "palace"));
  }

  protected hasLeft(seat: Place): void {
    this.balls.leave(seat, false);
  }

  protected endBall(seat: Place): void {
    this.balls.leave(seat, true);
  }

  protected peopleChanged(): void {
    this.announceList();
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
    for (const { playerId, visitor, game } of this.elsewhere()) add(playerId, visitor, { doing: game, who: null });
    for (const { playerId, visitor } of seats) add(playerId, visitor, { doing: "looking", who: null });
    return [...list.values()].sort((a, b) => Number(b.kin ?? 0) - Number(a.kin ?? 0));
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
}

interface Live {
  world: LiveWorld;
  rooms: GameRooms;
  cave: LiveCave;
  malinka: LiveMalinka;
}

declare global {
  // The development server loads this module again after every change; the visitors stay.
  var __cegielkowoLive: Live | undefined;
}

function open(): Live {
  const onChange = () => world.announceList();
  // A fight goes on when the database is away for a moment; only these points are lost then.
  const onPoints = (playerId: number, points: number) =>
    void addPoints(playerId, points).catch((error) => console.error("points were not saved", error));
  // Whoever was hurt above is so in the cave as well.
  const arena = new Arena(Date.now);
  const rooms: GameRooms = new GameRooms(Date.now, onChange);
  const cave: LiveCave = new LiveCave(Date.now, onChange, onPoints, arena);
  const malinka: LiveMalinka = new LiveMalinka(Date.now, { pay: payRound, save: saveMatch, best: hillBest, paint: launcherOf }, onChange);
  const world: LiveWorld = new LiveWorld(Date.now, () => [...rooms.players(), ...cave.players(), ...malinka.players()], onPoints, arena);
  return { world, rooms, cave, malinka };
}

const live = (): Live => (globalThis.__cegielkowoLive ??= open());

export function liveWorld(): LiveWorld {
  return live().world;
}

export function gameRooms(): GameRooms {
  return live().rooms;
}

export function liveCave(): LiveCave {
  return live().cave;
}

export function liveMalinka(): LiveMalinka {
  return live().malinka;
}
