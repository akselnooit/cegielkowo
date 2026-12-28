import type * as THREE from "three";
import { tintOf } from "@/components/cave/block-tiles";
import { CaveDesk } from "@/components/cave/cave-desk";
import { CaveLand } from "@/components/cave/cave-land";
import { CaveScene, SIGHT_KNOWN, type Aim } from "@/components/cave/cave-scene";
import { Digger } from "@/components/cave/digger";
import { LiftShow } from "@/components/cave/lift-show";
import type { LiveEvent, LiveLink } from "@/components/people/live-link";
import type { Figure } from "@/components/people/people";
import type { Stick } from "@/components/people/walker";
import type { ActId } from "@/lib/avatar-moves";
import type { Look } from "@/lib/avatar";
import { BLOCK, type Material } from "@/lib/cave-blocks";
import { CAVE_HEIGHT, chunkAt, type Spot } from "@/lib/cave-grid";
import { countIn, type Kit } from "@/lib/cave-kit";
import { REACH, farFrom, firstBlock, isInFigure, throughFigure } from "@/lib/cave-sight";
import { LIFT, type Landing } from "@/lib/cave-travel";
import { hasRoom } from "@/lib/cave-walking";
import type { AttackId } from "@/lib/duel";
import { FILM_HURRY } from "@/lib/films";
import type { Wallet } from "@/lib/wallet";

/** Seconds between two looks for chunks that are missing. */
const EXPLORE = 0.35;
/** Chunks this much further away than one can see are forgotten. */
const FORGET = SIGHT_KNOWN + 50;
/** Radians for every pixel a finger moves. */
const TURN = 0.0062;
/** Milliseconds between two blocks for a finger that stays on the cave. */
const PACE = { dig: 190, build: 95 };
/** Milliseconds for new chunks in every picture while only the film is shown. */
const PREPARING = 9;
/** The chest of a figure is so high above its feet, and from there it reaches out. */
const CHEST = 0.8;

type Axis = "x" | "y" | "z";
interface Point {
  x: number;
  y: number;
}

/** What the screen around the picture has to know. */
export interface CaveReport {
  /** Others in the cave right now. */
  others: number;
  isGhost: boolean;
  /** The last fight is shown once more, and until that is over there is nothing to press. */
  isReplaying: boolean;
  /** Where the lift is going while the player just watches, or null when they are in the cave. */
  riding: "down" | "up" | null;
  /** What the player has done since they came down, for those who are here for the first time. */
  hasWalked: boolean;
  hasDug: boolean;
  hasBuilt: boolean;
}

interface Listener {
  kit: (kit: Kit) => void;
  online: (isOnline: boolean) => void;
  report: (report: CaveReport) => void;
  /** The names of sounds, see `game-sounds.ts`. */
  sound: (...types: string[]) => void;
  /** Somebody wants to build with something of which nothing is left. */
  empty: (material: Material) => void;
  /** Points a hero has won. */
  won: (points: number) => void;
  /** Whether a fight that was won shall be shown once more. */
  replays: () => boolean;
  /** The lift is up again. */
  gone: () => void;
}

/** The game down in the cave: the figure of the player, the blocks around it, and everybody else. */
export class CaveGame {
  readonly digger: Digger;
  private readonly land = new CaveLand();
  private readonly desk: CaveDesk;
  private readonly scene: CaveScene;
  readonly lift: LiftShow;
  private isReady = false;
  /** What the player holds: something to build with, or null for the pickaxe. */
  private hand: Material | null = null;
  private pointer: Point | null = null;
  private aim: Aim | null = null;
  /** While a finger builds without letting go, all blocks go into the same layer. */
  private layer: { axis: Axis; at: number } | null = null;
  private lastEdit = 0;
  private explored = 0;
  /** The figure has jumped to a place where it is not known yet how high the ground is. */
  private isFalling = false;
  private stickAt: Point | null = null;
  private reported = "";
  private walked = 0;
  private hasDug = false;
  private hasBuilt = false;
  /** Whoever holds the button in a replay wants to go on. */
  isHurried = false;
  private readonly unfollow: () => void;

  constructor(
    renderer: THREE.WebGLRenderer,
    labels: HTMLCanvasElement,
    readonly link: LiveLink,
    player: { name: string; look: Look; kit: Kit },
    private readonly tell: Listener
  ) {
    this.digger = new Digger(LIFT, player.name, player.look);
    this.scene = new CaveScene(renderer, labels, this.land);
    this.scene.showFlag(player.kit.flag);
    this.scene.wantsReplay = tell.replays;
    this.desk = new CaveDesk(this.land, player.kit, () => link.key, {
      kit: (kit) => {
        this.scene.showFlag(kit.flag);
        tell.kit(kit);
      },
      online: tell.online,
      change: (place, around) => this.scene.hasChanged(place, around),
      learn: (chunk) => this.scene.hasLearned(chunk),
    });
    this.lift = new LiftShow(renderer, this.digger, this.scene, (type) => tell.sound(type));
    this.unfollow = link.follow((event) => this.follow(event));
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.scene.resize(width, height, pixelRatio);
    this.lift.resize(width, height);
  }

  // Others ----------------------------------------------------------------------------------------------

  private follow(event: LiveEvent): void {
    this.desk.follow(event);
    if (event.type === "won") {
      this.scene.float(`+${event.points} 🏆`, { ...this.digger, y: this.digger.y + 1.9 });
      this.tell.won(event.points);
    } else if (event.type === "attack") {
      const { who, attack, hits } = event;
      const { me } = this.link;
      // Whoever is hit has to be able to run away at once.
      if (hits.some((hit) => hit.who === me)) this.scene.endReplay();
      const others = this.link.figures(0);
      const placeOf = (one: number) => (one === me ? this.digger : others.find((other) => other.who === one));
      this.scene.showAttack(attack, who === me ? null : (others.find((other) => other.who === who) ?? null), hits, placeOf);
      const isNear = who === me || hits.some((hit) => hit.who === me);
      if (isNear) this.tell.sound(...(who === me ? [] : [attack]), ...(hits.length > 0 ? ["struck"] : []));
    }
  }

  attack(id: AttackId): void {
    this.scene.attack(id, this.digger, this.link.figures(0));
    this.link.attack(id);
  }

  act(id: ActId): void {
    this.digger.start(id);
    this.link.act(id);
  }

  emote(index: number): void {
    this.digger.show(index);
    this.link.emote(index);
  }

  // What the fingers do ---------------------------------------------------------------------------------

  hold(material: Material | null): void {
    this.hand = material;
  }

  push(stick: Stick | null, at: Point | null): void {
    this.digger.stick = stick;
    this.stickAt = at;
  }

  /** For the keys, which have no place on the screen. */
  steer(stick: Stick | null): void {
    this.push(stick, null);
  }

  look(right: number, down: number): void {
    this.digger.lookAround(-right * TURN, down * TURN);
  }

  zoom(factor: number): void {
    this.scene.eye.zoom(factor);
  }

  jump(isPressed: boolean): void {
    this.digger.wantsUp = isPressed;
  }

  point(at: Point | null): void {
    this.pointer = at;
  }

  /** What is under a point of the screen: the block to take away, or the place for a new one. */
  private aimAt({ x, y }: Point): (Aim & { axis: Axis }) | null {
    const { digger } = this;
    const digs = this.hand === null;
    const { from, way } = this.scene.eye.sight(x, y);
    const hit = firstBlock(this.land.blockAt, from, way, 70);
    const self = this.scene.eye.isInside ? null : throughFigure(from, way, digger);
    if (self !== null && (!hit || self < hit.far)) {
      // Whoever touches the figure means the ground below it: down through it, or up on a new block.
      const feet: Spot = { x: Math.floor(digger.x), y: Math.floor(digger.y + 0.01), z: Math.floor(digger.z) };
      return { spot: digs ? { ...feet, y: feet.y - 1 } : feet, digs, axis: "y" };
    }
    if (!hit) return null;
    const { spot, before } = hit;
    const axis = spot.x !== before.x ? "x" : spot.z !== before.z ? "z" : "y";
    return { spot: digs ? spot : before, digs, axis };
  }

  /** The place under a finger in the layer that is being built. */
  private aimInLayer({ x, y }: Point): Aim | null {
    const { layer } = this;
    if (!layer) return null;
    const { from, way } = this.scene.eye.sight(x, y);
    const share = (layer.at + 0.5 - from[layer.axis]) / way[layer.axis];
    if (!(share > 0) || !Number.isFinite(share)) return null;
    const on = (axis: Axis) => (axis === layer.axis ? layer.at : Math.floor(from[axis] + way[axis] * share));
    return { spot: { x: on("x"), y: on("y"), z: on("z") }, digs: false };
  }

  /** A short touch digs or builds there. */
  tap(at: Point): void {
    const aim = this.aimAt(at);
    if (aim) this.reachFor(aim);
  }

  /** Digs or builds, and walks closer first when it is too far away. */
  private reachFor(aim: Aim): void {
    const { spot } = aim;
    if (farFrom(this.digger, spot) <= REACH) {
      this.use(aim);
      return;
    }
    const above = Math.abs(spot.y + 0.5 - this.digger.y - CHEST);
    if (above > REACH - 1) {
      this.tell.sound("clinked");
      return;
    }
    const near = Math.sqrt(REACH * REACH - above * above) - 0.9;
    this.digger.goTo({ x: spot.x + 0.5, z: spot.z + 0.5 }, near, () => {
      // Something else may be in the hand by now.
      if (aim.digs === (this.hand === null)) this.use(aim);
    });
  }

  /** A finger that stays goes on with what it does, wherever it moves. */
  work(at: Point, isFirst: boolean): void {
    if (isFirst) this.rest();
    else if (this.digger.isOnItsWay || performance.now() - this.lastEdit < (this.hand === null ? PACE.dig : PACE.build)) return;
    const first = this.hand === null || !this.layer ? this.aimAt(at) : null;
    const aim = first ?? this.aimInLayer(at);
    if (!aim) return;
    if (first && !first.digs) this.layer = { axis: first.axis, at: first.spot[first.axis] };
    if (isFirst) {
      // Small children press for long, so this begins like a short touch.
      this.reachFor(aim);
    } else if (farFrom(this.digger, aim.spot) <= REACH) {
      this.use(aim, false);
    }
  }

  /** The finger is gone, and the next one begins a layer of its own. */
  rest(): void {
    this.layer = null;
  }

  /** Whether a block at a place would not end up in a figure. The player is lifted when it comes from below. */
  private canStand(spot: Spot): boolean {
    const { digger } = this;
    if (this.link.figures(0).some(({ x, y = 0, z }) => isInFigure(spot, { x, y, z }))) return false;
    if (!isInFigure(spot, digger)) return true;
    return spot.y <= digger.y + 0.3 && hasRoom(this.land.blockAt, digger.x, spot.y + 1, digger.z);
  }

  /** Digs or builds. `speaksUp` is false for a finger that glides over places where nothing can be done. */
  private use({ spot, digs }: Aim, speaksUp = true): void {
    const { digger, scene } = this;
    digger.face(spot);
    if (digs) {
      const before = this.desk.bag;
      const material = this.desk.dig(spot);
      if (!material) {
        if (speaksUp && this.land.blockAt(spot.x, spot.y, spot.z) !== 0) this.tell.sound("clinked");
        return;
      }
      scene.crumble(spot, tintOf(BLOCK[material]), 12);
      // What somebody else has built goes back to them.
      if (countIn(this.desk.bag, material) > countIn(before, material)) scene.float("+1", { x: spot.x + 0.5, y: spot.y + 0.8, z: spot.z + 0.5 });
      this.hasDug = true;
      this.tell.sound(SOUNDS_OF[material] ?? "dugSoft");
    } else {
      const material = this.hand!;
      if (countIn(this.desk.bag, material) < 1) {
        if (speaksUp) this.tell.empty(material);
        return;
      }
      if (!this.canStand(spot) || !this.desk.build(spot, material)) {
        if (speaksUp) this.tell.sound("clinked");
        return;
      }
      scene.crumble({ ...spot, y: spot.y - 0.4 }, tintOf(BLOCK[material]), 5);
      this.hasBuilt = true;
      this.tell.sound("placed");
    }
    this.lastEdit = performance.now();
    digger.start("sword");
  }

  // Bag and flag ----------------------------------------------------------------------------------------

  buy(material: Material): Promise<Wallet | null> {
    return this.desk.buy(material);
  }

  plantFlag(): Promise<boolean> {
    const { x, y, z } = this.digger;
    return this.desk.plantFlag({ x, y, z });
  }

  /** Puts the figure somewhere else at once. Without a height it comes down on top of what is there. */
  jumpTo({ x, y, z, heading }: Landing): void {
    this.isFalling = y === undefined;
    this.digger.jump({ x, y: y ?? CAVE_HEIGHT, z, heading });
  }

  // The game loop ---------------------------------------------------------------------------------------

  /** Whether the player has arrived and can do something. */
  private get isHere(): boolean {
    return this.lift.part === "over";
  }

  /** One small step in time, always the same one. */
  step(dt: number): void {
    const { digger, land } = this;
    if (!this.isHere || this.scene.isReplaying) return;
    // Nobody falls through ground that has not come in yet.
    if (!land.isKnown(chunkAt(digger.x, digger.z))) return;
    if (this.isFalling) {
      this.isFalling = false;
      digger.jump({ ...digger.step, y: land.roofAt(Math.floor(digger.x), Math.floor(digger.z)) + 0.5 });
    }
    if (digger.isPushed) this.walked += digger.speed * dt;
    const motion = digger.tread(dt, land.blockAt);
    if (motion) this.tell.sound(motion);
  }

  draw(dt: number): void {
    const { digger, link, scene } = this;
    this.explored -= dt;
    if (this.explored <= 0) {
      this.explored = EXPLORE;
      void this.desk.explore(digger.x, digger.z, SIGHT_KNOWN);
      this.desk.tidy(digger.x, digger.z, FORGET);
    }
    if (!this.isHere) {
      this.ride(dt);
      return;
    }
    this.lift.rest(dt);
    link.walk(digger.step);
    digger.life = link.life;
    if (scene.isReplaying) {
      // The keys are not heard meanwhile. One that is let go must not walk or jump on afterwards.
      if (!this.stickAt) digger.stick = null;
      digger.wantsUp = false;
      scene.drawReplay(digger, dt * (this.isHurried ? FILM_HURRY : 1));
      this.report(link.figures(dt), link.life === 0);
      return;
    }
    this.isHurried = false;
    const others = link.figures(dt).map((figure) => ({ ...figure, tool: figure.tool ?? ("pickaxe" as const) }));
    this.aim = this.pointer && (this.layer ? this.aimInLayer(this.pointer) : this.aimAt(this.pointer));
    if (this.aim && farFrom(digger, this.aim.spot) > REACH + 4) this.aim = null;
    scene.draw(digger, others, this.aim, dt);
    if (this.stickAt && digger.stick) scene.labels.stick(this.stickAt, STICK_RADIUS, digger.stick.x, digger.stick.y);
    this.report(others, link.life === 0);
  }

  /** The film of the lift. Meanwhile the cave is made ready behind the scenes. */
  private ride(dt: number): void {
    const { digger, lift, scene } = this;
    if (lift.part === "gone") return;
    this.isReady ||= scene.buildAround(LIFT.x, LIFT.z, PREPARING);
    const part = lift.draw(dt, this.isReady);
    // Out of the lift by itself; whoever takes the stick goes wherever they want.
    if (part === "over") digger.goTo({ x: LIFT.x, z: LIFT.z - 5 }, 0.3, () => {});
    if (part === "gone") this.tell.gone();
    this.report([], false);
  }

  /** Into the lift and up. */
  goUp(): void {
    if (this.lift.part !== "over") {
      this.tell.gone();
      return;
    }
    this.scene.endReplay();
    this.link.leave();
    this.lift.goUp();
  }

  private report(others: readonly Figure[], isGhost: boolean): void {
    const report: CaveReport = {
      others: others.length,
      isGhost,
      isReplaying: this.scene.isReplaying,
      riding: this.isHere ? null : this.lift.part === "rising" || this.lift.part === "gone" ? "up" : "down",
      hasWalked: this.walked > 2,
      hasDug: this.hasDug,
      hasBuilt: this.hasBuilt,
    };
    const summary = JSON.stringify(report);
    if (summary === this.reported) return;
    this.reported = summary;
    this.tell.report(report);
  }

  dispose(): void {
    this.unfollow();
    this.desk.close();
    this.lift.dispose();
    this.scene.dispose();
  }
}

/** How far the stick goes, in pixels. */
export const STICK_RADIUS = 58;

/** What it sounds like when something is dug out; everything else is soft. */
const SOUNDS_OF: Partial<Record<Material, string>> = {
  stone: "dugHard",
  masonry: "dugHard",
  brick: "dugHard",
  tiles: "dugHard",
  gold: "dugFine",
  azure: "dugFine",
  rose: "dugFine",
  lime: "dugFine",
  glass: "dugFine",
  lamp: "dugFine",
};
