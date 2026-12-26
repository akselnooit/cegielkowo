/**
 * Moving in from the app the games lived in before. A device brings what it remembers: gold, bricks, levels
 * and the village that was built together there. Nobody loses anything by moving in.
 */

import { parseGameState, type GameState } from "@/lib/games";
import { canChoose, fullPrice, isBuildingId, isPlot, type Site, type Village } from "@/lib/village";
import { fieldsOf, isCount } from "@/lib/values";

/** More than anybody can have collected so far; whoever claims more gets this much. */
const MOST_GOLD = 20_000;
const MOST_BRICKS = 5_000;
const HIGHEST_LEVEL = 99;
const MOST_STEPS = 60;
const MOST_CAR_MONEY = 100_000_000;

export interface MoveIn {
  /** Which device it comes from: each can move in once. */
  device: string;
  games: GameState;
  village: Village;
}

/** What a device brings along, cut down to what is possible, or null when it brings nothing readable. */
export function parseMoveIn(value: unknown): MoveIn | null {
  const { device, games, village } = fieldsOf(value);
  if (typeof device !== "string" || !/^[\w-]{8,64}$/.test(device)) return null;
  return { device, games: withinReason(parseGameState(games)), village: parseVillage(village) };
}

function withinReason({ wallet, creatures, snakes, cars }: GameState): GameState {
  const steps = <Upgrades extends Record<string, number>>(upgrades: Upgrades): Upgrades =>
    Object.fromEntries(Object.entries(upgrades).map(([id, owned]) => [id, Math.min(MOST_STEPS, owned)])) as Upgrades;
  return {
    wallet: { gold: Math.min(MOST_GOLD, wallet.gold), bricks: Math.min(MOST_BRICKS, wallet.bricks) },
    creatures: {
      ...creatures,
      level: Math.min(HIGHEST_LEVEL, creatures.level),
      squad: Math.min(999, creatures.squad),
      upgrades: steps(creatures.upgrades),
    },
    snakes: { ...snakes, level: Math.min(HIGHEST_LEVEL, snakes.level), upgrades: steps(snakes.upgrades) },
    cars: { ...cars, money: Math.min(MOST_CAR_MONEY, cars.money), upgrades: steps(cars.upgrades) },
  };
}

function parseVillage(value: unknown): Village {
  const village: Site[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const { plot, building, bricks } = fieldsOf(item);
    if (!isPlot(plot) || !isBuildingId(building) || !isCount(bricks, 0, Number.MAX_SAFE_INTEGER)) continue;
    if (village.some((site) => site.plot === plot) || !canChoose(village, building, plot)) continue;
    village.push({ plot, building, bricks: Math.min(bricks, fullPrice(building)), gathered: 0 });
  }
  return village;
}

/** Adds what a device brings to what the player already has. In every game the better progress counts. */
export function withMoveIn(state: GameState, { games }: MoveIn): GameState {
  return {
    wallet: { gold: state.wallet.gold + games.wallet.gold, bricks: state.wallet.bricks + games.wallet.bricks },
    creatures: games.creatures.level > state.creatures.level ? games.creatures : state.creatures,
    snakes: games.snakes.level > state.snakes.level ? games.snakes : state.snakes,
    cars: games.cars.rides > state.cars.rides ? games.cars : state.cars,
  };
}

/** Whether there is anything worth moving. */
export function bringsAnything({ games, village }: MoveIn): boolean {
  const { wallet, creatures, snakes, cars } = games;
  return (
    wallet.gold + wallet.bricks + cars.rides > 0 || creatures.level + snakes.level > 2 || village.length > 0
  );
}

/** Reads what the old app wrote behind the # of the address. It never reaches a server that way. */
export function readMoveInHash(hash: string): unknown {
  const packed = /^#move-in=([\w-]+)$/.exec(hash)?.[1];
  if (!packed) return null;
  try {
    const bytes = Uint8Array.from(atob(packed.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
