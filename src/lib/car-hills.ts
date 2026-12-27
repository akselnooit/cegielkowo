/**
 * The hills of the road. Every one is a short climb, a crest and a long way down, and the way down makes the
 * car fast again. The flat road between two of them becomes longer and longer, so a better car gets over
 * more hills, and still every ride comes to an end. The road is the same for everybody, because friends
 * drive on it together.
 */

/** Metres from the slingshot to the first climb: near enough for the weakest shot. */
const FIRST_HILL = 26;
const CLIMB = 16;
const RISE = 1.6;
const DESCENT = 46;
const DROP = 11;
const HILL = CLIMB + DESCENT;
/** The flat road behind the first hill, and by how much it grows with every further one. */
const FIRST_FLAT = 40;
const LONGER = 12;

/** Where hill number `n` begins, counted from 0. */
export function hillStart(n: number): number {
  return FIRST_HILL + n * (HILL + FIRST_FLAT) + (LONGER * n * (n - 1)) / 2;
}

/** How many hills begin before this place; the last of them is the one that shapes the road here. */
export function hillsBefore(metres: number): number {
  const way = metres - FIRST_HILL;
  if (way <= 0) return 0;
  // `hillStart` turned around: it is a parabola in n.
  const b = HILL + FIRST_FLAT - LONGER / 2;
  return Math.floor((-b + Math.sqrt(b * b + 2 * LONGER * way)) / LONGER) + 1;
}

const soft = (share: number) => share * share * (3 - 2 * share);
const softSlope = (share: number) => 6 * share * (1 - share);

/** How high the road is, compared with the place where the slingshot stands. It goes down in the long run. */
export function roadHeight(metres: number): number {
  const hills = hillsBefore(metres);
  if (hills === 0) return 0;
  const into = metres - hillStart(hills - 1);
  const before = -(hills - 1) * (DROP - RISE);
  if (into < CLIMB) return before + RISE * soft(into / CLIMB);
  return before + RISE - DROP * soft(Math.min(1, (into - CLIMB) / DESCENT));
}

/** How steep the road is: metres up for every metre ahead, so it is negative on the way down. */
export function roadSlope(metres: number): number {
  const hills = hillsBefore(metres);
  if (hills === 0) return 0;
  const into = metres - hillStart(hills - 1);
  if (into < CLIMB) return (RISE / CLIMB) * softSlope(into / CLIMB);
  if (into < HILL) return (-DROP / DESCENT) * softSlope((into - CLIMB) / DESCENT);
  return 0;
}
