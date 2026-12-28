/** Remembers the last seconds of a game, so that they can be shown once more, slowly where it matters. */

interface Take<Picture> {
  at: number;
  picture: Picture;
}

/** Something that was to be seen or heard only for a moment, and how to show it again. */
interface Cue {
  at: number;
  show: () => void;
}

/** A piece of what was remembered, from one moment to another. `top` is the moment that counts. */
export interface Clip<Picture> {
  from: number;
  to: number;
  top: number;
  takes: readonly Take<Picture>[];
  cues: readonly Cue[];
}

/** Seconds between two pictures; what is between them is worked out. */
const PAUSE = 1 / 30;

export class Reel<Picture> {
  private takes: Take<Picture>[] = [];
  private cues: Cue[] = [];

  /** `seconds` is how far back one can look. */
  constructor(private readonly seconds: number) {}

  /** Whether it is time for another picture. */
  isDue(at: number): boolean {
    const last = this.takes.at(-1);
    return !last || at - last.at >= PAUSE;
  }

  /** Pictures have to be copies: whatever goes on moving would change the past. */
  keep(at: number, picture: Picture): void {
    this.takes.push({ at, picture });
    while (this.takes[0].at < at - this.seconds) this.takes.shift();
    while (this.cues.length > 0 && this.cues[0].at < at - this.seconds) this.cues.shift();
  }

  note(at: number, show: () => void): void {
    this.cues.push({ at, show });
  }

  /** The time around a moment, or null when there is not enough of it. */
  cut(top: number, before: number, after: number): Clip<Picture> | null {
    const takes = this.takes.filter(({ at }) => at >= top - before && at <= top + after);
    if (takes.length < 2 || takes[0].at > top || takes[takes.length - 1].at < top) return null;
    const [from, to] = [takes[0].at, takes[takes.length - 1].at];
    return { from, to, top, takes, cues: this.cues.filter(({ at }) => at >= from && at <= to) };
  }

  forget(): void {
    this.takes = [];
    this.cues = [];
  }
}

/** The pictures before and after a moment, and how far it is on the way from one to the other. */
export function takesAt<Picture>({ takes }: Clip<Picture>, at: number): { before: Picture; after: Picture; share: number } {
  let i = 1;
  while (i < takes.length - 1 && takes[i].at < at) i++;
  const [before, after] = [takes[i - 1], takes[i]];
  const share = Math.min(1, Math.max(0, (at - before.at) / (after.at - before.at)));
  return { before: before.picture, after: after.picture, share };
}

/** Around the moment that counts everything goes slowly: from so many seconds before it to so many after it. */
const SLOW = { before: 0.32, after: 0.38, pace: 0.28 };

type Span = Pick<Clip<unknown>, "from" | "to" | "top">;

/** The clip in three parts: when each begins, how long it is, and how fast it goes. */
function partsOf({ from, to, top }: Span): { start: number; length: number; pace: number }[] {
  const [slowFrom, slowTo] = [Math.max(from, top - SLOW.before), Math.min(to, top + SLOW.after)];
  return [
    { start: from, length: slowFrom - from, pace: 1 },
    { start: slowFrom, length: slowTo - slowFrom, pace: SLOW.pace },
    { start: slowTo, length: to - slowTo, pace: 1 },
  ];
}

/** Seconds the replay of a clip takes. */
export function replaySeconds(clip: Span): number {
  return partsOf(clip).reduce((sum, { length, pace }) => sum + length / pace, 0);
}

/** Which moment of a clip is shown after so many seconds of its replay. */
export function momentOf(clip: Span, seconds: number): number {
  let left = Math.max(0, seconds);
  for (const { start, length, pace } of partsOf(clip)) {
    if (left <= length / pace) return start + left * pace;
    left -= length / pace;
  }
  return clip.to;
}
