import crypto from "node:crypto";
import { bodyOf, json } from "@/server/api";
import { handleUpdate, isBotReady, webhookSecret } from "@/server/auth/telegram";

function isFromTelegram(request: Request): boolean {
  const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const expected = Buffer.from(webhookSecret());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Telegram delivers what people write to the bot. */
export async function POST(request: Request) {
  if (!isBotReady() || !isFromTelegram(request)) return json({}, 404);
  try {
    await handleUpdate(await bodyOf(request));
  } catch (error) {
    // Telegram would send the same message again and again; the player simply presses the button once more.
    console.error("[telegram]", error instanceof Error ? error.message : "unknown error");
  }
  return json({});
}
