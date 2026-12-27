/**
 * What one plays with in Malinka: launchers for snow, a shovel, things to throw and warm clothes. A hit takes
 * warmth, and whoever has none left is a snowman until the next round. Nobody is hurt and nobody dies.
 */

import { chance } from "@/lib/cave-hills";

export type ArmId = "shovel" | "flake" | "hail" | "flurry" | "avalanche" | "needle" | "gale" | "frost" | "icicle";
export type ThrowId = "burst" | "flash" | "smoke";
export type GearId = "jacket" | "helmet" | "wrench";
export type GoodId = Exclude<ArmId, "shovel" | "flake"> | ThrowId | GearId;

/** Attackers want to set up the snow cannon, defenders keep them from it. After half of the match they swap. */
export type Side = "attack" | "defence";

export interface Arm {
  /** Where it is carried: one long launcher, one short one, and the shovel. */
  slot: "long" | "short" | "shovel";
  /** Only one of the sides can buy it; both can pick it up. */
  only?: Side;
  /** Money, and what one gets for everybody one has turned into a snowman with it. */
  price: number;
  bonus: number;
  /** Warmth one hit takes, how many of them one shot is, and the share that gets through a jacket. */
  harm: number;
  pellets: number;
  pierce: number;
  /** What is left of a hit every ten metres. */
  carries: number;
  /** Seconds between two shots; whether it goes on by itself while the finger stays. */
  pause: number;
  isAutomatic: boolean;
  /** Snowballs in the launcher and in the bag, and seconds to fill it up again. */
  holds: number;
  spare: number;
  reload: number;
  /** Seconds until it is ready after one has taken it out. */
  raise: number;
  /** How fast one runs with it. */
  pace: number;
  /** Degrees around the middle where a shot can go: standing still, more while running, and more in the air. */
  spread: { still: number; running: number; flying: number };
  /** How far it kicks up in degrees with every shot, how far to the side, and shots a second that calm down again. */
  kick: { up: number; side: number; calm: number };
  /** How much closer the scope brings everything, and how precise it is without one. */
  scope?: { zoom: number; hip: number };
}

export const ARMS: Record<ArmId, Arm> = {
  shovel: {
    slot: "shovel", price: 0, bonus: 1500, harm: 42, pellets: 1, pierce: 0.85, carries: 1, pause: 0.6, isAutomatic: true,
    holds: 0, spare: 0, reload: 0, raise: 0.4, pace: 5.6,
    spread: { still: 0, running: 0, flying: 0 }, kick: { up: 0, side: 0, calm: 1 },
  },
  flake: {
    slot: "short", price: 0, bonus: 300, harm: 27, pellets: 1, pierce: 0.5, carries: 0.93, pause: 0.16, isAutomatic: false,
    holds: 14, spare: 56, reload: 1.9, raise: 0.4, pace: 5.45,
    spread: { still: 0.45, running: 1.7, flying: 5 }, kick: { up: 0.65, side: 0.22, calm: 6 },
  },
  hail: {
    slot: "short", price: 700, bonus: 300, harm: 55, pellets: 1, pierce: 0.92, carries: 0.95, pause: 0.27, isAutomatic: false,
    holds: 7, spare: 28, reload: 2.1, raise: 0.5, pace: 5.3,
    spread: { still: 0.35, running: 3.2, flying: 9 }, kick: { up: 2.5, side: 0.5, calm: 3.4 },
  },
  flurry: {
    slot: "long", price: 1200, bonus: 600, harm: 24, pellets: 1, pierce: 0.6, carries: 0.88, pause: 0.073, isAutomatic: true,
    holds: 30, spare: 120, reload: 2.2, raise: 0.5, pace: 5.4,
    spread: { still: 0.75, running: 1.6, flying: 3.6 }, kick: { up: 0.42, side: 0.3, calm: 12 },
  },
  avalanche: {
    slot: "long", price: 1100, bonus: 900, harm: 19, pellets: 8, pierce: 0.5, carries: 0.7, pause: 0.82, isAutomatic: false,
    holds: 7, spare: 28, reload: 2.9, raise: 0.6, pace: 5.1,
    spread: { still: 2.6, running: 3.2, flying: 4.6 }, kick: { up: 2.6, side: 0.4, calm: 2.4 },
  },
  needle: {
    slot: "long", price: 1700, bonus: 300, harm: 80, pellets: 1, pierce: 0.85, carries: 0.98, pause: 1.2, isAutomatic: false,
    holds: 10, spare: 40, reload: 2.8, raise: 0.8, pace: 5.3,
    spread: { still: 0.1, running: 2.4, flying: 2.2 }, kick: { up: 1.6, side: 0.2, calm: 1.6 }, scope: { zoom: 2.6, hip: 2.6 },
  },
  gale: {
    slot: "long", only: "attack", price: 2700, bonus: 300, harm: 35, pellets: 1, pierce: 0.78, carries: 0.98, pause: 0.102, isAutomatic: true,
    holds: 30, spare: 90, reload: 2.5, raise: 0.7, pace: 4.95,
    spread: { still: 0.3, running: 4.2, flying: 9 }, kick: { up: 0.92, side: 0.62, calm: 9 },
  },
  frost: {
    slot: "long", only: "defence", price: 2700, bonus: 300, harm: 34, pellets: 1, pierce: 0.75, carries: 0.98, pause: 0.092, isAutomatic: true,
    holds: 30, spare: 90, reload: 2.8, raise: 0.7, pace: 5.05,
    spread: { still: 0.25, running: 3.8, flying: 8.4 }, kick: { up: 0.72, side: 0.45, calm: 10 },
  },
  icicle: {
    slot: "long", price: 4500, bonus: 150, harm: 112, pellets: 1, pierce: 0.98, carries: 0.99, pause: 1.45, isAutomatic: false,
    holds: 5, spare: 20, reload: 3.4, raise: 1.1, pace: 4.6,
    spread: { still: 0.06, running: 5, flying: 9 }, kick: { up: 2.4, side: 0.3, calm: 1.2 }, scope: { zoom: 4, hip: 5 },
  },
};
export const ARM_IDS = Object.keys(ARMS) as ArmId[];

/** After so many metres a snowball has come apart. It is farther than anybody can be made out in the falling snow. */
export const FARTHEST = 64;
/** How far the shovel reaches, and from behind one hit is enough. */
export const SHOVEL_REACH = 1.9;
export const SHOVEL_BEHIND = 2.6;
/** Through a scope one walks much slower. */
export const SCOPED_PACE = 0.45;

export const THROWS: Record<ThrowId, { price: number; fuse: number }> = {
  /** A big snowball that bursts, a flash as from the sun on the snow, and a small blizzard to hide in. */
  burst: { price: 300, fuse: 1.7 },
  flash: { price: 200, fuse: 1.6 },
  smoke: { price: 300, fuse: 2.2 },
};
export const THROW_IDS = Object.keys(THROWS) as ThrowId[];

/** A jacket full of down holds off a part of every hit, a helmet protects the head, a wrench is for the cannon. */
export const GEAR: Record<GearId, { price: number; only?: Side }> = {
  jacket: { price: 650 },
  helmet: { price: 350 },
  wrench: { price: 400, only: "defence" },
};
export const FULL_JACKET = 100;
export const FULL_WARMTH = 100;

export function isArm(value: unknown): value is ArmId {
  return typeof value === "string" && Object.hasOwn(ARMS, value);
}
export function isThrow(value: unknown): value is ThrowId {
  return typeof value === "string" && Object.hasOwn(THROWS, value);
}
export function isGood(value: unknown): value is GoodId {
  return (isArm(value) && ARMS[value].price > 0) || isThrow(value) || (typeof value === "string" && Object.hasOwn(GEAR, value));
}

// What somebody carries --------------------------------------------------------------------------------------

/** What is in the hands. The cannon is there only for whoever carries it. */
export type Held = "long" | "short" | "shovel" | ThrowId | "cannon";
export const HOLDABLE: readonly Held[] = ["long", "short", "shovel", ...THROW_IDS, "cannon"];

/** A launcher with what is left in it. */
export interface Loaded {
  id: ArmId;
  loaded: number;
  spare: number;
}

export interface Kit {
  long: Loaded | null;
  short: Loaded;
  /** What the jacket can still take. */
  jacket: number;
  helmet: boolean;
  wrench: boolean;
  throws: ThrowId[];
}

export function filled(id: ArmId): Loaded {
  return { id, loaded: ARMS[id].holds, spare: ARMS[id].spare };
}

export function firstKit(): Kit {
  return { long: null, short: filled("flake"), jacket: 0, helmet: false, wrench: false, throws: [] };
}

/** The launcher or the shovel in the hands, or null for something to throw and for the cannon. */
export function armIn(kit: Kit, held: Held): ArmId | null {
  if (held === "long") return kit.long?.id ?? null;
  if (held === "short") return kit.short.id;
  return held === "shovel" ? "shovel" : null;
}

/** Whether somebody has something to take into the hands. */
export function canHold(kit: Kit, held: Held, hasCannon: boolean): boolean {
  if (held === "cannon") return hasCannon;
  if (held === "long") return kit.long !== null;
  return isThrow(held) ? kit.throws.includes(held) : true;
}

export function goodPrice(good: GoodId): number {
  if (isArm(good)) return ARMS[good].price;
  return isThrow(good) ? THROWS[good].price : GEAR[good].price;
}

/** The kit after something was bought, or null when it is there already or not for this side. */
export function withGood(kit: Kit, good: GoodId, side: Side): Kit | null {
  if (isArm(good)) {
    const { slot, only } = ARMS[good];
    if (only && only !== side) return null;
    if (slot === "long") return kit.long?.id === good ? null : { ...kit, long: filled(good) };
    return kit.short.id === good ? null : { ...kit, short: filled(good) };
  }
  if (isThrow(good)) return kit.throws.includes(good) ? null : { ...kit, throws: [...kit.throws, good] };
  const { only } = GEAR[good];
  if (only && only !== side) return null;
  if (good === "jacket") return kit.jacket >= FULL_JACKET ? null : { ...kit, jacket: FULL_JACKET };
  if (good === "helmet") return kit.helmet ? null : { ...kit, helmet: true };
  return kit.wrench ? null : { ...kit, wrench: true };
}

/** Everything somebody of a side can buy, as it stands in the shop. */
export function goodsFor(side: Side): GoodId[] {
  const rifle: GoodId = side === "attack" ? "gale" : "frost";
  const goods: GoodId[] = [rifle, "icicle", "needle", "flurry", "avalanche", "hail", "jacket", "helmet", "burst", "flash", "smoke"];
  return side === "defence" ? [...goods, "wrench"] : goods;
}

/**
 * What to buy for some money, in the order of what helps the most. The robots shop with it, and so does
 * everybody who does not want to choose: one touch is enough. `wish` is the launcher somebody likes best.
 */
export function shoppingList(money: number, kit: Kit, side: Side, wish: ArmId | null = null): GoodId[] {
  const list: GoodId[] = [];
  let [left, now] = [money, kit];
  const take = (good: GoodId) => {
    const next = withGood(now, good, side);
    if (!next || goodPrice(good) > left) return false;
    left -= goodPrice(good);
    now = next;
    list.push(good);
    return true;
  };
  const rifle: GoodId = side === "attack" ? "gale" : "frost";
  const clothes = (kit.jacket >= 60 ? 0 : GEAR.jacket.price) + (kit.helmet ? 0 : GEAR.helmet.price);
  const favourite = wish && isGood(wish) && ARMS[wish].slot === "long" ? wish : null;
  if (!kit.long) {
    for (const [good, reserve] of [[favourite ?? rifle, clothes], [rifle, clothes], [rifle, GEAR.jacket.price], ["flurry", GEAR.jacket.price]] as [GoodId, number][]) {
      if (money >= goodPrice(good) + reserve && take(good)) break;
    }
  }
  const hasLong = kit.long !== null || list.length > 0;
  if (kit.jacket < 60) take("jacket");
  if (now.jacket > 0) take("helmet");
  if (!hasLong && left >= ARMS.hail.price + 200) take("hail");
  if (hasLong) for (const good of ["smoke", "flash", "wrench", "burst"] as const) take(good);
  else if (left >= THROWS.flash.price && money <= 800) take("flash");
  return list;
}

// Where a shot goes -------------------------------------------------------------------------------------------

/** How a launcher has been used: how much it has kicked up, and when it was used the last time. */
export interface Trigger {
  heat: number;
  /** Seconds of the match. */
  at: number;
}
export const CALM: Trigger = { heat: 0, at: -Infinity };

/** The kick that is left at a moment. */
export function heatAt(arm: ArmId, { heat, at }: Trigger, now: number): number {
  const { kick, pause } = ARMS[arm];
  // Only when one pauses for longer than between two shots it begins to calm down.
  return Math.max(0, heat - Math.max(0, now - at - pause * 1.15) * kick.calm);
}

export function heated(arm: ArmId, trigger: Trigger, now: number): Trigger {
  return { heat: heatAt(arm, trigger, now) + 1, at: now };
}

/** After so many shots without a break the kick does not go up any further, but from one side to the other. */
const RISING_SHOTS = 9;

/**
 * Where a launcher points in degrees after so many shots without a break. It is the same every time, so
 * whoever learns it can hold against it.
 */
export function kickAt(arm: ArmId, heat: number): { up: number; right: number } {
  const { up, side } = ARMS[arm].kick;
  const rising = Math.min(heat, RISING_SHOTS);
  // The first shots hardly kick, then it goes up fast and slows down again.
  const high = up * rising * (0.45 + 0.55 * Math.min(1, rising / 4)) * (1 - 0.28 * (rising / RISING_SHOTS));
  const later = Math.max(0, heat - 3);
  // To the right first, then a long way to the left, and back.
  const wave = later < 5 ? later / 5 : later < 14 ? 1 - ((later - 5) / 9) * 2.4 : -1.4 + Math.min(1, (later - 14) / 10) * 2.2;
  return { up: high, right: side * 2.6 * wave * Math.min(1, later / 2) };
}

/** What somebody does while they shoot, as far as it matters for where the shot goes. */
export interface Aiming {
  /** Metres a second over the ground. */
  speed: number;
  flies: boolean;
  /** From 0 to 1. */
  crouch: number;
  scoped: boolean;
}

/** How far around the middle a shot can go, in degrees. */
export function spreadOf(arm: ArmId, { speed, flies, crouch, scoped }: Aiming, heat: number): number {
  const { spread, pace, scope } = ARMS[arm];
  const still = scope && !scoped ? scope.hip : spread.still * (1 - 0.3 * crouch);
  // A slow step does no harm; whoever really runs only hits by chance.
  const running = spread.running * Math.min(1, Math.max(0, speed / pace - 0.3) / 0.6);
  return still + running + (flies ? spread.flying : 0) + Math.min(6, heat) * spread.still * 0.16;
}

/** The snowballs of one shot as angles in degrees from where the eyes look. The same numbers give the same shot. */
export function shotAngles(arm: ArmId, aiming: Aiming, heat: number, seed: number): { up: number; right: number }[] {
  const kick = kickAt(arm, heat);
  const wide = spreadOf(arm, aiming, heat);
  return Array.from({ length: ARMS[arm].pellets }, (_, i) => {
    const far = wide * Math.sqrt(chance(seed, i, 61));
    const turn = chance(seed, i, 62) * 2 * Math.PI;
    return { up: kick.up + Math.sin(turn) * far, right: kick.right + Math.cos(turn) * far };
  });
}

/** A direction from two angles in radians: `turn` as everywhere, and `tilt` up. To the right the turn gets smaller. */
export function wayOf(turn: number, tilt: number): { x: number; y: number; z: number } {
  const flat = Math.cos(tilt);
  return { x: Math.sin(turn) * flat, y: Math.sin(tilt), z: Math.cos(turn) * flat };
}

const DEGREE = Math.PI / 180;

export function shotWay(turn: number, tilt: number, { up, right }: { up: number; right: number }): { x: number; y: number; z: number } {
  return wayOf(turn - right * DEGREE, Math.min(1.55, Math.max(-1.55, tilt + up * DEGREE)));
}

// What a hit does ---------------------------------------------------------------------------------------------

export type Part = "head" | "body" | "legs";
const PARTS: Record<Part, number> = { head: 4, body: 1, legs: 0.75 };

/** What a hit takes from the warmth and from the jacket. */
export function harmOf(arm: ArmId, part: Part, far: number, { jacket, helmet }: Pick<Kit, "jacket" | "helmet">, isBehind = false): { warmth: number; jacket: number } {
  const { harm, carries, pierce } = ARMS[arm];
  const full = arm === "shovel" ? harm * (isBehind ? SHOVEL_BEHIND : 1) : harm * PARTS[part] * carries ** (far / 10);
  const isCovered = part === "head" ? helmet && jacket > 0 : part === "body" && jacket > 0;
  if (!isCovered) return { warmth: Math.round(full), jacket: 0 };
  return { warmth: Math.round(full * pierce), jacket: Math.min(jacket, Math.round(full * (1 - pierce) * 0.5) + 1) };
}

/** Within so many metres of a big snowball that bursts one gets cold. */
export const BURST_REACH = 6.5;
const BURST_HARM = 92;

export function burstHarm(far: number, { jacket }: Pick<Kit, "jacket">): { warmth: number; jacket: number } {
  const full = BURST_HARM * Math.max(0, 1 - (far / BURST_REACH) ** 1.4);
  return jacket > 0 ? { warmth: Math.round(full * 0.6), jacket: Math.min(jacket, Math.round(full * 0.2)) } : { warmth: Math.round(full), jacket: 0 };
}
