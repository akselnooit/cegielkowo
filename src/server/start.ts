import { getDb } from "@/server/db";
import { connectBot, isBotReady } from "@/server/auth/telegram";

/** Brings the database up to date and connects the bot. Without a bot the game runs, but nobody can sign in. */
export async function startServer(): Promise<void> {
  await getDb();
  if (process.env.NODE_ENV !== "production") return;
  if (!isBotReady()) {
    console.warn("[start] TELEGRAM_BOT_TOKEN or PUBLIC_URL is missing, signing in is switched off");
    return;
  }
  try {
    await connectBot();
  } catch (error) {
    console.error("[start]", error instanceof Error ? error.message : "Telegram cannot be reached");
  }
}
