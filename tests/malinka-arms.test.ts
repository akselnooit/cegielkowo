import { describe, expect, it } from "vitest";
import {
  ARMS,
  ARM_IDS,
  BURST_REACH,
  CALM,
  FARTHEST,
  FULL_WARMTH,
  GEAR,
  THROWS,
  burstHarm,
  canHold,
  firstKit,
  goodPrice,
  goodsFor,
  harmOf,
  heatAt,
  heated,
  kickAt,
  shoppingList,
  shotAngles,
  spreadOf,
  withGood,
  type ArmId,
  type Kit,
  type Side,
} from "@/lib/malinka-arms";
import { FIRST_MONEY, MOST_MONEY, earned, lossMoney, winMoney } from "@/lib/malinka-money";
import { FIGURE, chestOf, headOf, struckAt } from "@/lib/malinka-shots";
import { CLOUD_SECONDS, blindness, cloudRadius, flightOf, flown, isDone, seesThrough, thrown } from "@/lib/malinka-throws";
import { placeAt } from "@/lib/malinka-places";

const bare = { jacket: 0, helmet: false };
const dressed = { jacket: 100, helmet: true };
const still = { speed: 0, flies: false, crouch: 0, scoped: false };
/** Snowballs of one kind until somebody is a snowman. */
function shotsFor(arm: ArmId, part: "head" | "body" | "legs", far: number, clothes: { jacket: number; helmet: boolean }): number {
  let [warmth, jacket, shots] = [FULL_WARMTH, clothes.jacket, 0];
  while (warmth > 0) {
    for (let pellet = 0; pellet < ARMS[arm].pellets; pellet++) {
      const harm = harmOf(arm, part, far, { jacket, helmet: clothes.helmet });
      warmth -= harm.warmth;
      jacket -= harm.jacket;
    }
    shots++;
  }
  return shots;
}
const guns = ARM_IDS.filter((arm) => arm !== "shovel");

describe("what a hit takes", () => {
  it("is what players of such games expect: one hit on the head, or a few on the body", () => {
    expect(shotsFor("gale", "head", 20, dressed)).toBe(1);
    expect(shotsFor("frost", "head", 5, dressed)).toBe(1);
    // The rifle of the defenders is more precise, but in the distance a helmet holds against it once.
    expect(shotsFor("frost", "head", 30, dressed)).toBe(2);
    expect(shotsFor("flake", "head", 10, bare)).toBe(1);
    expect(shotsFor("flake", "head", 10, dressed)).toBe(2);
    expect(shotsFor("gale", "body", 15, dressed)).toBe(4);
    expect(shotsFor("frost", "body", 15, dressed)).toBe(4);
    expect(shotsFor("icicle", "body", 40, dressed)).toBe(1);
    expect(shotsFor("icicle", "legs", 20, bare)).toBe(2);
    expect(shotsFor("needle", "body", 20, dressed)).toBe(2);
    expect(shotsFor("avalanche", "body", 2, bare)).toBe(1);
    expect(shotsFor("avalanche", "body", 25, bare)).toBeGreaterThan(1);
  });

  it("gets less with the distance, and less behind a jacket", () => {
    for (const arm of guns) {
      const [near, away] = [harmOf(arm, "body", 2, bare).warmth, harmOf(arm, "body", 40, bare).warmth];
      expect(near, arm).toBeGreaterThanOrEqual(away);
      expect(harmOf(arm, "body", 2, dressed).warmth, arm).toBeLessThanOrEqual(near);
      expect(harmOf(arm, "body", 2, dressed).jacket, arm).toBeGreaterThan(0);
      expect(harmOf(arm, "legs", 2, dressed), arm).toEqual(harmOf(arm, "legs", 2, bare));
    }
  });

  it("is enough with the shovel only from behind", () => {
    expect(harmOf("shovel", "body", 0, dressed, true).warmth).toBeGreaterThanOrEqual(FULL_WARMTH * 0.9);
    expect(harmOf("shovel", "body", 0, bare, true).warmth).toBeGreaterThanOrEqual(FULL_WARMTH);
    expect(harmOf("shovel", "body", 0, bare).warmth).toBeLessThan(FULL_WARMTH / 2);
  });

  it("depends on how close somebody is to a big snowball, and never makes a snowman of a healthy one far away", () => {
    expect(burstHarm(0.5, firstKit()).warmth).toBeGreaterThan(80);
    expect(burstHarm(0.5, { jacket: 100 }).warmth).toBeLessThan(FULL_WARMTH);
    expect(burstHarm(4, firstKit()).warmth).toBeLessThan(55);
    expect(burstHarm(BURST_REACH, firstKit()).warmth).toBe(0);
  });
});

describe("where a shot goes", () => {
  it("is the same for the device and the server, and different for every shot", () => {
    for (const arm of guns) {
      expect(shotAngles(arm, still, 2, 77)).toEqual(shotAngles(arm, still, 2, 77));
      expect(shotAngles(arm, still, 2, 77)).not.toEqual(shotAngles(arm, still, 2, 78));
      expect(shotAngles(arm, still, 0, 5)).toHaveLength(ARMS[arm].pellets);
    }
  });

  it("stays within the crosshair", () => {
    for (const arm of guns) {
      for (let seed = 0; seed < 300; seed++) {
        const kick = kickAt(arm, 3);
        for (const { up, right } of shotAngles(arm, still, 3, seed)) expect(Math.hypot(up - kick.up, right - kick.right)).toBeLessThanOrEqual(spreadOf(arm, still, 3) + 1e-9);
      }
    }
  });

  it("is best while one stands or crouches, bad while one runs, and a matter of luck in the air", () => {
    for (const arm of ["gale", "frost", "needle", "icicle", "hail"] as const) {
      const scoped = ARMS[arm].scope !== undefined;
      const aim = (more: Partial<typeof still>) => spreadOf(arm, { ...still, scoped, ...more }, 0);
      const pace = ARMS[arm].pace;
      expect(aim({ crouch: 1 }), arm).toBeLessThanOrEqual(aim({}));
      expect(aim({ speed: pace * 0.3 }), arm).toBe(aim({}));
      expect(aim({ speed: pace }), arm).toBeGreaterThan(aim({}) * 4);
      expect(aim({ flies: true }), arm).toBeGreaterThan(aim({}) * 4);
    }
    for (const arm of ["needle", "icicle"] as const) expect(spreadOf(arm, still, 0)).toBeGreaterThan(spreadOf(arm, { ...still, scoped: true }, 0) * 20);
  });

  it("goes up with every shot in a pattern one can learn, and calms down after a pause", () => {
    for (const arm of ["gale", "frost", "flurry"] as const) {
      const rise = Array.from({ length: 10 }, (_, heat) => kickAt(arm, heat).up);
      expect(rise.every((up, i) => i === 0 || up >= rise[i - 1] - 0.02), arm).toBe(true);
      expect(rise[0]).toBe(0);
      // First to one side, and later to the other.
      expect(kickAt(arm, 7).right).toBeGreaterThan(0);
      expect(kickAt(arm, 16).right).toBeLessThan(0);
      let trigger = CALM;
      for (let shot = 0; shot < 6; shot++) trigger = heated(arm, trigger, shot * ARMS[arm].pause);
      expect(trigger.heat).toBe(6);
      expect(heatAt(arm, trigger, trigger.at + 1)).toBe(0);
      expect(heatAt(arm, trigger, trigger.at + ARMS[arm].pause)).toBe(6);
    }
  });

  it("needs about as long as in games like this until somebody is snowed in", () => {
    const seconds = (arm: ArmId) => (shotsFor(arm, "body", 12, dressed) - 1) * ARMS[arm].pause;
    for (const arm of ["gale", "frost", "flurry"] as const) {
      expect(seconds(arm), arm).toBeGreaterThan(0.2);
      expect(seconds(arm), arm).toBeLessThan(0.6);
    }
    // Whoever has no money for a rifle still has a chance.
    expect(seconds("flake")).toBeLessThan(1.4);
  });
});

describe("whom a snowball hits", () => {
  const stance = { x: 3, y: 0, z: 10, crouch: 0 };
  const from = { x: 3, y: 1.6, z: 0 };
  const aim = (to: { x: number; y: number; z: number }, who = stance) => {
    const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
    const far = Math.hypot(x, y, z);
    return struckAt(from, { x: x / far, y: y / far, z: z / far }, who);
  };

  it("depends on where one aims", () => {
    expect(aim(headOf(stance))?.part).toBe("head");
    expect(aim(chestOf(stance))?.part).toBe("body");
    expect(aim({ x: 3, y: 0.3, z: 10 })?.part).toBe("legs");
    expect(aim(chestOf(stance))?.far).toBeCloseTo(10 - FIGURE.body.radius, 1);
    expect(aim({ x: 4, y: 1, z: 10 })).toBeNull();
    expect(aim({ x: 3, y: 2.1, z: 10 })).toBeNull();
    // Nobody is hit by a shot into the other direction.
    expect(aim({ x: 3, y: 1.1, z: -10 })).toBeNull();
  });

  it("goes over whoever crouches", () => {
    const low = { ...stance, crouch: 1 };
    expect(aim(headOf(stance), low)).toBeNull();
    expect(aim(headOf(low), low)?.part).toBe("head");
  });
});

describe("shopping", () => {
  const spent = (goods: readonly Parameters<typeof goodPrice>[0][]) => goods.reduce((sum, good) => sum + goodPrice(good), 0);
  const kitAfter = (money: number, side: Side, kit: Kit = firstKit()) => shoppingList(money, kit, side).reduce((now, good) => withGood(now, good, side) ?? now, kit);

  it("never costs more than there is, whatever one has and wants", () => {
    for (const side of ["attack", "defence"] as const) {
      for (let money = 0; money <= MOST_MONEY; money += 150) {
        for (const wish of [null, "icicle", "flurry", "gale"] as const) {
          const list = shoppingList(money, firstKit(), side, wish);
          expect(spent(list)).toBeLessThanOrEqual(money);
          expect(new Set(list).size).toBe(list.length);
          expect(list.every((good) => goodsFor(side).includes(good) || good === "gale" || good === "frost")).toBe(true);
        }
      }
    }
  });

  it("buys a jacket first, a rifle as soon as there is money for both, and then the rest", () => {
    expect(shoppingList(FIRST_MONEY, firstKit(), "attack")).toEqual(["jacket"]);
    expect(shoppingList(3700, firstKit(), "attack")).toEqual(["gale", "jacket", "helmet"]);
    expect(shoppingList(3700, firstKit(), "defence")).toEqual(["frost", "jacket", "helmet"]);
    const rich = kitAfter(8000, "defence");
    expect(rich).toMatchObject({ long: { id: "frost" }, jacket: 100, helmet: true, wrench: true });
    expect(rich.throws).toEqual(["smoke", "flash", "burst"]);
    // Nothing is bought twice, and a launcher that is there already is kept.
    expect(shoppingList(8000, rich, "defence")).toEqual([]);
  });

  it("gives every side its own rifle, and only the defenders need a wrench", () => {
    expect(withGood(firstKit(), "frost", "attack")).toBeNull();
    expect(withGood(firstKit(), "gale", "defence")).toBeNull();
    expect(withGood(firstKit(), "wrench", "attack")).toBeNull();
    expect(goodsFor("attack")).not.toContain("wrench");
    expect(goodsFor("defence")).toContain("wrench");
    for (const side of ["attack", "defence"] as const) for (const good of goodsFor(side)) expect(withGood(firstKit(), good, side), good).not.toBeNull();
  });

  it("puts into the hands only what is there", () => {
    const kit = firstKit();
    expect([canHold(kit, "long", false), canHold(kit, "short", false), canHold(kit, "shovel", false), canHold(kit, "flash", false), canHold(kit, "cannon", false)]).toEqual([false, true, true, false, false]);
    expect(canHold({ ...kit, throws: ["flash"] }, "flash", false)).toBe(true);
    expect(canHold(kit, "cannon", true)).toBe(true);
  });
});

describe("the money of a match", () => {
  it("lets losers catch up, so that a match stays open", () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(lossMoney)).toEqual([1400, 1900, 2400, 2900, 3400, 3400, 3400]);
    // After two lost rounds in a row there is enough for a rifle and a jacket.
    expect(FIRST_MONEY + lossMoney(1) + lossMoney(2)).toBeGreaterThanOrEqual(ARMS.gale.price + GEAR.jacket.price);
    expect(winMoney("out")).toBeGreaterThan(ARMS.gale.price);
    expect(winMoney("burst")).toBeGreaterThan(winMoney("time"));
    expect(earned(MOST_MONEY - 10, 300)).toBe(MOST_MONEY);
  });
});

describe("things to throw", () => {
  const eyes = () => {
    const { x, y, z } = placeAt(0, 38);
    return { x, y: y + 1.6, z };
  };

  it("fly in a bow, bounce, and do what they do after a moment", () => {
    for (const what of ["burst", "flash", "smoke"] as const) {
      const ball = thrown(1, what, 0, eyes(), Math.PI, 0.3, 1);
      let top = ball.at.y;
      let bounces = 0;
      while (!isDone(ball)) {
        if (flown(ball, 1 / 60)) bounces++;
        top = Math.max(top, ball.at.y);
      }
      expect(top, what).toBeGreaterThan(eyes().y + 0.8);
      expect(bounces, what).toBeGreaterThan(0);
      expect(ball.age, what).toBeGreaterThan(1);
      expect(ball.age, what).toBeLessThan(3.6);
    }
  });

  it("land where the line shows it before one lets go", () => {
    const shown = flightOf("burst", eyes(), Math.PI, 0.2, 1);
    const ball = thrown(1, "burst", 0, eyes(), Math.PI, 0.2, 1);
    while (!isDone(ball)) flown(ball, 1 / 60);
    expect(ball.at).toEqual(shown);
    const soft = flightOf("burst", eyes(), Math.PI, 0.2, 0);
    expect(Math.abs(soft.z - eyes().z)).toBeLessThan(Math.abs(shown.z - eyes().z) / 1.6);
  });

  it("make a blizzard one cannot look through, for a while", () => {
    const [from, to] = [{ x: 0, y: 1.6, z: 20 }, { x: 0, y: 1.6, z: 40 }];
    const cloud = { id: 1, at: { x: 0, y: 0, z: 30 }, since: 100 };
    expect(seesThrough(from, to, [cloud], 100)).toBe(true);
    expect(seesThrough(from, to, [cloud], 104)).toBe(false);
    expect(seesThrough(from, { ...to, x: 14 }, [cloud], 104)).toBe(true);
    expect(seesThrough(from, to, [cloud], 100 + CLOUD_SECONDS)).toBe(true);
    expect(cloudRadius(5)).toBeGreaterThan(cloudRadius(CLOUD_SECONDS - 0.3));
  });

  it("blind whoever looks into a flash, and hardly anybody who turns away", () => {
    const { x, z } = placeAt(0, 38);
    const flash = { x, y: 0.4, z: z - 8 };
    const seconds = (turn: number, clouds: Parameters<typeof blindness>[4] = []) => blindness(flash, { x, y: 1.6, z }, turn, 0, clouds, 10);
    expect(seconds(Math.PI)).toBeGreaterThan(2.5);
    expect(seconds(0)).toBeLessThan(0.7);
    expect(seconds(Math.PI, [{ id: 1, at: { x, y: 0, z: z - 4 }, since: 5 }])).toBe(0);
    expect(THROWS.flash.fuse).toBeLessThan(2);
  });

  it("come apart in the air before they are through the whole hill", () => {
    expect(FARTHEST).toBeGreaterThan(50);
    expect(FARTHEST).toBeLessThan(80);
  });
});
