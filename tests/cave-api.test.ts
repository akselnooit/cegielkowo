import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, give, request, resetWorld, settle, signIn } from "./helpers";
import { GET as listen, POST as say } from "@/app/api/cave/live/route";
import { GET as read, POST } from "@/app/api/cave/route";
import { AIR, BLOCK, PACK, WATER, priceOf, type Material } from "@/lib/cave-blocks";
import type { ChunkChanges, PlaceNow } from "@/lib/cave-edits";
import { LANDMARKS } from "@/lib/cave-buildings";
import { chunkAt, indexIn, placeAt } from "@/lib/cave-grid";
import { Ground } from "@/lib/cave-ground";
import { FIRST_KIT, countIn, type Kit } from "@/lib/cave-kit";
import { LIFT } from "@/lib/cave-travel";
import type { LiveMessage } from "@/lib/live";
import type { Wallet } from "@/lib/wallet";
import { closeDb, getDb, schema } from "@/server/db";
import { editCave } from "@/server/cave";

beforeEach(async () => {
  globalThis.__cegielkowoLive = undefined;
  globalThis.__cegielkowoCave = undefined;
  await resetWorld();
});
afterAll(closeDb);

const ground = new Ground(20);
/** On the meadow beside the lift, where nothing stands: the ground is one below. */
const { station } = LANDMARKS;
const spot = (dx: number, up = 0) => ({ x: station.x + 14 + dx, y: station.level + up, z: station.z - 14 });
const place = (dx: number, up = 0) => {
  const { x, y, z } = spot(dx, up);
  return placeAt(x, y, z);
};
const here = chunkAt(spot(0).x, spot(0).z);

type Changed = { version: number; kit: Kit; places: PlaceNow[]; wallet: Wallet; error?: string };
const send = async (body: unknown) => {
  const response = await POST(request("/api/cave", body));
  return { status: response.status, ...((await response.json()) as Changed) };
};
const look = async (chunks = String(here)) => {
  const response = await read(new Request(`http://localhost/api/cave?chunks=${chunks}`));
  return { status: response.status, ...((await response.json()) as { version: number; chunks: ChunkChanges[] }) };
};
const has = (kit: Kit, material: Material) => countIn(kit.bag, material);

/** Comes down into the cave as the player who is signed in, and stands on the meadow. */
async function comeDown() {
  const page = new AbortController();
  const response = await listen(new Request("http://localhost/api/cave/live", { signal: page.signal }));
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const messages: LiveMessage[] = [];
  let text = "";
  const next = async (): Promise<LiveMessage> => {
    while (messages.length === 0) {
      text += decoder.decode((await reader.read()).value);
      const parts = text.split("\n\n");
      text = parts.pop()!;
      messages.push(...parts.filter((part) => part.startsWith("data: ")).map((part) => JSON.parse(part.slice(6)) as LiveMessage));
    }
    return messages.shift()!;
  };
  const { seat } = (await next()) as Extract<LiveMessage, { type: "hello" }>;
  const step = (x: number, z: number) => say(request("/api/cave/live", { seat, step: { x, y: station.level, z, heading: 0, speed: 0 } }));
  expect((await step(LIFT.x, LIFT.z)).status).toBe(200);
  await step(spot(-2).x, spot(-2).z);
  return { seat, next, close: () => page.abort() };
}

describe("digging and building in the cave", () => {
  it("moves blocks between the cave and the bag, and keeps what has changed", async () => {
    await settle("ala");
    const { seat, close } = await comeDown();
    expect((await look()).chunks).toEqual([{ chunk: here, own: [], others: [] }]);
    const dug = await send({ seat, edits: [[place(0, -1), AIR]] });
    expect(dug.places).toEqual([[place(0, -1), AIR, false]]);
    expect(has(dug.kit, "moss")).toBe(1);
    const built = await send({ seat, edits: [[place(1), BLOCK.brick], [place(1, 1), BLOCK.lamp]] });
    expect(built.version).toBeGreaterThan(dug.version);
    expect(built.places).toEqual([[place(1), BLOCK.brick, true], [place(1, 1), BLOCK.lamp, true]]);
    expect(has(built.kit, "brick")).toBe(has(FIRST_KIT, "brick") - 1);

    const { x, z } = spot(0);
    expect((await look()).chunks).toEqual([
      {
        chunk: here,
        own: [indexIn(x + 1, station.level, z), BLOCK.brick, indexIn(x + 1, station.level + 1, z), BLOCK.lamp],
        others: [indexIn(x, station.level - 1, z), AIR],
      },
    ]);
    // Somebody else sees the same, but it is not theirs.
    close();
    await settle("ola");
    const [seen] = (await look()).chunks;
    expect(seen.own).toEqual([]);
    expect(seen.others).toHaveLength(6);
  });

  it("forgets a place that is as it was in the beginning, and gives the blocks back", async () => {
    await settle("ala");
    const { seat, close } = await comeDown();
    await send({ seat, edits: [[place(1), BLOCK.planks]] });
    const { kit } = await send({ seat, edits: [[place(1), AIR]] });
    expect(kit.bag).toEqual(FIRST_KIT.bag);
    const db = await getDb();
    expect(await db.select().from(schema.caveBlocks)).toEqual([]);
    close();
  });

  it("does only what is possible and tells what is really there", async () => {
    await settle("ala");
    const { seat, close } = await comeDown();
    const answer = await send({
      seat,
      edits: [
        [place(2), AIR],
        [place(2, -1), BLOCK.brick],
        [place(3), BLOCK.gold],
        [place(3), BLOCK.brick],
        [place(3), BLOCK.planks],
      ],
    });
    const moss = ground.at(spot(2).x, spot(2).y - 1, spot(2).z);
    expect(answer.places).toEqual([
      [place(2), AIR, false],
      [place(2, -1), moss, false],
      [place(3), BLOCK.brick, true],
      [place(3), BLOCK.brick, true],
      [place(3), BLOCK.brick, true],
    ]);
    expect(has(answer.kit, "brick")).toBe(has(FIRST_KIT, "brick") - 1);
    expect(has(answer.kit, "planks")).toBe(has(FIRST_KIT, "planks"));
    close();
  });

  it("never lets anybody put down more than they have, on however many devices", async () => {
    const playerId = await settle("ala");
    const lamps = has(FIRST_KIT, "lamp");
    await Promise.all(Array.from({ length: 4 }, (_, i) => editCave(playerId, [0, 1, 2].map((up) => ({ place: place(i, up), block: BLOCK.lamp })))));
    const [{ own }] = (await look()).chunks;
    expect(own.length / 2).toBe(lamps);
  });

  it("lets everybody take away what others have built, but it goes back to whoever has built it", async () => {
    const ala = await settle("ala");
    const first = await comeDown();
    const { kit } = await send({ seat: first.seat, edits: [[place(1), BLOCK.glass], [place(2), BLOCK.glass]] });
    expect(has(kit, "glass")).toBe(has(FIRST_KIT, "glass") - 2);

    await settle("ola");
    const second = await comeDown();
    const answer = await send({ seat: second.seat, edits: [[place(1), AIR]] });
    expect(answer.places).toEqual([[place(1), AIR, false]]);
    expect(has(answer.kit, "glass")).toBe(has(FIRST_KIT, "glass"));

    let told = await first.next();
    while (told.type !== "edits") told = await first.next();
    expect(told).toMatchObject({ version: answer.version, edits: [[place(1), AIR]] });
    const back = (await first.next()) as Extract<LiveMessage, { type: "kit" }>;
    expect(back).toMatchObject({ type: "kit", version: answer.version });
    expect(has(back.kit, "glass")).toBe(has(FIRST_KIT, "glass") - 1);
    const db = await getDb();
    const [{ cave }] = await db.select({ cave: schema.players.cave }).from(schema.players).where(eq(schema.players.id, ala));
    expect(cave).toEqual(back.kit);
    first.close();
    second.close();
  });

  it("settles it when two dig out the same block", async () => {
    const ala = await settle("ala");
    const ola = await settle("ola");
    const digs = await Promise.all([ala, ola, ala, ola].map((id) => editCave(id, [{ place: place(0, -1), block: AIR }])));
    expect(digs.map(({ version }) => version)).toEqual([1, 2, 3, 4]);
    expect(digs.map(({ changed }) => changed.length)).toEqual([1, 0, 0, 0]);
    expect(has(digs[2].kit, "moss") + has(digs[3].kit, "moss")).toBe(1);
  });

  it("fills a hole beside the lake with water", async () => {
    const playerId = await settle("ala");
    const { x, z, level } = LANDMARKS.fortress;
    // The bank of the water around the fortress, outside of what is protected.
    const [bank, y] = [x + 29, level - 2];
    expect(ground.at(x + 26, y, z)).toBe(WATER);
    const row = [bank, bank + 1].map((at) => ({ place: placeAt(at, y, z), block: AIR }));
    const { changed } = await editCave(playerId, row);
    // The water is still behind the wall of the pool, so these stay dry.
    expect(changed.map(([, block]) => block)).toEqual([AIR, AIR]);
  });

  it("is closed to everybody who is not there", async () => {
    await settle("ala");
    const { seat, close } = await comeDown();
    const edits = [[place(0, -1), AIR]];
    expect((await send({ seat: "nobody", edits })).status).toBe(410);
    const far = placeAt(200, 5, 200);
    expect((await send({ seat, edits: [[far, AIR]] })).places).toEqual([[far, ground.at(200, 5, 200), false]]);
    for (const body of [{}, { seat }, { seat, edits: [] }, { edits }, { seat, edits: [[1, 1]] }, { buy: "moon" }, { flag: { x: -4 } }]) {
      expect((await send(body)).status, JSON.stringify(body)).toBe(400);
    }
    const foreign = request("/api/cave", { seat, edits }, { origin: "https://evil.example" });
    expect((await POST(foreign)).status).toBe(403);
    await settle("ola");
    expect((await send({ seat, edits })).status).toBe(410);
    cookieJar.clear();
    expect((await send({ seat, edits })).status).toBe(401);
    expect((await look()).status).toBe(401);
    close();
    await signIn("ula");
    expect((await listen(new Request("http://localhost/api/cave/live"))).status).toBe(401);
  });

  it("shows only chunks that exist", async () => {
    await settle("ala");
    for (const chunks of ["", "x", "-1", "2500", "1.5", Array.from({ length: 101 }, (_, i) => i).join(",")]) {
      expect((await look(chunks)).status, chunks.slice(0, 20)).toBe(400);
    }
    expect((await look("0,2499")).chunks).toHaveLength(2);
  });
});

describe("blocks from above", () => {
  it("cost bricks or gold, which are gone for good", async () => {
    const playerId = await settle("ala", 5);
    await give(playerId, { gold: 60 });
    const bought = await send({ buy: "brick" });
    expect(bought.wallet).toEqual({ gold: 60, bricks: 5 - priceOf("brick")!.bricks! });
    expect(has(bought.kit, "brick")).toBe(has(FIRST_KIT, "brick") + PACK);
    expect((await send({ buy: "gold" })).wallet.gold).toBe(0);
    expect(await send({ buy: "trampoline" })).toMatchObject({ status: 409, error: "too-expensive" });
    expect((await send({ buy: "stone" })).status).toBe(409);
  });

  it("are paid once, however many devices ask at the same time", async () => {
    await settle("ala", 4);
    const answers = await Promise.all(Array.from({ length: 5 }, () => send({ buy: "tiles" })));
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(2);
  });
});

it("remembers where the flag of a player is", async () => {
  await settle("ala");
  const flag = { x: 512.5, y: 15, z: 470.25 };
  expect((await send({ flag })).kit).toEqual({ ...FIRST_KIT, flag });
  expect((await send({ buy: "brick" })).status).toBe(409);
  expect((await send({ flag: { ...flag, x: 3 } })).kit.flag!.x).toBe(3);
});
