import crypto from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, schema, type Executor } from "@/server/db";
import { hasVillage } from "@/server/villages";

const { accounts, players, sessions, villages, visits } = schema;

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

/** The account a device belongs to, and who plays on it. */
export interface Signed {
  accountId: number;
  playerId: number;
}

/** Who of an account has played last. */
async function latestPlayer(db: Executor, accountId: number): Promise<number> {
  const [player] = await db
    .select({ id: players.id })
    .from(players)
    .leftJoin(villages, eq(villages.ownerId, players.id))
    .where(eq(players.accountId, accountId))
    .orderBy(sql`${villages.seenAt} DESC NULLS LAST`, desc(players.id))
    .limit(1);
  return player.id;
}

/** The account with this number in Telegram and whoever has played there last; both are new on the first visit. */
export async function signedWith(db: Executor, telegramId: string): Promise<Signed> {
  const [fresh] = await db.insert(accounts).values({ telegramId }).onConflictDoNothing().returning({ id: accounts.id });
  if (fresh) {
    const [player] = await db.insert(players).values({ accountId: fresh.id }).returning({ id: players.id });
    return { accountId: fresh.id, playerId: player.id };
  }
  const [{ id }] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.telegramId, telegramId));
  return { accountId: id, playerId: await latestPlayer(db, id) };
}

/** Signs this device in. */
export async function startSession({ accountId, playerId }: Signed): Promise<void> {
  const key = newKey();
  const db = await getDb();
  await db.insert(sessions).values({ keyHash: hashOf(key), accountId, playerId });
  (await cookies()).set(SESSION_COOKIE, key, cookieOptions(SESSION_SECONDS));
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const key = jar.get(SESSION_COOKIE)?.value;
  jar.delete(SESSION_COOKIE);
  if (!key) return;
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.keyHash, hashOf(key)));
}

/** For a query with `visits` joined to it: the visit is there and not over yet. */
export const isVisiting = (now: Date) => and(isNotNull(visits.playerId), or(isNull(visits.until), gt(visits.until, now)));

export interface Session extends Signed {
  keyHash: string;
}

/** The session of this device, or null. When the visit of a guest is over, somebody of the account plays again. */
export async function currentSession(now = new Date()): Promise<Session | null> {
  const key = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!key) return null;
  const keyHash = hashOf(key);
  const db = await getDb();
  const [session] = await db
    .select({
      accountId: sessions.accountId,
      playerId: sessions.playerId,
      isAllowed: sql<boolean>`COALESCE(${or(eq(players.accountId, sessions.accountId), isVisiting(now))}, FALSE)`,
    })
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .leftJoin(visits, and(eq(visits.accountId, sessions.accountId), eq(visits.playerId, sessions.playerId)))
    .where(eq(sessions.keyHash, keyHash));
  if (!session) return null;
  const { accountId, playerId, isAllowed } = session;
  if (isAllowed) return { keyHash, accountId, playerId };
  const own = await latestPlayer(db, accountId);
  await playOn(db, keyHash, own);
  return { keyHash, accountId, playerId: own };
}

/** From now on somebody else plays on a device. */
export async function playOn(db: Executor, keyHash: string, playerId: number): Promise<void> {
  await db.update(sessions).set({ playerId }).where(eq(sessions.keyHash, keyHash));
}

/** The number of whoever plays on this device, or null. */
export async function currentPlayer(): Promise<number | null> {
  return (await currentSession())?.playerId ?? null;
}

/** For pages: whoever is not signed in goes to the door. */
export async function requireSession(): Promise<Session> {
  const session = await currentSession();
  if (!session) redirect("/login");
  return session;
}

/** For the games: first of all everybody has to name a village, unless they are a guest and have one already. */
export async function requireVillager(): Promise<number> {
  const { playerId } = await requireSession();
  if (!(await hasVillage(playerId))) redirect("/profiles");
  return playerId;
}
