import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaveDesk } from "@/components/cave/cave-desk";
import { CaveLand } from "@/components/cave/cave-land";
import { AIR, BLOCK, PACK } from "@/lib/cave-blocks";
import { LANDMARKS } from "@/lib/cave-buildings";
import type { ChunkChanges, PlaceNow } from "@/lib/cave-edits";
import { chunkAt, indexIn, placeAt } from "@/lib/cave-grid";
import { countIn, type Kit } from "@/lib/cave-kit";

const { station } = LANDMARKS;
/** On the meadow beside the lift; the ground is one below. */
const spot = (dx: number, up = 0) => ({ x: station.x + 14 + dx, y: station.level + up, z: station.z - 14 });
const place = (dx: number, up = 0) => placeAt(spot(dx, up).x, spot(dx, up).y, spot(dx, up).z);
const here = chunkAt(spot(0).x, spot(0).z);
const kitWith = (bag: Kit["bag"]): Kit => ({ bag, flag: null });

interface Letter {
  path: string;
  body: { seat?: string; edits?: [number, number][]; buy?: string } | null;
  answer: (body: object | null, status?: number) => Promise<void>;
}
let letters: Letter[] = [];

beforeEach(() => {
  letters = [];
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("fetch", (path: string, init?: { body?: string }) => {
    return new Promise((resolve, reject) => {
      const answer = async (body: object | null, status = 200) => {
        if (body === null) reject(new Error("offline"));
        else resolve(new Response(JSON.stringify(body), { status }));
        await vi.advanceTimersByTimeAsync(1);
      };
      letters.push({ path, body: init?.body ? JSON.parse(init.body) : null, answer });
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A device in the cave that knows the meadow, and everything its screen was told. */
function device(bag: Kit["bag"] = { brick: 5 }, changes: Partial<ChunkChanges> = {}) {
  const land = new CaveLand();
  land.learn({ chunk: here, own: [], others: [], ...changes });
  const told = { kits: [] as Kit[], changes: [] as number[], online: [] as boolean[], learnt: [] as number[] };
  const at = { seat: "seat" as string | null };
  const desk = new CaveDesk(land, kitWith(bag), () => at.seat, {
    kit: (kit) => told.kits.push(kit),
    change: (changed) => told.changes.push(changed),
    learn: (chunk) => told.learnt.push(chunk),
    online: (isOnline) => told.online.push(isOnline),
  });
  const blockAt = (dx: number, up = 0) => land.blockAt(spot(dx, up).x, spot(dx, up).y, spot(dx, up).z);
  const count = (material: "brick" | "moss" | "lamp") => countIn(desk.bag, material);
  return { land, desk, told, at, blockAt, count };
}
const send = () => vi.advanceTimersByTimeAsync(100);
const answerOf = (version: number, bag: Kit["bag"], places: PlaceNow[]) => ({ version, kit: kitWith(bag), places });

describe("digging and building on the device", () => {
  it("happens at once, and quick fingers fill one letter", async () => {
    const { desk, blockAt, count, told } = device();
    expect(desk.dig(spot(0, -1))).toBe("moss");
    expect(desk.build(spot(1), "brick")).toBe(true);
    expect([blockAt(0, -1), blockAt(1)]).toEqual([AIR, BLOCK.brick]);
    expect([count("moss"), count("brick")]).toEqual([1, 4]);
    expect(told.kits.at(-1)!.bag).toEqual({ moss: 1, brick: 4 });
    await send();
    expect(letters).toHaveLength(1);
    expect(letters[0].body).toEqual({ seat: "seat", edits: [[place(0, -1), AIR], [place(1), BLOCK.brick]] });
    await letters[0].answer(answerOf(1, { moss: 1, brick: 4 }, [[place(0, -1), AIR, false], [place(1), BLOCK.brick, true]]));
    expect(desk.bag).toEqual({ moss: 1, brick: 4 });
    expect(told.online.at(-1)).toBe(true);
  });

  it("does nothing that is not possible", async () => {
    const { desk } = device({ brick: 1 });
    expect(desk.dig(spot(0))).toBeNull();
    expect(desk.build(spot(0, -1), "brick")).toBe(false);
    expect(desk.build(spot(0), "lamp")).toBe(false);
    expect(desk.build(spot(0), "brick")).toBe(true);
    expect(desk.build(spot(1), "brick")).toBe(false);
  });

  it("puts everything right when somebody else was faster", async () => {
    const { desk, blockAt, count } = device();
    desk.dig(spot(0, -1));
    desk.build(spot(1), "brick");
    await send();
    // The moss was gone already, and there is a lamp where the brick should be.
    await letters[0].answer(answerOf(7, { brick: 5 }, [[place(0, -1), AIR, false], [place(1), BLOCK.lamp, false]]));
    expect([blockAt(0, -1), blockAt(1)]).toEqual([AIR, BLOCK.lamp]);
    expect([count("moss"), count("brick")]).toEqual([0, 5]);
  });

  it("knows that a block of somebody else goes back to them, and one of its own into the bag", () => {
    const { x, y, z } = spot(3);
    const { desk, count } = device({}, { others: [indexIn(x, y, z), BLOCK.brick], own: [indexIn(x + 1, y, z), BLOCK.lamp] });
    expect(desk.dig(spot(3))).toBe("brick");
    expect(desk.dig(spot(4))).toBe("lamp");
    expect([count("brick"), count("lamp")]).toEqual([0, 1]);
  });

  it("waits while there is no connection and sends the same letter again", async () => {
    const { desk, blockAt, told, at } = device();
    desk.build(spot(1), "brick");
    await send();
    await letters[0].answer(null);
    expect(told.online.at(-1)).toBe(false);
    expect(blockAt(1)).toBe(BLOCK.brick);
    desk.build(spot(2), "brick");
    await vi.advanceTimersByTimeAsync(2_100);
    expect(letters[1].body!.edits).toEqual([[place(1), BLOCK.brick], [place(2), BLOCK.brick]]);
    // The line broke as well: there is a new seat, and with it everything goes out once more.
    at.seat = null;
    await letters[1].answer({ error: "gone" }, 410);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(letters).toHaveLength(2);
    at.seat = "new";
    desk.follow({ type: "hello", seat: "new", you: 9, people: [] });
    await send();
    expect(letters.at(-1)!.body).toMatchObject({ seat: "new", edits: [[place(1), BLOCK.brick], [place(2), BLOCK.brick]] });
  });
});

describe("news from the others", () => {
  it("shows what they build, and never goes back to something older", () => {
    const { desk, blockAt } = device();
    const edits = (version: number, block: number) => desk.follow({ type: "edits", who: 2, version, edits: [[place(1), block]] });
    edits(5, BLOCK.gold);
    expect(blockAt(1)).toBe(BLOCK.gold);
    edits(4, AIR);
    expect(blockAt(1)).toBe(BLOCK.gold);
    edits(6, AIR);
    expect(blockAt(1)).toBe(AIR);
  });

  it("does not touch what the player has just changed until the server has decided", async () => {
    const { desk, blockAt } = device();
    desk.build(spot(1), "brick");
    await send();
    desk.follow({ type: "edits", who: 2, version: 3, edits: [[place(1), BLOCK.gold]] });
    expect(blockAt(1)).toBe(BLOCK.brick);
    await letters[0].answer(answerOf(4, { brick: 5 }, [[place(1), BLOCK.gold, false]]));
    expect(blockAt(1)).toBe(BLOCK.gold);
  });

  it("fills the bag when blocks come back, whichever news comes first", async () => {
    const { desk, count } = device({ brick: 0 });
    desk.follow({ type: "kit", version: 8, kit: kitWith({ brick: 3 }) });
    desk.follow({ type: "kit", version: 7, kit: kitWith({ brick: 2 }) });
    expect(count("brick")).toBe(3);
    const buying = desk.buy("brick");
    await letters[0].answer({ version: 9, kit: kitWith({ brick: 3 + PACK }), wallet: { gold: 1, bricks: 2 } });
    expect(await buying).toEqual({ gold: 1, bricks: 2 });
    expect(count("brick")).toBe(3 + PACK);
    const again = desk.buy("brick");
    await letters[1].answer({ error: "too-expensive" }, 409);
    expect(await again).toBeNull();
  });

  it("keeps what came in while a chunk was on its way", async () => {
    const { desk, blockAt, land, told } = device();
    land.forget(here);
    void desk.explore(spot(0).x, spot(0).z, 1);
    expect(letters[0].path).toContain(`${here}`);
    desk.follow({ type: "edits", who: 2, version: 12, edits: [[place(1), BLOCK.gold], [place(2), BLOCK.gold]] });
    const { x, y, z } = spot(2);
    // The answer was written before the first of them, and after the second one was gone again.
    const others = [indexIn(x, y, z), BLOCK.lamp];
    const chunks = decodeURIComponent(letters[0].path.split("=")[1]).split(",").map((chunk) => ({ chunk: Number(chunk), own: [], others: Number(chunk) === here ? others : [] }));
    await letters[0].answer({ version: 11, chunks });
    expect(told.learnt).toContain(here);
    expect([blockAt(1), blockAt(2)]).toEqual([BLOCK.gold, BLOCK.gold]);
    // Nothing is asked for twice, but everything once more after the line was broken.
    await desk.explore(spot(0).x, spot(0).z, 1);
    expect(letters).toHaveLength(1);
    desk.follow({ type: "hello", seat: "seat", you: 9, people: [] });
    void desk.explore(spot(0).x, spot(0).z, 1);
    expect(letters).toHaveLength(2);
  });
});
