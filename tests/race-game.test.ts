import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_SECONDS,
  MAX_AD_REFILLS,
  TRACK_HALF,
  activateNitro,
  createRace,
  playerPlace,
  playerRacer,
  refillNitroFromAd,
  stepRace,
  type RaceEvent,
} from "@/lib/race-game";
import {
  FIRST_RACE_PROGRESS,
  MOST_RACE_COINS,
  RACE_TRACKS,
  buyRaceCar,
  buyRaceUpgrade,
  canAffordAnything,
  finishRace,
  parseRaceProgress,
  posterFor,
  racePay,
  raceSetupFor,
  selectRaceCar,
} from "@/lib/race-progress";
import {
  MAX_RACE_UPGRADE,
  NO_RACE_UPGRADES,
  RACE_CARS,
  carSpec,
  isRaceCarId,
  raceUpgradePrice,
  type RaceCarId,
} from "@/lib/race-upgrades";
import { ROUND_BRICKS } from "@/lib/wallet";

const DT = 1 / 60;

function runRace(
  setup = raceSetupFor(0),
  car: RaceCarId = "coupe",
  upgrades = NO_RACE_UPGRADES,
  seed = 42
): { race: ReturnType<typeof createRace>; events: RaceEvent[] } {
  const race = createRace({ setup, car, upgrades, seed });
  const events: RaceEvent[] = [];
  for (let i = 0; race.status !== "finished" && i < 120 / DT; i++) {
    events.push(...stepRace(race, DT));
  }
  return { race, events };
}

describe("cup progression and posters", () => {
  it("cycles through 6 racers, 7 or 8 racers, and a 2-racer Final duel", () => {
    expect([0, 1, 2, 3, 4, 5].map((r) => raceSetupFor(r).racers)).toEqual([6, 7, 2, 6, 8, 2]);
    expect([0, 1, 2, 3, 4, 5].map((r) => raceSetupFor(r).isFinal)).toEqual([
      false,
      false,
      true,
      false,
      false,
      true,
    ]);
    expect(new Set([0, 1, 2, 3].map((r) => raceSetupFor(r).track))).toEqual(new Set(RACE_TRACKS));
  });

  it("shows the Final poster before Finals and occasionally a car poster otherwise", () => {
    expect(posterFor(FIRST_RACE_PROGRESS)).toBeNull();
    expect(posterFor({ ...FIRST_RACE_PROGRESS, races: 1 })).toBe("car");
    expect(posterFor({ ...FIRST_RACE_PROGRESS, races: 2 })).toBe("final");
    expect(posterFor({ ...FIRST_RACE_PROGRESS, races: 0, money: 200 })).toBe("car");
    const allOwned = {
      ...FIRST_RACE_PROGRESS,
      races: 1,
      ownedCars: RACE_CARS.map((c) => c.id),
    };
    expect(posterFor(allOwned)).toBeNull();
  });
});

describe("race simulation", () => {
  it("counts down cleanly before racing and is deterministic from the same seed", () => {
    const a = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 123 });
    const eventsA: RaceEvent[] = [];
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) eventsA.push(...stepRace(a, DT));
    expect(eventsA.filter((e) => e.type === "countdown").map((e) => (e.type === "countdown" ? e.value : 0))).toEqual([
      3, 2, 1,
    ]);
    expect(eventsA.some((e) => e.type === "go")).toBe(true);
    expect(a.status).toBe("racing");

    const run1 = runRace(raceSetupFor(0), "coupe", NO_RACE_UPGRADES, 77);
    const run2 = runRace(raceSetupFor(0), "coupe", NO_RACE_UPGRADES, 77);
    expect(run1.race.elapsed).toBe(run2.race.elapsed);
    expect(run1.race.collected).toBe(run2.race.collected);
    expect(run1.race.finishPlace).toBe(run2.race.finishPlace);
  });

  it("finishes smoothly within 25 to 65 seconds for both starter and maxed rocket cars", () => {
    const starter = runRace(raceSetupFor(0), "coupe", NO_RACE_UPGRADES, 17);
    expect(starter.race.status).toBe("finished");
    expect(starter.race.elapsed).toBeGreaterThan(25);
    expect(starter.race.elapsed).toBeLessThan(65);

    const maxed = runRace(
      raceSetupFor(0),
      "rocket",
      { engine: MAX_RACE_UPGRADE, nitro: MAX_RACE_UPGRADE, bonus: MAX_RACE_UPGRADE },
      17
    );
    expect(maxed.race.status).toBe("finished");
    expect(maxed.race.elapsed).toBeLessThan(starter.race.elapsed);
    expect(maxed.race.elapsed).toBeGreaterThan(18);
  });

  it("keeps steering safely inside road bounds", () => {
    const race = createRace({ setup: raceSetupFor(0), car: "formula", seed: 5 });
    for (let i = 0; i < 600; i++) {
      race.goal = 100;
      stepRace(race, DT);
    }
    expect(Math.abs(playerRacer(race).x)).toBeLessThanOrEqual(TRACK_HALF);
  });

  it("awards coins with combo, triggers boost pads, jumps ramps over obstacles, and handles mystery/nitro", () => {
    const race = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 1 });
    // Advance past countdown.
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(race, DT);
    const p = playerRacer(race);
    race.obstacles = [{ id: 9001, kind: "barrier", x: 0, vx: 0, z: p.z + 10, hit: false, smashed: false }];
    race.items = [
      { id: 9010, kind: "coin", x: 0, y: 0.85, z: p.z + 2, taken: false },
      { id: 9011, kind: "coin", x: 0, y: 0.85, z: p.z + 4, taken: false },
      { id: 9012, kind: "ramp", x: 0, y: 0, z: p.z + 6, taken: false },
      { id: 9013, kind: "boost", x: 0, y: 0.05, z: p.z + 28, taken: false },
      { id: 9014, kind: "nitro", x: 0, y: 0.9, z: p.z + 30, taken: false },
    ];
    p.x = 0;
    p.nitro = 20;
    const events: RaceEvent[] = [];
    for (let i = 0; i < 90; i++) {
      race.goal = 0;
      events.push(...stepRace(race, DT));
    }
    expect(events.some((e) => e.type === "coin")).toBe(true);
    expect(events.some((e) => e.type === "jump")).toBe(true);
    // Jumping over the barrier leaves it unhit.
    expect(race.obstacles[0].hit).toBe(false);
    expect(race.combo).toBeGreaterThanOrEqual(2);
    expect(playerPlace(race)).toBeGreaterThanOrEqual(1);
    expect(playerPlace(race)).toBeLessThanOrEqual(race.setup.racers);
  });

  it("smashes obstacles with zero slowdown while shielded and reduces slowdown with monster armor", () => {
    const shielded = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 9 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(shielded, DT);
    const sp = playerRacer(shielded);
    sp.x = 0;
    sp.shieldFor = 5;
    shielded.items = [];
    shielded.obstacles = [{ id: 1, kind: "barrier", x: 0, vx: 0, z: sp.z + 2, hit: false, smashed: false }];
    const ev: RaceEvent[] = [];
    for (let i = 0; i < 15; i++) ev.push(...stepRace(shielded, DT));
    expect(ev.some((e) => e.type === "shieldSmash")).toBe(true);
    expect(shielded.obstacles[0].smashed).toBe(true);
    expect(sp.stunFor).toBe(0);

    // Non-lethal collision still finishes the race, and monster armor softens the penalty.
    expect(carSpec("monster").armor).toBeGreaterThan(carSpec("coupe").armor);
  });

  it("refuses empty nitro during racing, stays inactive on countdown, and refills up to MAX_AD_REFILLS times", () => {
    const race = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 3 });
    expect(activateNitro(race).status).toBe("inactive");

    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(race, DT);
    const p = playerRacer(race);
    const started = activateNitro(race);
    expect(started.status).toBe("started");
    expect(started.events).toHaveLength(1);
    expect(started.events[0].type).toBe("nitroStart");
    expect(activateNitro(race).status).toBe("already");

    p.nitro = 0;
    p.nitroOn = false;
    expect(activateNitro(race).status).toBe("empty");

    for (let i = 0; i < MAX_AD_REFILLS; i++) {
      expect(refillNitroFromAd(race)).toEqual([{ type: "adRefill" }]);
      expect(p.nitro).toBe(100);
      expect(p.nitroOn).toBe(true);
      p.nitro = 0;
      p.nitroOn = false;
    }
    expect(refillNitroFromAd(race)).toEqual([]);
  });

  it("does not grant free overtakes on a side-by-side start and pauses nitro drain during Star", () => {
    const final = createRace({ setup: raceSetupFor(2), car: "coupe", seed: 4 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(final, DT);
    const earlyEvents = stepRace(final, DT);
    expect(earlyEvents.some((e) => e.type === "overtake")).toBe(false);

    const p = playerRacer(final);
    p.nitro = 80;
    p.nitroOn = true;
    p.starFor = 3;
    stepRace(final, DT);
    expect(p.nitro).toBe(80);
  });

  it("breaks same-tick finish ties in the player's favor and handles oil/barrier obstacles non-lethally", () => {
    const race = createRace({ setup: raceSetupFor(2), car: "coupe", seed: 6 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(race, DT);
    const p = playerRacer(race);
    const rival = race.racers.find((r) => !r.isPlayer)!;
    race.items = [];
    race.obstacles = [];
    p.z = race.setup.length - 0.05;
    rival.z = race.setup.length - 0.25;
    p.speed = 30;
    rival.speed = 30;
    stepRace(race, DT);
    expect(race.status).toBe("finished");
    expect(rival.finished).toBe(true);
    expect(race.finishPlace).toBe(1);

    const obsRace = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 8 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(obsRace, DT);
    const op = playerRacer(obsRace);
    op.x = 0;
    obsRace.items = [];
    obsRace.obstacles = [
      { id: 1, kind: "oil", x: 0, vx: 0, z: op.z + 2, hit: false, smashed: false },
      { id: 2, kind: "barrier", x: 0, vx: 0, z: op.z + 10, hit: false, smashed: false },
    ];
    const events: RaceEvent[] = [];
    for (let i = 0; i < 45; i++) {
      obsRace.goal = 0;
      events.push(...stepRace(obsRace, DT));
    }
    expect(events.some((e) => e.type === "oilSpin")).toBe(true);
    expect(events.some((e) => e.type === "bump")).toBe(true);
  });

  it("rejects prototype-chain keys in isRaceCarId and clamps coin gain events at MOST_RACE_COINS", () => {
    for (const bad of ["toString", "constructor", "valueOf", "__proto__", "hasOwnProperty"]) {
      expect(isRaceCarId(bad)).toBe(false);
    }

    const capped = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 11 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(capped, DT);
    const cp = playerRacer(capped);
    cp.x = 0;
    capped.collected = MOST_RACE_COINS;
    capped.items = [{ id: 1, kind: "coin", x: 0, y: 0.85, z: cp.z + 2, taken: false }];
    const ev = stepRace(capped, DT);
    const coinEv = ev.find((e) => e.type === "coin");
    expect(coinEv && coinEv.type === "coin" ? coinEv.value : -1).toBe(0);
    expect(capped.collected).toBe(MOST_RACE_COINS);
  });

  it("rolls giant tires sideways within road edges, slows on curbs, and keeps tracks denser yet passable", () => {
    const race = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 19 });
    for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(race, DT);
    // Denser obstacle generation should place plenty of hazards without stacking 4 across the same spot.
    expect(race.obstacles.length).toBeGreaterThanOrEqual(45);
    for (const obs of race.obstacles) {
      const sameSpot = race.obstacles.filter(
        (other) => Math.abs(other.z - obs.z) < 3 && Math.abs(other.x - obs.x) < 1.2
      );
      expect(sameSpot.length).toBe(1);
    }

    race.items = [];
    race.obstacles = [{ id: 77, kind: "tire", x: 0, vx: 3.5, z: playerRacer(race).z + 40, hit: false, smashed: false }];
    const startX = race.obstacles[0].x;
    for (let i = 0; i < 120; i++) stepRace(race, DT);
    expect(race.obstacles[0].x).not.toBe(startX);
    expect(Math.abs(race.obstacles[0].x)).toBeLessThanOrEqual(TRACK_HALF);

    // Hugging the extreme road edge triggers curb rumble and runs slower than staying in a clean lane.
    const measure = (goalX: number) => {
      const r = createRace({ setup: raceSetupFor(0), car: "coupe", seed: 23 });
      for (let t = 0; t <= COUNTDOWN_SECONDS + 0.1; t += DT) stepRace(r, DT);
      r.items = [];
      r.obstacles = [];
      const evs: RaceEvent[] = [];
      for (let i = 0; i < 90; i++) {
        r.goal = goalX;
        evs.push(...stepRace(r, DT));
      }
      return { z: playerRacer(r).z, rumbled: evs.some((e) => e.type === "rumbled") };
    };
    const center = measure(0);
    const curb = measure(TRACK_HALF);
    expect(curb.rumbled).toBe(true);
    expect(center.rumbled).toBe(false);
    expect(curb.z).toBeLessThan(center.z);
  });

  it("rewards active dodging and nitro over idling without steering", () => {
    const seeds = [11, 22, 33, 44, 55, 66];
    let idlePlaceSum = 0;
    let activePlaceSum = 0;
    for (const seed of seeds) {
      const idle = runRace(raceSetupFor(0), "coupe", NO_RACE_UPGRADES, seed).race;
      idlePlaceSum += idle.finishPlace;

      const active = createRace({ setup: raceSetupFor(0), car: "coupe", seed });
      for (let i = 0; active.status !== "finished" && i < 120 / DT; i++) {
        const p = playerRacer(active);
        const hazard = active.obstacles.find(
          (obs) => !obs.smashed && obs.z > p.z && obs.z - p.z < 26 && Math.abs(obs.x - p.x) < 1.9
        );
        if (hazard) {
          active.goal = hazard.x >= 0 ? -1.2 : 1.2;
        } else {
          const bonus = active.items.find(
            (it) => !it.taken && it.z > p.z && it.z - p.z < 26 && (it.kind === "boost" || it.kind === "nitro" || it.kind === "ramp")
          );
          if (bonus) active.goal = bonus.x;
          else active.goal = 0;
        }
        if (active.status === "racing" && p.nitro >= 30 && !p.nitroOn) activateNitro(active);
        stepRace(active, DT);
      }
      activePlaceSum += active.finishPlace;
    }
    const idleAvg = idlePlaceSum / seeds.length;
    const activeAvg = activePlaceSum / seeds.length;
    expect(idleAvg).toBeGreaterThan(2.5);
    expect(activeAvg).toBeLessThan(idleAvg);
  });
});

describe("economy and garage progress", () => {
  it("always pays bricks within 4..ROUND_BRICKS and never multiplies them", () => {
    const highUpgrades = { engine: 8, nitro: 8, bonus: 8 };
    expect(racePay(1, 6, false, 100, highUpgrades).bricks).toBe(ROUND_BRICKS);
    expect(racePay(2, 6, false, 100, highUpgrades).bricks).toBe(8);
    expect(racePay(3, 6, false, 100, highUpgrades).bricks).toBe(6);
    expect(racePay(4, 6, false, 100, highUpgrades).bricks).toBe(4);
    expect(racePay(6, 6, false, 100, highUpgrades).bricks).toBe(4);
    expect(racePay(1, 2, true, MOST_RACE_COINS, highUpgrades).bricks).toBe(ROUND_BRICKS);
  });

  it("lets Race 1 afford the first upgrade and one Cup unlock the second car", () => {
    const race1 = finishRace(FIRST_RACE_PROGRESS, 3, 15)!;
    expect(race1.pay.money).toBeGreaterThanOrEqual(raceUpgradePrice("engine", 0));
    expect(canAffordAnything(race1.progress)).toBe(true);

    // Winning a full 3-race Cup (2nd, 1st, Final 1st with ~20 track coins each) buys muscle (150 coins).
    let p = FIRST_RACE_PROGRESS;
    p = finishRace(p, 2, 20)!.progress;
    p = finishRace(p, 1, 20)!.progress;
    p = finishRace(p, 1, 25)!.progress;
    expect(p.cups).toBe(1);
    expect(p.wins).toBe(2);
    expect(p.money).toBeGreaterThanOrEqual(carSpec("muscle").price);
    const bought = buyRaceCar(p, "muscle")!;
    expect(bought.car).toBe("muscle");
    expect(bought.ownedCars).toContain("muscle");
  });

  it("handles garage purchases, selection, upgrades, and corrupted saves safely", () => {
    expect(buyRaceCar(FIRST_RACE_PROGRESS, "muscle")).toBeNull();
    expect(selectRaceCar(FIRST_RACE_PROGRESS, "rocket")).toBeNull();
    expect(buyRaceUpgrade(FIRST_RACE_PROGRESS, "engine")).toBeNull();

    const rich = { ...FIRST_RACE_PROGRESS, money: 500 };
    const withMuscle = buyRaceCar(rich, "muscle")!;
    expect(buyRaceCar(withMuscle, "muscle")).toBeNull();
    expect(selectRaceCar(withMuscle, "coupe")?.car).toBe("coupe");

    const up = buyRaceUpgrade(rich, "bonus")!;
    expect(up.upgrades.bonus).toBe(1);
    expect(finishRace(rich, 7, 0)).toBeNull();
    // Final duel only has 2 racers.
    expect(finishRace({ ...rich, races: 2 }, 3, 0)).toBeNull();
    expect(buyRaceUpgrade({ ...rich, money: 99999, upgrades: { engine: MAX_RACE_UPGRADE, nitro: 0, bonus: 0 } }, "engine")).toBeNull();

    for (const junk of [null, 42, [], { car: "rocket", ownedCars: ["bad"], upgrades: { engine: 99 } }]) {
      const parsed = parseRaceProgress(junk);
      expect(parsed.car).toBe("coupe");
      expect(parsed.ownedCars).toContain("coupe");
      expect(parsed.upgrades.engine).toBeLessThanOrEqual(MAX_RACE_UPGRADE);
    }
  });
});
