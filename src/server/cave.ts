import { eq, inArray, sql } from "drizzle-orm";
import { AIR, materialOf, type Material } from "@/lib/cave-blocks";
import {
  canBuild,
  canDig,
  leftBehind,
  placesAround,
  type CaveNow,
  type ChunkChanges,
  type Edit,
  type PlaceNow,
} from "@/lib/cave-edits";
import { chunkAt, indexIn, placeAt, spotOf, type Spot } from "@/lib/cave-grid";
import { Ground } from "@/lib/cave-ground";
import { buyPack, changedBag, countIn, parseKit, type Kit } from "@/lib/cave-kit";
import type { Wallet } from "@/lib/wallet";
import { getDb, schema, type Executor } from "@/server/db";

const { players, caveBlocks } = schema;

/** So many chunks of the untouched cave stay in memory, about four megabytes. */
const GROUND_IN_MEMORY = 200;

interface Row {
  place: number;
  block: number;
  ownerId: number | null;
}

interface Desk {
  ground: Ground;
  /** The change that is being made; the next one waits for it. */
  turn: Promise<unknown>;
  version: number;
}

declare global {
  // The development server loads this module again after every change; the order of the changes stays.
  var __cegielkowoCave: Desk | undefined;
}

const desk = (): Desk => (globalThis.__cegielkowoCave ??= { ground: new Ground(GROUND_IN_MEMORY), turn: Promise.resolve(), version: 0 });

/**
 * Makes one change after the other, and numbers them. The devices hear about changes on two ways, and the
 * numbers tell them which one was the last.
 */
function inTurn<T extends object>(work: () => Promise<T>): Promise<T & { version: number }> {
  const own = desk();
  const mine = own.turn.then(async () => {
    const done = await work();
    return { ...done, version: ++own.version };
  });
  own.turn = mine.catch(() => {});
  return mine;
}

/** What a player has in the cave. */
export async function kitOf(playerId: number): Promise<Kit> {
  const db = await getDb();
  const [row] = await db.select({ cave: players.cave }).from(players).where(eq(players.id, playerId));
  return parseKit(row?.cave);
}

/** Reads the bags of some players and keeps everybody else from changing them until the transaction ends. */
async function lockedKits(tx: Executor, playerIds: readonly number[]): Promise<Map<number, Kit>> {
  const rows = await tx
    .select({ id: players.id, cave: players.cave })
    .from(players)
    .where(inArray(players.id, [...new Set(playerIds)]))
    // Always in the same order, so that two changes never wait for each other forever.
    .orderBy(players.id)
    .for("update");
  return new Map(rows.map(({ id, cave }) => [id, parseKit(cave)]));
}

/** What was changed in some chunks since the beginning, as one player sees it. */
export async function changesIn(playerId: number, chunks: readonly number[]): Promise<{ version: number; chunks: ChunkChanges[] }> {
  // Whatever is changed from now on comes to the device with a higher number.
  const { version } = desk();
  const db = await getDb();
  const rows = await db.select().from(caveBlocks).where(inArray(caveBlocks.chunk, [...chunks]));
  const found = new Map(chunks.map((chunk): [number, ChunkChanges] => [chunk, { chunk, own: [], others: [] }]));
  for (const { place, chunk, block, ownerId } of rows) {
    const { x, y, z } = spotOf(place);
    found.get(chunk)![ownerId === playerId ? "own" : "others"].push(indexIn(x, y, z), block);
  }
  return { version, chunks: [...found.values()] };
}

export interface CaveChange {
  version: number;
  kit: Kit;
  /** What is at every place of the edits now, whether they were possible or not. */
  places: PlaceNow[];
  /** What has really changed, for everybody else. */
  changed: [place: number, block: number][];
  /** Players who got blocks back that they had built, with what they have now. */
  returned: { playerId: number; kit: Kit }[];
}

/**
 * Digs and builds for a player. What is not possible is left out, for example because somebody else was
 * faster. What a player has built goes back into their bag when somebody else takes it away, so nobody
 * loses anything, and it is no use to take the houses of others apart.
 */
export function editCave(
  playerId: number,
  edits: readonly Edit[],
  canReach: (place: number) => boolean = () => true
): Promise<CaveChange> {
  return inTurn(async () => {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const spots = edits.map(({ place }) => spotOf(place));
      const rows: Row[] = await tx
        .select({ place: caveBlocks.place, block: caveBlocks.block, ownerId: caveBlocks.ownerId })
        .from(caveBlocks)
        .where(inArray(caveBlocks.place, [...new Set(spots.flatMap(placesAround))]));
      const known = new Map(rows.map((row) => [row.place, row]));
      const owners = edits.flatMap(({ place }) => known.get(place)?.ownerId ?? []);
      const kits = await lockedKits(tx, [playerId, ...owners]);

      const { ground } = desk();
      const cave: CaveNow = {
        blockAt: (x, y, z) => known.get(placeAt(x, y, z))?.block ?? ground.at(x, y, z),
        isBuilt: (place) => known.has(place),
      };
      const changed = new Set<number>();
      const touched = new Set<number>();
      const put = (owner: number, material: Material, by: number) => {
        const kit = kits.get(owner)!;
        kits.set(owner, { ...kit, bag: changedBag(kit.bag, material, by) });
        touched.add(owner);
      };
      edits.forEach(({ place, block }, i) => {
        if (!canReach(place)) return;
        const spot = spots[i];
        const before = cave.blockAt(spot.x, spot.y, spot.z);
        if (block === AIR) {
          if (!canDig(cave, spot)) return;
          put(known.get(place)?.ownerId ?? playerId, materialOf(before)!, 1);
          known.set(place, { place, block: leftBehind(cave.blockAt, spot), ownerId: null });
        } else {
          const material = materialOf(block)!;
          if (!canBuild(cave, spot) || countIn(kits.get(playerId)!.bag, material) < 1) return;
          put(playerId, material, -1);
          known.set(place, { place, block, ownerId: playerId });
        }
        changed.add(place);
      });

      await saveBlocks(tx, [...changed].map((place) => known.get(place)!));
      for (const id of touched) await tx.update(players).set({ cave: kits.get(id)! }).where(eq(players.id, id));
      return {
        kit: kits.get(playerId)!,
        places: edits.map(({ place }, i): PlaceNow => {
          const { x, y, z } = spots[i];
          return [place, cave.blockAt(x, y, z), known.get(place)?.ownerId === playerId];
        }),
        changed: [...changed].map((place): [number, number] => [place, known.get(place)!.block]),
        returned: [...touched].filter((id) => id !== playerId).map((id) => ({ playerId: id, kit: kits.get(id)! })),
      };
    });
  });
}

/** Writes down what is at some places now. A place that is as in the beginning needs no row any more. */
async function saveBlocks(tx: Executor, rows: readonly Row[]): Promise<void> {
  const { ground } = desk();
  const isAsBefore = ({ place, block, ownerId }: Row) => {
    const { x, y, z } = spotOf(place);
    return ownerId === null && ground.at(x, y, z) === block;
  };
  const back = rows.filter(isAsBefore).map(({ place }) => place);
  if (back.length > 0) await tx.delete(caveBlocks).where(inArray(caveBlocks.place, back));
  const kept = rows.filter((row) => !isAsBefore(row));
  if (kept.length === 0) return;
  await tx
    .insert(caveBlocks)
    .values(
      kept.map((row) => {
        const { x, z } = spotOf(row.place);
        return { ...row, chunk: chunkAt(x, z) };
      })
    )
    .onConflictDoUpdate({
      target: caveBlocks.place,
      set: { block: sql`excluded.block`, ownerId: sql`excluded.owner_id` },
    });
}

/** Buys a pack of blocks. Null when the player has not enough for it. */
export function buyBlocks(playerId: number, material: Material): Promise<{ version: number; bought: { kit: Kit; wallet: Wallet } | null }> {
  return inTurn(async () => {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({ gold: players.gold, bricks: players.bricks, cave: players.cave })
        .from(players)
        .where(eq(players.id, playerId))
        .for("update");
      const { cave, ...wallet } = row;
      const bought = buyPack(parseKit(cave), wallet, material);
      if (bought) await tx.update(players).set({ ...bought.wallet, cave: bought.kit }).where(eq(players.id, playerId));
      return { bought };
    });
  });
}

/** Puts the flag of a player somewhere else. */
export function plantFlag(playerId: number, flag: Spot): Promise<{ version: number; kit: Kit }> {
  return inTurn(async () => {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const kit = { ...(await lockedKits(tx, [playerId])).get(playerId)!, flag };
      await tx.update(players).set({ cave: kit }).where(eq(players.id, playerId));
      return { kit };
    });
  });
}
