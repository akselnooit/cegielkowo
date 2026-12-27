import { sql } from "drizzle-orm";
import { vi } from "vitest";

/** The cookies of the device that makes the requests of a test. */
export const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
    set: (name: string, value: string) => void cookieJar.set(name, value),
    delete: (name: string) => void cookieJar.delete(name),
  }),
}));

import { getDb, schema } from "@/server/db";
import { seedWorld } from "@/server/db/seed";
import { playerWithTelegram, startSession } from "@/server/auth/session";
import { foundVillage } from "@/server/villages";

export const HOUR = 3_600_000;

/** An empty world with only the first village, and nobody signed in. */
export async function resetWorld(): Promise<void> {
  cookieJar.clear();
  const db = await getDb();
  await db.execute(
    sql`TRUNCATE TABLE players, sessions, login_requests, villages, sites, trades, moves, cave_blocks RESTART IDENTITY CASCADE`
  );
  await seedWorld(db);
}

/** Signs this device in as a player, who is created on the first visit. */
export async function signIn(name: string): Promise<number> {
  cookieJar.clear();
  const playerId = await playerWithTelegram(await getDb(), name);
  await startSession(playerId);
  return playerId;
}

/** A player with a village and some bricks, signed in on this device. */
export async function settle(name: string, bricks = 0): Promise<number> {
  const playerId = await signIn(name);
  await foundVillage(playerId, `Wioska ${name}`);
  await give(playerId, { bricks });
  return playerId;
}

export async function give(playerId: number, wallet: { gold?: number; bricks?: number }): Promise<void> {
  const db = await getDb();
  await db.update(schema.players).set(wallet).where(sql`${schema.players.id} = ${playerId}`);
}

export function request(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { host: "localhost", origin: "http://localhost", ...headers },
    body: JSON.stringify(body),
  });
}
