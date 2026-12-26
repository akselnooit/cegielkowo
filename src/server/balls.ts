import { MEETING, MOST_DANCERS, PARTING, type Dancers } from "@/lib/ball";
import type { Step } from "@/lib/live";

/** A princess on foot. */
export interface Guest {
  who: number;
  playerId: number;
  step: Step | null;
}

interface Ball<G extends Guest> {
  startedAt: number;
  /** Who dances on which spot. */
  spots: Map<number, G>;
}

/** The balls that are going on right now. Two princesses who meet begin one, and everybody who finds them joins in. */
export class Balls<G extends Guest> {
  private readonly balls = new Set<Ball<G>>();
  /** Players who have left a ball and not walked away from the others yet. */
  private readonly resting = new Set<number>();

  constructor(
    private readonly clock: () => number,
    private readonly tell: (guest: G, dancers: Dancers, playing: number) => void
  ) {}

  private ballOf(guest: G): Ball<G> | undefined {
    return [...this.balls].find(({ spots }) => [...spots.values()].includes(guest));
  }

  isDancing(guest: G): boolean {
    return this.ballOf(guest) !== undefined;
  }

  /** Looks whether somebody who has just moved stands in front of another princess. */
  meet(guest: G, others: readonly G[]): void {
    const { step } = guest;
    if (!step || this.isDancing(guest)) return;
    const within = (distance: number) =>
      others.filter(
        (other) =>
          other.playerId !== guest.playerId && other.step && Math.hypot(other.step.x - step.x, other.step.z - step.z) <= distance
      );
    if (this.resting.has(guest.playerId)) {
      if (within(PARTING).length === 0) this.resting.delete(guest.playerId);
      return;
    }
    for (const other of within(MEETING)) {
      if (this.resting.has(other.playerId)) continue;
      const ball = this.ballOf(other) ?? this.open(other);
      if (ball.spots.size >= MOST_DANCERS) continue;
      this.enter(ball, guest);
      this.announce(ball);
      return;
    }
  }

  private open(guest: G): Ball<G> {
    const ball: Ball<G> = { startedAt: this.clock(), spots: new Map() };
    this.balls.add(ball);
    this.enter(ball, guest);
    return ball;
  }

  private enter({ spots }: Ball<G>, guest: G): void {
    let spot = 0;
    while (spots.has(spot)) spot++;
    spots.set(spot, guest);
  }

  /** `byChoice` is false for somebody whose line broke: they may come back at once. */
  leave(guest: G, byChoice: boolean): void {
    const ball = this.ballOf(guest);
    if (!ball) return;
    for (const [spot, dancer] of ball.spots) if (dancer === guest) ball.spots.delete(spot);
    if (byChoice) this.resting.add(guest.playerId);
    if (ball.spots.size === 0) this.balls.delete(ball);
    else this.announce(ball);
  }

  private announce({ spots, startedAt }: Ball<G>): void {
    const dancers = [...spots].map(([spot, { who }]): Dancers[number] => [who, spot]);
    for (const guest of spots.values()) this.tell(guest, dancers, this.clock() - startedAt);
  }
}
