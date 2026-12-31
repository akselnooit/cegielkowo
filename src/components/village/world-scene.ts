import * as THREE from "three";
import { FightMemory } from "@/components/arena/fight-replay";
import { StrikeShow } from "@/components/arena/strike-show";
import { HEAD_TOP, type Tool } from "@/components/people/avatar-model";
import { People, type Figure } from "@/components/people/people";
import { Walker } from "@/components/people/walker";
import { CREATURE_COLORS, CreatureBatch } from "@/components/shared/creature-figure";
import { LabelLayer, Sparks, type ScreenPoint } from "@/components/shared/effects";
import { Fireworks } from "@/components/shared/fireworks";
import { PartBatch } from "@/components/shared/part-batch";
import { color, hue, themed } from "@/components/theme/theme";
import { MapBuildings } from "@/components/village/map-buildings";
import { MineWalk, frontOf, isNearDoor, mineDoor } from "@/components/village/mine-walk";
import { villageObstacles } from "@/components/village/obstacles";
import { Sky } from "@/components/village/sky";
import { PetShapes } from "@/components/village/village-pets";
import { LOADS, MOST_VISITED, VillageModel } from "@/components/village/village-model";
import { MOST_WAGONS, Wagons, type Trip } from "@/components/village/wagons";
import { WorldCamera } from "@/components/village/world-camera";
import { BuildingFilm, RealmFilm, TradeFilm, type Frame, type Stage, type Star, type WorldFilm } from "@/components/village/world-film";
import { WelcomeFilm } from "@/components/village/welcome-film";
import { MEADOW, WorldGround } from "@/components/village/world-ground";
import type { Look } from "@/lib/avatar";
import { MEETING } from "@/lib/ball";
import { FULL_LIFE, reached, type AttackId } from "@/lib/duel";
import type { Free } from "@/lib/film-shots";
import { FILM_HURRY, filmOfBuilding, type FilmId } from "@/lib/films";
import type { Hit, Step } from "@/lib/live";
import { GATES, type OtherRealm } from "@/lib/realms";
import { arrivalAt } from "@/lib/travel";
import { TRIP_SECONDS, inStore, settled, tripsMade } from "@/lib/trade";
import {
  PLOT_GAP,
  WORTH_COLLECTING,
  construction,
  floorOf,
  placeOf,
  plotAt,
  resourceOf,
  type BuildingId,
  type Resource,
  type Site,
  type Village,
} from "@/lib/village";
import { MOST_VILLAGERS } from "@/lib/village-people";
import { clearSight, turnBetween, type Obstacle } from "@/lib/walking";
import {
  VILLAGE_EDGE,
  WORLD_GAP,
  cellAt,
  cellOf,
  measured,
  middleOf,
  roadsFor,
  wagonRoute,
  type Cell,
  type Point,
  type Road,
  type Way,
} from "@/lib/world";
import type { Home, Neighbour } from "@/lib/world-view";

/** Pixels for one unit of the ground from which on a village is drawn in full and not as on a map. */
const FULL_VIEW = 5.2;
/** From here on there is room for the signs over the buildings, and for what the creatures think. */
const ROOM_FOR_SIGNS = 11;
const ROOM_FOR_THOUGHTS = 30;
/** How strong the light is by day, and how much of it is gone at night. */
const LIGHT = { sun: 2.1, sky: 1.9, night: 0.86 };
/** Villages drawn in full besides the own one; each costs time. */
const MOST_FULL = 6;
const GOLD = color(0xf0b32e);
const STRUCK = new THREE.Color(0xff7a59);
/** On the map a wagon would be a dot, so it is never drawn shorter than this many pixels. */
const WAGON_PIXELS = 15;
const WAGON_LENGTH = 3.4;
/** Visitors are small, so from above they are drawn at least this tall. */
const FIGURE_PIXELS = 24;
/** Names of others are shown up to this distance on foot. */
const NAME_DISTANCE = 45;
/** For so many seconds the eye stays on somebody whom the player wants to see. */
const SPOT_SECONDS = 6;
const SPOT_DISTANCE = 20;
/** What is this close to the middle of a plot stands on it. */
const ON_THE_PLOT = 2.4;
/** Roofs are in nobody's way on foot, but a camera has to look past them: how far they stand out, and how high they are. */
const EAVES = 0.35;
const ROOF = 0.9;

/** What the creatures of the other styles dream of, wherever they stand. */
const DREAMS = themed([], ["💖", "👑", "🎀", "👛", "💄", "👠", "🦄", "💎", "🌸"], ["⚔️", "🛡️", "💎", "🔮", "🐉", "🏹", "📜", "🔥", "⚡"]);

/** What the creatures think of in front of a building. */
const THOUGHTS: Record<BuildingId, string> = {
  garden: "🌸",
  trees: "🍄",
  pond: "🦆",
  petfarm: "🐶",
  brickworks: "🧱",
  icecream: "🍦",
  mine: "⛏️",
  treehouse: "🐿️",
  bakery: "🥐",
  school: "📚",
  lighthouse: "⛵",
  ferriswheel: "🎡",
  rocket: "🚀",
  cottage: "💤",
  cabin: "🍲",
  farm: "🥕",
  market: "🍎",
  fountain: "💦",
  playground: "🎈",
  mill: "🌾",
  tower: "🔭",
  palace: "🎶",
  barracks: "🛡️",
  castle: "👑",
};

/** How high buildings are at each of their steps, more or less: high enough for the camera of a film. */
const tallOf = (floor: number) => 1.6 + floor * 0.45;

/** How far the stick goes, in pixels. */
export const STICK_RADIUS = 58;

/** What a finger has touched. */
export type Touched = { kind: "plot"; plot: number } | { kind: "village"; id: number };

interface Settlement {
  id: number;
  name: string;
  middle: Point;
  cell: Cell;
  village: Village;
  partners: number[];
  market: Site | null;
}

/** A village one can jump to. */
export interface Destination {
  id: number;
  name: string;
  village: Village;
  /** Others who are there on foot right now. */
  people: number;
}

const keyOf = ({ column, row }: Cell) => `${column}/${row}`;

/** The whole world: the village of the player in the middle of it, all others around, and the trade between them. */
export class WorldScene {
  readonly view = new WorldCamera();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(hue(0xfff1d6), LIGHT.sun);
  private readonly daylight = new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), LIGHT.sky);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly ground: WorldGround;
  private readonly map: MapBuildings;
  private readonly creatures: CreatureBatch;
  private readonly loads: PartBatch;
  private readonly load = new THREE.Matrix4();
  private readonly wagons: Wagons;
  private readonly shapes = new PetShapes();
  private readonly people: People;
  private readonly sky: Sky;
  private readonly models = new Map<number, VillageModel>();
  private readonly disposables: { dispose(): void }[] = [];

  private home: Home | null = null;
  private neighbours: readonly Neighbour[] = [];
  private settlements: Settlement[] = [];
  private byCell = new Map<string, Settlement>();
  private roads: Road[] = [];
  private readonly ways = new Map<string, Way>();
  /** What the ground and the map show now; both are written anew only when this changes. */
  private laid = "";
  private mapped = "";
  private stored = 0;
  /** Where the bubbles and the name plates are on the screen; children touch those themselves. */
  private plates: { touched: Touched; x: number; y: number; width: number; height: number }[] = [];
  private clock = 0;
  /** The figure of the player, while it walks through the world. */
  walker: Walker | null = null;
  /** The middle of the stick under the finger, while there is one. */
  stickAt: { x: number; y: number } | null = null;
  private readonly walls = new Map<string, Obstacle[]>();
  /** Somebody on foot whom the eye follows for a moment. */
  private spotted: { who: number; left: number } | null = null;
  private readonly strikes: StrikeShow;
  private readonly fireworks: Fireworks;
  /** The film that is shown right now, how far it is, and what happens after it. */
  private film: { play: (seconds: number, before: number, dt: number) => Frame; id: FilmId; seconds: number; long: number; isElsewhere: boolean; onDone: () => void } | null = null;
  /** Whoever holds the button in a film wants to go on. */
  isHurried = false;
  private readonly fights = new FightMemory();
  /** For the sounds of a film, see `game-sounds.ts`. */
  onSound: (type: string) => void = () => {};
  /** Where the figure was when the player began to look from above. */
  private left: Step | null = null;
  /** The figure is on its way into a mine and does not listen to anybody. */
  private mineWalk: MineWalk | null = null;
  /**
   * For a princess on foot: the villages of the other princesses. An arrow points to the closest one who is
   * on foot, or else to the closest of these villages. Null when nobody is looked for.
   */
  seeking: readonly number[] | null = null;

  constructor(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement) {
    this.labels = new LabelLayer(labelCanvas, this.view.camera);
    this.renderer = this.keep(new THREE.WebGLRenderer({ canvas, antialias: true }));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(this.daylight);
    this.keep(this.sun);
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.002;
    this.sun.shadow.camera.far = 260;
    this.scene.add(this.sun, this.sun.target);
    this.ground = this.keep(new WorldGround(this.scene));
    this.map = this.keep(new MapBuildings(this.scene));
    this.sparks = this.keep(new Sparks(this.scene));
    this.creatures = this.keep(
      new CreatureBatch(this.scene, MOST_VILLAGERS + MOST_FULL * MOST_VISITED + MOST_WAGONS)
    );
    this.loads = this.keep(new PartBatch(new THREE.BoxGeometry(0.62, 0.3, 0.4), new THREE.MeshLambertMaterial(), 150));
    this.scene.add(this.loads.mesh);
    this.wagons = this.keep(new Wagons(this.scene));
    this.people = this.keep(new People(this.scene));
    this.strikes = this.keep(new StrikeShow(this.scene));
    this.fireworks = this.keep(new Fireworks(this.scene));
    this.sky = this.keep(new Sky(this.scene, MEADOW));
    this.keep(this.shapes);
  }

  private keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const ratio = Math.min(2, pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.labels.resize(width, height, ratio);
    this.view.resize(width, height);
  }

  /** The eye is close to the ground: on foot, or in a film. */
  private get isLow(): boolean {
    return this.walker !== null || this.film !== null;
  }

  private get isFull(): boolean {
    return this.isLow || this.view.scale >= FULL_VIEW;
  }

  // What there is in the world ---------------------------------------------------------------------------

  /** Takes over what is new in the world. Cheap when nothing has changed. */
  show(home: Home, neighbours: readonly Neighbour[]): void {
    if (home === this.home && neighbours === this.neighbours) return;
    const first = !this.home;
    this.home = home;
    this.neighbours = neighbours;
    this.settlements = [home, ...neighbours].map(({ id, name, slot, village, partners }) => ({
      id,
      name,
      middle: middleOf(slot),
      cell: cellOf(slot),
      village,
      partners,
      market: village.find((site) => site.building === "market" && floorOf(site) > 0) ?? null,
    }));
    this.byCell = new Map(this.settlements.map((settlement) => [keyOf(settlement.cell), settlement]));
    const slots = new Map([home, ...neighbours].map(({ id, slot }) => [id, slot]));
    this.roads = roadsFor(
      [...slots.values()],
      [home, ...neighbours].flatMap(({ id, partners }) =>
        partners.filter((other) => id < other && slots.has(other)).map((other) => [slots.get(id)!, slots.get(other)!] as const)
      )
    );
    this.ways.clear();
    for (const { id, slot, partners, village } of [home, ...neighbours]) {
      const plot = village.find((site) => site.building === "market")?.plot;
      for (const other of partners) {
        const partner = this.settlements.find((settlement) => settlement.id === other);
        if (plot === undefined || !partner?.market) continue;
        this.ways.set(
          `${id}/${other}`,
          measured(wagonRoute({ slot, plot }, { slot: slots.get(other)!, plot: partner.market.plot }))
        );
      }
    }
    this.laid = this.mapped = "";
    this.walls.clear();
    this.view.setWorld(this.settlements.map(({ middle }) => middle));
    if (first) this.view.frame(middleOf(home.slot), home.village.map(({ plot }) => plot));
    for (const [id, model] of this.models) {
      const settlement = this.settlements.find((item) => item.id === id);
      if (settlement && (id === home.id || settlement.village.length === model.village.length)) {
        if (settlement.village !== model.village) model.show(settlement.village);
      } else {
        this.forgetModel(id);
      }
    }
  }

  private forgetModel(id: number): void {
    this.models.get(id)?.dispose();
    this.models.delete(id);
  }

  private get ownMiddle(): Point {
    return middleOf(this.home?.slot ?? 0);
  }

  /** The village the player looks at, or null on the map and in the middle of the forest. */
  lookedAt(): number | null {
    if (!this.isFull) return null;
    const settlement = this.byCell.get(keyOf(cellAt(this.view.view)));
    if (!settlement) return null;
    const { x, z } = this.view.view;
    const away = Math.max(Math.abs(x - settlement.middle.x), Math.abs(z - settlement.middle.z));
    return away < VILLAGE_EDGE + 6 ? settlement.id : null;
  }

  /** How many others walk through the village of the player right now. */
  visitorsAtHome(others: readonly Figure[]): number {
    const { x, z } = this.ownMiddle;
    return others.filter((other) => Math.max(Math.abs(other.x - x), Math.abs(other.z - z)) < VILLAGE_EDGE + 3).length;
  }

  // Moving around ----------------------------------------------------------------------------------------

  goHome(): void {
    this.forgetSpotted();
    this.view.flyTo(this.ownMiddle, this.view.villageDistance * 0.8);
  }

  visit(id: number): void {
    this.forgetSpotted();
    const settlement = this.settlements.find((item) => item.id === id);
    if (settlement) this.view.flyTo(settlement.middle, this.view.villageDistance * 0.7);
  }

  /** Flies to somebody on foot and stays with them for a moment. False when they are not there any more. */
  spot(who: number, others: readonly Figure[]): boolean {
    if (!others.some((other) => other.who === who)) return false;
    this.spotted = { who, left: SPOT_SECONDS };
    return true;
  }

  /** The player looks around by themselves again. */
  forgetSpotted(): void {
    this.spotted = null;
  }

  private followSpotted(others: readonly Figure[], dt: number): void {
    if (!this.spotted) return;
    const figure = others.find(({ who }) => who === this.spotted!.who);
    this.spotted.left -= dt;
    if (figure && this.spotted.left > 0) this.view.flyTo(figure, SPOT_DISTANCE);
    else this.spotted = null;
  }

  /** Rises until the neighbours are in sight. */
  openMap(): void {
    this.forgetSpotted();
    const { x, z } = this.ownMiddle;
    this.view.flyTo({ x, z }, Math.max(this.view.villageDistance * 2.4, this.view.farthest * 0.45));
  }

  /**
   * The figure of the player goes out into its own village; to all others it has to walk or jump. After a
   * look from above it goes on from where it was, unless it is wanted at home.
   */
  startWalk(name: string, look: Look, tool: Tool | null, isWantedHome: boolean): void {
    this.walker = new Walker((!isWantedHome && this.left) || arrivalAt(this.ownMiddle), name, look);
    this.walker.tool = tool;
    this.sky.show(true);
  }

  /** The door of the mine right beside the figure, or null. */
  mineAhead(): Point | null {
    const { walker } = this;
    const settlement = walker && this.byCell.get(keyOf(cellAt(walker)));
    const door = settlement ? mineDoor(settlement.village, settlement.middle) : null;
    return walker && door && isNearDoor(walker, door) ? door : null;
  }

  /** The figure walks into the mine beside it, or into the one at home for somebody who looks from above. */
  enterMine(name: string, look: Look, tool: Tool | null, onInside: () => void): void {
    const door = this.mineAhead() ?? (this.home && mineDoor(this.home.village, this.ownMiddle));
    if (!door || this.mineWalk) return;
    const isSudden = this.walker === null;
    if (isSudden) {
      this.walker = new Walker(frontOf(door), name, look);
      this.walker.tool = tool;
      this.sky.show(true);
    }
    this.mineWalk = new MineWalk(door, onInside, isSudden);
  }

  /** Every village the figure can jump to, its own first and then the closest. */
  destinations(others: readonly Figure[]): Destination[] {
    const { walker } = this;
    if (!walker) return [];
    const inside = (place: Point, middle: Point) => Math.max(Math.abs(place.x - middle.x), Math.abs(place.z - middle.z)) < VILLAGE_EDGE + 3;
    const away = ({ id, middle }: Settlement) => (id === this.home?.id ? -1 : Math.hypot(middle.x - walker.x, middle.z - walker.z));
    return this.settlements
      .filter(({ middle }) => !inside(walker, middle))
      .sort((a, b) => away(a) - away(b))
      .map(({ id, name, village, middle }) => ({ id, name, village, people: others.filter((other) => inside(other, middle)).length }));
  }

  jumpTo(villageId: number): void {
    const settlement = this.settlements.find(({ id }) => id === villageId);
    if (!this.walker || !settlement) return;
    this.sparks.burst(this.walker.x, 1, this.walker.z, GOLD, 40, 5);
    this.walker.jump(arrivalAt(settlement.middle, Math.random()));
    this.sparks.burst(this.walker.x, 1, this.walker.z, GOLD, 60, 6);
  }

  /** The figure of the player attacks. Small hands do not aim, so it turns to the closest one by itself. */
  attack(attack: AttackId, others: readonly Figure[]): void {
    const { walker } = this;
    if (!walker) return;
    const standing = others.filter(({ life }) => life !== 0).map((figure) => ({ step: figure }));
    const targets = reached(attack, walker, standing).map(({ step }) => step);
    if (targets[0]) walker.heading = Math.atan2(targets[0].x - walker.x, targets[0].z - walker.z);
    walker.start(attack);
    this.strike(attack, walker, targets);
  }

  /** Shows an attack, and remembers it for a replay. While there is one, everything else has to wait. */
  private strike(attack: AttackId, from: Point & { heading: number }, targets: readonly Point[]): void {
    if (this.film) return;
    const place = { x: from.x, z: from.z, heading: from.heading };
    const goals = targets.map(({ x, z }) => ({ x, z }));
    const show = () => this.strikes.show(attack, place, goals);
    this.fights.note(this.clock, show);
    show();
  }

  /** What others do in a fight, and what the attack of anybody has done. */
  showAttack(attack: AttackId, by: number | null, hits: readonly Hit[], me: number, others: readonly Figure[]): void {
    const placeOfWho = (who: number) => (who === me ? this.walker : others.find((other) => other.who === who));
    const from = by === null ? null : placeOfWho(by);
    // Whoever is hit has to be able to run away at once.
    if (this.film?.id === "replay" && hits.some(({ who }) => who === me)) this.stopFilm();
    if (from) this.strike(attack, from, hits.flatMap(({ who }) => placeOfWho(who) ?? []));
    if (this.film) return;
    for (const { who, harm, life } of hits) {
      const at = placeOfWho(who);
      if (!at) continue;
      const { x, z } = at;
      const show = () => {
        this.sparks.burst(x, 0.9, z, life === 0 ? GOLD : STRUCK, life === 0 ? 50 : 16, life === 0 ? 6 : 4);
        this.labels.float(life === 0 ? "👻" : `-${harm}`, x, 1.5, z, false);
      };
      this.fights.note(this.clock, show);
      show();
      if (by === null && life === 0) this.fights.hasBeaten(who, this.clock);
    }
  }

  /** Points that were won rise over the head of the player. */
  showPoints(points: number): void {
    if (this.walker) this.labels.float(`+${points} 🏆`, this.walker.x, 1.9, this.walker.z, true);
  }

  /** For the buttons: comes closer or goes farther away. */
  glide(factor: number): void {
    this.forgetSpotted();
    this.view.glide(factor);
  }

  endWalk(): void {
    this.stopFilm();
    this.fights.forget();
    this.left = this.walker?.step ?? this.left;
    this.walker = null;
    this.stickAt = null;
    this.sky.show(false);
    this.view.rise();
  }

  /** Walls and trunks around a place. They are looked up once for every cell. */
  private wallsAround(place: Point): Obstacle[] {
    const cell = cellAt(place);
    const key = keyOf(cell);
    let walls = this.walls.get(key);
    if (!walls) {
      const settlement = this.byCell.get(key);
      walls = [
        ...this.ground.trunksIn(cell, settlement !== undefined),
        ...(settlement ? villageObstacles(settlement.village, settlement.middle) : []),
      ];
      this.walls.set(key, walls);
    }
    return walls.filter(
      ({ left, right, back, front }) =>
        left < place.x + 10 && right > place.x - 10 && back < place.z + 10 && front > place.z - 10
    );
  }

  private walk(walker: Walker, dt: number): void {
    const walls = this.wallsAround(walker);
    if (this.mineWalk) this.mineWalk.move(walker, dt);
    else walker.move(dt, walls);
    const { height, slope, most } = WorldCamera.behind;
    const sight = clearSight(walker, walker.turn + Math.PI, height, slope, most, walls);
    this.view.follow(walker, sight, dt);
  }

  touchedAt(x: number, y: number): Touched | null {
    const plate = this.plates.find(
      (item) => Math.abs(item.x - x) < item.width / 2 && Math.abs(item.y - y) < item.height / 2
    );
    if (plate) return plate.touched;
    const ownId = this.home?.id;
    if (this.isFull) {
      const sight = this.view.sight(x, y);
      let best: { id: number; plot: number; gap: number } | null = null;
      for (const [id, model] of this.models) {
        const hit = model.hit(sight);
        if (hit && (!best || hit.gap < best.gap)) best = { id, ...hit };
      }
      if (best) return best.id === ownId ? { kind: "plot", plot: best.plot } : { kind: "village", id: best.id };
    }
    const ground = this.view.ground(x, y);
    const settlement = this.byCell.get(keyOf(cellAt(ground)));
    if (!settlement) return null;
    const [dx, dz] = [ground.x - settlement.middle.x, ground.z - settlement.middle.z];
    if (settlement.id === ownId && this.isFull) {
      const plot = plotAt(dx, dz);
      return plot === null ? null : { kind: "plot", plot };
    }
    return Math.max(Math.abs(dx), Math.abs(dz)) < VILLAGE_EDGE + 4 ? { kind: "village", id: settlement.id } : null;
  }

  // Films ------------------------------------------------------------------------------------------------

  /** The film that is shown right now. */
  get filming(): FilmId | null {
    return this.film?.id ?? null;
  }

  private start(film: WorldFilm, onDone: () => void): void {
    this.begin(film.id, film.seconds, film.isElsewhere, (seconds, before) => film.frame(seconds, before, this.stage), onDone);
  }

  private begin(id: FilmId, long: number, isElsewhere: boolean, play: (seconds: number, before: number, dt: number) => Frame, onDone: () => void): void {
    this.stopFilm();
    this.forgetSpotted();
    this.isHurried = false;
    this.film = { id, seconds: 0, long, isElsewhere, play, onDone };
    this.sky.show(true);
  }

  /** The film ends here, whether it has been seen or not, and the game goes on. */
  stopFilm(): void {
    if (!this.film) return;
    const { onDone } = this.film;
    this.film = null;
    this.fireworks.clear();
    this.dim(0);
    for (const model of this.models.values()) model.settle();
    this.view.release();
    this.sky.show(this.walker !== null);
    onDone();
  }

  /** The first wagon to another village. False when there is no way there. */
  showTrade(partner: number, star: Star, onDone: () => void): boolean {
    const way = this.home && this.ways.get(`${this.home.id}/${partner}`);
    if (!way) return false;
    this.start(new TradeFilm(way, star, this.free), onDone);
    return true;
  }

  /** A building puts itself together. False when it is not one of those that have a film. */
  showBuilding(plot: number, star: Star, onDone: () => void): boolean {
    const site = this.home?.village.find((other) => other.plot === plot);
    const model = this.home && this.models.get(this.home.id);
    const id = site && filmOfBuilding(site.building, floorOf(site));
    if (!site || !model || !id) return false;
    this.start(new BuildingFilm(id, model, plot, this.inVillage(plot), tallOf(floorOf(site)), star, this.free), onDone);
    return true;
  }

  /** The first look at a realm, in front of the building that leads there. */
  showRealm(realm: OtherRealm, star: Star, onDone: () => void): boolean {
    const gate = this.home?.village.find(({ building }) => building === GATES[realm]);
    if (!gate) return false;
    const { x, z } = this.inVillage(gate.plot);
    this.start(new RealmFilm(realm, { x, z: z + PLOT_GAP / 2 }, star, this.free), onDone);
    return true;
  }

  /**
   * The creatures tell what the game is about. It needs the world of `src/lib/welcome.ts`, and goes on until it is
   * stopped. Null when there is no way to the other village.
   */
  showWelcome(star: Star, isCalm: boolean): WelcomeFilm | null {
    const { home } = this;
    const way = home && this.ways.get(`${home.id}/${home.partners[0]}`);
    if (!way) return null;
    const film = new WelcomeFilm(this.scene, way, home.village, () => this.models.get(home.id), star, this.free, isCalm);
    this.start(film, () => film.dispose());
    return film;
  }

  /** Makes the world darker: 1 is the middle of the night. What shines by itself goes on shining. */
  private dim(night: number): void {
    this.sun.intensity = LIGHT.sun * (1 - LIGHT.night * night);
    this.daylight.intensity = LIGHT.sky * (1 - LIGHT.night * night);
    this.sky.dim(night);
  }

  /** The place of a plot of the own village in the world. */
  private inVillage(plot: number): Point {
    const [middle, place] = [this.ownMiddle, placeOf(plot)];
    return { x: middle.x + place.x, z: middle.z + place.z };
  }

  /** Asked a moment after somebody was beaten: whether the player shall see it once more. */
  wantsReplay: () => boolean = () => false;

  /** Remembers this picture, and shows the last fight once more when it is time for that. */
  private remember(figures: readonly Figure[]): void {
    if (!this.walker || this.walker.life === null) return;
    const replay = this.fights.watch(this.clock, figures, this.stage.isUpright, this.free);
    if (!replay || this.mineWalk || !this.wantsReplay()) return;
    const stage = { ...replay.middle, wide: 5.5, deep: 5.5 };
    const play = (seconds: number, before: number) => ({ ...replay.frame(seconds, before), stage, veil: Math.max(0, 1 - seconds / 0.3) });
    this.begin("replay", replay.seconds, true, play, () => this.fights.forget());
  }

  /** How far the camera of a film can go from a place. What stands on the place itself is what one looks at. */
  private readonly free: Free = (from, turn, pitch, most) => {
    const walls = this.wallsAround(from)
      .filter(({ left, right, back, front }) => Math.max(Math.abs((left + right) / 2 - from.x), Math.abs((back + front) / 2 - from.z)) > ON_THE_PLOT)
      .map(({ left, right, back, front, top }) => ({ left: left - EAVES, right: right + EAVES, back: back - EAVES, front: front + EAVES, top: top + ROOF }));
    const flat = Math.cos(pitch) * most;
    return (Math.max(0.5, clearSight(from, turn, from.y, Math.tan(pitch), flat, walls) - 0.25) / flat) * most;
  };

  private get stage(): Stage {
    const { sparks, strikes, fireworks, creatures, loads, labels } = this;
    return {
      isUpright: this.labels.height > this.labels.width,
      sparks,
      strikes,
      fireworks,
      sound: (type) => this.onSound(type),
      creature: (pose, kind) => creatures.add(pose, CREATURE_COLORS[kind % CREATURE_COLORS.length]),
      brick: (x, y, z, turn) => loads.add(this.load.makeRotationY(turn).setPosition(x, y, z), LOADS.bricks),
      float: (text, x, y, z) => labels.float(text, x, y, z, true),
    };
  }

  /** One picture of the film. The world goes on around it, but nobody walks through it. */
  private drawFilm(dt: number, now: number): void {
    const film = this.film!;
    // The keys are not heard during a film. One that is let go meanwhile must not walk on afterwards.
    if (this.walker && !this.stickAt) this.walker.stick = null;
    const passed = dt * (this.isHurried ? FILM_HURRY : 1);
    this.clock += passed;
    const before = film.seconds;
    film.seconds += passed;
    if (film.seconds >= film.long) {
      this.stopFilm();
      return;
    }
    // The creatures of a film belong to the same picture as those of the villages.
    this.creatures.begin();
    this.loads.begin();
    const { shot, figures, trip, stage, veil = 0, night = 0, sign } = film.play(film.seconds, before, passed);
    this.view.show(shot, dt, film.isElsewhere);
    this.dim(night);
    const models = this.arrange();
    const isInTheWay = ({ x, z }: Point) => stage !== undefined && Math.abs(x - stage.x) < stage.wide && Math.abs(z - stage.z) < stage.deep;
    this.paint(models, passed, trip ? [trip] : trip === null ? [] : this.tripsNow(now), 1, figures, 1, isInTheWay);

    this.labels.begin();
    this.plates = [];
    if (film.id === "replay") this.drawFigures(figures, 1);
    this.labels.drawFloats(passed);
    const { width, height } = this.labels;
    if (sign && sign.size > 0) this.labels.write(sign.text, { x: width / 2, y: height * 0.26 }, Math.min(width, height) * 0.27 * sign.size, "#1c1b19", null);
    this.labels.veil(film.id === "replay" ? "#ffffff" : "#1c1626", veil);
  }

  // Celebrations -----------------------------------------------------------------------------------------

  /** Sparks for new bricks; a building that has reached its next step rises as well. */
  celebrate(plot: number, finishedStep: boolean): void {
    const place = placeOf(plot);
    const [x, z] = [this.ownMiddle.x + place.x, this.ownMiddle.z + place.z];
    if (finishedStep) {
      if (this.home) this.models.get(this.home.id)?.raise(plot);
      this.sparks.burst(x, 1.2, z, GOLD, 80, 7);
    }
    this.sparks.burst(x, 0.6, z, LOADS.bricks, 30, 5);
  }

  /** What was collected flies up from its building. */
  collected(plot: number, resource: Resource, amount: number): void {
    const place = placeOf(plot);
    const [x, z] = [this.ownMiddle.x + place.x, this.ownMiddle.z + place.z];
    this.sparks.burst(x, 1.5, z, LOADS[resource], 60, 6);
    this.labels.float(`+${amount}`, x, 2, z, true);
  }

  // Drawing ----------------------------------------------------------------------------------------------

  private cellsInSight(): Cell[] {
    const { column, row } = cellAt(this.view.view);
    // On foot one looks to the horizon, and the fog begins before the second village.
    const { left, right, back, front } = this.isLow ? { left: 0, right: 0, back: 0, front: 0 } : this.view.footprint();
    const from = this.isLow ? { column: column - 1, row: row - 1 } : cellAt({ x: left, z: back });
    const to = this.isLow ? { column: column + 1, row: row + 1 } : cellAt({ x: right, z: front });
    const cells: (Cell & { away: number })[] = [];
    for (let c = from.column; c <= to.column; c++) {
      for (let r = from.row; r <= to.row; r++) {
        cells.push({ column: c, row: r, away: Math.hypot(c - column, r - row) });
      }
    }
    return cells.sort((a, b) => a.away - b.away);
  }

  /** Decides what is drawn in full and what as on a map, and writes what has changed. */
  private arrange(): VillageModel[] {
    if (!this.home) return [];
    const ownId = this.home.id;
    const cells = this.cellsInSight();
    const full = this.isFull;
    const laid = `${full}/${cells.map(keyOf).sort().join(" ")}`;
    if (laid !== this.laid) {
      this.laid = laid;
      this.ground.lay(cells, (cell) => this.byCell.has(keyOf(cell)), this.roads, !full);
    }

    const inSight = cells.flatMap((cell) => this.byCell.get(keyOf(cell)) ?? []);
    const wanted = full ? inSight.filter(({ id }) => id !== ownId).slice(0, MOST_FULL) : [];
    const own = this.settlements[0];
    if (!this.models.has(ownId)) {
      this.models.set(ownId, new VillageModel(this.scene, this.shapes, own.middle, true, own.village));
    }
    for (const id of this.models.keys()) {
      if (id !== ownId && !wanted.some((settlement) => settlement.id === id)) this.forgetModel(id);
    }
    // Building a model takes a moment, so there is one for each picture; until then the map shows the village.
    const next = wanted.find(({ id }) => !this.models.has(id));
    if (next) this.models.set(next.id, new VillageModel(this.scene, this.shapes, next.middle, false, next.village));

    const isOwnInSight = inSight.includes(own);
    const drawn = [...this.models].filter(([id]) => full && (id !== ownId || isOwnInSight));
    for (const [id, model] of this.models) model.setVisible(drawn.some(([other]) => other === id));
    const onMap = inSight.filter(({ id }) => !drawn.some(([other]) => other === id));
    const mapped = onMap.map(({ id }) => id).join(" ") || "nothing";
    if (mapped !== this.mapped) {
      this.mapped = mapped;
      this.map.show(onMap);
    }
    return drawn.map(([, model]) => model);
  }

  /** All wagons on their way. Those of the player follow the book of the market to the brick. */
  private tripsNow(now: number): Trip[] {
    const trips: Trip[] = [];
    if (!this.home) return trips;
    const ownTrips = tripsMade(this.bookNow(now)!);
    this.settlements.forEach(({ id, market, partners }, i) => {
      const known = partners.filter((other) => this.ways.has(`${id}/${other}`));
      if (!market || known.length === 0) return;
      const own = i === 0;
      const wagons = own ? floorOf(market) : Math.min(2, floorOf(market));
      const made = own ? ownTrips : (now / 1000 / TRIP_SECONDS) * wagons + id * 0.37;
      for (let wagon = 0; wagon < wagons; wagon++) {
        const cycle = (((made + wagon) / wagons) % 1 + 1) % 1;
        trips.push({ way: this.ways.get(`${id}/${known[wagon % known.length]}`)!, cycle, puller: id * 3 + wagon });
      }
    });
    return trips;
  }

  private bookNow(now: number) {
    if (!this.home) return null;
    const market = this.settlements[0].market;
    return settled(this.home.book, market ? floorOf(market) : 0, this.home.partners.length, now);
  }

  /** The shadows are drawn only where one looks, so that they stay sharp up close. */
  private moveSun(): void {
    const { x, z, distance } = this.view.view;
    this.sun.castShadow = this.isFull;
    const reach = this.isLow ? 34 : Math.min(130, 5 + distance * 0.42 * Math.max(1, this.view.camera.aspect));
    const [cx, cz] = [Math.round(x), Math.round(z)];
    this.sun.position.set(cx - 50, 100, cz + 58);
    this.sun.target.position.set(cx, 0, cz);
    const box = this.sun.shadow.camera;
    if (box.right === reach) return;
    box.left = box.bottom = -reach;
    box.right = box.top = reach;
    box.updateProjectionMatrix();
  }

  private isOnScreen({ x, y, ahead }: ScreenPoint): boolean {
    return ahead && x > -60 && x < this.labels.width + 60 && y > -40 && y < this.labels.height + 40;
  }

  private bubble(plot: number, resource: Resource, amount: number, size: number): void {
    const place = placeOf(plot);
    const [x, z] = [this.ownMiddle.x + place.x, this.ownMiddle.z + place.z];
    const above = this.labels.project(x, 3.6, z);
    if (!this.isOnScreen(above)) return;
    this.plates.push({ touched: { kind: "plot", plot }, x: above.x, y: above.y, width: 80, height: 44 });
    this.labels.write(
      `${resource === "gold" ? "💰" : "🧱"} ${amount}`,
      { x: above.x, y: above.y + Math.sin(this.clock * 4 + x) * 4 },
      size,
      "#1c1b19",
      "rgba(255, 255, 255, 0.95)"
    );
  }

  /** Signs over the buildings of the player: what is missing, what is finished and what can be collected. */
  private drawSigns(bricks: number): void {
    const room = this.view.scale > ROOM_FOR_SIGNS;
    for (const site of this.settlements[0].village) {
      const place = placeOf(site.plot);
      const [x, z] = [this.ownMiddle.x + place.x, this.ownMiddle.z + place.z];
      const { floor, laid, needed } = construction(site.building, site.bricks);
      const at = this.labels.project(x, 0, z + 2.35);
      const size = Math.min(24, Math.max(12, at.scale * 0.72));
      if (room && this.isOnScreen(at)) {
        if (needed === 0) this.labels.write("★", at, size * 1.2, "#e0a32a", "rgba(255, 255, 255, 0.92)");
        else this.labels.constructionTag(needed - laid, laid / needed, at, size, bricks > 0, this.clock);
      }
      const waiting = site.building === "market" ? this.stored : site.gathered;
      const resource = resourceOf(site.building);
      if (floor > 0 && resource && waiting >= WORTH_COLLECTING) {
        this.bubble(site.plot, resource, waiting, Math.max(18, size * 1.2));
      }
    }
  }

  private drawThoughts(models: readonly VillageModel[]): void {
    for (const { crowd, middle } of models) {
      crowd.people.forEach((person, i) => {
        if (person.route.length > 0 || (this.clock * 0.25 + i * 0.29) % 1 > 0.55) return;
        const at = this.labels.project(middle.x + person.x, 1.55, middle.z + person.z);
        if (at.scale < ROOM_FOR_THOUGHTS || !this.isOnScreen(at)) return;
        const thought = DREAMS.length > 0 ? DREAMS[(i * 5 + person.building.length) % DREAMS.length] : THOUGHTS[person.building];
        this.labels.write(thought, at, Math.min(34, at.scale * 0.42), "#1c1b19", "rgba(255, 255, 255, 0.9)");
      });
    }
  }

  /** Name plates over the villages, once they are too small to be recognised by themselves. */
  private drawNames(): void {
    if (this.view.scale > FULL_VIEW * 1.6 || !this.home) return;
    const partners = new Set(this.home.partners);
    const canTrade = this.settlements[0].market !== null;
    // Two neighbours must have room for their names side by side.
    const room = WORLD_GAP * this.view.scale * 0.96;
    // From the back to the front, so that a plate covers the one behind it and not the other way round.
    for (const { id, name, middle, market } of [...this.settlements].sort((a, b) => a.middle.z - b.middle.z)) {
      const own = id === this.home.id;
      const at = this.labels.project(middle.x, 0, middle.z - VILLAGE_EDGE - 3);
      if (!this.isOnScreen(at)) continue;
      const inviting = canTrade && market !== null && !own && !partners.has(id);
      const picture = own ? "🏠 " : partners.has(id) ? "🤝 " : inviting ? "🛒 " : "";
      const { text, size } = this.labels.fitted(picture + name, room, this.isFull ? 17 : 15, 10);
      const y = at.y - size + (inviting ? Math.sin(this.clock * 4 + middle.x) * 2.5 : 0);
      const pill = own ? "rgba(184, 100, 67, 0.95)" : "rgba(255, 255, 255, 0.94)";
      const width = this.labels.write(text, { x: at.x, y }, size, own ? "#ffffff" : "#1c1b19", pill);
      this.plates.unshift({ touched: { kind: "village", id }, x: at.x, y, width: width + 8, height: size * 2.4 });
    }
  }

  /** Names and pictures over the heads of everybody on foot. */
  private drawFigures(figures: readonly Figure[], size: number): void {
    for (const { who, name, x, z, emote, life = null } of figures) {
      // Whoever jumps takes the name and the picture along.
      const at = this.labels.project(x, HEAD_TOP * size + 0.25 + this.people.liftOf(who) * size, z);
      if (!this.isOnScreen(at)) continue;
      const own = who === 0;
      const letters = Math.min(18, Math.max(12, at.scale * 0.24));
      const { x: midX, z: midZ } = this.view.view;
      const isNear = !this.walker || Math.hypot(x - midX, z - midZ) < NAME_DISTANCE;
      if (!own && isNear) this.labels.write(name, at, letters, "#1c1b19", "rgba(255, 255, 255, 0.85)");
      if (life !== null && isNear) {
        const y = own ? at.y : at.y + letters * 1.05;
        if (life === 0) this.labels.write("👻", { x: at.x, y: own ? y : y + 6 }, Math.max(18, letters * 1.4), "#1c1b19", null);
        else this.labels.lifeBar({ x: at.x, y }, Math.min(own ? 84 : 70, Math.max(34, at.scale * (own ? 0.75 : 0.62))), life / FULL_LIFE);
      }
      if (this.spotted?.who === who) {
        this.labels.write("👇", { x: at.x, y: at.y - 40 - Math.abs(Math.sin(this.clock * 4)) * 14 }, 38, "#1c1b19", null);
      }
      if (!emote) continue;
      const big = Math.min(own ? 44 : 54, Math.max(28, at.scale * 0.62));
      const y = at.y - (own || !isNear ? big * 0.5 : letters + big * 0.75) + Math.sin(this.clock * 7) * 2;
      this.labels.write(emote, { x: at.x, y }, big, "#1c1b19", "rgba(255, 255, 255, 0.95)");
    }
  }

  /** Shows a princess the way to the closest other one, wherever in the world that is. */
  private drawWay(others: readonly Figure[]): void {
    const { walker, seeking } = this;
    if (!walker || !seeking) return;
    const onFoot: Point[] = others.filter(({ kin }) => kin);
    const goals = onFoot.length > 0 ? onFoot : this.settlements.filter(({ id }) => seeking.includes(id)).map(({ middle }) => middle);
    const away = ({ x, z }: Point) => Math.hypot(x - walker.x, z - walker.z);
    const [goal] = [...goals].sort((a, b) => away(a) - away(b));
    if (!goal || away(goal) < MEETING) return;
    // To the right is where the heading becomes smaller.
    const turn = -turnBetween(walker.turn, Math.atan2(goal.x - walker.x, goal.z - walker.z));
    const middle = this.labels.project(walker.x, 0.7, walker.z);
    const far = Math.min(120, this.labels.width * 0.27) + Math.sin(this.clock * 5) * 7;
    const at = (distance: number) => ({ x: middle.x + Math.sin(turn) * distance, y: middle.y - Math.cos(turn) * distance * 0.8 });
    this.labels.arrow(at(far), turn, 26, "#e0218a");
    this.labels.write("👑", at(far - 48), 26, "#1c1b19", null);
  }

  /** One picture of the world. `now` is the clock of the server, `others` is everybody else on foot. */
  draw(bricks: number, dt: number, now: number, others: readonly Figure[] = []): void {
    if (this.film) {
      this.drawFilm(dt, now);
      if (this.film) return;
      dt = 0;
    }
    this.clock += dt;
    this.followSpotted(others, dt);
    if (this.walker) this.walk(this.walker, dt);
    else this.view.update(dt);
    const models = this.arrange();

    const afoot = this.walker !== null;
    const size = afoot ? 1 : Math.max(1, WAGON_PIXELS / (WAGON_LENGTH * this.view.scale));
    this.greetWagon(now);
    const figures = this.walker ? [this.walker.figure, ...others] : others;
    const tall = afoot ? 1 : Math.max(1, FIGURE_PIXELS / (HEAD_TOP * this.view.scale));
    this.creatures.begin();
    this.loads.begin();
    this.paint(models, dt, this.tripsNow(now), size, figures, tall);
    this.remember(figures);

    this.labels.begin();
    this.plates = [];
    if (this.home && this.isFull && !afoot) this.drawSigns(bricks);
    this.drawThoughts(models);
    if (!afoot) this.drawNames();
    this.drawFigures(figures, tall);
    this.drawWay(others);
    if (this.stickAt && this.walker?.stick) this.labels.stick(this.stickAt, STICK_RADIUS, this.walker.stick.x, this.walker.stick.y);
    this.labels.drawFloats(dt);
  }

  /** Everything in the scene, from where the camera is. */
  private paint(models: readonly VillageModel[], dt: number, trips: readonly Trip[], size: number, figures: readonly Figure[], tall: number, isInTheWay: (place: Point) => boolean = () => false): void {
    for (const model of models) model.draw(dt, this.clock, this.creatures, this.loads, isInTheWay);
    this.wagons.draw(trips, size, this.clock, this.creatures);
    this.creatures.end();
    this.loads.end();
    this.people.draw(figures, dt, this.clock, tall);
    this.sky.draw(this.view.view.x, this.view.view.z, this.view.camera.position.y, this.clock);
    this.sparks.draw(dt);
    this.strikes.draw(dt);
    this.fireworks.draw(dt);
    this.moveSun();
    this.renderer.render(this.scene, this.view.camera);
  }

  /** A wagon that comes home shows what it has brought. */
  private greetWagon(now: number): void {
    const book = this.bookNow(now);
    if (!book) return;
    const stored = inStore(book);
    const market = this.settlements[0].market;
    if (stored === this.stored + 1 && market && this.isFull) {
      const place = placeOf(market.plot);
      const [x, z] = [this.ownMiddle.x + place.x, this.ownMiddle.z + place.z + 2.6];
      this.sparks.burst(x, 1, z, LOADS.bricks, 14, 3);
      this.labels.float("+1", x, 1.4, z, true);
    }
    this.stored = stored;
  }

  /** What waits in the market right now. */
  get inMarket(): number {
    return this.stored;
  }

  dispose(): void {
    for (const id of [...this.models.keys()]) this.forgetModel(id);
    for (const item of this.disposables) item.dispose();
  }
}
