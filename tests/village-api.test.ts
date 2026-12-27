import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, give, request, resetWorld, settle, signIn } from "./helpers";
import { POST as play } from "@/app/api/games/route";
import { GET, POST } from "@/app/api/village/route";
import { pl } from "@/i18n/pl";
import { FIRST_GAME_STATE, type GameState } from "@/lib/games";
import { fullPrice, stepPrice, type BuildingId, type Site } from "@/lib/village";
import { ROUND_BRICKS } from "@/lib/wallet";
import { cellOf } from "@/lib/world";
import type { Home } from "@/lib/world-view";
import { closeDb, getDb, schema } from "@/server/db";
import { gamesOf } from "@/server/players";

const site = (plot: number, building: BuildingId, bricks: number, gathered = 0): Site => ({
  plot,
  building,
  bricks,
  gathered,
});
const send = (body: unknown) => POST(request("/api/village", body));
const order = async (body: unknown) => (await (await send(body)).json()) as { home: Home; amount: number };
const look = async () => ((await (await GET()).json()) as { home: Home | null }).home!;
const waitHours = async (hours: number) => {
  const db = await getDb();
  await db
    .update(schema.sites)
    .set({ gatheringSince: sql`${schema.sites.gatheringSince} - make_interval(hours => ${hours}::int)` });
};

beforeEach(resetWorld);
afterAll(closeDb);

describe("founding a village", () => {
  it("needs a name first, and gives every player a place of their own", async () => {
    await signIn("ala");
    expect(await look()).toBeNull();
    expect((await send({ action: "lay", plot: 3, bricks: 5 })).status).toBe(400);
    const { home } = await order({ action: "found", name: "  Wesoła   Polana " });
    expect(home).toMatchObject({ name: "Wesoła Polana", village: [], partners: [], wallet: { gold: 0, bricks: 0 } });

    await signIn("ola");
    const other = (await order({ action: "found", name: "Złota Górka" })).home;
    expect(other.id).not.toBe(home.id);
    expect(new Set([home.slot, other.slot, 0]).size).toBe(3);
    expect(cellOf(other.slot)).not.toEqual(cellOf(home.slot));
  });

  it("happens once, also when the button is pressed twice", async () => {
    await signIn("ala");
    await Promise.all([order({ action: "found", name: "Polana" }), order({ action: "found", name: "Dolina" })]);
    const db = await getDb();
    expect(await db.select().from(schema.villages)).toHaveLength(2);
  });

  it("refuses names that are taken, rude or unreadable, and tells why", async () => {
    await signIn("ala");
    const reason = async (body: unknown) => {
      const response = await send(body);
      return [response.status, (await response.json()).error];
    };
    expect(await reason({ action: "found", name: pl.world.firstVillage.toUpperCase() })).toEqual([409, "taken"]);
    expect(await reason({ action: "found", name: "x" })).toEqual([400, "length"]);
    expect(await reason({ action: "found", name: "<script>" })).toEqual([400, "letters"]);
    expect(await reason({ action: "found", name: "Kurwidołek" })).toEqual([400, "rude"]);
    expect(await reason({ action: "found" })).toEqual([400, "length"]);
    expect(await look()).toBeNull();
  });

  it("can be renamed at any time, but not to the name of another village", async () => {
    await settle("ala");
    await settle("ola");
    expect((await order({ action: "rename", name: "Nowa Łąka" })).home.name).toBe("Nowa Łąka");
    expect((await order({ action: "rename", name: "NOWA łąka" })).home.name).toBe("NOWA łąka");
    expect((await send({ action: "rename", name: "wioska ALA" })).status).toBe(409);
    expect((await look()).name).toBe("NOWA łąka");
  });
});

describe("building", () => {
  it("is closed to people who are not signed in and to other sites", async () => {
    expect((await GET()).status).toBe(401);
    expect((await send({ action: "collect", plot: 3 })).status).toBe(401);
    await settle("ala", 50);
    const foreign = request("/api/village", { action: "build", plot: 3, building: "mill" }, { origin: "https://evil.example" });
    expect((await POST(foreign)).status).toBe(403);
    expect((await look()).village).toEqual([]);
  });

  it("takes the bricks from the player and keeps the villages of others as they are", async () => {
    await settle("ala", 30);
    await order({ action: "build", plot: 7, building: "mill" });
    const { home, amount } = await order({ action: "lay", plot: 7, bricks: 12 });
    expect(amount).toBe(12);
    expect(home.village).toEqual([site(7, "mill", 12)]);
    expect(home.wallet.bricks).toBe(18);

    await settle("ola", 5);
    expect((await look()).village).toEqual([]);
    expect((await order({ action: "lay", plot: 7, bricks: 5 })).amount).toBe(0);
  });

  it("never lays more bricks than the player has or the building needs", async () => {
    const playerId = await settle("ala", 9);
    await order({ action: "build", plot: 9, building: "garden" });
    expect((await order({ action: "lay", plot: 9, bricks: 500 })).amount).toBe(9);
    expect((await order({ action: "lay", plot: 9, bricks: 5 })).amount).toBe(0);

    await give(playerId, { bricks: 1000 });
    const results = await Promise.all(Array.from({ length: 6 }, () => order({ action: "lay", plot: 9, bricks: 40 })));
    expect(results.reduce((sum, { amount }) => sum + amount, 0)).toBe(fullPrice("garden") - 9);
    const home = await look();
    expect(home.village).toEqual([site(9, "garden", fullPrice("garden"))]);
    expect(home.wallet.bricks).toBe(1000 - fullPrice("garden") + 9);
  });

  it("lets a building be chosen anew only until the first brick is laid", async () => {
    await settle("ala", 5);
    await order({ action: "build", plot: 5, building: "tower" });
    expect((await order({ action: "build", plot: 5, building: "garden" })).home.village).toEqual([site(5, "garden", 0)]);
    await order({ action: "lay", plot: 5, bricks: 1 });
    expect((await order({ action: "build", plot: 5, building: "castle" })).home.village).toEqual([site(5, "garden", 1)]);
  });

  it("builds a second garden but not a second brickworks or market", async () => {
    await settle("ala");
    for (const plot of [1, 2]) {
      await order({ action: "build", plot, building: "garden" });
      await order({ action: "build", plot: plot + 10, building: "brickworks" });
      await order({ action: "build", plot: plot + 20, building: "market" });
    }
    expect((await look()).village.map(({ plot, building }) => [plot, building])).toEqual([
      [1, "garden"],
      [2, "garden"],
      [11, "brickworks"],
      [21, "market"],
    ]);
  });

  it("hands out what was gathered once, on however many devices one asks", async () => {
    await settle("ala", 1000);
    await order({ action: "build", plot: 4, building: "brickworks" });
    // Before the first step is finished nobody works there.
    await waitHours(100);
    expect((await order({ action: "lay", plot: 4, bricks: fullPrice("brickworks") })).home.village[0].gathered).toBe(0);
    await waitHours(12);
    expect((await look()).village[0].gathered).toBe(25);
    await waitHours(100);
    const before = (await look()).wallet.bricks;
    const results = await Promise.all(Array.from({ length: 4 }, () => order({ action: "collect", plot: 4 })));
    expect(results.map(({ amount }) => amount).sort((a, b) => a - b)).toEqual([0, 0, 0, 50]);
    expect((await look()).wallet.bricks).toBe(before + 50);
  });

  it("pays gold from the mine", async () => {
    await settle("ala", stepPrice("mine", 1));
    await order({ action: "build", plot: 4, building: "mine" });
    await order({ action: "lay", plot: 4, bricks: 15 });
    await waitHours(24);
    const { home, amount } = await order({ action: "collect", plot: 4 });
    expect(amount).toBe(20);
    expect(home.wallet).toEqual({ gold: 20, bricks: 0 });
  });

  it("sells a building for 80% of its bricks and frees the plot for another one", async () => {
    await settle("ala", 200);
    await order({ action: "build", plot: 7, building: "palace" });
    await order({ action: "build", plot: 8, building: "garden" });
    await order({ action: "lay", plot: 7, bricks: 150 });
    const { home, amount } = await order({ action: "sell", plot: 7, building: "palace" });
    expect(amount).toBe(120);
    expect(home.wallet).toEqual({ gold: 0, bricks: 170 });
    expect(home.village).toEqual([site(8, "garden", 0)]);
    // The only palace of the village is gone, so another one may stand anywhere, and something else on its plot.
    await order({ action: "build", plot: 7, building: "tower" });
    await order({ action: "build", plot: 9, building: "palace" });
    expect((await look()).village).toEqual([site(7, "tower", 0), site(8, "garden", 0), site(9, "palace", 0)]);
  });

  it("sells only what stands there, and only once, on however many devices one asks", async () => {
    await settle("ala", 100);
    await order({ action: "build", plot: 7, building: "mill" });
    // Without a brick there is nothing to sell; another building can be chosen instead.
    expect((await order({ action: "sell", plot: 7, building: "mill" })).amount).toBe(0);
    await order({ action: "lay", plot: 7, bricks: 50 });
    expect((await order({ action: "sell", plot: 7, building: "castle" })).amount).toBe(0);
    expect((await order({ action: "sell", plot: 6, building: "mill" })).amount).toBe(0);
    const sales = await Promise.all(Array.from({ length: 4 }, () => order({ action: "sell", plot: 7, building: "mill" })));
    expect(sales.map(({ amount }) => amount).sort((a, b) => a - b)).toEqual([0, 0, 0, 40]);
    expect((await look()).wallet.bricks).toBe(90);
    expect((await look()).village).toEqual([]);
  });

  it("hands out what was gathered with the sale, and a new store begins empty", async () => {
    await settle("ala", 25);
    await order({ action: "build", plot: 3, building: "brickworks" });
    await order({ action: "lay", plot: 3, bricks: 10 });
    await order({ action: "build", plot: 4, building: "mine" });
    await order({ action: "lay", plot: 4, bricks: 15 });
    await waitHours(24);
    expect((await order({ action: "sell", plot: 4, building: "mine" })).home.wallet).toEqual({ gold: 20, bricks: 12 });
    // 8 of the 10 bricks, and the 18 from the store.
    expect((await order({ action: "sell", plot: 3, building: "brickworks" })).amount).toBe(26);
    await order({ action: "build", plot: 3, building: "brickworks" });
    const { home } = await order({ action: "lay", plot: 3, bricks: 10 });
    expect(home.village).toEqual([site(3, "brickworks", 10)]);
    expect(home.wallet).toEqual({ gold: 20, bricks: 28 });
  });

  it("refuses anything that is not a sensible change", async () => {
    await settle("ala", 50);
    for (const body of [
      null,
      {},
      { action: "burn", plot: 3 },
      { action: "build", plot: 3, building: "bank" },
      { action: "build", plot: 3, building: "toString" },
      { action: "build", plot: 81, building: "mill" },
      { action: "build", plot: 1.5, building: "mill" },
      { action: "collect", plot: -1 },
      { action: "sell", plot: 3 },
      { action: "sell", plot: 3, building: "bank" },
      { action: "sell", plot: 81, building: "mill" },
      { action: "lay", plot: 3, bricks: 0 },
      { action: "lay", plot: 3, bricks: -5 },
      { action: "lay", plot: 3, bricks: 1.5 },
      { action: "lay", plot: 3, bricks: "7" },
      { action: "lay", plot: 3, bricks: 1e9 },
    ]) {
      expect((await send(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await look()).village).toEqual([]);
  });
});

describe("playing", () => {
  const move = (id: string, what: unknown) => play(request("/api/games", { id, move: what }));
  const pets = { game: "pets", action: "finish" };
  const stateAfter = async (response: Response) => ((await response.json()) as { state: GameState }).state;

  it("pays into the account of the player, on every device", async () => {
    const playerId = await settle("ala");
    const state = await stateAfter(await move("round-0000000000001", pets));
    expect(state.wallet.bricks).toBe(ROUND_BRICKS);
    await signIn("ala");
    expect((await look()).wallet.bricks).toBe(ROUND_BRICKS);
    expect(await gamesOf(playerId)).toEqual({ ...FIRST_GAME_STATE, wallet: { gold: 0, bricks: ROUND_BRICKS } });
  });

  it("counts a move once, however often a device repeats it", async () => {
    await settle("ala");
    const repeated = await Promise.all(Array.from({ length: 5 }, () => move("round-0000000000001", pets)));
    for (const response of repeated) expect(response.status).toBe(200);
    expect((await look()).wallet.bricks).toBe(ROUND_BRICKS);
    await move("round-0000000000002", pets);
    expect((await look()).wallet.bricks).toBe(2 * ROUND_BRICKS);
  });

  it("changes nothing for a move that is not possible", async () => {
    await settle("ala");
    const state = await stateAfter(await move("buy-00000000000001", { game: "creatures", action: "buy", upgrade: "power" }));
    expect(state).toEqual(FIRST_GAME_STATE);
    for (const [id, what] of [["short", pets], ["round-0000000000003", { game: "chess" }], [7, pets]]) {
      expect((await move(id as string, what)).status).toBe(400);
    }
    cookieJar.clear();
    expect((await move("round-0000000000004", pets)).status).toBe(401);
  });

  it("stops somebody who sends more rounds than anybody can play", async () => {
    const playerId = await settle("ala");
    const db = await getDb();
    await db.insert(schema.moves).values(
      Array.from({ length: 400 }, (_, i) => ({ id: `flood-${i}`, playerId, game: "pets", action: "finish" }))
    );
    expect((await move("round-0000000000005", pets)).status).toBe(429);
    expect((await look()).wallet.bricks).toBe(0);
  });
});

it("keeps the first village without an owner, so nobody can change it", async () => {
  const db = await getDb();
  const [first] = await db.select().from(schema.villages).where(eq(schema.villages.slot, 0));
  expect(first).toMatchObject({ ownerId: null, name: pl.world.firstVillage });
  const built = await db.select().from(schema.sites).where(eq(schema.sites.villageId, first.id));
  expect(built.length).toBeGreaterThan(20);
  expect(new Set(built.map(({ plot }) => plot)).size).toBe(built.length);
});
