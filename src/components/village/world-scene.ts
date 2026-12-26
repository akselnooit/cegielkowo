import * as THREE from "three";
import { HEAD_TOP } from "@/components/people/avatar-model";
import { People, type Figure } from "@/components/people/people";
import { Walker } from "@/components/people/walker";
import { CreatureBatch } from "@/components/shared/creature-figure";
import { LabelLayer, Sparks, type ScreenPoint } from "@/components/shared/effects";
import { PartBatch } from "@/components/shared/part-batch";
import { color, hue, themed } from "@/components/theme/theme";
import { MapBuildings } from "@/components/village/map-buildings";
import { villageObstacles } from "@/components/village/obstacles";
import { Sky } from "@/components/village/sky";
import { PetShapes } from "@/components/village/village-pets";
import { LOADS, MOST_VISITED, VillageModel } from "@/components/village/village-model";
import { MOST_WAGONS, Wagons, type Trip } from "@/components/village/wagons";
import { WorldCamera } from "@/components/village/world-camera";
import { MEADOW, WorldGround } from "@/components/village/world-ground";
import type { Look } from "@/lib/avatar";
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
import { clearSight, type Obstacle } from "@/lib/walking";
import {
  MAIN_PATH,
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
/** Villages drawn in full besides the own one; each costs time. */
const MOST_FULL = 6;
const GOLD = color(0xf0b32e);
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
  mine: "💰",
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
  castle: "👑",
};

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

const keyOf = ({ column, row }: Cell) => `${column}/${row}`;

/** The whole world: the village of the player in the middle of it, all others around, and the trade between them. */
export class WorldScene {
  readonly view = new WorldCamera();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(hue(0xfff1d6), 2.1);
  private readonly labels: LabelLayer;
  private readonly sparks: Sparks;
  private readonly ground: WorldGround;
  private readonly map: MapBuildings;
  private readonly creatures: CreatureBatch;
  private readonly loads: PartBatch;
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

  constructor(canvas: HTMLCanvasElement, labelCanvas: HTMLCanvasElement) {
    this.labels = new LabelLayer(labelCanvas, this.view.camera);
    this.renderer = this.keep(new THREE.WebGLRenderer({ canvas, antialias: true }));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(new THREE.HemisphereLight(0xffffff, hue(0xb9c79a), 1.9));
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

  private get isFull(): boolean {
    return this.walker !== null || this.view.scale >= FULL_VIEW;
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

  /** Puts the figure of the player on the main path of a village and goes down to it. */
  startWalk(villageId: number, name: string, look: Look): void {
    const settlement = this.settlements.find(({ id }) => id === villageId) ?? this.settlements[0];
    if (!settlement) return;
    const { x, z } = settlement.middle;
    // On the quiet path beside the main one, because there the wagons drive.
    this.walker = new Walker({ x: x - MAIN_PATH, z: z + MAIN_PATH + PLOT_GAP * 1.3, heading: Math.PI }, name, look);
    this.sky.show(true);
  }

  /** For the buttons: comes closer or goes farther away. */
  glide(factor: number): void {
    this.forgetSpotted();
    this.view.glide(factor);
  }

  endWalk(): void {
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
    walker.move(dt, walls);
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
    const { left, right, back, front } = this.walker ? { left: 0, right: 0, back: 0, front: 0 } : this.view.footprint();
    const from = this.walker ? { column: column - 1, row: row - 1 } : cellAt({ x: left, z: back });
    const to = this.walker ? { column: column + 1, row: row + 1 } : cellAt({ x: right, z: front });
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
    const reach = this.walker ? 34 : Math.min(130, 5 + distance * 0.42 * Math.max(1, this.view.camera.aspect));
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
    for (const { who, name, x, z, emote } of figures) {
      // Whoever jumps takes the name and the picture along.
      const at = this.labels.project(x, HEAD_TOP * size + 0.25 + this.people.liftOf(who) * size, z);
      if (!this.isOnScreen(at)) continue;
      const own = who === 0;
      const letters = Math.min(18, Math.max(12, at.scale * 0.24));
      const { x: midX, z: midZ } = this.view.view;
      const isNear = !this.walker || Math.hypot(x - midX, z - midZ) < NAME_DISTANCE;
      if (!own && isNear) this.labels.write(name, at, letters, "#1c1b19", "rgba(255, 255, 255, 0.85)");
      if (this.spotted?.who === who) {
        this.labels.write("👇", { x: at.x, y: at.y - 40 - Math.abs(Math.sin(this.clock * 4)) * 14 }, 38, "#1c1b19", null);
      }
      if (!emote) continue;
      const big = Math.min(own ? 44 : 54, Math.max(28, at.scale * 0.62));
      const y = at.y - (own || !isNear ? big * 0.5 : letters + big * 0.75) + Math.sin(this.clock * 7) * 2;
      this.labels.write(emote, { x: at.x, y }, big, "#1c1b19", "rgba(255, 255, 255, 0.95)");
    }
  }

  /** One picture of the world. `now` is the clock of the server, `others` is everybody else on foot. */
  draw(bricks: number, dt: number, now: number, others: readonly Figure[] = []): void {
    this.clock += dt;
    this.followSpotted(others, dt);
    if (this.walker) this.walk(this.walker, dt);
    else this.view.update(dt);
    const models = this.arrange();

    this.creatures.begin();
    this.loads.begin();
    for (const model of models) model.draw(dt, this.clock, this.creatures, this.loads);
    const afoot = this.walker !== null;
    const size = afoot ? 1 : Math.max(1, WAGON_PIXELS / (WAGON_LENGTH * this.view.scale));
    this.wagons.draw(this.tripsNow(now), size, this.clock, this.creatures);
    this.creatures.end();
    this.loads.end();
    this.greetWagon(now);
    const figures = this.walker ? [this.walker.figure, ...others] : others;
    const tall = afoot ? 1 : Math.max(1, FIGURE_PIXELS / (HEAD_TOP * this.view.scale));
    this.people.draw(figures, dt, this.clock, tall);
    this.sky.draw(this.view.view.x, this.view.view.z, this.clock);

    this.sparks.draw(dt);
    this.moveSun();
    this.renderer.render(this.scene, this.view.camera);

    this.labels.begin();
    this.plates = [];
    if (this.home && this.isFull && !afoot) this.drawSigns(bricks);
    this.drawThoughts(models);
    if (!afoot) this.drawNames();
    this.drawFigures(figures, tall);
    if (this.stickAt && this.walker?.stick) this.labels.stick(this.stickAt, STICK_RADIUS, this.walker.stick.x, this.walker.stick.y);
    this.labels.drawFloats(dt);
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
