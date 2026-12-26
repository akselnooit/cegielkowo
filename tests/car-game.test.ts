import { describe, expect, it } from "vitest";
import {
  PLACES,
  ROAD_HALF,
  createRide,
  holdSling,
  isOnCurb,
  isRideOver,
  metresOf,
  placeOfRide,
  ridePay,
  stepRide,
  type CarEvent,
  type CarRide,
} from "@/lib/car-game";
import { FIRST_CAR_PROGRESS, buyCarUpgrade, finishRide, parseCarProgress } from "@/lib/car-progress";
import {
  CAR_UPGRADES,
  NO_CAR_UPGRADES,
  carUpgradePrice,
  launchSpeed,
  moneyFactor,
  rollTime,
  type CarUpgrades,
} from "@/lib/car-upgrades";
import { ROUND_BRICKS } from "@/lib/wallet";

const DT = 1 / 60;
const STRONG: CarUpgrades = { car: 12, sling: 12, money: 0 };

type Driver = (ride: CarRide) => void;
const nobody: Driver = () => {};
const careful: Driver = (ride) => {
  ride.goal = 0;
};
/** Holds an arrow key only when the car is already far from the middle. */
const withKeys: Driver = (ride) => {
  ride.turn = ride.x > 1.2 ? -1 : ride.x < -1.2 ? 1 : 0;
};
const collector: Driver = (ride) => {
  ride.goal = ride.notes.find((note) => note.at > ride.distance + ride.speed * 0.2)?.x ?? 0;
};

function shoot(ride: CarRide, seconds = 1): CarEvent[] {
  holdSling(ride, true);
  for (let t = 0; t < seconds; t += DT) stepRide(ride, DT);
  holdSling(ride, false);
  return stepRide(ride, DT);
}

function drive(ride: CarRide, driver: Driver): CarEvent[] {
  const events: CarEvent[] = [];
  for (let steps = 0; !isRideOver(ride) && steps < 120 / DT; steps++) {
    driver(ride);
    events.push(...stepRide(ride, DT));
  }
  return events;
}

function rideWith(driver: Driver, seed: number, upgrades = NO_CAR_UPGRADES, best = 0): CarRide {
  const ride = createRide({ place: "city", seed, upgrades, best });
  shoot(ride);
  drive(ride, driver);
  return ride;
}

const seeds = Array.from({ length: 40 }, (_, i) => i * 101 + 7);
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe("the slingshot", () => {
  it("keeps the car until somebody pulls and lets go", () => {
    const ride = createRide({ place: "city", seed: 1 });
    for (let i = 0; i < 300; i++) stepRide(ride, DT);
    expect(ride.status).toBe("waiting");
    expect(shoot(ride)).toEqual([{ type: "launched" }]);
    expect(ride.status).toBe("rolling");
  });

  it("shoots faster the longer it is held, up to a limit, and even a short tap shoots", () => {
    const speeds = [0.02, 0.4, 1, 5].map((seconds) => {
      const ride = createRide({ place: "city", seed: 1 });
      shoot(ride, seconds);
      return ride.speed;
    });
    expect(speeds[0]).toBeGreaterThan(launchSpeed(0) * 0.5);
    expect(speeds[1]).toBeGreaterThan(speeds[0]);
    expect(speeds[2]).toBeGreaterThan(speeds[1]);
    expect(speeds[3]).toBe(speeds[2]);
    expect(speeds[3]).toBeCloseTo(launchSpeed(0));
  });

  it("shoots also when the finger is back before the next step", () => {
    const ride = createRide({ place: "city", seed: 1 });
    holdSling(ride, true);
    for (let i = 0; i < 30; i++) stepRide(ride, DT);
    holdSling(ride, false);
    holdSling(ride, true);
    expect(stepRide(ride, DT)).toEqual([{ type: "launched" }]);
  });
});

describe("the ride", () => {
  it("ends where the car stops by itself, and that is the finish", () => {
    for (const seed of seeds) {
      const ride = createRide({ place: "city", seed });
      shoot(ride);
      const events = drive(ride, careful);
      expect(ride.status).toBe("stopped");
      expect(events.filter((event) => event.type === "finished")).toEqual([{ type: "finished", record: true }]);
      expect(metresOf(ride)).toBeGreaterThan(40);
    }
  });

  it("ends at once when the car leaves the road", () => {
    const ride = createRide({ place: "city", seed: 5, upgrades: STRONG });
    shoot(ride);
    const events = drive(ride, (car) => {
      car.goal = ROAD_HALF + 3;
    });
    expect(ride.status).toBe("off");
    expect(events.at(-1)).toEqual({ type: "leftRoad" });
    expect(events.some((event) => event.type === "rumbled")).toBe(true);
    expect(stepRide(ride, DT)).toEqual([]);
  });

  it("needs somebody who steers, but little steering is enough", () => {
    const lost = (driver: Driver) =>
      seeds.filter((seed) => rideWith(driver, seed, STRONG).status === "off").length / seeds.length;
    expect(lost(nobody)).toBeGreaterThan(0.6);
    expect(lost(careful)).toBe(0);
    expect(lost(withKeys)).toBe(0);
  });

  it("slows the car on the curbs", () => {
    const speedAfter = (x: number) => {
      const ride = createRide({ place: "city", seed: 3 });
      shoot(ride);
      for (let i = 0; i < 30; i++) {
        ride.x = x;
        stepRide(ride, DT);
      }
      return ride.speed;
    };
    expect(isOnCurb(0)).toBe(false);
    expect(isOnCurb(3.4)).toBe(true);
    expect(speedAfter(3.4)).toBeLessThan(speedAfter(0) - 2);
  });

  it("goes further with every step of the car and of the slingshot", () => {
    for (let owned = 0; owned < 200; owned++) {
      expect(launchSpeed(owned + 1)).toBeGreaterThan(launchSpeed(owned));
      expect(rollTime(owned + 1)).toBeGreaterThan(rollTime(owned));
    }
    const reach = (upgrades: Partial<CarUpgrades>) =>
      average(seeds.map((seed) => rideWith(careful, seed, { ...NO_CAR_UPGRADES, ...upgrades }).distance));
    const plain = reach({});
    expect(reach({ car: 3 })).toBeGreaterThan(plain * 1.1);
    expect(reach({ sling: 3 })).toBeGreaterThan(plain * 1.1);
  });

  it("never takes longer than a minute, however good the car is", () => {
    const ride = createRide({ place: "city", seed: 9, upgrades: { car: 500, sling: 500, money: 0 } });
    shoot(ride);
    let steps = 0;
    while (!isRideOver(ride)) {
      careful(ride);
      stepRide(ride, DT);
      steps++;
    }
    expect(steps * DT).toBeLessThan(60);
  });

  it("gives more banknotes to those who steer for them, and each only once", () => {
    const ride = createRide({ place: "city", seed: 21, upgrades: STRONG });
    shoot(ride);
    const taken = drive(ride, collector).flatMap((event) => (event.type === "collected" ? [event.note.id] : []));
    expect(new Set(taken).size).toBe(taken.length);
    expect(ride.collected).toBe(taken.length);
    const collected = (driver: Driver) => average(seeds.map((seed) => rideWith(driver, seed, STRONG).collected));
    expect(collected(collector)).toBeGreaterThan(collected(careful) * 1.3);
  });

  it("tells once when the longest ride so far is beaten", () => {
    const ride = createRide({ place: "city", seed: 4, best: 20 });
    shoot(ride);
    const events = drive(ride, careful);
    expect(events.filter((event) => event.type === "record")).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: "finished", record: true });

    const short = createRide({ place: "city", seed: 4, best: 5000 });
    shoot(short);
    const others = drive(short, careful);
    expect(others.some((event) => event.type === "record")).toBe(false);
    expect(others.at(-1)).toEqual({ type: "finished", record: false });
  });

  it("is the same from the same seed", () => {
    expect(rideWith(collector, 77, STRONG).distance).toBe(rideWith(collector, 77, STRONG).distance);
  });

  it("starts in the city and visits every place in turn", () => {
    expect(placeOfRide(0)).toBe("city");
    expect(new Set([0, 1, 2, 3].map(placeOfRide))).toEqual(new Set(PLACES));
    expect(placeOfRide(4)).toBe("city");
  });
});

describe("what a ride pays", () => {
  it("multiplies the money by 2, 4, 6, 8 and so on", () => {
    expect([0, 1, 2, 3, 4, 5].map(moneyFactor)).toEqual([1, 2, 4, 6, 8, 10]);
    const plain = ridePay(200, 6, NO_CAR_UPGRADES);
    expect(plain.money).toBe(plain.base);
    expect(ridePay(200, 6, { ...NO_CAR_UPGRADES, money: 3 }).money).toBe(plain.base * 6);
  });

  it("pays more for a longer ride and for every banknote", () => {
    expect(ridePay(300, 0, NO_CAR_UPGRADES).money).toBeGreaterThan(ridePay(100, 0, NO_CAR_UPGRADES).money);
    expect(ridePay(100, 5, NO_CAR_UPGRADES).money).toBe(ridePay(100, 0, NO_CAR_UPGRADES).money + 5);
  });

  it("always pays bricks, never multiplied and never more than a won round of another game", () => {
    expect(ridePay(0, 0, NO_CAR_UPGRADES).bricks).toBe(1);
    expect(ridePay(450, 0, NO_CAR_UPGRADES).bricks).toBe(5);
    expect(ridePay(450, 9, { car: 9, sling: 9, money: 9 }).bricks).toBe(5);
    expect(ridePay(100_000, 0, NO_CAR_UPGRADES).bricks).toBe(ROUND_BRICKS);
  });

  it("lets every early ride buy something, the very first one too", () => {
    for (const seed of seeds.slice(0, 10)) {
      let progress = FIRST_CAR_PROGRESS;
      for (let n = 0; n < 12; n++) {
        const ride = rideWith(careful, seed + n, progress.upgrades, progress.best);
        progress = finishRide(progress, metresOf(ride), ride.collected).progress;
        const cheapest = [...CAR_UPGRADES].sort(
          (a, b) => carUpgradePrice(a, progress.upgrades[a]) - carUpgradePrice(b, progress.upgrades[b])
        )[0];
        const bought = buyCarUpgrade(progress, cheapest);
        expect(bought).not.toBeNull();
        progress = bought ?? progress;
      }
    }
  });
});

describe("car progress", () => {
  it("adds up a ride and remembers only a longer one", () => {
    const start = { ...FIRST_CAR_PROGRESS, best: 100, money: 3 };
    const { progress, pay } = finishRide(start, 80, 2);
    expect(progress).toEqual({ ...start, rides: 1, best: 100, money: 3 + pay.money });
    expect(finishRide(start, 140, 0).progress.best).toBe(140);
  });

  it("takes the price of an upgrade and refuses when there is too little", () => {
    const start = { ...FIRST_CAR_PROGRESS, money: carUpgradePrice("money", 0) };
    const bought = buyCarUpgrade(start, "money");
    expect(bought).toMatchObject({ money: 0, upgrades: { car: 0, sling: 0, money: 1 } });
    expect(buyCarUpgrade({ ...start, money: start.money - 1 }, "money")).toBeNull();
    for (const id of CAR_UPGRADES) {
      expect(carUpgradePrice(id, 1)).toBeGreaterThan(carUpgradePrice(id, 0));
    }
  });

  it("starts anew when nothing usable is stored, and reads back what was saved", () => {
    for (const value of [null, "", [], { rides: -1, best: "far", upgrades: [] }]) {
      expect(parseCarProgress(value)).toEqual(FIRST_CAR_PROGRESS);
    }
    const saved = { rides: 12, best: 340, money: 95, upgrades: { car: 4, sling: 3, money: 2 } };
    expect(parseCarProgress(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
});
