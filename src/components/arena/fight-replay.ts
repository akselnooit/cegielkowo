import type { Figure } from "@/components/people/people";
import type { Spot } from "@/lib/cave-grid";
import { fightAngle, fightShot, type FightAngle, type Free, type Shot } from "@/lib/film-shots";
import { Reel, momentOf, replaySeconds, takesAt, type Clip } from "@/lib/reel";
import { turnBetween } from "@/lib/walking";

/** Seconds that are remembered, and those of them around the last hit that are shown once more. */
const MEMORY = 5;
const FIGHT = { before: 1.7, after: 0.95 };
/** Seconds after somebody was beaten until one sees it again, and how far away the closest other hero has to be. */
const REPLAY_AFTER = 1;
const SAFE = 14;

/** Copies of figures for the memory; the real ones go on moving. */
function copied(figures: readonly Figure[]): Figure[] {
  return figures.map((figure) => ({ ...figure, act: figure.act && { ...figure.act } }));
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Everybody between two pictures. Whoever has jumped away in between is simply somewhere else. */
export function figuresBetween(before: readonly Figure[], after: readonly Figure[], share: number): Figure[] {
  return before.map((figure) => {
    const next = after.find(({ who }) => who === figure.who);
    if (!next || Math.hypot(next.x - figure.x, next.z - figure.z) > 3) return figure;
    const isSameAct = figure.act && next.act?.id === figure.act.id && next.act.seconds >= figure.act.seconds;
    return {
      ...figure,
      x: mix(figure.x, next.x, share),
      z: mix(figure.z, next.z, share),
      ...(figure.y !== undefined && next.y !== undefined ? { y: mix(figure.y, next.y, share) } : {}),
      heading: figure.heading + turnBetween(figure.heading, next.heading) * share,
      speed: mix(figure.speed, next.speed, share),
      act: isSameAct ? { id: figure.act!.id, seconds: mix(figure.act!.seconds, next.act!.seconds, share) } : figure.act,
    };
  });
}

const spotOf = ({ x, y = 0, z }: Figure): Spot => ({ x, y, z });

/** The last moments of a fight the player has won, once more and slowly at the end. */
export class FightReplay {
  readonly seconds: number;
  private readonly winner: Spot;
  private readonly other: Spot;
  private readonly angle: FightAngle;

  private constructor(
    private readonly clip: Clip<readonly Figure[]>,
    winner: Figure,
    other: Figure,
    private readonly isUpright: boolean,
    free: Free
  ) {
    this.seconds = replaySeconds(clip);
    this.winner = spotOf(winner);
    this.other = spotOf(other);
    this.angle = fightAngle(this.winner, this.other, isUpright, free);
  }

  /** Null when one of the two was not to be seen when it happened. The figure of the player has the number 0. */
  static of(clip: Clip<readonly Figure[]>, beaten: number, isUpright: boolean, free: Free): FightReplay | null {
    const { before } = takesAt(clip, clip.top);
    const [winner, other] = [0, beaten].map((who) => before.find((figure) => figure.who === who));
    return winner && other ? new FightReplay(clip, winner, other, isUpright, free) : null;
  }

  /** What is between the two of them. */
  get middle(): Spot {
    const { winner, other } = this;
    return { x: (winner.x + other.x) / 2, y: (winner.y + other.y) / 2, z: (winner.z + other.z) / 2 };
  }

  /** One picture of the replay. What could be seen or heard since the last one is shown again. */
  frame(seconds: number, before: number): { shot: Shot; figures: Figure[] } {
    const { clip } = this;
    const at = momentOf(clip, seconds);
    const last = before === 0 ? -Infinity : momentOf(clip, before);
    for (const cue of clip.cues) if (cue.at > last && cue.at <= at) cue.show();
    const takes = takesAt(clip, at);
    return {
      shot: fightShot(this.winner, this.other, this.angle, seconds / this.seconds, this.isUpright),
      figures: figuresBetween(takes.before, takes.after, takes.share),
    };
  }
}

/** Remembers the last seconds among heroes, so that a fight the player has won can be shown once more. */
export class FightMemory {
  private readonly reel = new Reel<readonly Figure[]>(MEMORY);
  private beaten: { who: number; at: number } | null = null;

  /** Something that is only to be seen for a moment. */
  note(at: number, show: () => void): void {
    this.reel.note(at, show);
  }

  /** The player has beaten somebody. */
  hasBeaten(who: number, at: number): void {
    this.beaten = { who, at };
  }

  /**
   * Remembers everybody as they are now, the player with the number 0. A moment after somebody was beaten this
   * returns the replay, but not when another hero is close enough to use the time.
   */
  watch(at: number, figures: readonly Figure[], isUpright: boolean, free: Free): FightReplay | null {
    if (this.reel.isDue(at)) this.reel.keep(at, copied(figures));
    const { beaten } = this;
    if (!beaten || at < beaten.at + REPLAY_AFTER) return null;
    this.beaten = null;
    const own = figures.find(({ who }) => who === 0);
    if (!own || own.life === 0) return null;
    const isInDanger = figures.some(({ who, kin, life, x, z }) => who !== 0 && who !== beaten.who && kin && life !== 0 && Math.hypot(x - own.x, z - own.z) < SAFE);
    const clip = isInDanger ? null : this.reel.cut(beaten.at, FIGHT.before, FIGHT.after);
    return clip && FightReplay.of(clip, beaten.who, isUpright, free);
  }

  forget(): void {
    this.beaten = null;
    this.reel.forget();
  }
}
