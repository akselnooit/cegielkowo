import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieJar, request, resetWorld } from "./helpers";
import { GET, POST } from "@/app/api/login/route";
import { POST as leave } from "@/app/api/logout/route";
import { POST as webhook } from "@/app/api/telegram/route";
import { GET as readVillage } from "@/app/api/village/route";
import { pl } from "@/i18n/pl";
import { REQUEST_SECONDS, answerRequest, openRequest, pickUpLogin, requestLogin } from "@/server/auth/login-requests";
import { currentPlayer } from "@/server/auth/session";
import { connectBot, webhookSecret } from "@/server/auth/telegram";
import { closeDb, getDb, schema } from "@/server/db";

interface Call {
  method: string;
  body: Record<string, unknown>;
}

/** Everything the server has told Telegram. */
let calls: Call[] = [];

beforeEach(async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:test-token");
  vi.stubEnv("PUBLIC_URL", "https://game.example/");
  calls = [];
  vi.stubGlobal("fetch", async (url: string, options: { body: string }) => {
    expect(url).toMatch(/^https:\/\/api\.telegram\.org\/bot123456:test-token\/\w+$/);
    calls.push({ method: url.split("/").at(-1)!, body: JSON.parse(options.body) });
    return Response.json({ ok: true, result: { username: "game_test_bot" } });
  });
  await resetWorld();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await closeDb();
});

const tell = (update: unknown, secret = webhookSecret()) =>
  webhook(request("/api/telegram", update, { "x-telegram-bot-api-secret-token": secret }));
const writes = (from: number, text: string, type = "private") =>
  tell({ message: { chat: { id: from, type }, from: { id: from, first_name: "Ala" }, text } });
const presses = (from: number, data: string) =>
  tell({ callback_query: { id: "77", from: { id: from }, data, message: { message_id: 5, chat: { id: from } } } });

/** Opens the door on this device and returns the number of the request in the link. */
async function knock(): Promise<{ id: string; signs: string; qr: string }> {
  const { link, signs, qr } = await (await POST(request("/api/login", {}))).json();
  const id = /^https:\/\/t\.me\/game_test_bot\?start=([\w-]{16,64})$/.exec(link)![1];
  return { id, signs, qr };
}
const look = async () => (await (await GET()).json()).state;

describe("signing in with Telegram", () => {
  it("lets a device in after a yes in Telegram, and remembers it", async () => {
    expect(await currentPlayer()).toBeNull();
    const { id, signs, qr } = await knock();
    expect(signs.split(" ")).toHaveLength(3);
    expect(qr).toContain("<svg");
    expect(await look()).toBe("waiting");

    await writes(4242, `/start ${id}`);
    const question = calls.at(-1)!;
    expect(question.method).toBe("sendMessage");
    expect(question.body.chat_id).toBe(4242);
    expect(question.body.text).toContain(signs);
    expect(JSON.stringify(question.body.reply_markup)).toContain(`yes:${id}`);
    expect(await look()).toBe("waiting");

    await presses(4242, `yes:${id}`);
    expect(calls.find(({ method }) => method === "editMessageText")!.body.text).toBe(pl.bot.confirmed);
    expect(await look()).toBe("confirmed");
    const playerId = await currentPlayer();
    expect(playerId).not.toBeNull();
    expect((await readVillage()).status).toBe(200);

    // Nothing but the number of the account is kept.
    const db = await getDb();
    const [[account], [player]] = [await db.select().from(schema.accounts), await db.select().from(schema.players)];
    expect(account).toEqual({ id: player.accountId, telegramId: "4242", createdAt: expect.any(Date) });
    expect(JSON.stringify(player)).not.toMatch(/Ala|4242/);
  });

  it("brings the same account to the same player on every device", async () => {
    const signInAgain = async () => {
      cookieJar.clear();
      const { id } = await knock();
      await presses(99, `yes:${id}`);
      expect(await look()).toBe("confirmed");
      return currentPlayer();
    };
    const first = await signInAgain();
    expect(await signInAgain()).toBe(first);
    expect(await (await getDb()).select().from(schema.players)).toHaveLength(1);
    expect(await (await getDb()).select().from(schema.sessions)).toHaveLength(2);
  });

  it("keeps a device out after a no, and a second tap changes nothing", async () => {
    const { id } = await knock();
    await presses(5, `no:${id}`);
    await presses(5, `yes:${id}`);
    const edits = () => calls.filter(({ method }) => method === "editMessageText").map(({ body }) => body.text);
    expect(edits()).toEqual([pl.bot.refused]);
    expect(calls.filter(({ method }) => method === "answerCallbackQuery")).toHaveLength(2);
    await presses(5, "yes:unknown-request-000000");
    expect(edits()).toEqual([pl.bot.refused, pl.bot.expired]);
    expect(await look()).toBe("refused");
    expect(await look()).toBe("expired");
    expect(await currentPlayer()).toBeNull();
  });

  it("gives the answer only to the device that asked", async () => {
    const { id } = await knock();
    await presses(5, `yes:${id}`);
    cookieJar.set("cegielkowo_login", `${id}.wrong-key`);
    expect(await look()).toBe("expired");
    expect(await currentPlayer()).toBeNull();
  });

  it("forgets a request after ten minutes", async () => {
    const start = new Date("2027-01-01T12:00:00Z");
    const late = new Date(start.getTime() + REQUEST_SECONDS * 1000 + 1);
    const { id, key } = await requestLogin(start);
    expect(await openRequest(id, start)).not.toBeNull();
    expect(await openRequest(id, late)).toBeNull();
    expect(await answerRequest(id, "yes", "5", late)).toBe(false);
    expect(await pickUpLogin(id, key, late)).toEqual({ state: "expired" });
  });

  it("signs out only this device", async () => {
    const { id } = await knock();
    await presses(8, `yes:${id}`);
    await look();
    const other = cookieJar.get("cegielkowo_session")!;
    expect((await leave(request("/api/logout", {}))).status).toBe(200);
    expect(await currentPlayer()).toBeNull();
    cookieJar.set("cegielkowo_session", other);
    expect(await currentPlayer()).toBeNull();
    expect((await readVillage()).status).toBe(401);
  });
});

describe("the bot", () => {
  it("answers everybody else with a link to the game", async () => {
    await writes(6, "hello");
    await writes(6, "/start");
    expect(calls.map(({ body }) => body.text)).toEqual([pl.bot.hello, pl.bot.hello]);
    expect(JSON.stringify(calls[0].body.reply_markup)).toContain("https://game.example");
    await writes(6, "/start unknown-request-000000");
    expect(calls.at(-1)!.body.text).toBe(pl.bot.expired);
  });

  it("stays silent in groups and with messages it does not understand", async () => {
    await writes(-100, "/start", "group");
    for (const update of [{}, null, { edited_message: {} }, { message: { text: "x" } }]) await tell(update);
    expect(calls).toEqual([]);
  });

  it("listens only to Telegram", async () => {
    const { id } = await knock();
    calls = [];
    const press = { callback_query: { id: "1", from: { id: 5 }, data: `yes:${id}`, message: {} } };
    expect((await tell(press, "guess")).status).toBe(404);
    expect((await tell(press, "")).status).toBe(404);
    expect(calls).toEqual([]);
    expect(await look()).toBe("waiting");
  });

  it("tells Telegram where the game is and never shows the token", async () => {
    await connectBot();
    expect(calls[0]).toMatchObject({
      method: "setWebhook",
      body: { url: "https://game.example/api/telegram", secret_token: webhookSecret() },
    });
    expect(webhookSecret()).toMatch(/^[a-f0-9]{64}$/);

    vi.stubGlobal("fetch", async () => Response.json({ ok: false, description: "Unauthorized" }, { status: 401 }));
    const error = await connectBot().catch((reason: Error) => reason.message);
    expect(error).toContain("Unauthorized");
    expect(error).not.toContain("test-token");
  });

  it("does not open the door without a token, nor for another site", async () => {
    expect((await POST(request("/api/login", {}, { origin: "https://evil.example" }))).status).toBe(403);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect((await POST(request("/api/login", {}))).status).toBe(503);
    expect((await tell({})).status).toBe(404);
  });
});
