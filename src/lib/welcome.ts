/**
 * What the creatures tell somebody new: a story in a few scenes about what one can do in the game. Here is what comes
 * when, where the camera is, and the village it plays in. The words are in `src/i18n/pl.ts`.
 *
 * It says that there is a world under the ground, but not where, and nothing about the realms: those are to be found.
 */

import { soft } from "@/lib/avatar-moves";
import type { Spot } from "@/lib/cave-grid";
import { around, type Shot } from "@/lib/film-shots";
import { PLOT_GAP, placeOf, stepPrice, type BuildingId, type Village } from "@/lib/village";
import { WORLD_GAP, type Point } from "@/lib/world";
import type { Home, Neighbour } from "@/lib/world-view";

export const WELCOME_SCENES = ["hello", "games", "build", "trade", "visit", "secret", "go"] as const;
export type WelcomeScene = (typeof WELCOME_SCENES)[number];

/** Seconds of every scene. The last one waits for the player. */
export const WELCOME_SECONDS: Record<WelcomeScene, number> = {
  hello: 5.2,
  games: 5.4,
  build: 7,
  trade: 7.3,
  visit: 6.6,
  secret: 6.8,
  go: Infinity,
};
/** Some phones speak slowly. The next scene waits for the end of the sentence, but not forever. */
const WAITING_SECONDS = 5;
/** A moment of silence after every sentence. */
export const PAUSE_SECONDS = 0.4;

/** Whether it is time for the next scene. `quiet` is for how many seconds nobody has been speaking. */
export function isSceneOver(scene: WelcomeScene, seconds: number, quiet: number): boolean {
  const long = WELCOME_SECONDS[scene];
  return seconds >= long && (quiet >= PAUSE_SECONDS || seconds >= long + WAITING_SECONDS);
}

// The world of the story ------------------------------------------------------------------------------------

const built = (sites: readonly (readonly [plot: number, building: BuildingId, floor: number])[]): Village =>
  sites.map(([plot, building, floor]) => {
    let bricks = 0;
    for (let step = 1; step <= floor; step++) bricks += stepPrice(building, step);
    return { plot, building, bricks, gathered: 0 };
  });

/** In front of the creatures there are only low things, so that nothing stands before the camera. */
const HERE = built([
  [40, "castle", 5], [39, "cottage", 4], [41, "ferriswheel", 5], [38, "bakery", 4], [42, "market", 5], [43, "school", 4], [37, "cabin", 3],
  [31, "lighthouse", 5], [30, "treehouse", 4], [32, "mill", 4], [29, "rocket", 5], [33, "icecream", 4], [22, "trees", 5], [21, "tower", 4], [23, "trees", 4],
  [48, "garden", 3], [49, "pond", 2], [50, "garden", 3], [47, "petfarm", 4], [51, "fountain", 3], [57, "garden", 2], [58, "garden", 2], [59, "garden", 2],
]);
const THERE = built([
  [40, "fountain", 5], [39, "bakery", 4], [41, "cabin", 4], [38, "market", 4], [42, "treehouse", 4], [43, "mill", 5],
  [31, "ferriswheel", 5], [30, "cottage", 4], [32, "lighthouse", 5], [29, "trees", 5], [33, "school", 3], [22, "tower", 4],
  [48, "garden", 3], [49, "garden", 2], [50, "pond", 2], [47, "petfarm", 3], [51, "icecream", 3], [58, "garden", 2],
]);
/** What is built before the eyes of the player: a little house first, and the castle at the end. */
export const RISING: readonly { plot: number; at: number }[] = [{ plot: 39, at: 0.7 }, { plot: 40, at: 2.9 }];
/** So long the castle puts itself together. */
export const CASTLE_SECONDS = 2.8;

export const WELCOME_NEIGHBOUR: Neighbour = { id: 2, name: "", slot: 1, village: THERE, partners: [1] };

/** The village of the story. It is not the one of the player, which is still empty. */
export function welcomeHome(now: number): Home {
  return {
    id: 1,
    name: "",
    slot: 0,
    village: HERE,
    book: { earned: 0, taken: 0, settledAt: now, seenAt: now },
    partners: [WELCOME_NEIGHBOUR.id],
    wallet: { gold: 0, bricks: 0 },
    look: null,
    gifts: 0,
    realm: "home",
    now,
  };
}

/** The village before the building begins. */
export const villageBefore = (village: Village): Village => village.filter(({ plot }) => !RISING.some((site) => site.plot === plot));

// The places and the camera ---------------------------------------------------------------------------------

/** On the path in front of the castle, on the one in the other village, and on the road through the forest. */
export const PLACES: Record<"home" | "away" | "forest", Point> = {
  home: { x: 0, z: PLOT_GAP / 2 },
  away: { x: WORLD_GAP, z: PLOT_GAP / 2 },
  forest: { x: WORLD_GAP / 2, z: PLOT_GAP / 2 },
};

const { tan, PI } = Math;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Below there is what the creatures say, so what one looks at has to be above the middle. */
export function lifted({ eye, look, fov }: Shot, isUpright: boolean): Shot {
  const far = Math.hypot(eye.x - look.x, eye.y - look.y, eye.z - look.z);
  const down = far * tan((fov * PI) / 360) * (isUpright ? 0.3 : 0.36);
  return { eye, look: { ...look, y: look.y - down }, fov };
}

/** The camera of a scene. For the wagon there is one already, see `tradeShot`. */
export function welcomeShot(scene: Exclude<WelcomeScene, "trade">, seconds: number, isUpright: boolean): Shot {
  const fov = isUpright ? 56 : 42;
  const at = ({ x, z }: Point, y: number): Spot => ({ x, y, z });
  const share = (from: number, to: number) => soft((seconds - from) / (to - from));
  if (scene === "hello") {
    // Down from the sky, and there they are.
    const near = share(0, 2.6);
    const look = at(PLACES.home, mix(2.5, 1, near));
    return { eye: around(look, mix(-0.7, 0, near), mix(0.95, 0.3, near), mix(38, 9.5, near)), look, fov };
  }
  if (scene === "games") {
    const look = at(PLACES.home, 0.9);
    return { eye: around(look, mix(-0.4, 0.22, share(0, 6)), 0.42, mix(9.5, 8.6, share(0, 2))), look, fov };
  }
  if (scene === "build") {
    // Beside the little house first, and then in front of the castle, a step back because it is so big.
    const [house, castle] = RISING.map(({ plot }) => placeOf(plot));
    const over = share(2, 3.4);
    const look = { x: mix(house.x, castle.x, over), y: mix(1, 1.9, over), z: 0.6 };
    return { eye: around(look, mix(-0.28, 0.2, share(0, 8)), mix(0.5, 0.42, over), mix(11, 15.5, over)), look, fov };
  }
  if (scene === "visit") {
    const look = at(PLACES.away, 0.95);
    return { eye: around(look, mix(0.35, -0.15, share(0, 5)), mix(0.5, 0.36, share(0, 2.4)), mix(12, 8.4, share(0, 2.4))), look, fov };
  }
  if (scene === "secret") {
    // Along the road, because there are trees on both sides.
    const look = at(PLACES.forest, 0.7);
    return { eye: around(look, PI / 2 + mix(0.1, -0.08, share(0, 6)), mix(0.34, 0.46, share(0, 6)), mix(12.5, 7.6, share(0, 5))), look, fov };
  }
  const look = at(PLACES.home, 1.1);
  // Slowly to one side and back, for as long as the player waits.
  return { eye: around(look, Math.sin(seconds * 0.25) * 0.16, 0.32, mix(9.5, 11, share(0, 2))), look, fov };
}
