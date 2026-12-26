import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cookieJar, request, resetWorld, settle, signIn } from "./helpers";
import { GET, POST } from "@/app/api/live/route";
import { POST as changeVillage } from "@/app/api/village/route";
import { randomLook } from "@/lib/avatar";
import type { LiveMessage } from "@/lib/live";
import { closeDb } from "@/server/db";

beforeEach(async () => {
  globalThis.__cegielkowoLive = undefined;
  await resetWorld();
});
afterAll(closeDb);

/** Opens the line of the player who is signed in, and reads what comes in. */
async function listen() {
  const page = new AbortController();
  const response = await GET(new Request("http://localhost/api/live", { signal: page.signal }));
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const messages: LiveMessage[] = [];
  let text = "";
  const next = async (): Promise<LiveMessage> => {
    while (messages.length === 0) {
      const { value, done } = await reader.read();
      if (done) throw new Error("closed");
      text += decoder.decode(value);
      const parts = text.split("\n\n");
      text = parts.pop()!;
      for (const part of parts) {
        const message = part.startsWith("data: ") ? (JSON.parse(part.slice(6)) as LiveMessage) : null;
        if (message && message.type !== "here") messages.push(message);
      }
    }
    return messages.shift()!;
  };
  const hello = (await next()) as Extract<LiveMessage, { type: "hello" }>;
  return { response, hello, next, close: () => page.abort(), reader };
}
const say = (seat: string, word: object) => POST(request("/api/live", { seat, ...word }));
const step = (x: number) => ({ step: { x, z: 1, heading: 0, speed: 2 } });

describe("the line between players", () => {
  it("lets two players meet, wave and part", async () => {
    await settle("ala");
    const look = randomLook(99);
    expect((await changeVillage(request("/api/village", { action: "dress", look }))).status).toBe(200);
    const ala = await listen();
    await settle("ola");
    const ola = await listen();
    expect(ala.response.headers.get("content-type")).toBe("text/event-stream");
    expect(ala.response.headers.get("cache-control")).toContain("no-transform");

    expect((await say(ala.hello.seat, step(4))).status).toBe(200);
    const joined = await ola.next();
    expect(joined).toMatchObject({ type: "joined", person: { name: "Wioska ala", look, step: { x: 4 } } });
    await say(ala.hello.seat, { act: "wave" });
    expect(await ola.next()).toEqual({ type: "act", who: ala.hello.you, act: "wave" });
    await say(ala.hello.seat, step(5));
    expect(await ola.next()).toMatchObject({ type: "steps", steps: [[ala.hello.you, { x: 5 }]] });

    ala.close();
    expect(await ola.next()).toEqual({ type: "left", who: ala.hello.you });
    expect((await say(ala.hello.seat, step(6))).status).toBe(410);
    ola.close();
  });

  it("is closed to people who are not signed in or have no village yet", async () => {
    cookieJar.clear();
    expect((await GET(new Request("http://localhost/api/live"))).status).toBe(401);
    await signIn("ula");
    expect((await GET(new Request("http://localhost/api/live"))).status).toBe(401);
  });

  it("listens only to those with a seat, and to nothing that makes no sense", async () => {
    await settle("ala");
    const ala = await listen();
    expect((await say("somebody-else", step(1))).status).toBe(410);
    expect((await say(ala.hello.seat, { text: "hello" })).status).toBe(400);
    expect((await say(ala.hello.seat, {})).status).toBe(400);
    expect((await say(ala.hello.seat, { ...step(1), padding: "x".repeat(200_000) })).status).toBe(400);
    const foreign = request("/api/live", { seat: ala.hello.seat, ...step(1) }, { origin: "https://evil.example" });
    expect((await POST(foreign)).status).toBe(403);
    ala.close();
  });

  it("refuses clothes that do not exist", async () => {
    await settle("ala");
    for (const look of [null, {}, { ...randomLook(1), hat: 77 }]) {
      expect((await changeVillage(request("/api/village", { action: "dress", look }))).status).toBe(400);
    }
  });
});
