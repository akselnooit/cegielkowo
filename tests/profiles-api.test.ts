import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, give, request, resetWorld, sentHeaders, settle, signIn } from "./helpers";
import { POST as play } from "@/app/api/games/route";
import { GET, POST } from "@/app/api/profiles/route";
import { GET as readVillage, POST as changeVillage } from "@/app/api/village/route";
import { randomLook } from "@/lib/avatar";
import { MOST_MISSES, MOST_PROFILES, PLAYER_HEADER, VISIT_HOURS, type Profile } from "@/lib/profiles";
import { answerTo, type Question } from "@/lib/quiz";
import type { Home } from "@/lib/world-view";
import { currentPlayer, currentSession, signedWith, startSession } from "@/server/auth/session";
import { closeDb, getDb, schema } from "@/server/db";
import { gamesOf, isWelcomed } from "@/server/players";
import { askGrownUp, isShared, letIn, profilesOf } from "@/server/profiles";
import { homeOf, inviteCodeOf } from "@/server/villages";

beforeEach(async () => {
  for (const name of [...sentHeaders.keys()]) sentHeaders.delete(name);
  await resetWorld();
});
afterAll(closeDb);

const send = async (body: unknown) => {
  const response = await POST(request("/api/profiles", body));
  return { status: response.status, ...((await response.json()) as { error?: string; quiz?: Question[] }) };
};
const find = async (name = "") =>
  ((await (await GET(new Request(`http://localhost/api/profiles?name=${encodeURIComponent(name)}`))).json()) as { found: Profile[] }).found;
const ownVillage = async () => ((await (await readVillage()).json()) as { home: Home }).home;
const here = async () => (await currentSession())!;
const profiles = async () => profilesOf((await here()).accountId);
const names = (list: Profile[]) => list.map(({ name }) => name);

/** A grown-up answers the questions for a village on this device. */
async function solve(village: number, isForGood = false, mistake = 0) {
  const { quiz } = await send({ action: "ask", village });
  return send({ action: "let-in", village, isForGood, answers: quiz!.map((question) => answerTo(question) + mistake) });
}

/** A child with a village plays on the phone of a parent, and then an aunt signs in on her own. */
async function atTheAunt(): Promise<{ child: number; village: number; aunt: number }> {
  const child = await settle("mama", 40);
  const { id: village } = (await homeOf(child))!;
  const aunt = await settle("ciocia", 5);
  return { child, village, aunt };
}

describe("the children of a family", () => {
  it("have a village each on the same account, and change without asking anybody", async () => {
    const first = await settle("mama", 12);
    expect(await isShared((await here()).accountId)).toBe(false);
    expect((await send({ action: "add", name: " Druga  Wioska " })).status).toBe(200);
    const second = (await currentPlayer())!;
    expect(second).not.toBe(first);
    expect(await ownVillage()).toMatchObject({ name: "Druga Wioska", wallet: { gold: 0, bricks: 0 } });
    expect(names(await profiles())).toEqual(["Wioska mama", "Druga Wioska"]);
    expect(await isShared((await here()).accountId)).toBe(true);

    expect((await send({ action: "play", village: (await homeOf(first))!.id })).status).toBe(200);
    expect(await currentPlayer()).toBe(first);
    expect((await ownVillage()).wallet.bricks).toBe(12);
  });

  it("find the one who has played last when they sign in on another device", async () => {
    await settle("mama");
    await send({ action: "add", name: "Druga" });
    const second = (await currentPlayer())!;
    await changeVillage(request("/api/village", { action: "playing" }));
    expect(await signIn("mama")).toBe(second);
  });

  it("are told when a name is no good, and nobody without a village is left behind", async () => {
    await settle("mama");
    expect(await send({ action: "add", name: "x" })).toMatchObject({ status: 400, error: "length" });
    expect(await send({ action: "add", name: "wioska MAMA" })).toMatchObject({ status: 409, error: "taken" });
    expect(await (await getDb()).select().from(schema.players)).toHaveLength(1);
    expect((await ownVillage()).name).toBe("Wioska mama");
  });

  it("are not more than fit on an account, also when somebody taps very fast", async () => {
    await settle("mama");
    const all = await Promise.all(Array.from({ length: MOST_PROFILES + 2 }, (_, i) => send({ action: "add", name: `Osada ${i}` })));
    expect(all.filter(({ status }) => status === 200)).toHaveLength(MOST_PROFILES - 1);
    expect(all.find(({ status }) => status !== 200)).toMatchObject({ status: 409, error: "full" });
    expect(await profiles()).toHaveLength(MOST_PROFILES);
  });

  it("bring no gifts to each other", async () => {
    const first = await settle("mama");
    cookieJar.set("cegielkowo_invite", await inviteCodeOf(first));
    await send({ action: "add", name: "Druga" });
    expect((await homeOf(first))!.gifts).toBe(0);
    // A child of another family does, also as the second one there.
    const code = await inviteCodeOf(first);
    await settle("tata");
    cookieJar.set("cegielkowo_invite", code);
    await send({ action: "add", name: "Trzecia" });
    expect((await homeOf(first))!.gifts).toBe(1);
    expect(cookieJar.has("cegielkowo_invite")).toBe(false);
  });
});

describe("a guest on the phone of somebody else", () => {
  it("cannot just take a village that belongs to another account", async () => {
    const { village, aunt } = await atTheAunt();
    expect(await send({ action: "play", village })).toMatchObject({ status: 403, error: "not-allowed" });
    expect(await send({ action: "let-in", village, isForGood: true, answers: [1, 2] })).toMatchObject({ status: 409, error: "wrong" });
    expect(await currentPlayer()).toBe(aunt);
    expect(names(await profiles())).toEqual(["Wioska ciocia"]);
  });

  it("finds the own village by its name or among the latest, without a word about whose it is", async () => {
    const { village } = await atTheAunt();
    expect(await find()).toEqual([{ village, name: "Wioska mama", look: randomLook(village), isGuest: true }]);
    expect(names(await find("MAM"))).toEqual(["Wioska mama"]);
    // Neither those who are here anyway, nor the village of the game, nor everything for a sign of the database.
    expect(await find("ciocia")).toEqual([]);
    expect(await find("Stworkowo")).toEqual([]);
    expect(await find("%")).toEqual([]);
  });

  it("plays in the own village as soon as a grown-up has answered, and the one of the aunt stays as it is", async () => {
    const { child, village, aunt } = await atTheAunt();
    expect((await solve(village)).status).toBe(200);
    expect(await currentPlayer()).toBe(child);
    expect((await ownVillage()).wallet.bricks).toBe(40);
    expect((await profiles()).map(({ name, isGuest }) => [name, isGuest])).toEqual([["Wioska ciocia", false], ["Wioska mama", true]]);
    expect(await find()).toEqual([]);
    // Both can take turns now.
    await send({ action: "play", village: (await homeOf(aunt))!.id });
    expect(await currentPlayer()).toBe(aunt);
    await send({ action: "play", village });
    expect(await currentPlayer()).toBe(child);
    // At home nothing has changed.
    expect(await signIn("mama")).toBe(child);
    expect(names(await profiles())).toEqual(["Wioska mama"]);
  });

  it("is gone the next day, unless the grown-up has said for good", async () => {
    const { child, village, aunt } = await atTheAunt();
    const now = new Date();
    const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
    await solve(village);
    expect((await currentSession(later(VISIT_HOURS - 1)))!.playerId).toBe(child);
    expect((await currentSession(later(VISIT_HOURS + 1)))!.playerId).toBe(aunt);
    // The device has changed over, so from now on it is the aunt who plays there.
    expect(await currentPlayer()).toBe(aunt);
    expect(names(await profilesOf((await here()).accountId, later(VISIT_HOURS + 1)))).toEqual(["Wioska ciocia"]);

    await solve(village, true);
    expect((await currentSession(later(24 * 365)))!.playerId).toBe(child);
  });

  it("goes home when the visit is ended, and the village is still there", async () => {
    const { child, village, aunt } = await atTheAunt();
    await solve(village, true);
    expect((await send({ action: "end-visit", village })).status).toBe(200);
    expect(await currentPlayer()).toBe(aunt);
    expect((await homeOf(child))!.wallet.bricks).toBe(40);
    expect((await send({ action: "play", village })).status).toBe(403);
  });

  it("needs no village of the aunt, who gets her first one when she wants it", async () => {
    const child = await settle("mama");
    const { id: village } = (await homeOf(child))!;
    const aunt = await signIn("ciocia");
    expect(await profiles()).toEqual([]);
    await solve(village, true);
    expect(await currentPlayer()).toBe(child);
    expect(await isShared((await here()).accountId)).toBe(true);
    await send({ action: "add", name: "Wioska cioci" });
    expect(await currentPlayer()).toBe(aunt);
  });
});

describe("the questions for a grown-up", () => {
  it("can be answered once, only for the village they were asked for, and never leave their answers with the device", async () => {
    const { village, aunt } = await atTheAunt();
    await settle("dziadek");
    const { id: other } = (await homeOf((await currentPlayer())!))!;
    await signIn("ciocia");
    const { quiz } = await send({ action: "ask", village });
    expect(quiz).toHaveLength(2);
    for (const question of quiz!) expect(Object.keys(question).sort()).toEqual(["id", "numbers"]);
    const answers = quiz!.map(answerTo);
    expect((await send({ action: "let-in", village: other, isForGood: false, answers })).status).toBe(409);
    expect((await send({ action: "let-in", village, isForGood: false, answers: [answers[0], answers[1] + 1] })).status).toBe(409);
    // Too late: that was the one try.
    expect((await send({ action: "let-in", village, isForGood: false, answers })).status).toBe(409);
    expect(await currentPlayer()).toBe(aunt);
  });

  it("make a break for somebody who is guessing", async () => {
    const { child, village } = await atTheAunt();
    const now = new Date();
    for (let i = 0; i < MOST_MISSES; i++) expect((await solve(village, false, 1)).error).toBe("wrong");
    expect(await send({ action: "ask", village })).toMatchObject({ status: 429, error: "break" });
    const current = await here();
    const later = new Date(now.getTime() + 11 * 60_000);
    const quiz = (await askGrownUp(current.accountId, village, later)) as Question[];
    expect(await letIn(current, village, quiz.map(answerTo), false, later)).toBe("open");
    expect(await currentPlayer()).toBe(child);
  });

  it("are not asked for a village that does not exist or belongs to nobody", async () => {
    await settle("ciocia");
    const { id: own } = await ownVillage();
    const [first] = await (await getDb()).select().from(schema.villages).where(eq(schema.villages.slot, 0));
    for (const village of [first.id, own, 9999]) expect((await send({ action: "ask", village })).status).toBe(404);
    for (const village of [0, -1, "1", null, 2 ** 40]) expect((await send({ action: "ask", village })).status).toBe(400);
    expect((await send({ action: "steal", village: own })).status).toBe(400);
    cookieJar.clear();
    expect((await send({ action: "ask", village: own })).status).toBe(401);
  });
});

describe("a page that was opened for somebody else", () => {
  it("cannot play its rounds in the village of whoever plays now", async () => {
    const first = await settle("mama");
    sentHeaders.set(PLAYER_HEADER, String(first));
    const round = { id: "round-0000000000000001", move: { game: "brickworks", action: "finish", bricks: 3 } };
    expect((await play(request("/api/games", round))).status).toBe(200);
    const before = (await gamesOf(first)).wallet.bricks;
    await send({ action: "add", name: "Druga" });
    const second = (await currentPlayer())!;
    const late = await play(request("/api/games", { ...round, id: "round-0000000000000002" }));
    expect([late.status, (await late.json()).error]).toEqual([409, "other-player"]);
    expect((await gamesOf(second)).wallet.bricks).toBe(0);
    expect((await gamesOf(first)).wallet.bricks).toBe(before);
  });
});

describe("the story of the creatures", () => {
  it("is told once to every player, wherever they play", async () => {
    const { child, village, aunt } = await atTheAunt();
    expect([await isWelcomed(child), await isWelcomed(aunt)]).toEqual([false, false]);
    await solve(village);
    expect((await changeVillage(request("/api/village", { action: "welcomed" }))).status).toBe(200);
    expect([await isWelcomed(child), await isWelcomed(aunt)]).toEqual([true, false]);
  });
});

it("two devices that sign in with a new account at the same time get the same player", async () => {
  const db = await getDb();
  const [a, b] = await Promise.all([1, 2].map(() => db.transaction((tx) => signedWith(tx, "nowa"))));
  expect(a).toEqual(b);
  await startSession(a);
  await give(a.playerId, { bricks: 1 });
  expect((await gamesOf((await currentPlayer())!)).wallet.bricks).toBe(1);
});
