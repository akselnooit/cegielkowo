/**
 * The worlds within the world. Everybody starts at home. Whoever builds the gate of another realm may move
 * there and sees everything in its style from then on; nobody outside learns about it.
 */

import { floorOf, type BuildingId, type Village } from "@/lib/village";

/** At home, among the heroes who fight for points, or among the princesses who look for a ball. */
export type RealmId = "home" | "arena" | "palace";
export type OtherRealm = Exclude<RealmId, "home">;

/** The building that opens a realm. */
export const GATES: Record<OtherRealm, BuildingId> = { arena: "barracks", palace: "palace" };
const REALMS: readonly RealmId[] = ["home", "arena", "palace"];

export function isRealm(value: unknown): value is RealmId {
  return REALMS.includes(value as RealmId);
}

/** The realm from the database; home when there is none. */
export function parseRealm(value: unknown): RealmId {
  return isRealm(value) ? value : "home";
}

/** The realm behind a building, or null for a building that is only a building. */
export function realmBehind(building: BuildingId): OtherRealm | null {
  return (Object.keys(GATES) as OtherRealm[]).find((realm) => GATES[realm] === building) ?? null;
}

/** The finished steps of the building that opens a realm. */
export function gateFloor(village: Village, realm: OtherRealm): number {
  return Math.max(0, ...village.filter(({ building }) => building === GATES[realm]).map(floorOf));
}

/** The way back home is always open. */
export function mayEnter(village: Village, realm: RealmId): boolean {
  return realm === "home" || gateFloor(village, realm) > 0;
}
