import crypto from "node:crypto";
import { and, asc, count, eq, inArray, isNull, lt, max, ne, or, sql } from "drizzle-orm";
import { parseLook, randomLook, type Look } from "@/lib/avatar";
import { MOST_FRIENDS, giftsWorth } from "@/lib/friends";
import { ownsLook, parseCloset, type Worn } from "@/lib/skins";
import { gateFloor, mayEnter, parseRealm, realmBehind, type RealmId } from "@/lib/realms";
import { emptied, inStore, settled, type TradeBook } from "@/lib/trade";
import {
  canChoose,
  construction,
  floorOf,
  fullPrice,
  gatheredAfter,
  isBuildingId,
  resourceOf,
  saleOf,
  siteAt,
  type BuildingId,
  type Site,
  type Village,
} from "@/lib/village";
import { nameKey } from "@/lib/village-name";
import type { Home, Neighbour } from "@/lib/world-view";
import { stepsBetween } from "@/lib/world";
import { getDb, schema, type Executor } from "@/server/db";
import type { Visitor } from "@/server/seats";

const { players, villages, sites, trades } = schema;

/** The most villages a player sees at once: the closest ones, and those it trades with. */
const MOST_NEIGHBOURS = 60;
const HOUR = 3_600_000;

const villageColumns = {
  id: villages.id,
  name: villages.name,
  slot: villages.slot,
  earned: villages.tradeEarned,
  taken: villages.tradeTaken,
  settledAt: villages.tradeSettledAt,
  seenAt: villages.seenAt,
};

interface VillageRow {
  id: number;
  name: string;
  slot: number;
  book: TradeBook;
}

function rowOf(row: {
  id: number;
  name: string;
  slot: number;
  earned: number;
  taken: number;
  settledAt: Date;
  seenAt: Date;
}): VillageRow {
  const { id, name, slot, earned, taken, settledAt, seenAt } = row;
  return { id, name, slot, book: { earned, taken, settledAt: settledAt.getTime(), seenAt: seenAt.getTime() } };
}

/** The number of the village of a player, or null when there is none yet. */
export async function villageOf(playerId: number): Promise<number | null> {
  const db = await getDb();
  const [row] = await db.select({ id: villages.id }).from(villages).where(eq(villages.ownerId, playerId));
  return row?.id ?? null;
}

export async function hasVillage(playerId: number): Promise<boolean> {
  return (await villageOf(playerId)) !== null;
}

/** The village of a player. Inside a change nobody else may touch it until the change is done. */
async function ownVillage(db: Executor, playerId: number, lock = false): Promise<VillageRow | null> {
  const query = db.select(villageColumns).from(villages).where(eq(villages.ownerId, playerId));
  const [row] = lock ? await query.for("update") : await query;
  return row ? rowOf(row) : null;
}

async function partnersOf(db: Executor, villageId: number): Promise<number[]> {
  const rows = await db
    .select({ first: trades.firstId, second: trades.secondId })
    .from(trades)
    .where(or(eq(trades.firstId, villageId), eq(trades.secondId, villageId)))
    .orderBy(asc(trades.createdAt), asc(trades.firstId), asc(trades.secondId));
  return rows.map(({ first, second }) => (first === villageId ? second : first));
}

async function readSites(db: Executor, villageId: number, now: Date): Promise<Village> {
  const rows = await db.select().from(sites).where(eq(sites.villageId, villageId)).orderBy(asc(sites.plot));
  return rows.flatMap(({ plot, building, bricks, gatheringSince }) => {
    if (!isBuildingId(building)) return [];
    const { floor } = construction(building, bricks);
    const hours = (now.getTime() - gatheringSince.getTime()) / HOUR;
    return [{ plot, building, bricks, gathered: building === "market" ? 0 : gatheredAfter(building, floor, hours) }];
  });
}

export function marketFloor(village: Village): number {
  return Math.max(0, ...village.filter((site) => site.building === "market").map(floorOf));
}

/** What the home of a player needs to know about the player. */
type Owner = Pick<Home, "wallet" | "look" | "gifts" | "realm">;

/** A village with everything on it and its book kept up to now. */
async function readHome(db: Executor, row: VillageRow, owner: Owner, now: Date): Promise<Home> {
  const village = await readSites(db, row.id, now);
  const partners = await partnersOf(db, row.id);
  const book = settled(row.book, marketFloor(village), partners.length, now.getTime());
  return {
    id: row.id,
    name: row.name,
    slot: row.slot,
    village: village.map((site) => (site.building === "market" ? { ...site, gathered: inStore(book) } : site)),
    book,
    partners,
    ...owner,
    now: now.getTime(),
  };
}

async function ownerOf(db: Executor, playerId: number, lock = false): Promise<Owner> {
  const query = db
    .select({ gold: players.gold, bricks: players.bricks, look: players.look, gifts: players.gifts, realm: players.realm })
    .from(players)
    .where(eq(players.id, playerId));
  const [{ look, gifts, realm, ...wallet }] = lock ? await query.for("update") : await query;
  return { wallet, look: parseLook(look), gifts, realm: parseRealm(realm) };
}

/** The village of a player as it is now, or null when it has not been founded yet. */
export async function homeOf(playerId: number, now = new Date()): Promise<Home | null> {
  const db = await getDb();
  const row = await ownVillage(db, playerId);
  return row && readHome(db, row, await ownerOf(db, playerId), now);
}

/** Somebody who comes into the world or a game, or null when there is no village yet. */
export async function visitorOf(playerId: number): Promise<(Visitor & { worn: Worn }) | null> {
  const db = await getDb();
  const [row] = await db
    .select({ village: villages.id, name: villages.name, slot: villages.slot, look: players.look, closet: players.closet, realm: players.realm })
    .from(villages)
    .innerJoin(players, eq(players.id, villages.ownerId))
    .where(eq(villages.ownerId, playerId));
  if (!row) return null;
  const { village, name, slot, look, closet } = row;
  const realm = parseRealm(row.realm);
  // Only heroes need to know how good their barracks are.
  const barracks = realm === "arena" ? gateFloor(await readSites(db, village, new Date()), "arena") : 0;
  return { village, name, slot, look: parseLook(look) ?? randomLook(village), worn: parseCloset(closet).worn, realm, barracks };
}

/** The realm of a player, for the style of a page. */
export async function realmOf(playerId: number): Promise<RealmId> {
  const db = await getDb();
  const [row] = await db.select({ realm: players.realm }).from(players).where(eq(players.id, playerId));
  return parseRealm(row?.realm);
}

/** Moves a player to another realm. Nothing changes when the building that opens it is missing. */
export function moveToRealm(playerId: number, realm: RealmId, now = new Date()) {
  return changeHome(playerId, now, async (tx, { village }) => {
    if (!mayEnter(village, realm)) return 0;
    await tx.update(players).set({ realm }).where(eq(players.id, playerId));
    return 0;
  });
}

function saveBook(tx: Executor, villageId: number, book: TradeBook) {
  return tx
    .update(villages)
    .set({
      tradeEarned: book.earned,
      tradeTaken: book.taken,
      tradeSettledAt: new Date(book.settledAt),
      seenAt: new Date(book.seenAt),
    })
    .where(eq(villages.id, villageId));
}

export interface HomeChange {
  home: Home;
  /** Bricks laid, bricks or gold collected, or bricks for a sold building; 0 when nothing changed. */
  amount: number;
}

/**
 * Changes the village of a player. The player can be signed in on several devices, so the changes wait
 * for each other. Every change is also a sign of life.
 */
async function changeHome(
  playerId: number,
  now: Date,
  work: (tx: Executor, home: Home) => Promise<number>
): Promise<HomeChange | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Always the player first and the village second, so that two changes never wait for each other forever.
    const owner = await ownerOf(tx, playerId, true);
    const row = await ownVillage(tx, playerId, true);
    if (!row) return null;
    const home = await readHome(tx, row, owner, now);
    await saveBook(tx, row.id, { ...home.book, seenAt: now.getTime() });
    const amount = await work(tx, home);
    const changed = await ownVillage(tx, playerId);
    return { home: await readHome(tx, changed!, await ownerOf(tx, playerId), now), amount };
  });
}

/** A sign of life: the wagons are fast for as long as these keep coming. */
export async function markPlaying(playerId: number, now = new Date()): Promise<Home | null> {
  return (await changeHome(playerId, now, async () => 0))?.home ?? null;
}

/** Marks what will be built on a plot. It can be chosen anew until the first brick is laid. */
export function chooseBuilding(playerId: number, plot: number, building: BuildingId, now = new Date()) {
  return changeHome(playerId, now, async (tx, { id, village }) => {
    const site = siteAt(village, plot);
    if (site && site.bricks > 0) return 0;
    if (!canChoose(village, building, plot)) return 0;
    await tx
      .insert(sites)
      .values({ villageId: id, plot, building })
      .onConflictDoUpdate({ target: [sites.villageId, sites.plot], set: { building } });
    return 0;
  });
}

/** Lays bricks of the player on a building, never more than it still needs. */
export function layBricks(playerId: number, plot: number, bricks: number, now = new Date()) {
  return changeHome(playerId, now, async (tx, { id, village, wallet }) => {
    const site = siteAt(village, plot);
    if (!site) return 0;
    const amount = Math.min(bricks, wallet.bricks, fullPrice(site.building) - site.bricks);
    if (amount <= 0) return 0;
    const laid = site.bricks + amount;
    const opened = floorOf(site) === 0 && construction(site.building, laid).floor > 0;
    await tx
      .update(sites)
      .set({ bricks: laid, ...(opened ? { gatheringSince: now } : {}) })
      .where(and(eq(sites.villageId, id), eq(sites.plot, plot)));
    await tx
      .update(players)
      .set({ bricks: sql`${players.bricks} - ${amount}` })
      .where(eq(players.id, playerId));
    return amount;
  });
}

/** Hands out what waits at a building: what the creatures gathered, or what the wagons brought. */
export function collectAt(playerId: number, plot: number, now = new Date()) {
  return changeHome(playerId, now, async (tx, { id, village, book }) => {
    const site = siteAt(village, plot);
    const resource = site && resourceOf(site.building);
    if (!site || !resource || site.gathered <= 0) return 0;
    if (site.building === "market") {
      await saveBook(tx, id, { ...emptied(book), seenAt: now.getTime() });
    } else {
      await tx
        .update(sites)
        .set({ gatheringSince: now })
        .where(and(eq(sites.villageId, id), eq(sites.plot, plot)));
    }
    await tx
      .update(players)
      .set({ [resource]: sql`${players[resource]} + ${site.gathered}` })
      .where(eq(players.id, playerId));
    return site.gathered;
  });
}

/**
 * Sells a building, so that its plot is free for another one. The building is named as well, because another
 * device may have put something else on the plot in the meantime.
 */
export async function sellBuilding(playerId: number, plot: number, building: BuildingId, now = new Date()) {
  const isSold = (site: Site | null) => site !== null && site.building === building && site.bricks > 0;
  if (building === "market") {
    // Nobody trades with a market that is gone. What the wagons have brought to the others until now is theirs.
    const home = await homeOf(playerId, now);
    const ending = home && isSold(siteAt(home.village, plot)) ? home.partners : [];
    for (const partner of ending) await setTrade(playerId, partner, false, now);
  }
  return changeHome(playerId, now, async (tx, { id, village, partners, realm, book }) => {
    const site = siteAt(village, plot);
    if (!site || !isSold(site)) return 0;
    if (building === "market") {
      // Somebody has begun to trade a moment ago, so the market stays until the player asks again.
      if (partners.length > 0) return 0;
      await saveBook(tx, id, { ...emptied(book), seenAt: now.getTime() });
    }
    const { gold, bricks } = saleOf(site);
    await tx.delete(sites).where(and(eq(sites.villageId, id), eq(sites.plot, plot)));
    await tx
      .update(players)
      .set({
        gold: sql`${players.gold} + ${gold}`,
        bricks: sql`${players.bricks} + ${bricks}`,
        // The gate is the only way back, so whoever sells the one behind them has to be home already.
        ...(realmBehind(building) === realm ? { realm: "home" } : {}),
      })
      .where(eq(players.id, playerId));
    return bricks;
  });
}

/** Opens all gifts that wait for a player. */
export function openGifts(playerId: number, now = new Date()) {
  return changeHome(playerId, now, async (tx, { gifts }) => {
    const { gold, bricks } = giftsWorth(gifts);
    await tx
      .update(players)
      .set({ gifts: 0, gold: sql`${players.gold} + ${gold}`, bricks: sql`${players.bricks} + ${bricks}` })
      .where(eq(players.id, playerId));
    return bricks;
  });
}

/**
 * Brings the gift for a new village to whoever invited its owner. Who that was is not written down anywhere. A brother
 * or a sister with the same account is no friend from outside, or a family could make gifts for itself.
 */
async function thankFriend(tx: Executor, playerId: number, inviteCode: string): Promise<void> {
  const [{ accountId }] = await tx.select({ accountId: players.accountId }).from(players).where(eq(players.id, playerId));
  await tx
    .update(players)
    .set({ friends: sql`${players.friends} + 1`, gifts: sql`${players.gifts} + 1` })
    .where(and(eq(players.inviteCode, inviteCode), ne(players.accountId, accountId), lt(players.friends, MOST_FRIENDS)));
}

/** Founds the village of a new player at the next free place of the world. */
export async function foundVillage(
  playerId: number,
  name: string,
  inviteCode: string | null = null
): Promise<"founded" | "taken"> {
  const db = await getDb();
  return db.transaction((tx) => settleDown(tx, playerId, name, inviteCode));
}

/** The same as a part of a bigger change. */
export async function settleDown(tx: Executor, playerId: number, name: string, inviteCode: string | null): Promise<"founded" | "taken"> {
  // The player first and the villages second, as everywhere, so that nobody waits for each other forever.
  if (inviteCode) await tx.select({ id: players.id }).from(players).where(eq(players.inviteCode, inviteCode)).for("update");
  // Two newcomers at the same moment must not get the same place.
  await tx.execute(sql`LOCK TABLE ${villages} IN SHARE ROW EXCLUSIVE MODE`);
  if (await ownVillage(tx, playerId)) return "founded";
  const [{ last }] = await tx.select({ last: max(villages.slot) }).from(villages);
  const [village] = await tx
    .insert(villages)
    .values({ ownerId: playerId, name, nameKey: nameKey(name), slot: (last ?? -1) + 1 })
    .onConflictDoNothing()
    .returning({ id: villages.id });
  if (!village) return "taken";
  if (inviteCode) await thankFriend(tx, playerId, inviteCode);
  return "founded";
}

export async function renameVillage(playerId: number, name: string): Promise<"renamed" | "taken"> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`LOCK TABLE ${villages} IN SHARE ROW EXCLUSIVE MODE`);
    const [other] = await tx
      .select({ ownerId: villages.ownerId })
      .from(villages)
      .where(eq(villages.nameKey, nameKey(name)));
    if (other && other.ownerId !== playerId) return "taken";
    await tx.update(villages).set({ name, nameKey: nameKey(name) }).where(eq(villages.ownerId, playerId));
    return "renamed";
  });
}

/** Dresses the figure of a player. False for a hat that was not bought. */
export async function saveLook(playerId: number, look: Look): Promise<boolean> {
  const db = await getDb();
  const [{ closet }] = await db.select({ closet: players.closet }).from(players).where(eq(players.id, playerId));
  if (!ownsLook(parseCloset(closet), look)) return false;
  await db.update(players).set({ look }).where(eq(players.id, playerId));
  return true;
}

/** The code in the link of a player; made when it is asked for the first time and the same from then on. */
export async function inviteCodeOf(playerId: number): Promise<string> {
  const db = await getDb();
  await db
    .update(players)
    .set({ inviteCode: crypto.randomBytes(9).toString("base64url") })
    .where(and(eq(players.id, playerId), isNull(players.inviteCode)));
  const [{ inviteCode }] = await db
    .select({ inviteCode: players.inviteCode })
    .from(players)
    .where(eq(players.id, playerId));
  return inviteCode!;
}

/**
 * The villages around the one of a player, closest first. Nobody learns who lives there. `wanted` is a
 * village that has to be among them even if it is far away.
 */
export async function neighboursOf(playerId: number, wanted: number | null = null): Promise<Neighbour[]> {
  const db = await getDb();
  const own = await ownVillage(db, playerId);
  if (!own) return [];
  const partners = new Set(await partnersOf(db, own.id));
  const rank = (id: number) => (id === wanted ? 2 : partners.has(id) ? 1 : 0);
  const all = await db.select({ id: villages.id, name: villages.name, slot: villages.slot }).from(villages);
  const near = all
    .filter(({ id }) => id !== own.id)
    .map((village) => ({ ...village, away: stepsBetween(own.slot, village.slot) }))
    .sort((a, b) => rank(b.id) - rank(a.id) || a.away - b.away || a.slot - b.slot)
    .slice(0, MOST_NEIGHBOURS);
  if (near.length === 0) return [];

  const ids = near.map(({ id }) => id);
  const built = await db.select().from(sites).where(inArray(sites.villageId, ids)).orderBy(asc(sites.plot));
  const trading = await db
    .select({ first: trades.firstId, second: trades.secondId })
    .from(trades)
    .where(and(inArray(trades.firstId, [...ids, own.id]), inArray(trades.secondId, [...ids, own.id])));
  return near.map(({ id, name, slot }) => ({
    id,
    name,
    slot,
    village: built.flatMap(({ villageId, plot, building, bricks }) =>
      villageId === id && isBuildingId(building) ? [{ plot, building, bricks, gathered: 0 }] : []
    ),
    partners: trading.flatMap(({ first, second }) => (first === id ? [second] : second === id ? [first] : [])),
  }));
}

/**
 * Starts or ends the trade between the village of a player and another one. Both need a market to start.
 * The books of both are kept up to now first, because from now on their wagons drive or stop.
 */
export async function setTrade(
  playerId: number,
  otherId: number,
  trading: boolean,
  now = new Date()
): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const own = await ownVillage(tx, playerId);
    if (!own || own.id === otherId) return false;
    const pair = { firstId: Math.min(own.id, otherId), secondId: Math.max(own.id, otherId) };
    // Both villages are locked in the order of their numbers, so that two players cannot block each other.
    const rows = await tx
      .select(villageColumns)
      .from(villages)
      .where(inArray(villages.id, [pair.firstId, pair.secondId]))
      .orderBy(asc(villages.id))
      .for("update");
    if (rows.length < 2) return false;
    for (const row of rows.map(rowOf)) {
      const floor = marketFloor(await readSites(tx, row.id, now));
      if (trading && floor === 0) return false;
      const [{ partners }] = await tx
        .select({ partners: count() })
        .from(trades)
        .where(or(eq(trades.firstId, row.id), eq(trades.secondId, row.id)));
      await saveBook(tx, row.id, settled(row.book, floor, partners, now.getTime()));
    }
    if (trading) {
      await tx.insert(trades).values({ ...pair, createdAt: now }).onConflictDoNothing();
    } else {
      await tx.delete(trades).where(and(eq(trades.firstId, pair.firstId), eq(trades.secondId, pair.secondId)));
    }
    return true;
  });
}
