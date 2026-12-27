/**
 * How things look that belong to a player: the snake, the car, the soldiers, the snow launcher and the special hats. Gold buys
 * them, and they are only for show: nobody plays better with them, and nobody has to have them.
 */

import { BOUGHT_HATS, HAT_CHOICES, type Look } from "@/lib/avatar";
import { fieldsOf } from "@/lib/values";
import type { Wallet } from "@/lib/wallet";

const SKINS = {
  snake: ["classic", "candy", "ocean", "bee", "dragon", "rainbow", "galaxy", "gold"],
  car: ["classic", "ladybird", "taxi", "police", "fire", "unicorn", "rocket", "gold"],
  squad: ["classic", "forest", "ocean", "candy", "ninja", "rainbow", "knight", "gold"],
  launcher: ["classic", "highland", "ice", "tiger", "raspberry", "night", "eagle", "gold"],
  hat: BOUGHT_HATS,
} as const;

export type SkinKind = keyof typeof SKINS;
type NameOf<Kind extends SkinKind> = (typeof SKINS)[Kind][number];
export type SkinId = { [Kind in SkinKind]: `${Kind}-${NameOf<Kind>}` }[SkinKind];
export type SnakeSkin = `snake-${NameOf<"snake">}`;
export type CarSkin = `car-${NameOf<"car">}`;
export type SquadSkin = `squad-${NameOf<"squad">}`;
export type LauncherSkin = `launcher-${NameOf<"launcher">}`;
/** Everything but the hats, which belong to the look of the figure. */
export type WearableKind = Exclude<SkinKind, "hat">;

/** What is in use right now, one for every kind. */
export interface Worn {
  snake: SnakeSkin;
  car: CarSkin;
  squad: SquadSkin;
  launcher: LauncherSkin;
}

export interface Closet {
  /** What was bought. The first of every kind belongs to everybody and is not listed. */
  owned: SkinId[];
  worn: Worn;
}

export const FIRST_WORN: Worn = { snake: "snake-classic", car: "car-classic", squad: "squad-classic", launcher: "launcher-classic" };
export const FIRST_CLOSET: Closet = { owned: [], worn: FIRST_WORN };

/** Gold, from the plainest to the finest. The first ones take a few rounds, the last ones an evening or two. */
const PRICES = [0, 60, 100, 150, 220, 320, 450, 700];
const HAT_PRICES = [80, 150, 250, 400, 600];

export function skinsOf<Kind extends SkinKind>(kind: Kind): Extract<SkinId, `${Kind}-${string}`>[] {
  return SKINS[kind].map((name) => `${kind}-${name}`) as Extract<SkinId, `${Kind}-${string}`>[];
}

const ALL = new Map<string, { kind: SkinKind; price: number }>(
  (Object.keys(SKINS) as SkinKind[]).flatMap((kind) =>
    skinsOf(kind).map((id, i): [string, { kind: SkinKind; price: number }] => [
      id,
      { kind, price: (kind === "hat" ? HAT_PRICES : PRICES)[i] },
    ])
  )
);
export const SKIN_IDS = [...ALL.keys()] as SkinId[];

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === "string" && ALL.has(value);
}

export function kindOf(skin: SkinId): SkinKind {
  return ALL.get(skin)!.kind;
}

export function skinPrice(skin: SkinId): number {
  return ALL.get(skin)!.price;
}

export function ownsSkin(closet: Closet, skin: SkinId): boolean {
  return skinPrice(skin) === 0 || closet.owned.includes(skin);
}

/** What a player has, as it was stored. Something that no longer exists is simply left out. */
export function parseCloset(value: unknown): Closet {
  const data = fieldsOf(value);
  const worn = fieldsOf(data.worn);
  const stored = Array.isArray(data.owned) ? data.owned : [];
  const closet: Closet = { owned: SKIN_IDS.filter((id) => stored.includes(id) && skinPrice(id) > 0), worn: FIRST_WORN };
  return (Object.keys(FIRST_WORN) as WearableKind[]).reduce((known, kind) => {
    const skin = worn[kind];
    return (isSkinId(skin) && kindOf(skin) === kind && wearSkin(known, skin)) || known;
  }, closet);
}

/** Uses something the player owns, or returns null for anything else. Hats are put on with the clothes. */
export function wearSkin(closet: Closet, skin: SkinId): Closet | null {
  const kind = kindOf(skin);
  if (kind === "hat" || !ownsSkin(closet, skin)) return null;
  return { ...closet, worn: { ...closet.worn, [kind]: skin } };
}

/** Buys something and uses it at once, or returns null when it is there already or the gold is not enough. */
export function buySkin(closet: Closet, wallet: Wallet, skin: SkinId): { closet: Closet; wallet: Wallet } | null {
  const price = skinPrice(skin);
  if (ownsSkin(closet, skin) || wallet.gold < price) return null;
  const bought = { ...closet, owned: [...closet.owned, skin] };
  return { closet: wearSkin(bought, skin) ?? bought, wallet: { ...wallet, gold: wallet.gold - price } };
}

/** The hat that has to be bought for a look, or null when everybody may wear it. */
export function hatToBuy({ hat }: Pick<Look, "hat">): SkinId | null {
  const name = BOUGHT_HATS[hat - (HAT_CHOICES - BOUGHT_HATS.length)];
  return name ? `hat-${name}` : null;
}

/** Whether a player owns everything a look is made of. */
export function ownsLook(closet: Closet, look: Look): boolean {
  const hat = hatToBuy(look);
  return hat === null || ownsSkin(closet, hat);
}
