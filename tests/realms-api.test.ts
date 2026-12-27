import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, request, resetWorld, settle } from "./helpers";
import { GET as readBoard } from "@/app/api/board/route";
import { GET as readVillage, POST as changeVillage } from "@/app/api/village/route";
import { GATES, gateFloor, mayEnter, parseRealm, realmBehind, type OtherRealm } from "@/lib/realms";
import { BUILDING_IDS, fullPrice, stepPrice, type Site } from "@/lib/village";
import { ROUND_BRICKS } from "@/lib/wallet";
import type { Board, Home } from "@/lib/world-view";
import { closeDb } from "@/server/db";
import { addPoints } from "@/server/board";
import { neighboursOf, visitorOf } from "@/server/villages";

beforeEach(resetWorld);
afterAll(closeDb);

const change = async (body: object) => {
  const response = await changeVillage(request("/api/village", body));
  return { status: response.status, ...((await response.json()) as { home: Home }) };
};
const board = async () => {
  const response = await readBoard();
  return { status: response.status, board: ((await response.json()) as { board: Board }).board };
};
/** Builds the gate of a realm up to its first step, or further. */
async function build(realm: OtherRealm, plot: number, bricks = stepPrice(GATES[realm], 1)) {
  await change({ action: "build", plot, building: GATES[realm] });
  return change({ action: "lay", plot, bricks });
}

describe("the way into another realm", () => {
  it("is a building, and takes about ten won rounds", () => {
    for (const realm of ["arena", "palace"] as const) {
      const price = stepPrice(GATES[realm], 1);
      expect(price / ROUND_BRICKS).toBeGreaterThanOrEqual(8);
      expect(price / ROUND_BRICKS).toBeLessThanOrEqual(15);
      // All attacks of the heroes take a good while longer.
      expect(fullPrice(GATES[realm]) / ROUND_BRICKS).toBeGreaterThan(100);
      const site: Site = { plot: 1, building: GATES[realm], bricks: price - 1, gathered: 0 };
      expect(mayEnter([site], realm)).toBe(false);
      expect(mayEnter([{ ...site, bricks: price }], realm)).toBe(true);
      expect(gateFloor([{ ...site, bricks: fullPrice(GATES[realm]) }], realm)).toBe(5);
    }
    expect(BUILDING_IDS.filter((id) => realmBehind(id) !== null)).toEqual(["palace", "barracks"]);
    expect(parseRealm("moon")).toBe("home");
  });

  it("opens with the first step and is closed before, and home is always open", async () => {
    const playerId = await settle("ala", 1000);
    expect((await change({ action: "move", realm: "arena" })).status).toBe(409);
    await change({ action: "build", plot: 5, building: "barracks" });
    expect((await change({ action: "move", realm: "arena" })).status).toBe(409);
    expect((await build("arena", 5)).home.realm).toBe("home");
    expect((await change({ action: "move", realm: "arena" })).home.realm).toBe("arena");
    expect(await visitorOf(playerId)).toMatchObject({ realm: "arena", barracks: 1 });
    expect((await change({ action: "move", realm: "palace" })).status).toBe(409);
    await build("palace", 6);
    expect((await change({ action: "move", realm: "palace" })).home.realm).toBe("palace");
    expect((await change({ action: "move", realm: "home" })).home.realm).toBe("home");
    expect((await change({ action: "move", realm: "moon" })).status).toBe(400);
  });

  it("leads home when its gate is sold, and stays open when the other gate is", async () => {
    const playerId = await settle("ala", 1000);
    await build("arena", 5);
    await build("palace", 6);
    await change({ action: "move", realm: "arena" });
    await addPoints(playerId, 3);
    expect((await change({ action: "sell", plot: 6, building: "palace" })).home.realm).toBe("arena");
    expect((await change({ action: "sell", plot: 5, building: "barracks" })).home.realm).toBe("home");
    expect(await visitorOf(playerId)).toMatchObject({ realm: "home", barracks: 0 });
    expect((await change({ action: "move", realm: "arena" })).status).toBe(409);
    // The points are still there when the barracks are.
    await build("arena", 7);
    await change({ action: "move", realm: "arena" });
    expect((await board()).board.own).toEqual({ place: 1, points: 3 });
  });

  it("leads there on every device and stays so, but no neighbour learns about it", async () => {
    await settle("ala", 1000);
    await build("palace", 5);
    await change({ action: "move", realm: "palace" });
    const { home } = (await (await readVillage()).json()) as { home: Home };
    expect(home.realm).toBe("palace");
    const other = await settle("ola");
    expect(JSON.stringify(await neighboursOf(other))).not.toMatch(/realm|points/);
  });
});

describe("the board of the heroes", () => {
  it("is only for heroes, and keeps the points of everybody for good", async () => {
    const ala = await settle("ala", 1000);
    expect((await board()).status).toBe(404);
    await build("arena", 5);
    await change({ action: "move", realm: "arena" });
    expect((await board()).board).toEqual({ best: [], own: { place: 1, points: 0 } });
    await addPoints(ala, 3);
    await addPoints(ala, 1);
    // Whoever leaves the arena stays on the board.
    await change({ action: "move", realm: "home" });
    expect((await board()).status).toBe(404);

    const ola = await settle("ola", 1000);
    await build("arena", 5);
    await change({ action: "move", realm: "arena" });
    await addPoints(ola, 1);
    const { best, own } = (await board()).board;
    expect(best.map(({ name, points }) => [name, points])).toEqual([["Wioska ala", 4], ["Wioska ola", 1]]);
    expect(own).toEqual({ place: 2, points: 1 });
    expect(Object.keys(best[0]).sort()).toEqual(["look", "name", "points", "village"]);
    cookieJar.clear();
    expect((await readBoard()).status).toBe(401);
  });
});
