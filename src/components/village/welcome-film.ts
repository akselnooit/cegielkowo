import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Figure } from "@/components/people/people";
import { painted } from "@/components/shared/painted";
import { crystal } from "@/components/theme/shapes";
import { dyedColor } from "@/components/theme/theme";
import { GOLD_LIGHT, PINK_LIGHT } from "@/components/village/film-lights";
import type { VillageModel } from "@/components/village/village-model";
import { TradeFilm, actAt, cutAt, isNow, popped, starred, type Frame, type Stage, type Star, type WorldFilm } from "@/components/village/world-film";
import { randomLook } from "@/lib/avatar";
import type { Free, Shot } from "@/lib/film-shots";
import { placeOf, type Village } from "@/lib/village";
import { CASTLE_SECONDS, PLACES, RISING, lifted, villageBefore, welcomeShot, type WelcomeScene } from "@/lib/welcome";
import type { Point, Way } from "@/lib/world";

const { sin, cos, abs, min, max, floor, PI } = Math;

/** The colours of the three creatures who tell the story, and where they stand beside each other. */
const HOSTS = [{ kind: 0, aside: 0, ahead: 0.55 }, { kind: 1, aside: -1.45, ahead: 0 }, { kind: 3, aside: 1.45, ahead: 0 }] as const;
const GLOW = [0x5fd8e8, 0xb07cf0, 0xff8fc7].map(dyedColor);
/** In front of the castle and before the camera nobody else walks about. */
const CLEARING = { x: PLACES.home.x, z: PLACES.home.z + 5, wide: 4.6, deep: 7.4 };
/** At the end the player stands among them, all in one row. */
const TOGETHER = { star: -0.6, hosts: [0.56, -1.76, 1.78] };
/** For somebody who does not like a moving camera: a moment at which it has arrived. */
const ARRIVED = 60;
/** Bricks that fall from the sky, and how many lie in the lowest row of the heap. */
const RAIN = { count: 28, from: 0.7, pause: 0.12, falling: 0.55, high: 7, row: 4 };

/** A hole in the road through the forest, with crystals around it that shine out of the dark. */
class SecretHole {
  private readonly group = new THREE.Group();
  private readonly dark = new THREE.Mesh(new THREE.CircleGeometry(1.15, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x140d24 }));
  private readonly rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(private readonly scene: THREE.Scene, { x, z }: Point) {
    const stones = Array.from({ length: 11 }, (_, i) => {
      const angle = (i / 11) * PI * 2;
      const tall = 0.5 + (i % 3) * 0.28;
      const stone = crystal(0.34, tall).rotateZ(sin(i * 2.4) * 0.3).translate(sin(angle) * 1.3, tall * 0.36, cos(angle) * 1.3);
      return painted(stone, GLOW[i % GLOW.length]);
    });
    this.rim = new THREE.Mesh(mergeGeometries(stones), new THREE.MeshBasicMaterial({ vertexColors: true }));
    for (const stone of stones) stone.dispose();
    this.dark.position.y = 0.06;
    this.group.position.set(x, 0, z);
    this.group.add(this.dark, this.rim);
    this.show(false);
    scene.add(this.group);
  }

  /** The wagon drives along the same road, and there must be nothing to see yet. */
  show(isThere: boolean): void {
    this.group.visible = isThere;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const { geometry, material } of [this.dark, this.rim]) {
      geometry.dispose();
      material.dispose();
    }
  }
}

/**
 * The creatures tell what the game is about, in a village as it can become one day. Whoever shows the film says which
 * scene comes next, because that depends on how long the voice of the phone takes.
 */
export class WelcomeFilm implements WorldFilm {
  readonly id = "welcome";
  readonly seconds = Infinity;
  readonly isElsewhere = true;
  private scene: WelcomeScene = "hello";
  /** When the scene began, on the clock of the film; null until its first picture. */
  private since: number | null = null;
  private readonly wagon: TradeFilm;
  private readonly hole: SecretHole;
  private readonly friend = randomLook(12);

  constructor(
    world: THREE.Scene,
    way: Way,
    private readonly village: Village,
    private readonly model: () => VillageModel | undefined,
    private readonly star: Star,
    free: Free,
    /** The camera stays where it is within a scene. */
    private readonly isCalm: boolean
  ) {
    this.wagon = new TradeFilm(way, star, free);
    this.hole = new SecretHole(world, PLACES.forest);
  }

  /** Goes on with a scene from its beginning. */
  begin(scene: WelcomeScene): void {
    this.scene = scene;
    this.since = null;
  }

  frame(now: number, before: number, stage: Stage): Frame {
    const isFirst = this.since === null;
    this.since ??= before;
    const seconds = now - this.since;
    this.hole.show(this.scene === "secret");
    if (isFirst) this.model()?.show(this.scene === "build" ? villageBefore(this.village) : this.village);
    // Wagons that just pass by would drive over the creatures.
    return { trip: null, stage: CLEARING, ...this[this.scene](seconds, before - this.since, stage) };
  }

  private shot(scene: Parameters<typeof welcomeShot>[0], seconds: number, { isUpright }: Stage): Shot {
    // The castle is somewhere else than the little house, so the picture has to change once.
    const still = scene === "go" || (scene === "build" && seconds < RISING[1].at - 0.3) ? 0 : ARRIVED;
    return lifted(welcomeShot(scene, this.isCalm ? still : seconds, isUpright), isUpright);
  }

  /** The three of them side by side. One speaks and hops higher. */
  private hosts(seconds: number, { x, z }: Point, speaker: number, stage: Stage, places: readonly number[] = HOSTS.map(({ aside }) => aside)): void {
    HOSTS.forEach(({ kind, ahead }, i) => {
      const isSpeaking = i === speaker;
      const y = abs(sin(seconds * (isSpeaking ? 7.5 : 5) + i * 1.3)) * (isSpeaking ? 0.34 : 0.1);
      const turn = sin(seconds * 2.6 + i * 2) * (isSpeaking ? 0.28 : 0.14) - places[i] * 0.12;
      stage.creature({ x: x + places[i], y, z: z + ahead, scale: 0.95, turn, stride: 0 }, kind);
    });
  }

  /** They come from all sides in big jumps. */
  private hello(seconds: number, before: number, stage: Stage): Frame {
    const { x, z } = PLACES.home;
    HOSTS.forEach(({ kind, aside, ahead }, i) => {
      const come = min(1, max(0, (seconds - 0.9 - i * 0.3) / 1.2));
      const from = { x: aside * 5 + (i === 0 ? -5 : 0), z: -0.2 };
      const isHere = come >= 1;
      const y = isHere ? abs(sin(seconds * 6.5 + i * 1.3)) * (i === 0 ? 0.36 : 0.22) : abs(sin(come * PI * 3)) * 0.9;
      const turn = isHere ? sin(seconds * 3 + i * 2) * 0.25 - aside * 0.12 : -Math.sign(from.x) * 1.2;
      stage.creature({ x: x + from.x + (aside - from.x) * come, y, z: z + from.z + (ahead - from.z) * come, scale: 0.95, turn, stride: isHere ? 0 : seconds * 9 }, kind);
      if (isNow(2.1 + i * 0.3, seconds, before)) {
        stage.sound("hop");
        stage.sparks.burst(x + aside, 0.3, z + ahead, GOLD_LIGHT, 18, 3);
      }
    });
    // On a phone that is held sideways there is no room for it above their heads.
    const sign = stage.isUpright ? { text: "👋", size: popped(seconds - 2.8) } : undefined;
    return { shot: this.shot("hello", seconds, stage), figures: [], veil: cutAt(seconds, 0), sign };
  }

  /** Bricks rain down and pile up between them. */
  private games(seconds: number, before: number, stage: Stage): Frame {
    const { x, z } = PLACES.home;
    this.hosts(seconds, { x, z: z - 0.9 }, 1, stage);
    let [place, row, left] = [0, 0, RAIN.row * RAIN.row];
    for (let i = 0; i < RAIN.count; i++) {
      if (place === left) [place, row, left] = [0, row + 1, (RAIN.row - row - 1) ** 2];
      const side = RAIN.row - row;
      const [column, line] = [place % side, floor(place / side)];
      place++;
      const lands = RAIN.from + i * RAIN.pause + RAIN.falling;
      const share = (seconds - lands + RAIN.falling) / RAIN.falling;
      if (share <= 0) continue;
      const y = 0.15 + row * 0.31 + max(0, 1 - share * share) * RAIN.high;
      stage.brick(x + (column - (side - 1) / 2) * 0.66, y, z + 0.9 + (line - (side - 1) / 2) * 0.44, share < 1 ? (1 - share) * 4 : 0);
      if (isNow(lands, seconds, before) && i % 2 === 0) stage.sound("placed");
    }
    const done = RAIN.from + RAIN.count * RAIN.pause + RAIN.falling;
    if (isNow(done, seconds, before)) {
      stage.sound("freed");
      stage.sparks.burst(x, 1.5, z + 0.9, GOLD_LIGHT, 60, 6);
    }
    return { shot: this.shot("games", seconds, stage), figures: [], veil: cutAt(seconds, 0) };
  }

  /** A little house, and then the castle, piece by piece. */
  private build(seconds: number, before: number, stage: Stage): Frame {
    const model = this.model();
    RISING.forEach(({ plot, at }, i) => {
      if (!isNow(at, seconds, before)) return;
      const standing = new Set(RISING.slice(0, i + 1).map((site) => site.plot));
      model?.show([...villageBefore(this.village), ...this.village.filter((site) => standing.has(site.plot))]);
      const { x, z } = placeOf(plot);
      if (i === 0) {
        model?.raise(plot);
        stage.sound("freed");
        stage.sparks.burst(x, 1.2, z, GOLD_LIGHT, 50, 5);
      } else {
        model?.assemble(plot, CASTLE_SECONDS);
      }
    });
    const castle = RISING[RISING.length - 1];
    const done = castle.at + CASTLE_SECONDS;
    const { x, z } = placeOf(castle.plot);
    if (seconds > castle.at && seconds < done && floor(seconds / 0.17) !== floor(before / 0.17)) stage.sound("placed");
    if (isNow(done, seconds, before)) {
      stage.sound("won");
      stage.sparks.burst(x, 1.6, z, GOLD_LIGHT, 80, 7);
    }
    for (let i = 0; i < 6; i++) if (isNow(done + 0.1 + i * 0.26, seconds, before)) stage.fireworks.launch(x + sin(i * 2.2) * 4, z - 2, 6.6 + (i % 3) * 1.1);
    // They go along from the house to the castle, and nobody stands in their way.
    const clearing = { ...CLEARING, x: placeOf(RISING[0].plot).x / 2, wide: 8 };
    const over = min(1, max(0, (seconds - 2) / 1.4));
    this.hosts(seconds, { x: placeOf(RISING[0].plot).x * (1 - over), z: PLACES.home.z }, 2, stage);
    return { shot: this.shot("build", seconds, stage), figures: [], stage: clearing, veil: cutAt(seconds, 0) };
  }

  /** The first wagon to another village, as in the film for it. */
  private trade(seconds: number, before: number, stage: Stage): Frame {
    const last = this.wagon.seconds - 0.01;
    const frame = this.wagon.frame(min(last, seconds), min(last, before), stage);
    const { shot } = this.isCalm ? this.wagon.frame(last, last, { ...stage, creature: () => {} }) : frame;
    return { ...frame, shot: lifted(shot, stage.isUpright) };
  }

  /** The player walks into the other village and meets somebody there. */
  private visit(seconds: number, before: number, stage: Stage): Frame {
    const { x, z } = PLACES.away;
    const meets = 2.2;
    const share = min(1, seconds / meets);
    const own = starred(this.star, { x: x - 0.95 - (1 - share) * 6.2, z }, share < 1 ? PI / 2 : 0.55, actAt(seconds, [[meets + 0.1, "wave"], [meets + 2.1, "jump"], [meets + 3, "jacks"]]), share < 1 ? 2.9 : 0);
    const other: Figure = { ...own, who: -1, look: this.friend, x: x + 0.95, heading: -0.55, speed: 0, act: actAt(seconds, [[0.5, "wave"], [meets + 0.3, "wave"], [meets + 2.2, "jump"], [meets + 3.1, "jacks"]]) };
    if (isNow(meets, seconds, before)) stage.sound("cuddle");
    if (isNow(meets + 2.1, seconds, before)) stage.sound("hop");
    for (let i = 0; i < 6; i++) if (isNow(meets + 0.4 + i * 0.5, seconds, before)) stage.float(["❤️", "👋", "😂"][i % 3], x + sin(i * 2.4) * 1.1, 1.9, z);
    HOSTS.forEach(({ kind, aside }, i) => {
      const y = abs(sin(seconds * 7 + i)) * 0.3;
      stage.creature({ x: x + aside * 1.5, y, z: z - 1.5, scale: 0.75, turn: -aside * 0.2, stride: 0 }, kind);
    });
    return { shot: this.shot("visit", seconds, stage), figures: [own, other], stage: { x, z, wide: 9, deep: 3 }, veil: cutAt(seconds, 0) };
  }

  /** It gets dark in the forest, and something shines out of the ground. */
  private secret(seconds: number, before: number, stage: Stage): Frame {
    const { x, z } = PLACES.forest;
    // Around the hole they bend over it, and look at the player now and then.
    HOSTS.forEach(({ kind }, i) => {
      const angle = PI * 1.5 + (i === 0 ? 0 : i === 1 ? -1.05 : 1.05);
      const isLooking = sin(seconds * 1.6 + i * 2.1) > 0.1;
      const y = abs(sin(seconds * 4 + i)) * 0.09;
      stage.creature({ x: x + sin(angle) * 2.1, y, z: z + cos(angle) * 2.1, scale: 0.9, turn: isLooking ? PI / 2 : angle + PI, stride: 0 }, kind);
    });
    if (floor(seconds / 0.12) !== floor(before / 0.12)) {
      const i = floor(seconds / 0.12);
      stage.sparks.burst(x + sin(i * 1.9) * 0.6, 0.2, z + cos(i * 1.9) * 0.6, GLOW[i % GLOW.length], 3, 3.4);
    }
    ["🤫", "✨", "❓", "✨", "❓"].forEach((sign, i) => {
      if (!isNow(1 + i * 1.1, seconds, before)) return;
      stage.sound("dugFine");
      stage.float(sign, x, 1.4, z + sin(i * 2.4) * 0.8);
    });
    return {
      shot: this.shot("secret", seconds, stage),
      figures: [],
      stage: { x, z, wide: 14, deep: 5 },
      night: min(1, seconds / 1.2),
      veil: cutAt(seconds, 0),
    };
  }

  /** Everybody together, until the player wants to begin. */
  private go(seconds: number, before: number, stage: Stage): Frame {
    const { x, z } = PLACES.home;
    this.hosts(seconds, { x, z }, floor(seconds / 1.4) % HOSTS.length, stage, TOGETHER.hosts);
    const round = seconds % 7;
    const figure = starred(this.star, { x: x + TOGETHER.star, z: z + 0.5 }, 0, actAt(round, [[0.4, "wave"], [2.6, "jump"], [3.6, "dance"]]));
    for (let i = 0; i < 5; i++) if (isNow(0.5 + i * 0.35, seconds, before)) stage.fireworks.launch(x + sin(i * 2.2) * 3.6, z - 7, 6.4 + (i % 3));
    if (isNow(0.4, seconds, before)) {
      stage.sound("won");
      stage.sparks.burst(x, 1.4, z, PINK_LIGHT, 60, 5);
    }
    return { shot: this.shot("go", seconds, stage), figures: [figure], veil: cutAt(seconds, 0) };
  }

  dispose(): void {
    this.hole.dispose();
  }
}
