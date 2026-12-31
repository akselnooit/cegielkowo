import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FightMemory } from "@/components/arena/fight-replay";
import { StrikeShow } from "@/components/arena/strike-show";
import type { Figure } from "@/components/people/people";
import { Sparks } from "@/components/shared/effects";
import { Fireworks } from "@/components/shared/fireworks";
import { PetShapes } from "@/components/village/village-pets";
import { VillageModel } from "@/components/village/village-model";
import { WorldCamera } from "@/components/village/world-camera";
import { BuildingFilm, RealmFilm, TradeFilm, type Frame, type Stage, type WorldFilm } from "@/components/village/world-film";
import { randomLook } from "@/lib/avatar";
import type { Free } from "@/lib/film-shots";
import { fullPrice, placeOf, type Village } from "@/lib/village";
import { measured, wagonRoute } from "@/lib/world";

const free: Free = (_from, _turn, _pitch, most) => most;
const star = { name: "Polana", look: randomLook(3), tool: null };
const DT = 1 / 30;

function stageOf(): Stage & { heard: string[]; creatures: number; bricks: number } {
  const scene = new THREE.Scene();
  const heard: string[] = [];
  const stage = {
    isUpright: true,
    sparks: new Sparks(scene),
    strikes: new StrikeShow(scene),
    fireworks: new Fireworks(scene),
    sound: (type: string) => void heard.push(type),
    creature: () => void stage.creatures++,
    brick: () => void stage.bricks++,
    float: () => {},
    heard,
    creatures: 0,
    bricks: 0,
  };
  return stage;
}

function watched(film: WorldFilm, stage: Stage): Frame[] {
  const frames: Frame[] = [];
  for (let seconds = DT, before = 0; seconds < film.seconds; before = seconds, seconds += DT) frames.push(film.frame(seconds, before, stage));
  return frames;
}

describe("the films of the village", () => {
  it("send the first wagon off, with the player waving, and let it arrive", () => {
    const way = measured(wagonRoute({ slot: 0, plot: 40 }, { slot: 1, plot: 40 }));
    const stage = stageOf();
    const frames = watched(new TradeFilm(way, star, free), stage);
    expect(frames[30].figures.map(({ who }) => who)).toEqual([0]);
    expect(frames.some(({ figures }) => figures[0]?.act?.id === "wave")).toBe(true);
    // The wagon never turns round: that would be a wagon full of bricks on its way home.
    expect(frames.every(({ trip }) => trip!.cycle < 0.5)).toBe(true);
    expect(frames.at(-1)!.sign?.text).toBe("🤝");
    expect(stage.heard).toContain("cuddle");
  });

  it("show both realms with the player and somebody else, whom nobody beats", () => {
    for (const [realm, sign] of [["arena", "⚔️"], ["palace", "👑"]] as const) {
      const frames = watched(new RealmFilm(realm, { x: 0, z: 3.3 }, star, free), stageOf());
      expect(frames[10].figures.length).toBe(1);
      const last = frames.at(-1)!;
      expect(last.figures.length).toBe(2);
      expect(last.figures.every(({ life }) => life === undefined)).toBe(true);
      expect(last.sign?.text).toBe(sign);
      // They come close to each other, but never walk through each other.
      const gaps = frames.filter(({ figures }) => figures.length === 2).map(({ figures: [a, b] }) => Math.hypot(a.x - b.x, a.z - b.z));
      expect(Math.min(...gaps)).toBeGreaterThan(1.2);
      expect(gaps.at(-1)).toBeLessThan(2);
    }
  });

  it("put a building together and leave it as it was", () => {
    const village: Village = [
      { plot: 40, building: "castle", bricks: fullPrice("castle"), gathered: 0 },
      { plot: 42, building: "rocket", bricks: fullPrice("rocket"), gathered: 0 },
    ];
    const scene = new THREE.Scene();
    const model = new VillageModel(scene, new PetShapes(), { x: 0, z: 0 }, false, village);
    /** Every piece of a building that is drawn, whether it stands still or moves. */
    const pieces = () => scene.children.reduce((sum, child) => sum + (child instanceof THREE.InstancedMesh ? child.count : 0), 0);
    const highest = () => {
      const [matrix, at] = [new THREE.Matrix4(), new THREE.Vector3()];
      let high = 0;
      for (const child of scene.children) {
        if (!(child instanceof THREE.InstancedMesh)) continue;
        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, matrix);
          high = Math.max(high, at.setFromMatrixPosition(matrix).y);
        }
      }
      return high;
    };
    const draw = () => model.draw(DT, 0, { add: () => {} } as never, { add: () => {} } as never, () => false);
    draw();
    const [all, tall] = [pieces(), highest()];
    for (const [id, plot] of [["castle", 40], ["rocket", 42]] as const) {
      const film = new BuildingFilm(id, model, plot, placeOf(plot), 4, star, free);
      const stage = stageOf();
      const [counts, heights]: [number[], number[]] = [[], []];
      for (let seconds = DT, before = 0; seconds < film.seconds; before = seconds, seconds += DT) {
        film.frame(seconds, before, stage);
        draw();
        counts.push(pieces());
        heights.push(highest());
      }
      expect(counts[2], id).toBeLessThan(all);
      expect(counts.at(-1), id).toBe(all);
      if (id === "rocket") expect(Math.max(...heights)).toBeGreaterThan(tall + 10);
      expect(heights.at(-1)).toBeCloseTo(tall, 1);
      expect(stage.heard).toContain("placed");
    }
    // Also when somebody does not watch until the end.
    model.assemble(40, 3);
    draw();
    expect(pieces()).toBeLessThan(all);
    model.settle();
    draw();
    expect(pieces()).toBe(all);
  });
});

describe("the camera of the world", () => {
  it("comes back after a film to where the player was", () => {
    const view = new WorldCamera();
    view.resize(375, 812);
    view.setWorld([{ x: 0, z: 0 }, { x: 92.4, z: 0 }]);
    view.frame({ x: 0, z: 0 }, [40, 41]);
    view.update(1);
    const before = view.camera.position.clone();
    const { distance } = view.view;
    view.show({ eye: { x: 90, y: 5, z: 12 }, look: { x: 92, y: 1, z: 0 }, fov: 56 }, DT, true);
    expect(view.camera.position.x).toBeCloseTo(90);
    // What is drawn is what the film shows.
    expect(view.view.x).toBeCloseTo(92);
    view.release();
    for (let i = 0; i < 40; i++) view.update(DT);
    expect(view.camera.position.distanceTo(before)).toBeLessThan(0.05);
    expect(view.view.distance).toBeCloseTo(distance);
  });
});

describe("a fight once more", () => {
  const figure = (who: number, more: Partial<Figure> = {}): Figure => ({ who, name: "", look: star.look, x: who * 1.5, z: 0, heading: 0, speed: 0, act: null, emote: null, life: 100, ...more });

  /** Four seconds of a fight in which number 1 is beaten after three. Returns the replay, if there is one. */
  function fought(others: readonly Figure[] = [], own: Partial<Figure> = {}) {
    const memory = new FightMemory();
    const struck: number[] = [];
    let replay = null;
    for (let at = 0; at < 4.5 && !replay; at += DT) {
      if (at >= 3 && at < 3 + DT) {
        memory.note(at, () => struck.push(at));
        memory.hasBeaten(1, at);
      }
      const act = at > 2.8 && at < 3.3 ? { id: "sword" as const, seconds: at - 2.8 } : null;
      replay = memory.watch(at, [figure(0, { act, x: at * 0.1, ...own }), figure(1, { life: at >= 3 ? 0 : 20 }), ...others], true, free);
    }
    return { replay, struck };
  }

  it("shows what the player has done, with the last strike in it", () => {
    const { replay, struck } = fought();
    expect(replay).not.toBeNull();
    const lives: (number | null | undefined)[] = [];
    const acts = new Set<string | undefined>();
    let x = -Infinity;
    for (let seconds = DT, before = 0; seconds < replay!.seconds; before = seconds, seconds += DT) {
      const { figures } = replay!.frame(seconds, before);
      lives.push(figures[1].life);
      acts.add(figures[0].act?.id);
      expect(figures[0].x).toBeGreaterThanOrEqual(x);
      x = figures[0].x;
    }
    expect([lives[0], lives.at(-1)]).toEqual([20, 0]);
    expect(acts).toContain("sword");
    expect(struck.length).toBe(1);
  });

  it("does not take the game away from somebody who is in danger", () => {
    expect(fought([figure(2, { x: 5, kin: true })]).replay).toBeNull();
    expect(fought([], { life: 0 }).replay).toBeNull();
    // Far away, a ghost, or nobody who fights.
    expect(fought([figure(2, { x: 40, kin: true })]).replay).not.toBeNull();
    expect(fought([figure(2, { x: 5, kin: true, life: 0 })]).replay).not.toBeNull();
    expect(fought([figure(2, { x: 5 })]).replay).not.toBeNull();
  });
});
