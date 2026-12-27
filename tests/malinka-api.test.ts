import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, request, resetWorld, settle, signIn } from "./helpers";
import { GET as listen, POST as say } from "@/app/api/malinka/live/route";
import { GET as why, POST } from "@/app/api/malinka/route";
import { FIRST_HILL_RECORD, HILL_PAY } from "@/lib/malinka-record";
import type { HillMessage } from "@/lib/malinka-words";
import { FIRST_CLOSET } from "@/lib/skins";
import { closeDb, getDb, schema } from "@/server/db";
import { hillBest, hillRecordOf, launcherOf, payRound, saveMatch } from "@/server/malinka";

beforeEach(async () => {
  globalThis.__cegielkowoLive = undefined;
  globalThis.__cegielkowoPasses = undefined;
  await resetWorld();
});
afterAll(closeDb);

const tell = async (body: unknown, headers?: Record<string, string>) => {
  const response = await POST(request("/api/malinka", body, headers));
  return { status: response.status, ...((await response.json()) as { pass?: string; error?: string }) };
};
const come = (page = new AbortController()) => listen(new Request("http://localhost/api/malinka/live", { signal: page.signal }));
const old = { action: "age", isOldEnough: true };
const young = { action: "age", isOldEnough: false };
/** What the first message over an open line is. */
async function helloFrom(response: Response) {
  const { value } = await response.body!.getReader().read();
  return JSON.parse(new TextDecoder().decode(value).split("\n\n")[0].slice(6)) as Extract<HillMessage, { type: "hello" }>;
}

describe("the way to the ski jump", () => {
  it("is closed for everybody who has not said how old they are", async () => {
    expect((await come()).status).toBe(401);
    await settle("ala");
    const closed = await come();
    expect([closed.status, await closed.json()]).toEqual([403, { error: "age" }]);
    expect(await (await why()).json()).toEqual({ pass: "asks", isFull: false });
    expect(await tell(old)).toEqual({ status: 200, pass: "open" });
    const page = new AbortController();
    const open = await come(page);
    expect(open.status).toBe(200);
    const { picture, record, seat } = await helloFrom(open);
    expect(picture.people.filter(Boolean)).toHaveLength(1);
    expect(record).toEqual(FIRST_HILL_RECORD);
    expect((await say(request("/api/malinka/live", { seat, steps: [], acts: [] }))).status).toBe(200);
    expect((await say(request("/api/malinka/live", { seat, acts: [{ do: "fly" }] }))).status).toBe(400);
    expect((await say(request("/api/malinka/live", { seat, acts: [] }, { origin: "http://elsewhere" }))).status).toBe(403);
    page.abort();
    expect((await say(request("/api/malinka/live", { seat, acts: [] }))).status).toBe(410);
  });

  it("stays closed for a day for whoever is too young, also when they try another answer", async () => {
    await settle("ola");
    expect(await tell(young)).toEqual({ status: 200, pass: "refused" });
    expect(await tell(old)).toEqual({ status: 200, pass: "refused" });
    expect(await tell({ action: "leave" })).toEqual({ status: 200, pass: "refused" });
    expect((await come()).status).toBe(403);
  });

  it("asks again after somebody has left, and on every other device", async () => {
    const playerId = await settle("ela");
    await tell(old);
    const phone = new Map(cookieJar);
    // The same player signs in on a tablet.
    await signIn("ela");
    expect((await come()).status).toBe(403);
    cookieJar.clear();
    for (const [name, value] of phone) cookieJar.set(name, value);
    expect(await tell({ action: "leave" })).toEqual({ status: 200, pass: "asks" });
    expect((await come()).status).toBe(403);
    expect(playerId).toBeGreaterThan(0);
  });

  it("takes only yes or no for an answer, and keeps nothing about the age", async () => {
    const playerId = await settle("iga");
    for (const body of [{}, { action: "age" }, { action: "age", isOldEnough: "yes" }, { action: "age", isOldEnough: 1 }, { action: "age", birthday: "2001-02-03" }, { action: "enter" }]) {
      expect((await tell(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await tell(old, { origin: "http://elsewhere" })).status).toBe(403);
    await tell(old);
    const db = await getDb();
    const [row] = await db.select().from(schema.players).where(eq(schema.players.id, playerId));
    expect(row.malinka).toEqual({});
    // There is no place for it either.
    expect(Object.keys(row).filter((name) => /age|birth|year/i.test(name))).toEqual([]);
  });
});

describe("what stays after a match", () => {
  const won = { won: true, level: 1, outs: 9, helps: 2, stars: 3, jump: 121.5 };

  it("is the record of the player, and the longest jump of all with the name of its village", async () => {
    const ala = await settle("ala");
    const ola = await settle("ola");
    expect(await hillRecordOf(ala)).toEqual(FIRST_HILL_RECORD);
    expect(await hillBest()).toBeNull();
    const { before, record } = await saveMatch(ala, won);
    expect(before).toEqual(FIRST_HILL_RECORD);
    expect(await hillRecordOf(ala)).toEqual(record);
    expect(record).toMatchObject({ level: 2, won: 1, jump: 243 });
    await saveMatch(ola, { ...won, jump: 98 });
    expect(await hillBest()).toEqual({ name: "Wioska ala", jump: 121.5 });
  });

  it("counts both when the player is there twice", async () => {
    const ala = await settle("ala");
    await Promise.all([saveMatch(ala, won), saveMatch(ala, won)]);
    expect(await hillRecordOf(ala)).toMatchObject({ matches: 2, won: 2, outs: 18 });
  });

  it("is a little gold and a few bricks for every round", async () => {
    const ala = await settle("ala", 5);
    expect(await payRound(ala, true)).toEqual(HILL_PAY.won);
    expect(await payRound(ala, false)).toEqual(HILL_PAY.lost);
    const db = await getDb();
    const [row] = await db.select({ gold: schema.players.gold, bricks: schema.players.bricks }).from(schema.players).where(eq(schema.players.id, ala));
    expect(row).toEqual({ gold: HILL_PAY.won.gold + HILL_PAY.lost.gold, bricks: 5 + HILL_PAY.won.bricks + HILL_PAY.lost.bricks });
  });

  it("does not know anything about the paint, which is in the closet", async () => {
    const ala = await settle("ala");
    expect(await launcherOf(ala)).toBe("launcher-classic");
    const db = await getDb();
    await db.update(schema.players).set({ closet: { owned: ["launcher-ice"], worn: { ...FIRST_CLOSET.worn, launcher: "launcher-ice" } } }).where(eq(schema.players.id, ala));
    expect(await launcherOf(ala)).toBe("launcher-ice");
  });
});
