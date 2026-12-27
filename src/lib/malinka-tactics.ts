/** What a robot knows about the ski jump before a match: good places to wait, ways to the sites, and corners to keep an eye on. */

import type { Spot } from "@/lib/cave-grid";
import { FLOORS } from "@/lib/malinka-solids";
import { placeAt, type SiteId } from "@/lib/malinka-places";

type Point = readonly [x: number, z: number, level?: number];
const spots = (points: readonly Point[]): Spot[] => points.map(([x, z, level]) => placeAt(x, z, level));

/** The floor of the balcony of the coaches, and the platform the track begins at. */
const BALCONY = 13;
const PLATFORM = 27;
const TUNNEL = -4;

/**
 * Where the defenders of a site wait, and where the attackers wait for them once the cannon is running. From
 * most of these places one looks over the edge of something, so that only the head can be seen.
 */
export const POSTS: Record<SiteId | "middle", readonly Spot[]> = {
  a: spots([
    [25.5, 18.5, 1.2],
    [29.5, 14.5],
    [26.5, 10.5],
    [35.5, 15.5],
    [19.5, 17.5],
    [31.5, 21.5],
    [17.5, 21.5],
    [38.5, 19.5, 0.7],
    [38.5, 10.5],
    [28.5, 7.5],
    [17.4, 0.6, FLOORS[2]],
    [17.2, -3.4, FLOORS[1]],
  ]),
  b: spots([
    [-23.5, 17.5],
    [-40.5, 21.5],
    [-32.5, 22.5],
    [-40.5, 12.5],
    [-26.5, 28.5, -0.8],
    [-26.5, 15.5],
    [-36.5, 17.5],
    [-30.5, 18.5],
    [-31.5, 11.5],
    [-18.5, 13.5],
    [-13.5, 22.5],
  ]),
  middle: spots([
    [9.1, 35.4],
    [-8.7, 39.9],
    [-9.7, 21.9],
    [12.6, 21.8],
    [-12.4, 34.6],
    [12.4, 37],
  ]),
};

/** Where defenders draw back to when too many come at once, until the others are there to help. */
export const REAR: Record<SiteId, readonly Spot[]> = {
  a: spots([[20.6, 20.8], [32.4, 32.8], [15.8, 32.4], [38.4, 21.8]]),
  b: spots([[-32.4, 32.8], [-15.8, 20.8], [-15.8, 32.4], [-12.4, 22]]),
};

/** Where the cannon can be set up on each site. */
export const PLANTS: Record<SiteId, readonly Spot[]> = {
  a: spots([[24.5, 6], [22.9, 10.4], [28.9, 9.4], [25.6, 11.6], [30.2, 4.4]]),
  b: spots([[-23.5, 10.4], [-28.6, 11.6], [-25.8, 16], [-30.4, 16.4], [-21.4, 13.6]]),
};

/** A way to a site. At `gather` they wait for each other, and from there it goes on together. */
export interface Route {
  name: string;
  by: readonly Spot[];
  gather: Spot;
  /** So many of the five can take it at most. */
  most: number;
}

const route = (name: string, most: number, by: readonly Point[], [gather]: readonly [Point]): Route => ({ name, most, by: spots(by), gather: placeAt(...gather) });

export const ROUTES: Record<SiteId, readonly Route[]> = {
  a: [
    route("stairs", 5, [[20, -38], [27, -21]], [[30.6, -13.4]]),
    route("road", 3, [[36, -42.6], [41.4, -24]], [[41.4, -14.5]]),
    route("tower", 2, [[20, -30], [17.4, -14]], [[16.6, -8.6]]),
    route("slope", 3, [[8, -30], [6.6, -13]], [[6.4, -3]]),
    // Up the tower, and when the others go in, down the track and through the air.
    route("jump", 1, [], [[0.5, -49.5, PLATFORM]]),
  ],
  b: [
    route("stream", 3, [[-39.5, -34], [-41.4, -16]], [[-41.8, -9.5]]),
    route("forest", 5, [[-28, -42], [-31.6, -14]], [[-32.8, -5]]),
    route("clearing", 4, [[-15.4, -40], [-16.4, -26]], [[-18.8, -6]]),
    route("slope", 3, [[-8, -30], [-6.8, -13]], [[-7, -6.6]]),
    route("jump", 1, [], [[-0.5, -49.5, PLATFORM]]),
  ],
};

/** Corners around which somebody could come. Whoever waits looks at those that can be seen from there. */
export const CORNERS: readonly Spot[] = spots([
  // Around the tower of the judges.
  [31, -11.2], [41.2, -9], [16.6, -6.4, FLOORS[1]], [10.4, 2], [16.7, 3.8], [24.5, 21.6], [38, 21.6], [25.6, 25, 0], [32.5, 22],
  // Around the station of the lift.
  [-42, -5], [-32.9, -3], [-18.8, -2.4], [-9.6, 5.5], [-14.8, 19.8], [-32.5, 22.2], [-25.6, 25, 0], [-41.6, 9],
  // In the middle, and behind it.
  [0, -13.4], [-7, -12], [7, -12], [0, 12], [-14, -12.4, BALCONY], [-14.8, 32.4], [14.8, 32.4], [0, 45.6],
  // In the tunnel, and at the bridges.
  [-14.6, 27, TUNNEL], [14.6, 27, TUNNEL], [-32.5, 31.8], [32.5, 31.8], [-28.9, 29, 0], [28.9, 29, 0],
  // At the top.
  [-10, -44], [10, -44], [22, -42], [-28, -42],
]);

/** Where a blizzard helps those who attack a site, because the defenders look through there. */
export const SCREENS: Record<SiteId, readonly Spot[]> = {
  a: spots([[18.6, 5.4], [33.4, 14.2], [24.5, 21.4], [28.6, 14.8]]),
  b: spots([[-15.6, 14.4], [-32.4, 20.4], [-19.4, 16.6], [-36.4, 19]]),
};
