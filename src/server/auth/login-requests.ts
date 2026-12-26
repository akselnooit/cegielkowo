import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { hashOf, newKey, playerWithTelegram } from "@/server/auth/session";

const { loginRequests } = schema;

/** How long somebody has to say yes in Telegram. */
export const REQUEST_SECONDS = 600;
/** Easy to tell apart, also for somebody who cannot read. */
const SIGNS = ["🐶", "🐱", "🦆", "🐸", "🦁", "🐝", "🍎", "🍌", "🍓", "🍦", "🌻", "🌲", "🚗", "🚀", "⛵", "🎈", "⚽", "🎁", "⭐", "🌈"];

export interface LoginRequest {
  id: string;
  /** Stays on the device that asked. */
  key: string;
  signs: string;
}

function oldest(now: Date): Date {
  return new Date(now.getTime() - REQUEST_SECONDS * 1000);
}

/** Opens a request of a device that wants to sign in. */
export async function requestLogin(now = new Date(), random = Math.random): Promise<LoginRequest> {
  const bag = [...SIGNS];
  const signs = Array.from({ length: 3 }, () => bag.splice(Math.floor(random() * bag.length), 1)[0]).join(" ");
  const request = { id: newKey(18), key: newKey(), signs };
  const db = await getDb();
  await db.delete(loginRequests).where(lt(loginRequests.createdAt, oldest(now)));
  await db.insert(loginRequests).values({ id: request.id, keyHash: hashOf(request.key), signs, createdAt: now });
  return request;
}

/** The pictures of a request that still waits for an answer, or null. */
export async function openRequest(id: string, now = new Date()): Promise<string | null> {
  const db = await getDb();
  const [request] = await db
    .select({ signs: loginRequests.signs })
    .from(loginRequests)
    .where(and(eq(loginRequests.id, id), isNull(loginRequests.answer), gt(loginRequests.createdAt, oldest(now))));
  return request?.signs ?? null;
}

/** Notes the answer given in Telegram. Only the first one counts. */
export async function answerRequest(
  id: string,
  answer: "yes" | "no",
  telegramId: string,
  now = new Date()
): Promise<boolean> {
  const db = await getDb();
  const [request] = await db
    .update(loginRequests)
    .set({ answer, telegramId })
    .where(and(eq(loginRequests.id, id), isNull(loginRequests.answer), gt(loginRequests.createdAt, oldest(now))))
    .returning({ id: loginRequests.id });
  return Boolean(request);
}

export type LoginState = { state: "waiting" | "refused" | "expired" } | { state: "confirmed"; playerId: number };

/** What has become of the request of a device. An answer can be picked up only once. */
export async function pickUpLogin(id: string, key: string, now = new Date()): Promise<LoginState> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [request] = await tx
      .select()
      .from(loginRequests)
      .where(and(eq(loginRequests.id, id), eq(loginRequests.keyHash, hashOf(key))))
      .for("update");
    if (!request || request.createdAt <= oldest(now)) return { state: "expired" };
    if (!request.answer) return { state: "waiting" };
    await tx.delete(loginRequests).where(eq(loginRequests.id, id));
    if (request.answer === "no" || !request.telegramId) return { state: "refused" };
    return { state: "confirmed", playerId: await playerWithTelegram(tx, request.telegramId) };
  });
}
