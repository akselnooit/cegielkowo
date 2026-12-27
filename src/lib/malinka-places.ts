/** The places of the ski jump that matter in a match: where both sides begin, where the cannon goes, and what everything is called. */

import type { Spot } from "@/lib/cave-grid";
import type { Side } from "@/lib/malinka-arms";
import { TABLE, TRACK, TRACK_HALF, groundHeight, heightOn } from "@/lib/malinka-ground";
import { floorAt } from "@/lib/malinka-walking";

export type SiteId = "a" | "b";
export const SITES: readonly SiteId[] = ["a", "b"];

interface Area {
  left: number;
  right: number;
  back: number;
  front: number;
}

/** Where the snow cannon can be set up: in front of the tower of the judges, and at the lower station of the lift. */
export const SITE_AREAS: Record<SiteId, Area> = {
  a: { left: 21, right: 31.6, back: 2.6, front: 13.4 },
  b: { left: -32.6, right: -20, back: 8.4, front: 18.6 },
};

const isIn = ({ left, right, back, front }: Area, x: number, z: number) => x >= left && x <= right && z >= back && z <= front;

/** The site somebody stands on, or null. Nobody sets up a cannon on a roof. */
export function siteAt({ x, y, z }: Spot): SiteId | null {
  return SITES.find((site) => isIn(SITE_AREAS[site], x, z) && y < groundHeight(x, z) + 1.4) ?? null;
}

export function middleOfSite(site: SiteId): { x: number; z: number } {
  const { left, right, back, front } = SITE_AREAS[site];
  return { x: (left + right) / 2, z: (back + front) / 2 };
}

/** Where the five of each side stand when a round begins, and where they look. */
export const STARTS: Record<Side, { places: readonly (readonly [x: number, z: number])[]; turn: number; area: Area }> = {
  attack: {
    places: [[-14, -55.4], [-17.4, -53.4], [-10.6, -53], [-20.6, -55.6], [-7.4, -55.8]],
    turn: 0,
    area: { left: -26, right: 14, back: -62, front: -44 },
  },
  defence: {
    places: [[0, 47], [-3, 48.4], [3, 48.4], [-6, 47], [6, 47]],
    turn: Math.PI,
    area: { left: -18, right: 18, back: 43, front: 58 },
  },
};

/** Whether somebody is still where their side begins; for a moment they can go on shopping there. */
export function isAtStart(side: Side, { x, z }: Pick<Spot, "x" | "z">): boolean {
  return isIn(STARTS[side].area, x, z);
}

/** The place on the floor that is closest to a height, for buildings with several of them. */
export function placeAt(x: number, z: number, level = groundHeight(x, z)): Spot {
  return { x, y: floorAt(x, z, level + 0.6).y, z };
}

/** What everybody calls the parts of the hill. */
export type ZoneId =
  | "start"
  | "track"
  | "table"
  | "slope"
  | "balcony"
  | "outrun"
  | "tunnel"
  | "tower"
  | "terrace"
  | "station"
  | "forest"
  | "road"
  | "stands"
  | "bridge"
  | "parking";

/** The first one that fits counts, so the small ones come before the big ones. */
const ZONES: readonly (Area & { id: ZoneId; from?: number; to?: number })[] = [
  { id: "tunnel", left: -46, right: 46, back: 23, front: 31, to: -0.9 },
  { id: "track", left: -4.2, right: 6.6, back: -60, front: -46, from: 20.4 },
  { id: "tower", left: 12.4, right: 20.6, back: -6.2, front: 2.4 },
  { id: "balcony", left: -17.4, right: -10.8, back: -24, front: -10.8, from: 12.6 },
  { id: "bridge", left: -34.4, right: -30.6, back: 22, front: 32 },
  { id: "bridge", left: 30.6, right: 34.4, back: 22, front: 32 },
  { id: "station", left: -46, right: -14, back: 4, front: 23 },
  { id: "terrace", left: 11, right: 46, back: -3, front: 23 },
  { id: "table", left: -12, right: 12, back: -48, front: -9 },
  { id: "slope", left: -9, right: 11, back: -9, front: 14 },
  { id: "stands", left: -27, right: -15, back: 33, front: 44 },
  { id: "stands", left: 15, right: 27, back: 33, front: 44 },
  { id: "outrun", left: -14.2, right: 14.2, back: 14, front: 45 },
  { id: "start", left: -46, right: 46, back: -63, front: -45 },
  { id: "forest", left: -46, right: -9, back: -48, front: 6 },
  { id: "road", left: 9, right: 46, back: -48, front: 0 },
  { id: "parking", left: -46, right: 46, back: 23, front: 59 },
];

/** Where somebody is, for the name on the screen and for messages to the team. */
export function zoneAt({ x, y, z }: Spot): ZoneId {
  // The track is a bridge: whoever is below it is somewhere else.
  if (Math.abs(x) <= TRACK_HALF + 0.3 && z >= TRACK[0][0] && z <= TABLE.z && y > heightOn(TRACK, z) - 0.6) return "track";
  const zone = ZONES.find((area) => isIn(area, x, z) && y >= (area.from ?? -Infinity) && y <= (area.to ?? Infinity));
  return zone?.id ?? "outrun";
}
