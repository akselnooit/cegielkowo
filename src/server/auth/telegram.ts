import crypto from "node:crypto";
import { pl } from "@/i18n/pl";
import { fieldsOf } from "@/lib/values";
import { answerRequest, openRequest } from "@/server/auth/login-requests";

/**
 * The bot of the game. Its only job is to ask the owner of a Telegram account whether a device may sign in.
 * Telegram calls `/api/telegram` for every message, and nobody else knows the secret of that address.
 */

const TIMEOUT = 8_000;

function botToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || "").trim();
}

/** The address players use, without a slash at the end. */
export function publicUrl(): string {
  return (process.env.PUBLIC_URL || "").trim().replace(/\/+$/, "");
}

export function isBotReady(): boolean {
  return botToken() !== "" && publicUrl() !== "";
}

/** Follows from the token, so there is no second secret to look after. */
export function webhookSecret(): string {
  return crypto.createHash("sha256").update(`cegielkowo-webhook:${botToken()}`).digest("hex");
}

async function call(method: string, body: object = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const answer = fieldsOf(await response.json().catch(() => null));
  // The address holds the token, so an error must never carry it into the log.
  if (answer.ok !== true) throw new Error(`Telegram refused ${method}: ${String(answer.description ?? response.status)}`);
  return fieldsOf(answer.result);
}

let name: Promise<string> | null = null;

/** The name of the bot for the link, asked once. */
export function botName(): Promise<string> {
  name ??= call("getMe")
    .then((me) => String(me.username))
    .catch((error) => {
      name = null;
      throw error;
    });
  return name;
}

/** Tells Telegram where the game is. Repeated at every start, because the address may have changed. */
export async function connectBot(): Promise<void> {
  await call("setWebhook", {
    url: `${publicUrl()}/api/telegram`,
    secret_token: webhookSecret(),
    allowed_updates: ["message", "callback_query"],
  });
  await call("setMyShortDescription", { short_description: pl.bot.description });
  await call("setMyDescription", { description: pl.bot.hello });
}

function say(chat: number, text: string, buttons: object[]): Promise<unknown> {
  return call("sendMessage", { chat_id: chat, text, reply_markup: { inline_keyboard: [buttons] } });
}

/** Handles one message or one press of a button. Everything else is ignored. */
export async function handleUpdate(update: unknown): Promise<void> {
  const { message, callback_query: press } = fieldsOf(update);
  if (press) return handlePress(fieldsOf(press));

  const { chat, from, text } = fieldsOf(message);
  const { id: chatId, type } = fieldsOf(chat);
  if (type !== "private" || typeof chatId !== "number" || typeof fieldsOf(from).id !== "number") return;
  const requestId = typeof text === "string" ? /^\/start ([\w-]{16,64})$/.exec(text)?.[1] : undefined;
  const play = { text: pl.bot.play, url: publicUrl() };
  if (!requestId) {
    await say(chatId, pl.bot.hello, [play]);
    return;
  }
  const signs = await openRequest(requestId);
  if (!signs) {
    await say(chatId, pl.bot.expired, [play]);
    return;
  }
  await say(chatId, pl.bot.question.replace("{signs}", signs), [
    { text: pl.bot.yes, callback_data: `yes:${requestId}` },
    { text: pl.bot.no, callback_data: `no:${requestId}` },
  ]);
}

/** Requests answered a moment ago. A quick second tap on the same button is not a second answer. */
const answeredLately = new Set<string>();

async function handlePress({ id, from, data, message }: Record<string, unknown>): Promise<void> {
  const telegramId = fieldsOf(from).id;
  const [, answer, requestId] = /^(yes|no):([\w-]{16,64})$/.exec(String(data)) ?? [];
  if (requestId && answeredLately.has(requestId)) {
    await call("answerCallbackQuery", { callback_query_id: id });
    return;
  }
  let text = pl.bot.expired;
  if (requestId && typeof telegramId === "number") {
    const taken = await answerRequest(requestId, answer as "yes" | "no", String(telegramId));
    if (taken) {
      text = answer === "yes" ? pl.bot.confirmed : pl.bot.refused;
      if (answeredLately.size > 500) answeredLately.clear();
      answeredLately.add(requestId);
    }
  }
  const { message_id: messageId, chat } = fieldsOf(message);
  // The buttons go away with the new text, so nobody can press them twice.
  await call("editMessageText", { chat_id: fieldsOf(chat).id, message_id: messageId, text });
  await call("answerCallbackQuery", { callback_query_id: id });
}
