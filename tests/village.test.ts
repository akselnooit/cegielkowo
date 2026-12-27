import { describe, expect, it } from "vitest";
import { createRandom } from "@/lib/random";
import {
  BUILDING_IDS,
  HIGHEST_FLOOR,
  HOURS_TO_FILL,
  PLOT_COUNT,
  canChoose,
  construction,
  freePlot,
  fullPrice,
  gatheredAfter,
  isBuildingId,
  isPlot,
  placeOf,
  plotAt,
  resourceOf,
  saleOf,
  stepPrice,
  storeSize,
  type BuildingId,
  type Site,
} from "@/lib/village";
import { MOST_VILLAGERS, VillagePeople, villagersFor } from "@/lib/village-people";
import { ROUND_BRICKS } from "@/lib/wallet";

const site = (plot: number, building: BuildingId, bricks: number, gathered = 0): Site => ({
  plot,
  building,
  bricks,
  gathered,
});

describe("the building plan of a village", () => {
  it("has something to buy after every round, also a lost one or two", () => {
    expect(Math.min(...BUILDING_IDS.map((id) => stepPrice(id, 1)))).toBe(5);
    expect(BUILDING_IDS.filter((id) => stepPrice(id, 1) <= ROUND_BRICKS).length).toBeGreaterThanOrEqual(5);
  });

  it("takes well over a thousand won rounds to build everything once, on a fraction of the plots", () => {
    const rounds = BUILDING_IDS.reduce((sum, id) => sum + fullPrice(id), 0) / ROUND_BRICKS;
    expect(rounds).toBeGreaterThan(1200);
    expect(BUILDING_IDS.length).toBeGreaterThan(20);
    expect(BUILDING_IDS.length).toBeLessThan(PLOT_COUNT / 3);
    // Building the 22 kinds that open nothing took 1365 rounds before the palace, the barracks and the shooting
    // range came. These three stand beside the plan, and nobody needs them to finish it.
    const gates = (fullPrice("palace") + fullPrice("barracks") + fullPrice("range")) / ROUND_BRICKS;
    expect(rounds - gates).toBeCloseTo(1365, 0);
    expect(gates).toBe(450);
    // The way to the ski jump opens after ten won rounds, as it is with the realms.
    expect(stepPrice("range", 1) / ROUND_BRICKS).toBe(10);
  });

  it("goes up step by step and stops when a building is finished", () => {
    expect(construction("mill", 0)).toEqual({ floor: 0, laid: 0, needed: stepPrice("mill", 1) });
    expect(construction("mill", stepPrice("mill", 1) - 1).floor).toBe(0);
    expect(construction("mill", stepPrice("mill", 1) + 4)).toEqual({
      floor: 1,
      laid: 4,
      needed: stepPrice("mill", 2),
    });
    expect(construction("mill", fullPrice("mill"))).toEqual({ floor: HIGHEST_FLOOR, laid: 0, needed: 0 });
  });

  it("finds the plot under a finger and nothing on the paths", () => {
    for (let plot = 0; plot < PLOT_COUNT; plot++) {
      const { x, z } = placeOf(plot);
      expect(plotAt(x + 1.5, z - 1.5)).toBe(plot);
      expect(plotAt(x + 3.3, z + 3.3)).toBeNull();
    }
    expect(plotAt(40, 0)).toBeNull();
    for (const name of ["toString", "", 3, null]) expect(isBuildingId(name)).toBe(false);
    for (const plot of [-1, PLOT_COUNT, 1.5, "3", null]) expect(isPlot(plot)).toBe(false);
  });

  it("offers the free plot closest to the middle, and none in a full village", () => {
    expect(freePlot([])).toBe(40);
    expect(freePlot([site(40, "castle", 0)])).not.toBe(40);
    expect(freePlot(Array.from({ length: PLOT_COUNT }, (_, plot) => site(plot, "trees", 0)))).toBeNull();
  });

  it("allows one brickworks, one mine, one market and one gate of each realm, and any number of everything else", () => {
    const village = [site(3, "brickworks", 10), site(4, "garden", 5), site(6, "market", 0), site(7, "palace", 0)];
    expect(canChoose(village, "palace", 5)).toBe(false);
    expect(canChoose(village, "barracks", 5)).toBe(true);
    expect(canChoose(village, "brickworks", 5)).toBe(false);
    expect(canChoose(village, "brickworks", 3)).toBe(true);
    expect(canChoose(village, "market", 5)).toBe(false);
    expect(canChoose(village, "mine", 5)).toBe(true);
    expect(canChoose(village, "garden", 5)).toBe(true);
  });
});

describe("selling a building", () => {
  it("gives back 80% of the bricks, rounded up, and never more than was laid", () => {
    for (const id of BUILDING_IDS) {
      for (let bricks = 0; bricks <= fullPrice(id); bricks++) {
        const sale = saleOf(site(1, id, bricks));
        expect(sale.gold).toBe(0);
        expect(sale.bricks).toBeLessThanOrEqual(bricks);
        expect(sale.bricks * 5).toBeGreaterThanOrEqual(bricks * 4);
        expect(sale.bricks * 5).toBeLessThan(bricks * 4 + 5);
      }
    }
    expect(saleOf(site(1, "palace", 100)).bricks).toBe(80);
    expect(saleOf(site(1, "castle", fullPrice("castle"))).bricks).toBe(1584);
  });

  it("costs a fifth of the rounds it took, so that a change of mind hurts little but never pays", () => {
    const lost = (id: BuildingId, bricks: number) => (bricks - saleOf(site(1, id, bricks)).bricks) / ROUND_BRICKS;
    // The first step of a palace takes ten rounds, and two of them are gone when it is sold.
    expect(lost("palace", stepPrice("palace", 1))).toBe(2);
    // The dearest building of all: 198 rounds to build, 40 to change it for something else.
    expect(fullPrice("castle") / ROUND_BRICKS).toBe(198);
    expect(lost("castle", fullPrice("castle"))).toBeCloseTo(40, 0);
    for (const id of BUILDING_IDS) expect(lost(id, stepPrice(id, 1))).toBeGreaterThan(0);
  });

  it("hands out what still waits in the store", () => {
    expect(saleOf(site(1, "brickworks", 150, 50))).toEqual({ gold: 0, bricks: 170 });
    expect(saleOf(site(1, "mine", 15, 20))).toEqual({ gold: 20, bricks: 12 });
    expect(saleOf(site(1, "market", 66, 7))).toEqual({ gold: 0, bricks: 60 });
  });
});

describe("what the creatures gather by themselves", () => {
  it("fills the store of the brickworks within a day and holds 50 bricks at the most", () => {
    expect(storeSize("brickworks", 0)).toBe(0);
    expect(storeSize("brickworks", HIGHEST_FLOOR)).toBe(50);
    expect(gatheredAfter("brickworks", HIGHEST_FLOOR, 0)).toBe(0);
    expect(gatheredAfter("brickworks", HIGHEST_FLOOR, HOURS_TO_FILL / 2)).toBe(25);
    expect(gatheredAfter("brickworks", HIGHEST_FLOOR, HOURS_TO_FILL)).toBe(50);
    expect(gatheredAfter("brickworks", HIGHEST_FLOOR, 1000)).toBe(50);
    expect(gatheredAfter("brickworks", 3, -5)).toBe(0);
  });

  it("gathers more with every step, and nothing at buildings without a store", () => {
    for (const id of BUILDING_IDS) {
      for (let floor = 1; floor <= HIGHEST_FLOOR; floor++) {
        if (resourceOf(id)) expect(storeSize(id, floor)).toBeGreaterThan(storeSize(id, floor - 1));
        else expect(gatheredAfter(id, floor, 100)).toBe(0);
      }
    }
  });
});

describe("the creatures in a village", () => {
  it("come only with finished steps, one with each, up to a limit", () => {
    expect(villagersFor([])).toBe(0);
    expect(villagersFor([site(1, "mill", stepPrice("mill", 1) - 1)])).toBe(0);
    expect(villagersFor([site(1, "mill", stepPrice("mill", 1)), site(2, "garden", fullPrice("garden"))])).toBe(
      1 + HIGHEST_FLOOR
    );
    const full = Array.from({ length: PLOT_COUNT }, (_, plot) => site(plot, "garden", fullPrice("garden")));
    expect(villagersFor(full)).toBe(MOST_VILLAGERS);
  });

  it("move out with a building that is sold", () => {
    const [garden, pond] = [site(0, "garden", fullPrice("garden")), site(44, "pond", fullPrice("pond"))];
    const crowd = new VillagePeople(createRandom(5));
    crowd.settle([garden, pond]);
    for (let i = 0; i < 60 * 20; i++) crowd.step(1 / 60);
    crowd.settle([pond]);
    expect(crowd.people).toHaveLength(HIGHEST_FLOOR);
    for (let i = 0; i < 60 * 120; i++) crowd.step(1 / 60);
    expect(new Set(crowd.people.map(({ plot }) => plot))).toEqual(new Set([44]));
    crowd.settle([]);
    expect(crowd.people).toEqual([]);
    crowd.step(1);
  });

  it("walk only between real buildings and never across a plot", () => {
    const village = [
      site(0, "garden", fullPrice("garden")),
      site(44, "brickworks", fullPrice("brickworks")),
      site(80, "pond", fullPrice("pond")),
      site(20, "castle", 3),
    ];
    const crowd = new VillagePeople(createRandom(3));
    crowd.settle(village);
    const visited = new Set<number>();
    let carried = false;
    for (let i = 0; i < 60 * 240; i++) {
      crowd.step(1 / 60);
      for (const person of crowd.people) {
        const plot = plotAt(person.x, person.z);
        if (plot !== null) {
          // The walls of a building end two steps from its middle.
          const place = placeOf(plot);
          expect(Math.max(Math.abs(person.x - place.x), Math.abs(person.z - place.z))).toBeGreaterThan(3);
        }
        if (person.route.length === 0) visited.add(person.plot);
        carried ||= person.load === "bricks";
      }
    }
    expect([...visited].sort((a, b) => a - b)).toEqual([0, 44, 80]);
    expect(carried).toBe(true);
  });
});
