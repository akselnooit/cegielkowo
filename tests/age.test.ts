import { describe, expect, it } from "vitest";
import { OLD_ENOUGH, ageOn, daysIn, isOldEnough } from "@/lib/age";
import { counted } from "@/i18n/counted";
import { pl } from "@/i18n/pl";
import { AgePasses, REFUSAL_LASTS } from "@/server/age-pass";

const today = new Date(2026, 11, 27);

describe("how old somebody is", () => {
  it("counts whole years, and a birthday counts from the day itself on", () => {
    expect(ageOn({ year: 2013, month: 12, day: 26 }, today)).toBe(13);
    expect(ageOn({ year: 2013, month: 12, day: 27 }, today)).toBe(13);
    expect(ageOn({ year: 2013, month: 12, day: 28 }, today)).toBe(12);
    expect(ageOn({ year: 1990, month: 5, day: 14 }, today)).toBe(36);
    expect([12, 13].map(isOldEnough)).toEqual([false, true]);
    expect(OLD_ENOUGH).toBe(13);
  });

  it("knows every calendar, also the one with a leap day", () => {
    expect([daysIn(2024, 2), daysIn(2025, 2), daysIn(2000, 2), daysIn(1900, 2), daysIn(2025, 4), daysIn(2025, 12)]).toEqual([29, 28, 29, 28, 30, 31]);
    expect(ageOn({ year: 2012, month: 2, day: 29 }, new Date(2025, 1, 28))).toBe(12);
    expect(ageOn({ year: 2012, month: 2, day: 29 }, new Date(2025, 2, 1))).toBe(13);
  });

  it("takes no day that has never been", () => {
    for (const day of [{ year: 2025, month: 2, day: 30 }, { year: 2025, month: 13, day: 1 }, { year: 2025, month: 0, day: 1 }, { year: 2025, month: 1, day: 0 }, { year: 2027, month: 1, day: 1 }, { year: 1800, month: 1, day: 1 }, { year: 2000.5, month: 1, day: 1 }, { year: NaN, month: 1, day: 1 }]) {
      expect(ageOn(day, today), JSON.stringify(day)).toBeNull();
    }
  });

  it("is said in proper Polish", () => {
    const { years } = pl.malinka.age;
    expect([1, 2, 5, 12, 13, 22, 25, 34, 101].map((age) => counted(age, years))).toEqual(["1 rok", "2 lata", "5 lat", "12 lat", "13 lat", "22 lata", "25 lat", "34 lata", "101 lat"]);
  });
});

describe("the pass for the ski jump", () => {
  const passes = () => {
    let now = 1_000_000;
    const all = new AgePasses(() => now);
    return { all, wait: (minutes: number) => (now += minutes * 60_000) };
  };

  it("is for one device, and only for as long as somebody plays there", () => {
    const { all, wait } = passes();
    expect(all.stateOf("phone")).toBe("asks");
    expect(all.answer("phone", true)).toBe("open");
    expect(all.stateOf("tablet")).toBe("asks");
    wait(9);
    all.keep("phone");
    wait(9);
    expect(all.stateOf("phone")).toBe("open");
    wait(2);
    expect(all.stateOf("phone")).toBe("asks");
    // A sign of life of a device without a pass does not make one.
    all.keep("phone");
    expect(all.stateOf("phone")).toBe("asks");
  });

  it("is given back when somebody leaves, so that the next one is asked again", () => {
    const { all } = passes();
    all.answer("phone", true);
    all.giveBack("phone");
    expect(all.stateOf("phone")).toBe("asks");
  });

  it("is refused for a day to whoever is too young, whatever they say afterwards", () => {
    const { all, wait } = passes();
    expect(all.answer("phone", false)).toBe("refused");
    expect(all.answer("phone", true)).toBe("refused");
    all.giveBack("phone");
    expect(all.stateOf("phone")).toBe("refused");
    wait(REFUSAL_LASTS / 60_000 - 1);
    expect(all.answer("phone", true)).toBe("refused");
    wait(2);
    expect(all.answer("phone", true)).toBe("open");
    expect(REFUSAL_LASTS).toBe(24 * 3_600_000);
  });

  it("ends at once when somebody on the same device turns out to be too young", () => {
    const { all } = passes();
    all.answer("phone", true);
    expect(all.answer("phone", false)).toBe("refused");
  });
});
