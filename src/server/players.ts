import { and, eq, gt, lt, sql } from "drizzle-orm";
import { applyMove, parseGameState, type GameMove, type GameState } from "@/lib/games";
import { withMoveIn, type MoveIn } from "@/lib/move-in";
import { getDb, schema, type Executor } from "@/server/db";
import { copyVillage } from "@/server/villages";

const { players, moves, moveIns } = schema;

/** Nobody finishes that many rounds in an hour; whoever sends more is not playing. */
const MOST_MOVES_AN_HOUR = 400;
const HOUR = 3_600_000;
const KEEP_MOVES = 14 * 24 * HOUR;

const ownColumns = {
  gold: players.gold,
  bricks: players.bricks,
  creatures: players.creatures,
  snakes: players.snakes,
  cars: players.cars,
};

type OwnRow = { [Key in keyof typeof ownColumns]: unknown };

function stateOf({ gold, bricks, creatures, snakes, cars }: OwnRow): GameState {
  return parseGameState({ wallet: { gold, bricks }, creatures, snakes, cars });
}

export async function gamesOf(playerId: number): Promise<GameState> {
  const db = await getDb();
  const [row] = await db.select(ownColumns).from(players).where(eq(players.id, playerId));
  return stateOf(row);
}

/** Reads the state of a player and keeps everybody else from changing it until the transaction ends. */
export async function lockedState(tx: Executor, playerId: number): Promise<GameState> {
  const [row] = await tx.select(ownColumns).from(players).where(eq(players.id, playerId)).for("update");
  return stateOf(row);
}

export async function saveState(tx: Executor, playerId: number, state: GameState): Promise<void> {
  const { wallet, creatures, snakes, cars } = state;
  await tx.update(players).set({ ...wallet, creatures, snakes, cars }).where(eq(players.id, playerId));
}

/**
 * Plays a move of a player and returns the state afterwards. A move with a known id has already been
 * played and changes nothing. Returns null for somebody who sends far more moves than anybody can play.
 */
export async function playMove(
  playerId: number,
  id: string,
  move: GameMove,
  now = new Date()
): Promise<GameState | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const state = await lockedState(tx, playerId);
    const [{ lately }] = await tx
      .select({ lately: sql<number>`COUNT(*)::int` })
      .from(moves)
      .where(and(eq(moves.playerId, playerId), gt(moves.createdAt, new Date(now.getTime() - HOUR))));
    if (lately >= MOST_MOVES_AN_HOUR) return null;

    const [fresh] = await tx
      .insert(moves)
      .values({ id, playerId, game: move.game, action: move.action, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: moves.id });
    const done = fresh && applyMove(state, move);
    if (!done) return state;
    await saveState(tx, playerId, done.state);
    await tx
      .delete(moves)
      .where(and(eq(moves.playerId, playerId), lt(moves.createdAt, new Date(now.getTime() - KEEP_MOVES))));
    return done.state;
  });
}

/**
 * Adds what a device brings from the app the games lived in before. Every device can do that once.
 * The village comes along only when the player wants it and has not laid a single brick yet.
 */
export async function moveIn(playerId: number, brought: MoveIn, withVillage: boolean): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const state = await lockedState(tx, playerId);
    const [fresh] = await tx
      .insert(moveIns)
      .values({ device: brought.device, playerId })
      .onConflictDoNothing()
      .returning({ device: moveIns.device });
    if (!fresh) return false;
    await saveState(tx, playerId, withMoveIn(state, brought));
    if (withVillage) await copyVillage(tx, playerId, brought.village);
    return true;
  });
}
