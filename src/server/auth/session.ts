import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, schema, type Executor } from "@/server/db";
import { hasVillage } from "@/server/villages";

const SESSION_COOKIE = "cegielkowo_session";
/** The longest time a browser keeps a cookie. */
const SESSION_SECONDS = 60 * 60 * 24 * 400;

export function newKey(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashOf(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** The player with this Telegram account; a new one on the first visit. */
export async function playerWithTelegram(db: Executor, telegramId: string): Promise<number> {
  await db.insert(schema.players).values({ telegramId }).onConflictDoNothing();
  const [player] = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(eq(schema.players.telegramId, telegramId));
  return player.id;
}

/** Signs this device in. */
export async function startSession(playerId: number): Promise<void> {
  const key = newKey();
  const db = await getDb();
  await db.insert(schema.sessions).values({ keyHash: hashOf(key), playerId });
  (await cookies()).set(SESSION_COOKIE, key, cookieOptions(SESSION_SECONDS));
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const key = jar.get(SESSION_COOKIE)?.value;
  jar.delete(SESSION_COOKIE);
  if (!key) return;
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.keyHash, hashOf(key)));
}

/** This device and the player it belongs to, or null. One player can be signed in on several devices. */
export async function currentDevice(): Promise<{ playerId: number; device: string } | null> {
  const key = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!key) return null;
  const device = hashOf(key);
  const db = await getDb();
  const [session] = await db
    .select({ playerId: schema.sessions.playerId })
    .from(schema.sessions)
    .where(eq(schema.sessions.keyHash, device));
  return session ? { playerId: session.playerId, device } : null;
}

/** The number of the player this device belongs to, or null. */
export async function currentPlayer(): Promise<number | null> {
  return (await currentDevice())?.playerId ?? null;
}

/** For pages: whoever is not signed in goes to the door. */
export async function requirePlayer(): Promise<number> {
  const playerId = await currentPlayer();
  if (playerId === null) redirect("/login");
  return playerId;
}

/** For the games: first of all everybody has to name a village. */
export async function requireVillager(): Promise<number> {
  const playerId = await requirePlayer();
  if (!(await hasVillage(playerId))) redirect("/start");
  return playerId;
}
