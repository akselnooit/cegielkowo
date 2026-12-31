import { and, asc, count, desc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import { parseLook, randomLook } from "@/lib/avatar";
import { MOST_MISSES, MOST_PROFILES, missesLeft, visitUntil, type Profile } from "@/lib/profiles";
import { isPassed, makeQuiz, type Question } from "@/lib/quiz";
import { nameKey } from "@/lib/village-name";
import { getDb, schema, type Executor } from "@/server/db";
import { isVisiting, playOn, type Session } from "@/server/auth/session";
import { settleDown } from "@/server/villages";

const { accounts, players, quizzes, villages, visits } = schema;

/** Of those who usually play somewhere else, the ones who have played last are enough to choose from. */
const MOST_FOUND = 12;

/** Everybody with a village, and whether they are a guest of an account. */
function everybody(db: Executor, accountId: number) {
  return db
    .select({ playerId: players.id, owner: players.accountId, village: villages.id, name: villages.name, look: players.look })
    .from(villages)
    .innerJoin(players, eq(players.id, villages.ownerId))
    .leftJoin(visits, and(eq(visits.playerId, players.id), eq(visits.accountId, accountId)))
    .$dynamic();
}

type Row = Awaited<ReturnType<typeof everybody>>[number];

const profileOf = ({ owner, village, name, look }: Row, accountId: number): Profile => ({
  village,
  name,
  look: parseLook(look) ?? randomLook(village),
  isGuest: owner !== accountId,
});

/** Without a visit there is nothing to compare, and nothing is not the same as no. */
const isNoGuest = (now: Date) => sql`NOT COALESCE(${isVisiting(now)}, FALSE)`;

/** Everybody who may play on the devices of an account: its own players first, and then the guests. */
export async function profilesOf(accountId: number, now = new Date()): Promise<Profile[]> {
  const rows = await everybody(await getDb(), accountId)
    .where(or(eq(players.accountId, accountId), isVisiting(now)))
    .orderBy(desc(eq(players.accountId, accountId)), asc(players.id));
  return rows.map((row) => profileOf(row, accountId));
}

/** Whether somebody has to say who plays before the game begins on a device that was just signed in. */
export async function isShared(accountId: number): Promise<boolean> {
  const profiles = await profilesOf(accountId);
  return profiles.length > 1 || profiles.some(({ isGuest }) => isGuest);
}

/** Villages from other devices, those with this in their name, or whoever has played last. */
export async function findProfiles(accountId: number, name: string, now = new Date()): Promise<Profile[]> {
  const rows = await everybody(await getDb(), accountId)
    .where(and(ne(players.accountId, accountId), isNoGuest(now), sql`POSITION(${nameKey(name)} IN ${villages.nameKey}) > 0`))
    .orderBy(desc(villages.seenAt), asc(villages.id))
    .limit(MOST_FOUND);
  return rows.map((row) => profileOf(row, accountId));
}

/** Lets somebody play on this device. False for a village that nobody has allowed here. */
export async function playAs({ keyHash, accountId }: Session, village: number, now = new Date()): Promise<boolean> {
  const db = await getDb();
  const [row] = await everybody(db, accountId).where(and(eq(villages.id, village), or(eq(players.accountId, accountId), isVisiting(now))));
  if (!row) return false;
  await playOn(db, keyHash, row.playerId);
  return true;
}

/** One more player for an account, with a village of their own, who plays from now on. */
export async function addProfile({ keyHash, accountId }: Session, name: string, inviteCode: string | null = null): Promise<"founded" | "taken" | "full"> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Two taps on the button must not count the players at the same time.
    await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for("update");
    // Whoever has only signed in, to let a guest play, has a player already but no village.
    const [waiting] = await tx
      .select({ id: players.id })
      .from(players)
      .leftJoin(villages, eq(villages.ownerId, players.id))
      .where(and(eq(players.accountId, accountId), isNull(villages.id)))
      .limit(1);
    if (!waiting) {
      const [{ own }] = await tx.select({ own: count() }).from(players).where(eq(players.accountId, accountId));
      if (own >= MOST_PROFILES) return "full";
    }
    const { id } = waiting ?? (await tx.insert(players).values({ accountId }).returning({ id: players.id }))[0];
    if ((await settleDown(tx, id, name, inviteCode)) === "taken") {
      if (!waiting) await tx.delete(players).where(eq(players.id, id));
      return "taken";
    }
    await playOn(tx, keyHash, id);
    return "founded";
  });
}

/** Questions for the grown-up who has to let a player of another account in. */
export async function askGrownUp(accountId: number, village: number, now = new Date(), random = Math.random): Promise<Question[] | "unknown" | "break"> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [wanted] = await everybody(tx, accountId).where(and(eq(villages.id, village), ne(players.accountId, accountId)));
    if (!wanted) return "unknown";
    const [before] = await tx.select().from(quizzes).where(eq(quizzes.accountId, accountId)).for("update");
    const misses = before ? missesLeft(before.misses, before.changedAt, now) : 0;
    if (misses >= MOST_MISSES) return "break";
    const questions = makeQuiz(random);
    const quiz = { playerId: wanted.playerId, questions, misses, changedAt: now };
    await tx.insert(quizzes).values({ accountId, ...quiz }).onConflictDoUpdate({ target: quizzes.accountId, set: quiz });
    return questions;
  });
}

/** What a grown-up has answered. With the right answers the guest may play, today or for good, and begins at once. */
export async function letIn({ keyHash, accountId }: Session, village: number, answers: unknown, isForGood: boolean, now = new Date()): Promise<"open" | "wrong"> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [quiz] = await tx
      .select({ playerId: quizzes.playerId, questions: quizzes.questions, misses: quizzes.misses })
      .from(quizzes)
      .innerJoin(villages, eq(villages.ownerId, quizzes.playerId))
      .where(and(eq(quizzes.accountId, accountId), eq(villages.id, village)))
      .for("update", { of: quizzes });
    // Every quiz can be answered only once, or one could simply try all numbers.
    if (!quiz?.questions) return "wrong";
    if (!isPassed(quiz.questions, answers)) {
      await tx.update(quizzes).set({ questions: null, misses: quiz.misses + 1, changedAt: now }).where(eq(quizzes.accountId, accountId));
      return "wrong";
    }
    await tx.delete(quizzes).where(eq(quizzes.accountId, accountId));
    await tx.delete(visits).where(lt(visits.until, now));
    const until = visitUntil(isForGood, now);
    await tx
      .insert(visits)
      .values({ accountId, playerId: quiz.playerId, until, createdAt: now })
      .onConflictDoUpdate({ target: [visits.accountId, visits.playerId], set: { until } });
    await playOn(tx, keyHash, quiz.playerId);
    return "open";
  });
}

/** A guest goes home. Their village stays as it is, and a grown-up can let them in again. */
export async function endVisit(accountId: number, village: number): Promise<void> {
  const db = await getDb();
  const guest = db.select({ id: villages.ownerId }).from(villages).where(eq(villages.id, village));
  await db.delete(visits).where(and(eq(visits.accountId, accountId), sql`${visits.playerId} = (${guest})`));
}
