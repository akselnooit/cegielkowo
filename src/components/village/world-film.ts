import type { StrikeShow } from "@/components/arena/strike-show";
import type { Tool } from "@/components/people/avatar-model";
import type { Figure } from "@/components/people/people";
import { GOLD_LIGHT, PINK_LIGHT } from "@/components/village/film-lights";
import type { Fireworks } from "@/components/shared/fireworks";
import type { Sparks } from "@/components/shared/effects";
import type { Pose } from "@/components/shared/part-batch";
import type { VillageModel } from "@/components/village/village-model";
import type { Trip } from "@/components/village/wagons";
import { randomLook, type Look } from "@/lib/avatar";
import { ACT_SECONDS, type MoveId } from "@/lib/avatar-moves";
import { BUILDING, MARKET, REALM_SCENES, TRADE_SCENES, buildingShot, forestRoad, openTurn, realmShot, tradeShot, wagonAt, type Free, type Shot } from "@/lib/film-shots";
import { FILM_SECONDS, type FilmId } from "@/lib/films";
import type { OtherRealm } from "@/lib/realms";
import { placeAlong, type Point, type Way } from "@/lib/world";

/** What a film may use of the world it plays in. */
export interface Stage {
  /** Higher than wide, as a phone in the hand. */
  isUpright: boolean;
  sparks: Sparks;
  strikes: StrikeShow;
  fireworks: Fireworks;
  sound: (type: string) => void;
  /** Adds a creature to this picture; `kind` is its colour. */
  creature: (pose: Pose, kind: number) => void;
  /** Adds a brick to this picture. */
  brick: (x: number, y: number, z: number, turn: number) => void;
  /** A little picture that rises from a place and fades. */
  float: (text: string, x: number, y: number, z: number) => void;
}

/** One picture of a film. */
export interface Frame {
  shot: Shot;
  figures: readonly Figure[];
  /** The one wagon in the picture, or null for none; otherwise they drive as always. */
  trip?: Trip | null;
  /** Where nobody else may walk, or they would stand in front of the camera: a place and how far around it. */
  stage?: Point & { wide: number; deep: number };
  /** From one scene to the next: 1 covers everything. */
  veil?: number;
  /** How dark it is: 1 is the middle of the night. */
  night?: number;
  /** A big picture in the upper half, and how much of its size it has. */
  sign?: { text: string; size: number };
}

/** A little film that is played in the world itself, with the village as it is. */
export interface WorldFilm {
  readonly id: FilmId;
  readonly seconds: number;
  /** Begins somewhere else than where the player looks, so the camera does not fly there. */
  readonly isElsewhere: boolean;
  /** `before` is the moment of the last picture; what happens in between happens now. */
  frame(seconds: number, before: number, stage: Stage): Frame;
}

/** The player as they are seen in a film. */
export interface Star {
  name: string;
  look: Look;
  tool: Tool | null;
}

const CUT_SECONDS = 0.24;
/** Covers the moment in which one scene becomes another one. */
export const cutAt = (seconds: number, ...cuts: number[]) => Math.max(0, ...cuts.map((cut) => 1 - Math.abs(seconds - cut) / CUT_SECONDS));
export const isNow = (at: number, seconds: number, before: number) => before < at && seconds >= at;

/** What a figure does at a moment, from a list of when it begins with what. */
export function actAt(seconds: number, plan: readonly (readonly [from: number, id: MoveId])[]): Figure["act"] {
  const now = plan.findLast(([from, id]) => seconds >= from && seconds < from + ACT_SECONDS[id]);
  return now ? { id: now[1], seconds: seconds - now[0] } : null;
}

export const starred = ({ name, look, tool }: Star, { x, z }: Point, heading: number, act: Figure["act"], speed = 0): Figure => ({ who: 0, name, look, tool, x, z, heading, act, speed, emote: null });

/** Something big appears: it comes up quickly, gets a little too big and then stays as it is. */
export function popped(seconds: number): number {
  if (seconds <= 0) return 0;
  const t = Math.min(1, seconds / 0.45);
  return 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
}

/** The first wagon to another village: past the player who waves, through the forest, and to the other market. */
export class TradeFilm implements WorldFilm {
  readonly id = "trade";
  readonly seconds = FILM_SECONDS.trade;
  readonly isElsewhere = true;
  private readonly forest: number;
  private readonly turns: { home: number; away: number };

  constructor(
    private readonly way: Way,
    private readonly star: Star,
    free: Free
  ) {
    this.forest = forestRoad(way);
    // Where the wagon is at the beginning and at the end of both scenes.
    const from = (...moments: number[]) => {
      const places = moments.map((seconds) => ({ ...placeAlong(way, wagonAt(way, this.forest, seconds) / way.length), y: 1 }));
      return openTurn(places, MARKET.pitch, MARKET.distance, free);
    };
    this.turns = { home: from(0, TRADE_SCENES.drives - 0.3), away: from(TRADE_SCENES.stands) };
  }

  frame(seconds: number, before: number, stage: Stage): Frame {
    const { way, forest, star } = this;
    const { drives, arrives, stands } = TRADE_SCENES;
    const [start, end] = [way.points[0], way.points[way.points.length - 1]];
    const isLeaving = seconds < drives;
    if (isNow(0.7, seconds, before)) {
      stage.sound("freed");
      stage.sparks.burst(start.x, 0.7, start.z, GOLD_LIGHT, 26, 4);
    }
    if (isNow(drives, seconds, before)) stage.sound("flew");
    if (isNow(stands, seconds, before)) {
      stage.sound("cuddle");
      stage.sparks.burst(end.x, 1, end.z, PINK_LIGHT, 60, 6);
    }
    [0, 0.35, 0.7].forEach((later, i) => {
      if (isNow(stands - 0.3 + later, seconds, before)) stage.fireworks.launch(end.x + (i - 1) * 3.4, end.z - 4, 6.4 + (i % 2) * 1.2);
    });
    // Everybody at both markets is happy about it; those at the other one hop when the wagon is there.
    const at = isLeaving ? start : end;
    if (isLeaving || seconds >= arrives) {
      for (let i = 0; i < 6; i++) {
        const angle = (i / 5 - 0.5) * 2.6 + Math.PI;
        const isJoyful = isLeaving ? seconds > 0.7 : seconds > stands - 0.4;
        const y = isJoyful ? Math.abs(Math.sin(seconds * 8 + i)) * 0.42 : 0;
        const pose = { x: at.x + Math.sin(angle) * 2.5, y, z: at.z + Math.cos(angle) * 1.05, scale: 0.72, turn: Math.sin(seconds * 3 + i) * 0.5, stride: 0 };
        stage.creature(pose, i);
      }
    }
    const share = wagonAt(way, forest, seconds) / way.length;
    return {
      shot: tradeShot(way, forest, this.turns, seconds, stage.isUpright),
      figures: isLeaving ? [starred(star, { x: start.x - 1.5, z: start.z + 0.5 }, 0.35, actAt(seconds, [[0.3, "jump"], [1.1, "wave"]]))] : [],
      trip: { way, cycle: Math.min(0.4999, share / 2), puller: 1 },
      veil: cutAt(seconds, 0, drives, arrives),
      sign: seconds > stands ? { text: "🤝", size: popped(seconds - stands) } : undefined,
    };
  }
}

/** So long the pieces of a building fly to their places, and for a rocket when it takes off and is back again. */
const PUTTING = { castle: 3.2, rocket: 2.2, built: 1.9 } as const;
const FLIGHT = { from: 2.9, long: 4.2, high: 17 };

/** A building puts itself together, piece by piece from the bottom to the top. */
export class BuildingFilm implements WorldFilm {
  readonly seconds: number;
  readonly isElsewhere = false;
  private readonly turn: number;

  constructor(
    readonly id: "castle" | "rocket" | "built",
    private readonly model: VillageModel,
    private readonly plot: number,
    /** The middle of the building in the world, and how high it is. */
    private readonly place: Point,
    private readonly tall: number,
    private readonly star: Star,
    free: Free
  ) {
    this.seconds = FILM_SECONDS[id];
    this.turn = openTurn([{ ...place, y: 1 }], BUILDING.pitch, BUILDING.distance, free);
  }

  frame(seconds: number, before: number, stage: Stage): Frame {
    const { id, model, plot, tall, star } = this;
    const { x, z } = this.place;
    const done = PUTTING[id];
    if (before === 0) model.assemble(plot, done);
    if (seconds < done && Math.floor(seconds / 0.17) !== Math.floor(before / 0.17)) stage.sound("placed");
    if (isNow(done, seconds, before)) {
      stage.sound("won");
      stage.sparks.burst(x, 1.4, z, GOLD_LIGHT, 90, 7);
    }
    if (id !== "rocket") {
      const rockets = id === "castle" ? 8 : 3;
      for (let i = 0; i < rockets; i++) {
        if (isNow(done + 0.1 + i * 0.27, seconds, before)) stage.fireworks.launch(x + Math.sin(i * 2.2) * 4.4, z - 1.5 + Math.cos(i * 2.2) * 2.2, tall + 3.2 + (i % 3) * 1.1);
      }
    }
    if (id === "rocket") this.fly(seconds, before, stage);
    // On the path in front, and to the left and right of it.
    const party = id === "castle" ? 8 : 5;
    for (let i = 0; i < party; i++) {
      const side = i - (party - 1) / 2;
      const y = seconds > done ? Math.abs(Math.sin(seconds * 8.5 + i * 0.8)) * 0.45 : 0;
      stage.creature({ x: x + side * 0.85 + (side > 0 ? 0.6 : -0.6), y, z: z + 3.25 + (i % 2) * 0.35, scale: 0.68, turn: Math.PI + side * 0.16, stride: 0 }, i);
    }
    const acts = actAt(seconds, [[0.4, "wave"], [done, "jump"], [done + 0.85, "jacks"]]);
    return {
      shot: this.shotAt(seconds, stage.isUpright),
      figures: [starred(star, { x, z: z + 3.35 }, seconds > done ? 0 : Math.PI, acts)],
      sign: id === "castle" && seconds > done + 0.3 ? { text: "👑", size: popped(seconds - done - 0.3) } : undefined,
    };
  }

  /** How high the rocket is at a moment of the film. */
  private highAt(seconds: number): number {
    const share = Math.min(1, Math.max(0, (seconds - FLIGHT.from) / FLIGHT.long));
    return Math.sin(share * Math.PI) ** 2 * FLIGHT.high;
  }

  /** The rocket goes up and comes back, because it belongs to the village. */
  private fly(seconds: number, before: number, stage: Stage): void {
    const { x, z } = this.place;
    const high = this.highAt(seconds);
    this.model.lift(this.plot, high);
    if (isNow(FLIGHT.from - 0.3, seconds, before)) stage.sound("launched");
    if (isNow(FLIGHT.from, seconds, before)) stage.sound("flew");
    if (isNow(FLIGHT.from + FLIGHT.long, seconds, before)) {
      stage.sound("landed");
      stage.sparks.burst(x, 0.3, z, GOLD_LIGHT, 50, 5);
    }
    const isBurning = seconds > FLIGHT.from - 0.35 && seconds < FLIGHT.from + FLIGHT.long;
    // On the way down it burns below itself, or it would fly through its own sparks.
    const isRising = seconds < FLIGHT.from + FLIGHT.long / 2;
    if (isBurning) stage.sparks.burst(x, Math.max(0.3, high + (isRising ? 0.2 : -1.6)), z, GOLD_LIGHT, 3, 1.3);
  }

  private shotAt(seconds: number, isUpright: boolean): Shot {
    const shot = buildingShot(this.place, this.tall, this.turn, seconds / this.seconds, isUpright);
    if (this.id !== "rocket") return shot;
    // One looks after the rocket, but the village stays in the picture.
    const high = this.highAt(seconds);
    const { eye, look } = shot;
    return { ...shot, eye: { ...eye, y: eye.y - high * 0.12 }, look: { ...look, y: look.y + high * 0.84 } };
  }
}

interface Script {
  sign: string;
  /** What the two of them do; the seconds count from the beginning. */
  star: readonly (readonly [number, MoveId])[];
  other: readonly (readonly [number, MoveId])[];
  /** What is behind the player when they see themselves for the first time. */
  begin: (at: Point, stage: Stage) => void;
  meet: (at: Point, stage: Stage) => void;
  /** Goes on after they have met, `i` times. */
  more: (at: Point, i: number, stage: Stage) => void;
}

const { clashes } = REALM_SCENES;
const SCRIPTS: Record<OtherRealm, Script> = {
  // Two heroes run towards each other, and their swords meet. Nobody is beaten.
  arena: {
    sign: "⚔️",
    star: [[1.1, "storm"], [clashes - 0.24, "sword"], [clashes + 0.5, "spin"], [clashes + 1.4, "jump"]],
    other: [[clashes - 0.24, "sword"], [clashes + 0.5, "spin"], [clashes + 1.4, "jump"]],
    begin: (at, { strikes, sound }) => {
      strikes.show("storm", { ...at, heading: Math.PI / 2 }, []);
      sound("storm");
    },
    meet: ({ x, z }, { sparks, strikes, sound }) => {
      sparks.burst(x, 1, z, GOLD_LIGHT, 70, 6);
      strikes.show("leap", { x, z, heading: 0 }, []);
      sound("clashed");
    },
    more: ({ x, z }, i, { sparks, strikes, sound }) => {
      if (i > 0) return;
      strikes.show("spin", { x: x - 0.8, z, heading: 0 }, []);
      strikes.show("spin", { x: x + 0.8, z, heading: 0 }, []);
      sparks.burst(x, 1.1, z, GOLD_LIGHT, 40, 5);
      sound("spin");
    },
  },
  palace: {
    sign: "👑",
    star: [[0.5, "twirl"], [clashes - 0.4, "bow"], [clashes + 1.75, "twirl"]],
    other: [[clashes - 0.4, "bow"], [clashes + 1.75, "twirl"]],
    begin: ({ x, z }, { sparks, sound }) => {
      sparks.burst(x, 1.4, z, PINK_LIGHT, 60, 4);
      sound("dugFine");
    },
    meet: ({ x, z }, { sparks, sound }) => {
      sparks.burst(x, 1.2, z, PINK_LIGHT, 70, 5);
      sound("cuddle");
    },
    more: ({ x, z }, i, { fireworks }) => fireworks.launch(x + Math.sin(i * 2.2) * 4, z - 6, 4.6 + (i % 3) * 0.5),
  },
};
const MORE = { count: 5, pause: 0.32 };
/** They stand so far from the middle of the path when they come into the picture, and when they meet. */
const APART = { far: 4.6, near: 0.72 };

/** The first look at a realm: oneself as somebody of that realm, and somebody else whom one meets there. */
export class RealmFilm implements WorldFilm {
  readonly seconds: number;
  readonly isElsewhere = true;
  private readonly rival: Look;
  private readonly turn: number;

  constructor(
    readonly id: OtherRealm,
    /** On the path in front of the building that leads there. */
    private readonly place: Point,
    private readonly star: Star,
    free: Free
  ) {
    this.seconds = FILM_SECONDS[id];
    this.turn = openTurn([-1.5, 1.5].map((aside) => ({ x: place.x + aside, y: 1, z: place.z })), MARKET.pitch, MARKET.distance, free);
    // Anybody but the player.
    this.rival = randomLook(star.look.hat * 31 + star.look.outfit * 7 + 5);
  }

  frame(seconds: number, before: number, stage: Stage): Frame {
    const { id, place, star, rival } = this;
    const { x, z } = place;
    const script = SCRIPTS[id];
    const { meets } = REALM_SCENES;
    if (isNow(1.15, seconds, before)) script.begin(place, stage);
    if (isNow(clashes, seconds, before)) script.meet(place, stage);
    for (let i = 0; i < MORE.count; i++) if (isNow(clashes + 0.6 + i * MORE.pause, seconds, before)) script.more(place, i, stage);
    const isAlone = seconds < meets;
    const share = Math.min(1, Math.max(0, (seconds - meets - 0.2) / (clashes - 0.15 - meets - 0.2)));
    const away = isAlone ? 0 : APART.far + (APART.near - APART.far) * share;
    const speed = share > 0 && share < 1 ? 3.6 : 0;
    const own = starred(star, { x: x - away, z }, Math.PI / 2, actAt(seconds, script.star), speed);
    const other: Figure = { ...own, who: -1, name: "", look: rival, x: x + away, heading: -Math.PI / 2, act: actAt(seconds, script.other) };
    return {
      shot: realmShot(place, this.turn, seconds, this.seconds, stage.isUpright),
      figures: isAlone ? [own] : [own, other],
      stage: { x, z, wide: 17, deep: 4.2 },
      veil: cutAt(seconds, 0, meets),
      sign: seconds > clashes + 0.7 ? { text: script.sign, size: popped(seconds - clashes - 0.7) } : undefined,
    };
  }
}
