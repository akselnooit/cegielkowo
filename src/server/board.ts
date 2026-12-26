import { count, desc, eq, gt, sql } from "drizzle-orm";
import { parseLook, randomLook } from "@/lib/avatar";
import type { Board } from "@/lib/world-view";
import { getDb, schema } from "@/server/db";
import { realmOf } from "@/server/villages";

const { players, villages } = schema;

/** So many heroes are on the board. */
const MOST_RANKS = 20;

/** Points are only ever added; nobody loses any. */
export async function addPoints(playerId: number, points: number): Promise<void> {
  const db = await getDb();
  await db.update(players).set({ points: sql`${players.points} + ${points}` }).where(eq(players.id, playerId));
}

/** The best heroes of all times, also those who have left the arena since. Null for somebody who is no hero. */
export async function boardFor(playerId: number): Promise<Board | null> {
  if ((await realmOf(playerId)) !== "arena") return null;
  const db = await getDb();
  const rows = await db
    .select({ village: villages.id, name: villages.name, look: players.look, points: players.points })
    .from(players)
    .innerJoin(villages, eq(villages.ownerId, players.id))
    .where(gt(players.points, 0))
    .orderBy(desc(players.points), villages.id)
    .limit(MOST_RANKS);
  const [{ points }] = await db.select({ points: players.points }).from(players).where(eq(players.id, playerId));
  const [{ better }] = await db
    .select({ better: count() })
    .from(players)
    .innerJoin(villages, eq(villages.ownerId, players.id))
    .where(gt(players.points, points));
  return {
    best: rows.map(({ look, ...row }) => ({ ...row, look: parseLook(look) ?? randomLook(row.village) })),
    own: { place: better + 1, points },
  };
}
