import { describe, expect, it } from "vitest";
import { hillStart, hillsBefore, roadHeight, roadSlope } from "@/lib/car-hills";

describe("the hills of the road", () => {
  it("are counted right, however far the ride goes", () => {
    expect(hillsBefore(0)).toBe(0);
    for (let n = 0; n < 200; n++) {
      expect(hillsBefore(hillStart(n) - 0.01)).toBe(n);
      expect(hillsBefore(hillStart(n) + 0.01)).toBe(n + 1);
    }
  });

  it("make a road without steps, and the slope belongs to the height", () => {
    for (let at = 0; at < 3000; at += 0.5) {
      expect(Math.abs(roadHeight(at + 0.5) - roadHeight(at))).toBeLessThan(0.3);
      expect(roadSlope(at)).toBeCloseTo((roadHeight(at + 0.01) - roadHeight(at - 0.01)) / 0.02, 1);
    }
  });

  it("begin flat, go up a little and down a lot, and the flat road between them grows", () => {
    expect(roadHeight(0)).toBe(0);
    for (let n = 0; n < 30; n++) {
      const [start, next, after] = [hillStart(n), hillStart(n + 1), hillStart(n + 2)];
      expect(roadSlope(start + 8)).toBeGreaterThan(0);
      expect(roadSlope(start + 40)).toBeLessThan(-0.2);
      expect(roadSlope(next - 5)).toBe(0);
      expect(roadHeight(next)).toBeLessThan(roadHeight(start) - 5);
      expect(after - next).toBeGreaterThan(next - start);
    }
  });
});
