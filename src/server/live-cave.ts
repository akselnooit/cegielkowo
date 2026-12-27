import { spotOf } from "@/lib/cave-grid";
import type { Kit } from "@/lib/cave-kit";
import { REACH, farFrom } from "@/lib/cave-sight";
import { followedBelow, isAtLift } from "@/lib/cave-travel";
import type { Step } from "@/lib/live";
import type { Trail } from "@/lib/travel";
import { Arena } from "@/server/arena";
import { OnFoot } from "@/server/on-foot";
import type { Visitor } from "@/server/seats";

/** So much further than on the device somebody may dig, because their last step is on its way as well. */
const LATE_STEPS = 9;
/** An attack does not go through the floor. */
const SAME_FLOOR = 3;
/** Blocks a second somebody may dig or build, and how many at once. */
const EDITS = { every: 14, most: 60 };

/** Everybody who is down in the cave right now. */
export class LiveCave extends OnFoot {
  private readonly busy = new Map<number, { left: number; at: number }>();

  constructor(
    clock: () => number = Date.now,
    /** Called when somebody comes down or goes up. */
    private readonly onChange: () => void = () => {},
    onPoints: (playerId: number, points: number) => void = () => {},
    arena = new Arena(clock)
  ) {
    super(clock, arena, onPoints);
  }

  protected isEntrance(step: Step): boolean {
    return isAtLift(step);
  }

  protected follow(trail: Trail, step: Step, now: number): Trail | null {
    return followedBelow(trail, step, now);
  }

  protected isApart(from: Step, to: Step): boolean {
    return Math.abs((from.y ?? 0) - (to.y ?? 0)) > SAME_FLOOR;
  }

  protected peopleChanged(): void {
    this.onChange();
  }

  /** Everybody in the cave, for the list of those who play. */
  players(): { playerId: number; visitor: Visitor; game: "cave" }[] {
    return this.seats.all().map(({ playerId, visitor }) => ({ playerId, visitor, game: "cave" }));
  }

  /**
   * Which places somebody can dig and build at from where they stand. "gone" is for somebody who is not on
   * foot in the cave, and "busy" for somebody who is faster than anybody can be.
   */
  reachOf(key: string, playerId: number, count: number): ((place: number) => boolean) | "gone" | "busy" {
    const seat = this.seats.all().find((other) => other.key === key && other.playerId === playerId);
    if (!seat?.step) return "gone";
    if (!this.canKeepUp(playerId, count)) return "busy";
    const { x, y = 0, z } = seat.step;
    return (place) => farFrom({ x, y, z }, spotOf(place)) <= REACH + LATE_STEPS;
  }

  private canKeepUp(playerId: number, count: number): boolean {
    const now = this.clock();
    for (const [other, { at }] of this.busy) if (now - at > 60_000) this.busy.delete(other);
    const { left, at } = this.busy.get(playerId) ?? { left: EDITS.most, at: now };
    const room = Math.min(EDITS.most, left + ((now - at) / 1000) * EDITS.every);
    if (room < count) return false;
    this.busy.set(playerId, { left: room - count, at: now });
    return true;
  }

  /** Shows everybody else what somebody has dug or built. */
  tellEdits(key: string, version: number, edits: [place: number, block: number][]): void {
    const seat = this.seats.all().find((other) => other.key === key);
    if (seat && edits.length > 0) this.tell({ type: "edits", who: seat.who, version, edits }, seat);
  }

  /** Tells a player that blocks have come back into the bag. */
  tellKit(playerId: number, version: number, kit: Kit): void {
    for (const seat of this.seats.all()) if (seat.playerId === playerId) seat.send({ type: "kit", version, kit });
  }
}
