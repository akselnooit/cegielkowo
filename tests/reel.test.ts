import { describe, expect, it } from "vitest";
import { Reel, momentOf, replaySeconds, takesAt } from "@/lib/reel";

/** Ten seconds in which something moves one metre a second. */
function filled(): Reel<{ x: number }> {
  const reel = new Reel<{ x: number }>(4);
  for (let i = 0; i <= 600; i++) if (reel.isDue(i / 60)) reel.keep(i / 60, { x: i / 60 });
  return reel;
}

describe("the memory of the last seconds", () => {
  it("cuts out the time around a moment", () => {
    const clip = filled().cut(8, 1.5, 1)!;
    expect(clip.from).toBeCloseTo(6.5, 1);
    expect(clip.to).toBeCloseTo(9, 1);
    const { before, after, share } = takesAt(clip, 7.21);
    expect(before.x + (after.x - before.x) * share).toBeCloseTo(7.21, 5);
  });

  it("forgets what is too long ago, and has nothing to show without enough of it", () => {
    const reel = filled();
    expect(reel.cut(3, 1, 1)).toBeNull();
    expect(reel.cut(10.5, 1, 1)).toBeNull();
    expect(new Reel<number>(4).cut(1, 1, 1)).toBeNull();
    reel.forget();
    expect(reel.cut(8, 1, 1)).toBeNull();
  });

  it("does not take more pictures than it needs", () => {
    expect(filled().cut(8, 2, 1.5)!.takes.length).toBeLessThan(3.5 * 31 + 2);
  });

  it("keeps what happened in between, in its order and only once", () => {
    const reel = new Reel<number>(4);
    const seen: string[] = [];
    for (let i = 0; i <= 30; i++) {
      reel.keep(i / 10, i);
      if (i === 5) reel.note(i / 10, () => seen.push("long ago"));
      if (i === 15) reel.note(i / 10, () => seen.push("strike"));
      if (i === 20) reel.note(i / 10, () => seen.push("ghost"));
    }
    for (const { show } of reel.cut(2, 1, 1)!.cues) show();
    expect(seen).toEqual(["strike", "ghost"]);
  });
});

describe("the time in a replay", () => {
  const clip = { from: 10, to: 12.6, top: 11.7 };

  it("goes on and on from the first to the last moment", () => {
    const long = replaySeconds(clip);
    const moments = Array.from({ length: 201 }, (_, i) => momentOf(clip, (long * i) / 200));
    expect(moments[0]).toBe(clip.from);
    expect(moments.at(-1)).toBeCloseTo(clip.to, 6);
    expect(moments.every((moment, i) => i === 0 || moment > moments[i - 1])).toBe(true);
    expect(momentOf(clip, long + 5)).toBe(clip.to);
  });

  it("is slow around the moment that counts and as fast as it was everywhere else", () => {
    const pace = (at: number) => {
      const long = replaySeconds(clip);
      let seconds = 0;
      while (seconds < long && momentOf(clip, seconds) < at) seconds += 0.001;
      return (momentOf(clip, seconds + 0.01) - momentOf(clip, seconds)) / 0.01;
    };
    expect(pace(10.4)).toBeCloseTo(1, 3);
    expect(pace(11.7)).toBeLessThan(0.35);
    expect(pace(12.4)).toBeCloseTo(1, 3);
  });

  it("does not last longer than one likes to watch", () => {
    expect(replaySeconds(clip)).toBeLessThan(5);
    expect(replaySeconds(clip)).toBeGreaterThan(clip.to - clip.from);
  });
});
