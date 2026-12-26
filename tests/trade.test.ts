import { describe, expect, it } from "vitest";
import { PRESENCE_SECONDS, TRIP_SECONDS, emptied, inStore, settled, tripsMade, type TradeBook } from "@/lib/trade";
import { HIGHEST_FLOOR, storeSize } from "@/lib/village";

const HOUR = 3_600_000;
const START = 1_800_000_000_000;
/** A book of somebody who left the game long ago. */
const asleep: TradeBook = { earned: 0, taken: 0, settledAt: START, seenAt: START - HOUR };

/** Plays for a while with a sign of life every 30 seconds, emptying the store whenever it is full. */
function play(floor: number, hours: number): number {
  let book = { ...asleep, seenAt: START };
  let bricks = 0;
  for (let now = START; now <= START + hours * HOUR; now += 30_000) {
    book = { ...settled(book, floor, 1, now), seenAt: now };
    if (inStore(book) < storeSize("market", floor)) continue;
    bricks += inStore(book);
    book = emptied(book);
  }
  return bricks + inStore(book);
}

describe("what trade brings", () => {
  it("brings at most 100 bricks a day while nobody plays, and stops when the store is full", () => {
    const after = (hours: number) => inStore(settled(asleep, HIGHEST_FLOOR, 1, START + hours * HOUR));
    expect(after(24)).toBe(100);
    expect(after(24 * 30)).toBe(100);
    // A whole night brings something, but not much.
    expect(after(10)).toBe(41);
    expect(inStore(settled(asleep, 1, 1, START + 24 * HOUR))).toBe(20);
  });

  it("brings much more while somebody plays, more with every step of the market", () => {
    for (let floor = 1; floor <= HIGHEST_FLOOR; floor++) {
      const hour = play(floor, 1);
      expect(hour).toBe((floor * 3600) / TRIP_SECONDS);
      expect(hour).toBeGreaterThan(inStore(settled(asleep, floor, 1, START + 10 * HOUR)));
    }
  });

  it("does not go on at full speed for a device that was left lying around", () => {
    const left = settled({ ...asleep, seenAt: START }, HIGHEST_FLOOR, 1, START + 8 * HOUR);
    const slow = settled(asleep, HIGHEST_FLOOR, 1, START + 8 * HOUR);
    expect(inStore(left) - inStore(slow)).toBeLessThanOrEqual((HIGHEST_FLOOR * PRESENCE_SECONDS) / TRIP_SECONDS + 1);
  });

  it("needs a market and somebody to trade with", () => {
    for (const [floor, partners] of [[0, 1], [3, 0]]) {
      const book = settled(asleep, floor, partners, START + 50 * HOUR);
      expect(inStore(book)).toBe(0);
      expect(book.settledAt).toBe(START + 50 * HOUR);
    }
  });

  it("comes to the same however often one looks", () => {
    let often = asleep;
    for (let now = START; now <= START + 7 * HOUR; now += 7_000) often = settled(often, 4, 2, now);
    const once = settled(asleep, 4, 2, often.settledAt);
    expect(Math.abs(often.earned - once.earned)).toBeLessThan(5_000);
    expect(settled(once, 4, 2, START)).toBe(once);
  });

  it("starts filling again after the store was emptied, and the wagons never jump back", () => {
    const full = settled(asleep, 2, 1, START + 48 * HOUR);
    expect(inStore(full)).toBe(40);
    const empty = emptied(full);
    expect(inStore(empty)).toBe(0);
    expect(tripsMade(empty)).toBe(tripsMade(full));
    expect(inStore(settled(empty, 2, 1, START + 60 * HOUR))).toBe(20);
  });
});
