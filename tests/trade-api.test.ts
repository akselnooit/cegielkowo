import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { HOUR, request, resetWorld, settle, signIn } from "./helpers";
import { GET, POST } from "@/app/api/world/route";
import { fullPrice, stepPrice } from "@/lib/village";
import type { Home, Neighbour } from "@/lib/world-view";
import { closeDb, getDb, schema } from "@/server/db";
import { chooseBuilding, collectAt, homeOf, layBricks, markPlaying, neighboursOf, sellBuilding, setTrade } from "@/server/villages";

const START = new Date("2027-02-01T18:00:00Z");
const later = (hours: number) => new Date(START.getTime() + hours * HOUR);
const MARKET = 41;

/** A player whose market has some finished steps. */
async function trader(name: string, floors: number): Promise<{ playerId: number; villageId: number }> {
  const playerId = await settle(name, 5000);
  let bricks = 0;
  for (let step = 1; step <= floors; step++) bricks += stepPrice("market", step);
  await chooseBuilding(playerId, MARKET, "market", START);
  if (bricks > 0) await layBricks(playerId, MARKET, bricks, START);
  const db = await getDb();
  // As if the player had left long before the test begins.
  await db
    .update(schema.villages)
    .set({ tradeSettledAt: START, seenAt: later(-5) })
    .where(eq(schema.villages.ownerId, playerId));
  return { playerId, villageId: (await homeOf(playerId, START))!.id };
}
const waiting = async (playerId: number, now: Date) =>
  (await homeOf(playerId, now))!.village.find(({ building }) => building === "market")!.gathered;

beforeEach(resetWorld);
afterAll(closeDb);

describe("trade between two villages", () => {
  it("starts when both have a market, and both earn", async () => {
    const ala = await trader("ala", 5);
    const ola = await trader("ola", 1);
    expect(await setTrade(ala.playerId, ola.villageId, true, START)).toBe(true);
    expect((await homeOf(ala.playerId, START))!.partners).toEqual([ola.villageId]);
    expect((await homeOf(ola.playerId, START))!.partners).toEqual([ala.villageId]);
    expect(await waiting(ala.playerId, later(24))).toBe(100);
    expect(await waiting(ola.playerId, later(24))).toBe(20);
    expect(await waiting(ala.playerId, later(24 * 9))).toBe(100);
  });

  it("needs a market on both sides", async () => {
    const ala = await trader("ala", 1);
    const ola = await trader("ola", 0);
    expect(await setTrade(ala.playerId, ola.villageId, true, START)).toBe(false);
    expect(await setTrade(ola.playerId, ala.villageId, true, START)).toBe(false);
    expect(await setTrade(ala.playerId, ala.villageId, true, START)).toBe(false);
    expect(await setTrade(ala.playerId, 9999, true, START)).toBe(false);
    expect((await homeOf(ala.playerId, START))!.partners).toEqual([]);
  });

  it("always has the first village to trade with", async () => {
    const ala = await trader("ala", 1);
    const [first] = await neighboursOf(ala.playerId);
    expect(first.slot).toBe(0);
    expect(await setTrade(ala.playerId, first.id, true, START)).toBe(true);
    expect(await waiting(ala.playerId, later(24))).toBe(20);
  });

  it("pays the bricks into the account once, and the wagons drive on", async () => {
    const ala = await trader("ala", 2);
    const ola = await trader("ola", 2);
    await setTrade(ala.playerId, ola.villageId, true, START);
    const before = (await homeOf(ala.playerId, later(24)))!.wallet.bricks;
    const results = await Promise.all(Array.from({ length: 4 }, () => collectAt(ala.playerId, MARKET, later(24))));
    expect(results.map((change) => change!.amount).sort((a, b) => a - b)).toEqual([0, 0, 0, 40]);
    expect((await homeOf(ala.playerId, later(24)))!.wallet.bricks).toBe(before + 40);
    expect(await waiting(ala.playerId, later(48))).toBeGreaterThanOrEqual(40 - 1);
    expect(await waiting(ola.playerId, later(24))).toBe(40);
  });

  it("is faster while the owner plays", async () => {
    const ala = await trader("ala", 3);
    const ola = await trader("ola", 3);
    await setTrade(ala.playerId, ola.villageId, true, START);
    for (let minutes = 0; minutes <= 30; minutes += 0.5) await markPlaying(ala.playerId, later(minutes / 60));
    expect(await waiting(ala.playerId, later(0.5))).toBe(45);
    expect(await waiting(ola.playerId, later(0.5))).toBe(1);
  });

  it("stops for both when one of them ends it, and nothing already brought is lost", async () => {
    const ala = await trader("ala", 5);
    const ola = await trader("ola", 5);
    await setTrade(ala.playerId, ola.villageId, true, START);
    expect(await setTrade(ola.playerId, ala.villageId, false, later(12))).toBe(true);
    for (const { playerId } of [ala, ola]) {
      expect(await waiting(playerId, later(100))).toBe(50);
      expect((await homeOf(playerId, later(12)))!.partners).toEqual([]);
    }
  });

  it("ends when a market is sold, and nobody loses what the wagons have brought", async () => {
    const ala = await trader("ala", 5);
    const ola = await trader("ola", 5);
    const ula = await trader("ula", 5);
    await setTrade(ala.playerId, ola.villageId, true, START);
    await setTrade(ala.playerId, ula.villageId, true, START);
    await setTrade(ola.playerId, ula.villageId, true, START);
    const before = (await homeOf(ala.playerId, later(12)))!.wallet.bricks;
    const sale = await sellBuilding(ala.playerId, MARKET, "market", later(12));
    expect(sale!.amount).toBe(fullPrice("market") * 0.8 + 50);
    expect(sale!.home).toMatchObject({ village: [], partners: [], wallet: { bricks: before + sale!.amount } });
    expect((await homeOf(ola.playerId, later(12)))!.partners).toEqual([ula.villageId]);
    expect(await waiting(ola.playerId, later(12))).toBe(50);
    expect(await waiting(ula.playerId, later(24))).toBe(100);

    // A new market begins with an empty store and without partners.
    await chooseBuilding(ala.playerId, MARKET + 1, "market", later(20));
    await layBricks(ala.playerId, MARKET + 1, fullPrice("market"), later(20));
    expect(await waiting(ala.playerId, later(60))).toBe(0);
  });

  it("does not end when something else is sold", async () => {
    const ala = await trader("ala", 1);
    const ola = await trader("ola", 1);
    await setTrade(ala.playerId, ola.villageId, true, START);
    await chooseBuilding(ala.playerId, 3, "garden", START);
    await layBricks(ala.playerId, 3, 5, START);
    expect((await sellBuilding(ala.playerId, 3, "garden", START))!.home.partners).toEqual([ola.villageId]);
    // There is no market on this plot, so nothing happens to the real one.
    expect((await sellBuilding(ala.playerId, 3, "market", START))!.home.partners).toEqual([ola.villageId]);
  });

  it("ends well also when both sell their market at the same moment", async () => {
    const ala = await trader("ala", 5);
    const ola = await trader("ola", 5);
    await setTrade(ala.playerId, ola.villageId, true, START);
    const sales = await Promise.all([ala, ola].map(({ playerId }) => sellBuilding(playerId, MARKET, "market", later(12))));
    for (const sale of sales) expect(sale!.amount).toBe(fullPrice("market") * 0.8 + 50);
    expect(await (await getDb()).select().from(schema.trades)).toEqual([]);
  });

  it("does not bring more to somebody with many partners", async () => {
    const ala = await trader("ala", 1);
    for (const name of ["ola", "ula", "ela"]) {
      const other = await trader(name, 1);
      expect(await setTrade(ala.playerId, other.villageId, true, START)).toBe(true);
    }
    expect((await homeOf(ala.playerId, START))!.partners).toHaveLength(3);
    expect(await waiting(ala.playerId, later(24))).toBe(20);
  });

  it("works also when two players start it at the same moment", async () => {
    const ala = await trader("ala", 1);
    const ola = await trader("ola", 1);
    const started = await Promise.all([
      setTrade(ala.playerId, ola.villageId, true, START),
      setTrade(ola.playerId, ala.villageId, true, START),
      markPlaying(ala.playerId, START),
      markPlaying(ola.playerId, START),
    ]);
    expect(started.slice(0, 2)).toEqual([true, true]);
    expect(await (await getDb()).select().from(schema.trades)).toHaveLength(1);
  });

  it("uses the store of a bigger market from the moment it is built", async () => {
    const ala = await trader("ala", 1);
    const [first] = await neighboursOf(ala.playerId);
    await setTrade(ala.playerId, first.id, true, START);
    await layBricks(ala.playerId, MARKET, fullPrice("market"), later(48));
    expect(await waiting(ala.playerId, later(48))).toBe(20);
    expect(await waiting(ala.playerId, later(48 + 30))).toBe(100);
  });
});

describe("the world around a village", () => {
  it("shows the villages of others, closest first, but not whose they are", async () => {
    await trader("ala", 1);
    await trader("ola", 1);
    await signIn("ala");
    const { neighbours } = (await (await GET(new Request("http://localhost/api/world"))).json()) as { neighbours: Neighbour[] };
    expect(neighbours.map(({ slot }) => slot).sort()).toEqual([0, 2]);
    const text = JSON.stringify(neighbours);
    expect(text).not.toMatch(/owner|telegram|gold|wallet|seen/i);
    expect(neighbours.find(({ slot }) => slot === 2)!.village[0]).toMatchObject({ plot: MARKET, building: "market" });
  });

  it("starts and ends trade over the API", async () => {
    await trader("ala", 1);
    const ola = await trader("ola", 1);
    await signIn("ala");
    const send = async (body: unknown) => {
      const response = await POST(request("/api/world", body));
      return { status: response.status, body: (await response.json()) as { home: Home; neighbours: Neighbour[] } };
    };
    const begun = await send({ village: ola.villageId, trade: true });
    expect(begun.body.home.partners).toEqual([ola.villageId]);
    expect(begun.body.neighbours[0]).toMatchObject({ id: ola.villageId, partners: [begun.body.home.id] });
    expect((await send({ village: ola.villageId, trade: false })).body.home.partners).toEqual([]);
    for (const body of [null, {}, { village: "2", trade: true }, { village: ola.villageId }, { village: 0, trade: true }]) {
      expect((await send(body)).status).toBe(400);
    }
    expect((await send({ village: 9999, trade: true })).status).toBe(409);
  });
});
