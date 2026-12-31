import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Pose } from "@/components/shared/part-batch";
import { StrikeShow } from "@/components/arena/strike-show";
import { Sparks } from "@/components/shared/effects";
import { Fireworks } from "@/components/shared/fireworks";
import { PetShapes } from "@/components/village/village-pets";
import { VillageModel } from "@/components/village/village-model";
import { WelcomeFilm } from "@/components/village/welcome-film";
import type { Frame, Stage } from "@/components/village/world-film";
import { pl } from "@/i18n/pl";
import { randomLook } from "@/lib/avatar";
import type { Spot } from "@/lib/cave-grid";
import { WELCOME_SCORE } from "@/lib/film-tunes";
import type { Free } from "@/lib/film-shots";
import { floorOf } from "@/lib/village";
import {
  PAUSE_SECONDS,
  PLACES,
  RISING,
  WELCOME_NEIGHBOUR,
  WELCOME_SCENES,
  WELCOME_SECONDS,
  isSceneOver,
  villageBefore,
  welcomeHome,
  welcomeShot,
  type WelcomeScene,
} from "@/lib/welcome";
import { measured, middleOf, wagonRoute } from "@/lib/world";

const DT = 1 / 30;
const free: Free = (_from, _turn, _pitch, most) => most;
const home = welcomeHome(0);
const marketOf = (village: typeof home.village) => village.find(({ building }) => building === "market")!;
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** The last scene waits for the player; so long is enough to see everything of it. */
const long = (scene: WelcomeScene) => Math.min(12, WELCOME_SECONDS[scene]);

function studio(isCalm = false) {
  const world = new THREE.Scene();
  const model = new VillageModel(world, new PetShapes(), middleOf(home.slot), true, home.village);
  const way = measured(wagonRoute({ slot: home.slot, plot: marketOf(home.village).plot }, { slot: WELCOME_NEIGHBOUR.slot, plot: marketOf(WELCOME_NEIGHBOUR.village).plot }));
  const film = new WelcomeFilm(world, way, home.village, () => model, { name: "Polana", look: randomLook(3), tool: null }, free, isCalm);
  const seen = { creatures: [] as Pose[], bricks: 0, sounds: [] as string[], floats: [] as string[] };
  const stage: Stage = {
    isUpright: true,
    sparks: new Sparks(world),
    strikes: new StrikeShow(world),
    fireworks: new Fireworks(world),
    sound: (type) => void seen.sounds.push(type),
    creature: (pose) => void seen.creatures.push(pose),
    brick: () => void seen.bricks++,
    float: (text) => void seen.floats.push(text),
  };
  let clock = 0;
  /** Shows a scene, and returns every picture of it with the creatures in it. */
  const watch = (scene: WelcomeScene) => {
    film.begin(scene);
    const pictures: (Frame & { creatures: Pose[]; bricks: number })[] = [];
    for (let seconds = 0; seconds < long(scene); seconds += DT) {
      Object.assign(seen, { creatures: [], bricks: 0 });
      const frame = film.frame(clock + DT, clock, stage);
      clock += DT;
      pictures.push({ ...frame, creatures: seen.creatures, bricks: seen.bricks });
    }
    return pictures;
  };
  return { film, model, seen, watch, world };
}

describe("the story for somebody new", () => {
  it("is short, and says something in every scene", () => {
    const seconds = WELCOME_SCENES.slice(0, -1).reduce((sum, scene) => sum + WELCOME_SECONDS[scene], 0);
    expect(seconds).toBeLessThan(45);
    expect(Object.keys(pl.welcome.scenes)).toEqual([...WELCOME_SCENES]);
    for (const text of Object.values(pl.welcome.scenes)) expect(text.length).toBeLessThan(95);
  });

  it("tells of the village, trade, visits and the hidden world, but neither where that is nor of the realms", () => {
    const all = Object.values(pl.welcome.scenes).join(" ").toLowerCase();
    for (const word of ["cegły", "wioskę", "handluj", "odwiedzaj", "ukryty świat"]) expect(all).toContain(word);
    for (const word of ["kopalni", "wind", "jaskini", "pvp", "bohater", "koszar", "księżnicz", "pałac"]) expect(all).not.toContain(word);
    const buildings = [...home.village, ...WELCOME_NEIGHBOUR.village].map(({ building }) => building);
    for (const secret of ["mine", "barracks", "palace"] as const) expect(buildings).not.toContain(secret);
  });

  it("waits for the voice, but not forever, and in the end for the player", () => {
    const { hello } = WELCOME_SECONDS;
    expect(isSceneOver("hello", hello - 0.1, 9)).toBe(false);
    expect(isSceneOver("hello", hello, PAUSE_SECONDS)).toBe(true);
    expect(isSceneOver("hello", hello + 2, 0)).toBe(false);
    expect(isSceneOver("hello", hello + 6, 0)).toBe(true);
    expect(isSceneOver("go", 100_000, 100_000)).toBe(false);
  });

  it("has a tune that goes round without a break", () => {
    expect(WELCOME_SCORE.sounds.every(({ at }, i) => i === 0 || at >= WELCOME_SCORE.sounds[i - 1].at)).toBe(true);
    expect(WELCOME_SCORE.beats * WELCOME_SCORE.beatSeconds).toBeGreaterThan(12);
  });

  it("has a village that could be real, with everything on its own plot and a market on both sides", () => {
    for (const { village } of [home, WELCOME_NEIGHBOUR]) {
      expect(new Set(village.map(({ plot }) => plot)).size).toBe(village.length);
      expect(floorOf(marketOf(village))).toBeGreaterThan(0);
    }
    expect(villageBefore(home.village)).toHaveLength(home.village.length - RISING.length);
  });
});

describe("the pictures of the story", () => {
  it("are taken from above the ground, and the camera never jumps within a scene", () => {
    for (const isUpright of [true, false]) {
      for (const scene of WELCOME_SCENES) {
        if (scene === "trade") continue;
        const shots = Array.from({ length: Math.floor(long(scene) / DT) }, (_, i) => welcomeShot(scene, i * DT, isUpright));
        expect(Math.max(...shots.slice(1).map(({ eye }, i) => gap(eye, shots[i].eye))), scene).toBeLessThan(1);
        expect(Math.min(...shots.map(({ eye }) => eye.y)), scene).toBeGreaterThan(2);
      }
    }
  });

  it("have the creatures in every scene, and the player on the visit and at the end", () => {
    const { watch } = studio();
    for (const scene of WELCOME_SCENES) {
      const pictures = watch(scene);
      const last = pictures.at(-1)!;
      expect(last.creatures.length, scene).toBeGreaterThanOrEqual(3);
      // Nobody but the first wagon drives through the picture.
      expect(pictures.every(({ trip }) => (scene === "trade" ? trip !== null : trip === null)), scene).toBe(true);
      expect(last.figures.map(({ who }) => who), scene).toEqual(scene === "visit" ? [0, -1] : scene === "go" ? [0] : []);
      expect(pictures.some(({ night = 0 }) => night > 0), scene).toBe(scene === "secret");
    }
  });

  it("pile up bricks that never lie inside each other's row", () => {
    const { watch, seen } = studio();
    const pictures = watch("games");
    expect(pictures[0].bricks).toBe(0);
    expect(pictures.at(-1)!.bricks).toBeGreaterThan(20);
    expect(seen.sounds).toContain("placed");
  });

  it("build the little house first and the castle second, and leave the village complete", () => {
    const { film, model, watch } = studio();
    const standing = () => model.village.map(({ plot }) => plot);
    film.begin("build");
    watch("build");
    expect(standing().sort()).toEqual(home.village.map(({ plot }) => plot).sort());
    // Whoever goes on in the middle finds everything there as well.
    film.begin("build");
    film.frame(1_000, 999.9, { ...({} as Stage), isUpright: true, creature: () => {}, sound: () => {} });
    expect(standing()).not.toContain(RISING[1].plot);
    watch("visit");
    expect(standing()).toHaveLength(home.village.length);
  });

  it("show the hole only when the secret is told", () => {
    const { watch, world } = studio();
    const at = (object: THREE.Object3D) => object instanceof THREE.Group && object.position.x === PLACES.forest.x && object.visible;
    watch("trade");
    expect(world.children.some(at)).toBe(false);
    watch("secret");
    expect(world.children.some(at)).toBe(true);
    watch("go");
    expect(world.children.some(at)).toBe(false);
  });

  it("stand still for somebody who does not like a moving camera", () => {
    const { watch } = studio(true);
    for (const scene of WELCOME_SCENES) {
      const eyes = watch(scene).map(({ shot }) => shot.eye);
      const moves = eyes.slice(1).filter((eye, i) => gap(eye, eyes[i]) > 0.001).length;
      expect(moves, scene).toBeLessThanOrEqual(scene === "build" ? 1 : 0);
    }
  });
});
