import { eq, sql } from "drizzle-orm";
import { HILL_PAY, afterMatch, parseHillRecord, type HillRecord, type MatchResult } from "@/lib/malinka-record";
import type { HillBest } from "@/lib/malinka-words";
import { parseCloset, type LauncherSkin } from "@/lib/skins";
import type { Reward } from "@/lib/wallet";
import { getDb, schema } from "@/server/db";

const { players, villages } = schema;

/** How far a player has got on the ski jump. */
export async function hillRecordOf(playerId: number): Promise<HillRecord> {
  const db = await getDb();
  const [row] = await db.select({ malinka: players.malinka }).from(players).where(eq(players.id, playerId));
  return parseHillRecord(row?.malinka);
}

/** The longest jump of all, or null as long as nobody has jumped. As everywhere only the name of the village is told. */
export async function hillBest(): Promise<HillBest | null> {
  const db = await getDb();
  const length = sql<number>`COALESCE((${players.malinka} ->> 'jump')::int, 0)`;
  const [row] = await db
    .select({ name: villages.name, jump: length })
    .from(players)
    .innerJoin(villages, eq(villages.ownerId, players.id))
    .orderBy(sql`${length} DESC`, villages.id)
    .limit(1);
  return row && row.jump > 0 ? { name: row.name, jump: row.jump / 2 } : null;
}

/** The paint of the launcher a player uses. */
export async function launcherOf(playerId: number): Promise<LauncherSkin> {
  const db = await getDb();
  const [row] = await db.select({ closet: players.closet }).from(players).where(eq(players.id, playerId));
  return parseCloset(row?.closet).worn.launcher;
}

/** Brings home what a round has paid. */
export async function payRound(playerId: number, won: boolean): Promise<Reward> {
  const reward = HILL_PAY[won ? "won" : "lost"];
  const db = await getDb();
  await db
    .update(players)
    .set({ gold: sql`${players.gold} + ${reward.gold}`, bricks: sql`${players.bricks} + ${reward.bricks}` })
    .where(eq(players.id, playerId));
  return reward;
}

/** Writes a match down. Returns how far the player had got before and how far now. */
export async function saveMatch(playerId: number, result: MatchResult): Promise<{ before: HillRecord; record: HillRecord }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // The player can be there on two devices, so one change waits for the other.
    const [row] = await tx.select({ malinka: players.malinka }).from(players).where(eq(players.id, playerId)).for("update");
    const before = parseHillRecord(row?.malinka);
    const record = afterMatch(before, result);
    await tx.update(players).set({ malinka: record }).where(eq(players.id, playerId));
    return { before, record };
  });
}
