import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, give, request, resetWorld, settle, signIn } from "./helpers";
import { POST as play } from "@/app/api/games/route";
import { POST as invite } from "@/app/api/invite/route";
import { GET as listen, POST as show } from "@/app/api/together/route";
import { POST as change } from "@/app/api/village/route";
import { GET as arrive } from "@/app/invite/[code]/route";
import { LOOK_CHOICES, randomLook } from "@/lib/avatar";
import { FRIEND_GIFT, MOST_FRIENDS } from "@/lib/friends";
import { skinPrice } from "@/lib/skins";
import type { TogetherMessage } from "@/lib/together";
import { BUILDING_IDS, fullPrice } from "@/lib/village";
import { ROUND_BRICKS, roundReward } from "@/lib/wallet";
import { closeDb, getDb, schema } from "@/server/db";
import { foundVillage, homeOf, inviteCodeOf, openGifts } from "@/server/villages";

beforeEach(async () => {
  globalThis.__cegielkowoLive = undefined;
  await resetWorld();
});
afterAll(closeDb);

const order = (body: unknown) => change(request("/api/village", body));
const linkOf = async () => (await (await invite(request("/api/invite", {}))).json()) as { link: string; qr: string };
/** Somebody new opens a link, signs in and founds a village, all on the same device. */
async function comesThrough(link: string, name: string): Promise<number> {
  cookieJar.clear();
  const code = link.split("/").at(-1)!;
  const response = await arrive(new Request(link), { params: Promise.resolve({ code }) });
  expect([response.status, response.headers.get("location")]).toEqual([307, "/"]);
  const kept = new Map(cookieJar);
  const playerId = await signIn(name);
  for (const [key, value] of kept) cookieJar.set(key, value);
  expect((await order({ action: "found", name: `Osada ${name}` })).status).toBe(200);
  return playerId;
}

describe("inviting a friend", () => {
  it("brings a gift that waits until it is opened, once", async () => {
    const ala = await settle("ala", 7);
    const { link, qr } = await linkOf();
    expect(link).toMatch(/^http:\/\/localhost\/invite\/[\w-]{12}$/);
    expect(qr).toContain("<svg");
    expect((await linkOf()).link).toBe(link);

    const ola = await comesThrough(link, "ola");
    expect((await homeOf(ola))!.gifts).toBe(0);
    expect(await homeOf(ala)).toMatchObject({ gifts: 1, wallet: { gold: 0, bricks: 7 } });

    const opened = await Promise.all([openGifts(ala), openGifts(ala)]);
    expect(opened.map((result) => result!.amount).sort((a, b) => a - b)).toEqual([0, FRIEND_GIFT.bricks]);
    expect(await homeOf(ala)).toMatchObject({
      gifts: 0,
      wallet: { gold: FRIEND_GIFT.gold, bricks: 7 + FRIEND_GIFT.bricks },
    });
  });

  it("counts only new villages, and never the own one", async () => {
    const ala = await settle("ala");
    const code = await inviteCodeOf(ala);
    // Naming the village again, with the code of oneself or of others, changes nothing.
    expect(await foundVillage(ala, "Inna", code)).toBe("founded");
    const ola = await settle("ola");
    expect(await foundVillage(ola, "Inna", code)).toBe("founded");
    expect((await homeOf(ala))!.gifts).toBe(0);
    const ula = await signIn("ula");
    expect(await foundVillage(ula, "Wioska ola", code)).toBe("taken");
    expect((await homeOf(ala))!.gifts).toBe(0);
    expect(await foundVillage(ula, "Wioska ula", "AAAAAAAAAAAA")).toBe("founded");
    expect((await homeOf(ala))!.gifts).toBe(0);
  });

  it("stops bringing gifts after some friends, so that the village still grows slowly", async () => {
    const ala = await settle("ala");
    const code = await inviteCodeOf(ala);
    for (let i = 0; i < MOST_FRIENDS + 2; i++) {
      expect(await foundVillage(await signIn(`friend-${i}`), `Osada ${i}`, code)).toBe("founded");
    }
    expect((await homeOf(ala))!.gifts).toBe(MOST_FRIENDS);

    // One gift is worth five rounds, and all of them together a small part of one of each building.
    expect(FRIEND_GIFT.bricks).toBe(5 * ROUND_BRICKS);
    expect(FRIEND_GIFT.gold).toBeLessThanOrEqual(5 * roundReward(1, true, 1).gold);
    const everything = BUILDING_IDS.reduce((sum, id) => sum + fullPrice(id), 0);
    expect((MOST_FRIENDS * FRIEND_GIFT.bricks) / everything).toBeLessThan(0.05);
  });

  it("does not write down who invited whom", async () => {
    const ala = await settle("ala");
    const code = await inviteCodeOf(ala);
    const ola = await signIn("ola");
    await foundVillage(ola, "Osada", code);
    const db = await getDb();
    const rows = await db.select().from(schema.players);
    const [first, second] = [ala, ola].map((id) => rows.find((row) => row.id === id)!);
    expect(second.inviteCode).toBeNull();
    expect(JSON.stringify(second)).not.toContain(code);
    expect(first).toMatchObject({ friends: 1, gifts: 1 });
  });

  it("opens the door for everybody, also with a link that makes no sense", async () => {
    cookieJar.clear();
    const response = await arrive(new Request("http://localhost/invite/x"), { params: Promise.resolve({ code: "../x" }) });
    expect(response.status).toBe(307);
    expect(cookieJar.size).toBe(0);
    expect((await invite(request("/api/invite", {}))).status).toBe(401);
  });
});

describe("a hat for gold", () => {
  const look = { ...randomLook(1), hat: LOOK_CHOICES.hat };
  const buy = () =>
    play(request("/api/games", { id: "0123456789abcdef", move: { game: "closet", action: "buy", skin: "hat-cook" } }));

  it("can be worn once it is bought", async () => {
    const ala = await settle("ala");
    expect((await order({ action: "dress", look })).status).toBe(409);
    await give(ala, { gold: 100 });
    // The same move twice, as when the answer got lost on the way.
    await buy();
    const { state } = await (await buy()).json();
    expect(state.wallet.gold).toBe(100 - skinPrice("hat-cook"));
    expect(state.closet.owned).toEqual(["hat-cook"]);
    expect((await order({ action: "dress", look })).status).toBe(200);
    expect((await homeOf(ala))!.look).toEqual(look);
  });
});

describe("the line between players of a game", () => {
  async function sit(game: string) {
    const page = new AbortController();
    const response = await listen(new Request(`http://localhost/api/together?game=${game}`, { signal: page.signal }));
    if (!response.ok) return { status: response.status };
    const reader = response.body!.getReader();
    let text = "";
    const next = async (): Promise<TogetherMessage> => {
      for (;;) {
        const end = text.indexOf("\n\n");
        if (end >= 0) {
          const part = text.slice(0, end);
          text = text.slice(end + 2);
          if (part.startsWith("data: ")) return JSON.parse(part.slice(6));
          continue;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error("closed");
        text += new TextDecoder().decode(value);
      }
    };
    return { status: 200, next, close: () => page.abort() };
  }
  const sight = { pet: 2, tool: 1 };

  it("shows friends to each other, dressed the way the server knows them", async () => {
    const id = await settle("ala");
    await give(id, { gold: 100 });
    await play(request("/api/games", { id: "0123456789abcdef", move: { game: "closet", action: "buy", skin: "car-ladybird" } }));
    const ala = await sit("pets");
    const hello = (await ala.next!()) as Extract<TogetherMessage, { type: "hello" }>;
    expect(hello.you).toMatchObject({ name: "Wioska ala", place: 0, worn: { car: "car-ladybird" } });
    await settle("ola");
    const ola = await sit("pets");
    expect(await ola.next!()).toMatchObject({ type: "hello", others: [{ name: "Wioska ala", worn: { car: "car-ladybird" } }] });
    expect(await ala.next!()).toMatchObject({ type: "joined", companion: { name: "Wioska ola", place: 1 } });

    expect((await show(request("/api/together", { seat: hello.seat, sight }))).status).toBe(200);
    expect(await ola.next!()).toEqual({ type: "sights", sights: [[hello.you.who, sight]] });
    ala.close!();
    expect(await ola.next!()).toEqual({ type: "left", who: hello.you.who });
    expect((await show(request("/api/together", { seat: hello.seat, sight }))).status).toBe(410);
    expect((await show(request("/api/together", { seat: hello.seat, sight }, { origin: "https://evil.example" }))).status).toBe(403);
    ola.close!();
  });

  it("is closed to everybody without a village, and to games that do not exist", async () => {
    cookieJar.clear();
    expect((await sit("snakes")).status).toBe(401);
    await signIn("ula");
    expect((await sit("snakes")).status).toBe(401);
    await settle("ela");
    expect((await sit("chess")).status).toBe(400);
    expect((await show(request("/api/together", { sight }))).status).toBe(400);
  });
});
