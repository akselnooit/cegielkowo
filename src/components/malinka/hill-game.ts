import * as THREE from "three";
import { robotName } from "@/components/malinka/hill-crew";
import { HillLabels } from "@/components/malinka/hill-labels";
import { tripleAt, type HillLink, type Seen } from "@/components/malinka/hill-link";
import { TEAM_CSS, weatherOf } from "@/components/malinka/hill-paints";
import { HillScene, skisOf, type Quality, type ShownFighter, type View } from "@/components/malinka/hill-scene";
import type { HillSounds } from "@/components/malinka/hill-sounds";
import type { InHands } from "@/components/malinka/launcher-models";
import { OwnFigure, type Wants } from "@/components/malinka/own-figure";
import { Radar } from "@/components/malinka/radar";
import { RideShow } from "@/components/malinka/ride-show";
import { FIGURE_TOP } from "@/components/malinka/fighter-model";
import type { Stick } from "@/components/people/walker";
import { takeFilm } from "@/components/shared/film-log";
import { randomLook } from "@/lib/avatar";
import type { Spot } from "@/lib/cave-grid";
import { FILM_HURRY, FILM_SECONDS, type FilmId } from "@/lib/films";
import {
  ARMS,
  FARTHEST,
  HOLDABLE,
  THROW_IDS,
  canHold,
  isThrow,
  type ArmId,
  shoppingList,
  wayOf,
  type GoodId,
  type Held,
  type ThrowId,
} from "@/lib/malinka-arms";
import { JUMP_SCENES, bowTo, hitSight, jumpSight, jumperAt, landedAt } from "@/lib/malinka-film";
import { groundHeight, groundSlope, jumpLength, TABLE } from "@/lib/malinka-ground";
import { FIGHTERS, SECONDS, sideTeam, teamOf, type Happening, type SignalId, type Team } from "@/lib/malinka-match";
import type { HillRecord } from "@/lib/malinka-record";
import { FLAG, type HillBest, type Own } from "@/lib/malinka-words";
import { chestOf, headOf, struckAt } from "@/lib/malinka-shots";
import { facing, firstStruck, isClear, wayTo } from "@/lib/malinka-sight";
import { THROW_STEP, cloudRadius, flightOf, flown, seesThrough, type Flying } from "@/lib/malinka-throws";
import { middleOfSite, placeAt, zoneAt, type ZoneId } from "@/lib/malinka-places";
import { LIFT_PACE, LOOP } from "@/lib/malinka-lift";
import { floorAt } from "@/lib/malinka-walking";
import { Reel, momentOf, replaySeconds, takesAt, type Clip } from "@/lib/reel";
import type { LauncherSkin } from "@/lib/skins";
import { turnBetween } from "@/lib/walking";
import type { Reward } from "@/lib/wallet";

/** How far the stick goes, in pixels. */
export const STICK_RADIUS = 56;
/** The ride of somebody who comes in the middle of a match is not as long. */
const SHORT_RIDE = 15;
/** Whoever does not even need the button: so long the middle has to rest on a rival, and shots in one go. */
const TRIGGER = { rests: 0.09, pause: 0.26 };
/** Degrees around a rival within which the view goes slower on a phone, and how much it helps. */
const HELP = { reach: 5.5, slower: 0.5, pull: 26 };
/** With a single thumb nobody can run and aim at the same time, so there is more help. */
const MORE_HELP = { reach: 15, slower: 0.5, pull: 62 };
/** How fast one turns with the stick alone, in radians a second, and how much of it still goes sideways. */
const ONE_HAND = { turn: 2.3, aside: 0.3, level: 2.2 };
const PING_SECONDS = 7;
/** Seconds that are remembered, those of them around a hit that are shown again, and how long after the round that begins. */
const HIT_MEMORY = 4;
const HIT = { before: 1.2, after: 0.9 };
const REPLAY_AFTER = 1.5;
/** The number of the jumper in the film; all others have a smaller one. */
const JUMPER = FIGHTERS;
const { min, max, abs, hypot, sin, cos, atan2, asin, PI } = Math;
const DEGREE = PI / 180;

export interface Settings {
  /** Shoots by itself when the middle rests on a rival. */
  automatic: boolean;
  /** The stick turns as well, so that one thumb is enough for everything. */
  oneHand: boolean;
  /** 1 is the usual one. */
  sensitivity: number;
  quality: Quality;
}

/** What the screen around the picture has to know. */
export interface HillReport {
  mode: "ride" | "play" | "watch";
  phase: HillLink["phase"];
  round: number;
  seconds: number;
  wins: [number, number];
  attackers: Team;
  you: number;
  /** Those who still have warmth. */
  warm: boolean[];
  warmth: number;
  jacket: number;
  helmet: boolean;
  wrench: boolean;
  money: number;
  held: Held;
  long: { id: string; loaded: number; spare: number } | null;
  short: { id: string; loaded: number; spare: number };
  throws: ThrowId[];
  hasCannon: boolean;
  chance: Own["chance"];
  canShop: boolean;
  scoped: boolean;
  zone: ZoneId | null;
  /** What the hands are doing: how long it takes and since when, in seconds of the match. */
  work: { what: "plant" | "disarm"; share: number } | null;
  reloading: boolean;
  /** Whom one looks at while one is a snowman. */
  watched: { who: number; canSteer: boolean } | null;
  /** Seconds until the ride is over, targets that were hit, and whether everybody is still introduced. */
  ride: { left: number; hits: number; joins: boolean; isEarly: boolean } | null;
  isBlind: boolean;
  /** A little film is shown, and until it is over there is nothing to press. */
  film: FilmId | null;
}

/** Everybody at a moment: those who still have warmth, and the snowmen. */
interface Moment {
  seen: readonly Seen[];
  snowmen: ReadonlyMap<number, Spot>;
}

/** Something for the list of what has happened. */
export type News =
  | { type: "out"; who: number; by: number | null; with: string; head: boolean; helper: number | null }
  | { type: "signal"; who: number; what: SignalId }
  | { type: "jump"; who: number; metres: number; isRecord: boolean };

export interface HillListener {
  report: (report: HillReport) => void;
  news: (news: News) => void;
  /** A phase begins, or a round has ended. */
  turn: (happening: Extract<Happening, { type: "phase" | "ended" | "set" }>) => void;
  people: () => void;
  scores: () => void;
  paid: (reward: Reward) => void;
  record: (news: { won: boolean; before: HillRecord; record: HillRecord; best: HillBest | null }) => void;
  asleep: () => void;
  broke: (isOver: boolean) => void;
  ready: () => void;
  quality: (quality: Quality) => void;
}

/** The match as it is played on this device. */
export class HillGame {
  private scene: HillScene;
  private labels: HillLabels;
  private readonly radar: Radar;
  private readonly own = new OwnFigure((who, number) => (this.link.seed % 9973) * 31 + who * 7919 + number);
  /** The figure the player steers, or null while they watch. */
  private mine: number | null = null;
  private ride: RideShow | null = null;
  private rideSeconds = 0;
  private isShort = false;
  private wants: Wants = { stick: null, jumps: false, crouches: false, quiet: false };
  private stickAt: { x: number; y: number } | null = null;
  private isShooting = false;
  private hasShot = false;
  private rests = 0;
  private restedAt = 0;
  private flying: { ball: Flying; left: number }[] = [];
  private pings: { at: Spot; text: string; team: Team; until: number }[] = [];
  private watched = 0;
  private watch: View = { eye: { x: 0, y: 30, z: 40 }, turn: PI, tilt: -0.2, roll: 0, zoom: 1 };
  private lean = 0;
  private shake = 0;
  private zoom = 1;
  private lastLook = { turn: 0, tilt: 0 };
  private blindUntil = 0;
  private blindFor = 1;
  private work: { what: "plant" | "disarm"; since: number; seconds: number } | null = null;
  private flight: { metres: number; until: number } | null = null;
  /** Metres since the last step of everybody, and which foot it was. */
  private readonly strides = new Map<number, { far: number; isLeft: boolean }>();
  private beeped = 0;
  private clock = 0;
  private reported = "";
  private isTouch = true;
  private target: { who: number; far: number; turn: number; tilt: number; isOn: boolean } | null = null;
  private lookedFor = 0;
  private size = { width: 1, height: 1, ratio: 1 };
  private game = 0;
  private isReady = false;
  /** How far the film before the ride is, or null when there is none. It is shown once in every visit at the most. */
  private opening: number | null = null;
  private hasOpened = false;
  /** Whoever holds the button in a film wants to go on. */
  isHurried = false;
  /** The last seconds, the hit of the player that is worth another look, and that look itself. */
  private readonly reel = new Reel<Moment>(HIT_MEMORY);
  private struck: { by: number; who: number; at: number } | null = null;
  private best: { clip: Clip<Moment>; by: number; who: number } | null = null;
  private replayAt: number | null = null;
  private replay: { clip: Clip<Moment>; by: Spot; beaten: Spot; seconds: number; long: number } | null = null;
  private readonly unfollow: () => void;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly canvas: HTMLCanvasElement,
    radar: HTMLCanvasElement,
    readonly link: HillLink,
    private readonly sounds: HillSounds,
    private settings: Settings,
    private readonly tell: HillListener
  ) {
    this.radar = new Radar(radar);
    this.scene = this.build();
    this.labels = new HillLabels(canvas, this.scene.camera);
    this.game = link.game;
    this.unfollow = link.listen({
      hello: () => this.begin(),
      happening: (happening) => this.follow(happening),
      own: (own) => this.adopt(own),
      people: () => this.tell.people(),
      scores: () => this.tell.scores(),
      paid: (reward) => this.tell.paid(reward),
      record: (news) => this.tell.record(news),
      asleep: () => this.tell.asleep(),
      broke: (isOver) => this.tell.broke(isOver),
    });
    this.begin();
  }

  private build(): HillScene {
    return new HillScene(this.renderer, weatherOf(this.link.seed, this.link.game), this.settings.quality, (quality) => {
      this.settings = { ...this.settings, quality };
      this.tell.quality(quality);
    });
  }

  set(settings: Settings): void {
    if (settings.quality !== this.settings.quality) this.scene.setQuality(settings.quality);
    this.settings = settings;
  }

  resize(width: number, height: number, ratio: number): void {
    this.size = { width, height, ratio };
    this.scene.resize(width, height, ratio);
    this.labels.layer.resize(width, height, min(2, ratio));
    this.radar.resize(ratio);
  }

  // Coming ------------------------------------------------------------------------------------------------------

  /** The line is open: everybody rides up first, those who come late a little faster. */
  private begin(): void {
    const { link } = this;
    this.renew();
    this.mine = this.findMine();
    this.flying = [];
    this.pings = [];
    this.isShort = link.phase !== "ride";
    if (this.isReady && this.isShort) {
      // Only the line was broken for a moment.
      this.syncOwn();
      return;
    }
    this.startRide(this.isShort ? SHORT_RIDE : max(4, link.until - link.now));
  }

  private startRide(seconds: number): void {
    this.ride?.dispose();
    this.ride = new RideShow(this.scene.scene);
    if (!this.hasOpened && takeFilm("jump")) this.opening = 0;
    this.hasOpened = true;
    this.rideSeconds = seconds;
    this.own.turn = PI - 0.5;
    this.own.tilt = -0.06;
    this.scene.hands.take("flake", this.launcherOf(this.link.you), this.link.team, false, 0.6);
  }

  /** Another match has another weather, so the whole hill is built anew. */
  private renew(): void {
    const { link } = this;
    if (link.game === this.game && weatherOf(link.seed, link.game) === this.scene.weather) return;
    this.game = link.game;
    if (weatherOf(link.seed, link.game) === this.scene.weather) return;
    this.ride?.dispose();
    this.ride = null;
    this.scene.dispose();
    this.scene = this.build();
    this.labels = new HillLabels(this.canvas, this.scene.camera);
    this.resize(this.size.width, this.size.height, this.size.ratio);
  }

  /** Whoever has seen enough gets off the lift at once. */
  skipRide(): void {
    if (this.ride && (this.isShort || this.link.phase !== "ride")) this.endRide();
  }

  private endRide(): void {
    this.opening = null;
    this.ride?.dispose();
    this.ride = null;
    this.sounds.ride(null);
    // Whoever comes in the middle of a round first sees the robot that keeps their place.
    this.watched = this.link.you;
    this.syncOwn();
  }

  private findMine(): number | null {
    const who = this.link.drivers.findIndex((driver) => driver === this.link.you);
    return who < 0 || this.link.snowmen.has(who) ? null : who;
  }

  /** Puts the own figure where the server has it. */
  private syncOwn(): void {
    this.mine = this.findMine();
    const place = this.mine === null ? null : this.link.placeOf(this.mine);
    if (this.mine === null || !place) return;
    this.own.place(this.mine, place, place.turn, place.epoch, false);
    this.link.restart(place.epoch);
    this.own.forget(this.link.own?.shot ?? 0);
    if (this.link.own) this.adopt(this.link.own);
    this.showHands();
  }

  private adopt(own: Own): void {
    const before = this.handsNow();
    this.own.adopt(own, this.link.now);
    if (this.handsNow() !== before) this.showHands();
  }

  private handsNow(): InHands {
    const { held, arm } = this.own;
    return isThrow(held) || held === "cannon" ? held : (arm ?? "shovel");
  }

  private showHands(): void {
    const { mine, link } = this;
    const who = mine ?? link.you;
    this.scene.hands.take(this.handsNow(), this.launcherOf(link.you), teamOf(who), who !== link.you, this.own.raiseSeconds);
  }

  private launcherOf(who: number): LauncherSkin {
    return this.link.driverOf(who)?.launcher ?? this.link.people[who]?.launcher ?? "launcher-classic";
  }

  // What the hands do ---------------------------------------------------------------------------------------------

  private get now(): number {
    return this.link.now;
  }

  /** Whether the own figure can run and shoot. */
  private get isFree(): boolean {
    const { phase } = this.link;
    return this.mine !== null && !this.ride && !this.replay && (phase === "playing" || phase === "planted" || phase === "over");
  }

  steer(stick: Stick | null, at: { x: number; y: number } | null): void {
    this.wants.stick = stick;
    this.stickAt = at;
    if (stick && hypot(stick.x, stick.y) > 0.4 && this.work) this.rest();
  }

  look(right: number, down: number, isTouch: boolean): void {
    this.isTouch = isTouch;
    let pace = this.settings.sensitivity / (this.zoom > 1 ? this.zoom * 0.85 : 1);
    // On a phone the view gets slower close to a rival, because a thumb covers half of them.
    if (isTouch && this.target && !this.ride) {
      const { help } = this;
      const away = hypot(this.target.turn, this.target.tilt) / DEGREE;
      if (away < help.reach) pace *= 1 - help.slower * (1 - away / help.reach);
    }
    if (this.mine === null && !this.ride) {
      if (abs(right) > 0.12) this.watchNext(right > 0 ? 1 : -1);
      return;
    }
    // Turning to the right makes the angle smaller.
    this.own.look(-right * pace, -down * pace);
    this.lookedFor = 0.12;
  }

  /** Whoever wants to do something does not have to watch any longer. True when there was a replay. */
  private endReplay(): boolean {
    if (!this.replay) return false;
    this.replay = null;
    this.isHurried = false;
    this.scene.effects.clear();
    return true;
  }

  shoot(isPressed: boolean): void {
    if (isPressed && this.endReplay()) return;
    if (isPressed && this.mine === null && !this.ride) {
      this.watchNext(1);
      return;
    }
    this.isShooting = isPressed;
    if (isPressed) this.hasShot = false;
  }

  tap(): void {
    if (this.endReplay()) return;
    if (this.mine === null && !this.ride) {
      this.watchNext(1);
      return;
    }
    this.fire();
  }

  jump(isPressed: boolean): void {
    if (isPressed && this.endReplay()) return;
    this.wants.jumps = isPressed;
    if (isPressed && this.work) this.rest();
  }

  crouch(isPressed: boolean): void {
    this.wants.crouches = isPressed;
  }

  get isCrouched(): boolean {
    return this.wants.crouches;
  }

  quiet(isPressed: boolean): void {
    this.wants.quiet = isPressed;
  }

  scope(): void {
    const { arm } = this.own;
    if (this.mine === null || !arm || !ARMS[arm].scope || this.own.reloadAt !== null || this.now < this.own.readyAt) return;
    this.own.scoped = !this.own.scoped;
    this.sounds.play("take", null, 0.5);
  }

  reload(): void {
    if (this.mine === null) return;
    const seconds = this.own.reload(this.now);
    if (seconds === null) return;
    this.link.act({ do: "reload" });
    this.scene.hands.fill(seconds);
    this.sounds.play("reload");
  }

  take(held: Held): void {
    if (this.mine === null || !this.own.take(held, this.now)) return;
    this.link.act({ do: "take", held });
    this.showHands();
    this.sounds.play("take");
  }

  /** The next thing to throw, or the first one. */
  takeThrow(): void {
    const { throws } = this.own.kit;
    if (throws.length === 0) return;
    const inOrder = THROW_IDS.filter((what) => throws.includes(what));
    const at = inOrder.indexOf(this.own.held as ThrowId);
    this.take(inOrder[(at + 1) % inOrder.length]);
  }

  roll(by: 1 | -1): void {
    const all = HOLDABLE.filter((held) => canHold(this.own.kit, held, this.own.hasCannon));
    const at = all.indexOf(this.own.held);
    this.take(all[(at + by + all.length) % all.length]);
  }

  use(isPressed: boolean): void {
    if (this.mine === null) return;
    if (!isPressed) {
      // Whoever plays with a finger only touches the button once; with a key one holds it.
      if (!this.isTouch && this.work) this.rest();
      return;
    }
    if (this.work) this.rest();
    else if (this.link.own?.chance) this.link.act({ do: "use" });
  }

  private rest(): void {
    this.link.act({ do: "rest" });
    this.work = null;
  }

  lay(): void {
    if (this.own.hasCannon) this.link.act({ do: "lay" });
  }

  buy(good: GoodId): void {
    this.link.act({ do: "buy", good });
    this.link.flush(true);
    this.sounds.play("buy");
  }

  /** Buys what helps the most for the money that is there. */
  buySmart(): GoodId[] {
    const { own } = this.link;
    if (!own?.canShop || this.mine === null) return [];
    const side = sideTeam(this.link.attackers, this.link.team);
    const list = shoppingList(own.money, this.own.kit, side);
    for (const good of list) this.link.act({ do: "buy", good });
    this.link.flush(true);
    this.sounds.play(list.length > 0 ? "buy" : "no");
    return list;
  }

  signal(what: SignalId): void {
    const at = this.pointedAt();
    this.link.act({ do: "signal", what, at: tripleAt(at) });
  }

  /** The place one looks at, for whoever wants to show it to the others. */
  private pointedAt(): Spot {
    const eye = this.mine === null ? this.watch.eye : this.own.eyes;
    const way = this.mine === null ? wayOf(this.watch.turn, this.watch.tilt) : wayOf(this.own.turn, this.own.tilt);
    const far = min(60, firstStruck(eye, way, 60)?.far ?? 60);
    const at = { x: eye.x + way.x * far, y: eye.y + way.y * far, z: eye.z + way.z * far };
    return { x: max(-45, min(45, at.x)), y: at.y, z: max(-62, min(58, at.z)) };
  }

  takeOver(): void {
    if (this.mine === null) this.link.act({ do: "steer", who: this.watched });
    this.link.flush(true);
  }

  /** Whether the player could go on with this figure right now. */
  private canSteer(who: number): boolean {
    const { link } = this;
    const isFighting = link.phase === "playing" || link.phase === "planted";
    const isRobot = (link.drivers[who] ?? null) === null;
    return isFighting && isRobot && teamOf(who) === link.team && !link.snowmen.has(who) && (who === link.you || link.snowmen.has(link.you));
  }

  /** The launcher has got another paint. */
  repaint(launcher: LauncherSkin): void {
    const { link } = this;
    const own = link.people[link.you];
    if (own) link.people = link.people.map((person, who) => (who === link.you ? { ...own, launcher } : person));
    link.act({ do: "paint" });
    if (this.ride) this.scene.hands.take("flake", launcher, link.team, false, 0.6);
    else this.showHands();
  }

  swapTeam(): void {
    this.link.act({ do: "swap" });
    this.link.flush(true);
  }

  // Shooting --------------------------------------------------------------------------------------------------------

  private fire(): void {
    if (this.ride) {
      this.fireAtTargets();
      return;
    }
    const { own, link } = this;
    if (!this.isFree || this.mine === null) return;
    if (isThrow(own.held)) {
      if (this.now < own.readyAt) return;
      link.act({ do: "toss", turn: own.turn, tilt: own.tilt, strength: 1 });
      own.tossed(this.now);
      this.scene.hands.move(true);
      window.setTimeout(() => this.showHands(), 260);
      this.sounds.play("toss");
      link.flush(true);
      return;
    }
    if (own.held === "cannon") return;
    if (own.loaded === 0 && own.arm !== "shovel") {
      if (own.reloadAt !== null || this.now < own.readyAt) return;
      if (this.isShooting && !this.hasShot) this.sounds.play("empty");
      this.reload();
      return;
    }
    if (this.work) this.rest();
    const shot = own.shoot(this.now);
    if (!shot) return;
    link.step(own.line(this.now));
    link.act({ do: "shoot", at: Math.round(link.seenAt * 1000) / 1000, turn: own.turn, tilt: own.tilt, number: shot.number });
    link.flush(true);
    this.scene.hands.stopFilling();
    if (shot.arm === "shovel") {
      this.scene.hands.move(false);
      this.sounds.shot("shovel", null);
      return;
    }
    const { up } = ARMS[shot.arm].kick;
    this.scene.hands.recoil(0.5 + up * 0.35);
    this.shake = min(1, this.shake + up * 0.09);
    this.sounds.shot(shot.arm, null);
    const from = this.scene.hands.muzzle(this.scene.camera, new THREE.Vector3());
    if (!own.scoped) this.scene.effects.breath(from);
    const eyes = own.eyes;
    const rivals = link.figures().filter((seen) => seen.team !== teamOf(this.mine!));
    const ends: Spot[] = [];
    const [who, hands] = [this.mine, this.handsNow()];
    this.note(() => this.showFlight(who, shot.arm, hands, ends));
    for (const way of shot.ways) {
      const wall = firstStruck(eyes, way, FARTHEST);
      let far = wall?.far ?? FARTHEST;
      let isRival = false;
      for (const rival of rivals) {
        const hit = struckAt(eyes, way, rival);
        if (hit && hit.far < far) [far, isRival] = [hit.far, true];
      }
      const end = { x: eyes.x + way.x * far, y: eyes.y + way.y * far, z: eyes.z + way.z * far };
      ends.push(end);
      this.scene.effects.streak(from, end);
      if (wall && !isRival) this.splash(end, facing(wall, end), !wall.solid);
      // In the air it comes apart by itself.
      else if (!isRival) this.scene.effects.splash(end, { x: -way.x, y: -way.y, z: -way.z }, true);
    }
  }

  private splash(at: Spot, normal: Spot, isSnow: boolean): void {
    this.scene.effects.splash(at, normal, isSnow);
    if (Math.random() < 0.5) this.sounds.play("splash", at);
  }

  private fireAtTargets(): void {
    const { ride, own } = this;
    if (!ride || this.opening !== null || this.clock < this.restedAt) return;
    this.restedAt = this.clock + 0.17;
    const view = this.rideView();
    const way = wayOf(own.turn, own.tilt);
    const wall = firstStruck(view.eye, way, FARTHEST);
    const far = wall?.far ?? FARTHEST;
    const end = { x: view.eye.x + way.x * far, y: view.eye.y + way.y * far, z: view.eye.z + way.z * far };
    const from = this.scene.hands.muzzle(this.scene.camera, new THREE.Vector3());
    this.scene.effects.streak(from, end);
    this.scene.effects.breath(from);
    this.scene.hands.recoil(0.7);
    this.sounds.shot("flake", null);
    if (ride.struck(view.eye, way, far) !== null) {
      this.sounds.play("target");
      this.labels.strike(true, false);
      return;
    }
    if (wall) this.splash(end, facing(wall, end), !wall.solid);
  }

  private get help(): typeof HELP {
    return this.settings.oneHand ? MORE_HELP : HELP;
  }

  /** The stick alone runs and turns, and the eyes follow the hill up and down. */
  private turnWithStick(dt: number, stick: Stick): Stick {
    const { own } = this;
    const { x, y, z } = own.eyes;
    const way = wayOf(own.turn, 0);
    const goal = this.target ? own.tilt : atan2(groundHeight(x + way.x * 9, z + way.z * 9) + 1.45 - y, 9);
    own.look(-stick.x * abs(stick.x) * ONE_HAND.turn * dt, (max(-0.6, min(0.6, goal)) - own.tilt) * min(1, ONE_HAND.level * dt));
    return { x: stick.x * ONE_HAND.aside, y: stick.y };
  }

  /** Looks which rival is closest to the middle of the picture, and helps thumbs to stay there. */
  private aimAt(seen: readonly Seen[], dt: number): void {
    const { own } = this;
    const before = this.target?.who ?? null;
    this.target = null;
    if (this.mine === null || !this.isFree) return;
    const { help } = this;
    const eyes = own.eyes;
    let best = max(9, help.reach) * DEGREE;
    const team = teamOf(this.mine);
    for (const rival of seen) {
      if (rival.team === team) continue;
      const chest = chestOf(rival);
      const { way, far } = wayTo(eyes, chest);
      const [aside, up] = [turnBetween(own.turn, atan2(way.x, way.z)), asin(way.y) - own.tilt];
      const away = hypot(aside * cos(own.tilt), up);
      if (far > 60 || away > best) continue;
      if (!isClear(eyes, chest) && !isClear(eyes, headOf(rival))) continue;
      if (!seesThrough(eyes, chest, this.link.clouds, this.now)) continue;
      best = away;
      // The shots go up with the kick, so that is what has to be on the rival and not the middle of the eye.
      const { up: kick, right } = own.aim(this.now);
      const line = wayOf(own.turn - right * DEGREE, own.tilt + kick * DEGREE);
      this.target = { who: rival.who, far, turn: aside, tilt: up, isOn: struckAt(eyes, line, rival) !== null };
    }
    const { target } = this;
    this.rests = target?.isOn && target.who === before ? this.rests + dt : 0;
    this.lookedFor = max(0, this.lookedFor - dt);
    if (!target || !this.isTouch || (this.lookedFor === 0 && !this.wants.stick)) return;
    const away = hypot(target.turn, target.tilt) / DEGREE;
    if (away > help.reach || away < 0.25) return;
    const pull = min(1, (help.pull * dt * (1 - away / help.reach)) / away);
    own.look(target.turn * pull, target.tilt * pull * 0.8);
  }

  /** Whether the launcher shoots now, because of a finger or by itself. */
  private pullTrigger(): void {
    const { own, settings, target } = this;
    const { arm, held } = own;
    if (this.isShooting) {
      const isAgain = arm !== null && ARMS[arm].isAutomatic;
      if (!this.hasShot || (isAgain && !isThrow(held))) {
        const before = own.shot;
        this.fire();
        if (own.shot !== before || !arm || isThrow(held) || own.loaded === 0) this.hasShot = true;
      }
      return;
    }
    if (!settings.automatic || !this.isTouch || !target?.isOn || !arm || arm === "shovel" || isThrow(held) || held === "cannon") return;
    if (this.rests < TRIGGER.rests || this.clock < this.restedAt) return;
    if (ARMS[arm].scope && !own.scoped && target.far > 9) return;
    // Many small snowballs at once are wasted on somebody far away.
    if (ARMS[arm].pellets > 1 && target.far > 16) return;
    const before = own.shot;
    this.fire();
    if (own.shot === before) return;
    // From further away a short burst is worth more than a long one.
    const { isAutomatic, pause } = ARMS[arm];
    const burst = target.far < 12 ? 8 : target.far < 26 ? 4 : 2;
    if (!isAutomatic) this.restedAt = this.clock + pause * 1.25;
    else if (own.trigger.heat >= burst) this.restedAt = this.clock + TRIGGER.pause + pause * burst * 0.35;
  }

  // What happens -------------------------------------------------------------------------------------------------------

  private follow(happening: Happening): void {
    const { link, sounds, mine } = this;
    const { effects } = this.scene;
    switch (happening.type) {
      case "phase":
        this.enter(happening);
        return;
      case "ended": {
        const isWon = happening.winner === link.team;
        this.replayAt = this.clock + REPLAY_AFTER;
        this.scene.scenery.cheer(1.2);
        sounds.play(isWon ? "won" : "lost");
        this.tell.turn(happening);
        return;
      }
      case "placed":
        // On the lift one sits and looks around; where one stands afterwards is asked for at the top.
        if (this.ride || happening.who !== this.findMine()) return;
        this.mine = happening.who;
        this.own.place(happening.who, { x: happening.at[0], y: happening.at[1], z: happening.at[2] }, happening.turn, happening.epoch, link.phase === "playing" || link.phase === "planted");
        link.restart(happening.epoch);
        return;
      case "driver":
        this.changeDriver();
        return;
      case "shot":
        if (happening.who === mine || this.ride || this.replay) return;
        this.showShot(happening);
        return;
      case "hit":
        this.showHit(happening);
        return;
      case "out":
        this.showOut(happening);
        return;
      case "thrown": {
        const [x, y, z] = happening.at;
        const [vx, vy, vz] = happening.speed;
        this.flying.push({ ball: { id: happening.id, what: happening.what, by: happening.by, at: { x, y, z }, speed: { x: vx, y: vy, z: vz }, age: 0, rests: false }, left: 0 });
        if (happening.by !== mine) sounds.play("toss", { x, y, z });
        return;
      }
      case "burst": {
        const at = { x: happening.at[0], y: happening.at[1], z: happening.at[2] };
        this.flying = this.flying.filter(({ ball }) => ball.id !== happening.id);
        effects.burst(happening.what, at);
        sounds.burst(happening.what, at);
        if (happening.what === "burst" && this.mine !== null) this.shake = min(1, this.shake + max(0, 1 - hypot(at.x - this.own.runner.x, at.z - this.own.runner.z) / 16) * 0.8);
        return;
      }
      case "blinded":
        if (happening.who !== mine) return;
        this.blindUntil = this.now + happening.seconds;
        this.blindFor = max(0.3, happening.seconds);
        sounds.ring(happening.seconds);
        return;
      case "reload":
        if (happening.who !== mine) sounds.play("reload", link.figure(happening.who));
        return;
      case "work":
        if (happening.who === mine) this.work = happening.what ? { what: happening.what, since: this.now, seconds: happening.seconds } : null;
        if (happening.what) sounds.play("work", link.figure(happening.who));
        return;
      case "set":
        sounds.play("gong");
        this.tell.turn(happening);
        return;
      case "disarmed":
        sounds.play("gong");
        return;
      case "boom": {
        const at = { x: happening.at[0], y: happening.at[1], z: happening.at[2] };
        effects.boom(at);
        sounds.play("boom", at);
        this.shake = 1;
        return;
      }
      case "signal": {
        const [x, y, z] = happening.at;
        if (teamOf(happening.who) !== link.team) return;
        const text = { a: "A", b: "B", help: "!", enemy: "👁", wait: "✋", thanks: "👏" }[happening.what];
        if (happening.what !== "thanks" && happening.what !== "wait") {
          const at = happening.what === "help" ? (link.figure(happening.who) ?? { x, y, z }) : { x, y, z };
          this.pings = [...this.pings.filter((ping) => ping.text !== text), { at: { x: at.x, y: at.y, z: at.z }, text, team: link.team, until: this.clock + PING_SECONDS }];
        }
        sounds.play("signal");
        this.tell.news({ type: "signal", who: happening.who, what: happening.what });
        return;
      }
      case "jump":
        this.showJump(happening.who, happening.metres);
        return;
      default:
        return;
    }
  }

  private enter(happening: Extract<Happening, { type: "phase" }>): void {
    const { sounds } = this;
    this.work = null;
    if (happening.phase !== "over") this.endReplay();
    if (happening.phase === "buying") {
      this.replayAt = this.struck = this.best = null;
      this.reel.forget();
      this.renew();
      this.scene.effects.clear();
      this.scene.effects.showCannon(null, false, 0, 0, 0);
      this.flying = [];
      this.labels.forget();
      this.blindUntil = 0;
      this.wants.crouches = false;
      if (this.ride) this.endRide();
      else this.syncOwn();
      sounds.play("horn", null, 0.6);
    } else if (happening.phase === "playing") {
      sounds.play("horn");
    }
    this.tell.turn(happening);
  }

  /** The player gets another figure, or none. */
  private changeDriver(): void {
    const mine = this.findMine();
    if (mine === this.mine) return;
    this.mine = mine;
    this.work = null;
    if (mine === null) {
      this.own.scoped = false;
      return;
    }
    // Whoever goes on with a robot looks where it has looked.
    this.syncOwn();
    this.sounds.play("take");
  }

  private showShot({ who, arm, ends }: Extract<Happening, { type: "shot" }>): void {
    const { link, sounds, scene } = this;
    const seen = link.figure(who);
    if (!seen) return;
    sounds.shot(arm, { x: seen.x, y: seen.y + 1.4, z: seen.z });
    scene.recoil(who);
    if (ends.length === 0) return;
    this.note(() => this.showFlight(who, arm, seen.hands, ends.map(([x, y, z]) => ({ x, y, z }))));
    const muzzle = scene.muzzleOf(who, seen.hands)?.clone() ?? new THREE.Vector3(seen.x, seen.y + 1.35, seen.z);
    scene.effects.breath(muzzle);
    const others = link.figures();
    for (const [x, y, z] of ends) {
      const end = { x, y, z };
      scene.effects.streak(muzzle, end);
      const isBody = others.some((other) => other.who !== who && hypot(other.x - x, other.z - z) < 0.7 && y > other.y - 0.1 && y < other.y + 2);
      const isOwnBody = this.mine !== null && hypot(this.own.runner.x - x, this.own.runner.z - z) < 0.7;
      if (isBody || isOwnBody) continue;
      const { way, far } = wayTo(muzzle, end);
      const wall = firstStruck(muzzle, way, far + 0.4);
      if (wall && abs(wall.far - far) < 0.5) this.splash(end, facing(wall, end), !wall.solid);
      // Whoever is almost hit hears it.
      if (this.mine !== null && this.missesMe(muzzle, way, far)) sounds.play("splash", null, 0.7);
    }
  }

  private missesMe(from: Spot, way: Spot, far: number): boolean {
    const eyes = this.own.eyes;
    const [dx, dy, dz] = [eyes.x - from.x, eyes.y - from.y, eyes.z - from.z];
    const along = dx * way.x + dy * way.y + dz * way.z;
    return along > 2 && along < far && hypot(dx - way.x * along, dy - way.y * along, dz - way.z * along) < 1.1;
  }

  private showHit({ who, by, part, harm }: Extract<Happening, { type: "hit" }>): void {
    const { mine, link, sounds } = this;
    const isHead = part === "head";
    if (who === mine) {
      const from = link.figure(by) ?? link.snowmen.get(by);
      if (from) this.labels.hurt(from);
      this.own.slowUntil = this.now + 0.35;
      this.lean = (Math.random() < 0.5 ? -1 : 1) * min(0.05, harm / 900);
      sounds.play("hurt");
      return;
    }
    const seen = link.figure(who);
    if (seen) {
      const at = isHead ? headOf(seen) : chestOf(seen);
      const show = () => this.scene.effects.hit(at, isHead);
      this.note(show);
      if (!this.replay) show();
    }
    if (by === mine) {
      this.labels.strike(isHead, false);
      sounds.play(isHead ? "headHit" : "hit");
    }
  }

  private showOut(happening: Extract<Happening, { type: "out" }>): void {
    const { who, by } = happening;
    const { mine, link, sounds } = this;
    const at = link.snowmen.get(who);
    if (who === mine) {
      const { x, y, z } = this.own.runner;
      link.snowmen.set(who, { x, y, z });
      this.watch = { eye: this.own.eyes, turn: this.own.turn, tilt: this.own.tilt, roll: 0, zoom: 1 };
      this.mine = null;
      this.own.scoped = false;
      this.work = null;
      this.isShooting = false;
      this.wants = { ...this.wants, jumps: false, crouches: false };
      this.watched = this.firstToWatch(by);
    }
    const place = link.snowmen.get(who) ?? at;
    if (place) {
      const spot = { ...place };
      const show = () => {
        this.scene.effects.snowIn(spot);
        sounds.play("snowed", spot);
      };
      this.note(show);
      show();
    }
    if (by !== null && by === mine) {
      this.struck = { by, who, at: this.clock };
      this.labels.strike(happening.head, true);
      sounds.play("outDone");
    }
    this.tell.news({ type: "out", who, by, with: happening.with, head: happening.head, helper: happening.helper });
    if (this.mine === null && who === this.watched) this.watched = this.firstToWatch(null);
  }

  // Once more ------------------------------------------------------------------------------------------------------------

  private note(show: () => void): void {
    if (!this.replay && !this.ride) this.reel.note(this.clock, show);
  }

  /** The snowballs of a shot, seen from outside. */
  private showFlight(who: number, arm: ArmId, hands: Seen["hands"], ends: readonly Spot[]): void {
    const { scene, sounds } = this;
    const muzzle = scene.muzzleOf(who, hands)?.clone();
    if (!muzzle) return;
    scene.recoil(who);
    sounds.shot(arm, muzzle);
    scene.effects.breath(muzzle);
    for (const end of ends) scene.effects.streak(muzzle, end);
  }

  /** The figure of the player as the others see it. */
  private ownSeen(who: number): Seen {
    const { runner, turn, tilt, reloadAt } = this.own;
    const { x, y, z, crouch, speedX, speedZ, stands } = runner;
    const flags = (stands ? FLAG.stands : 0) | (reloadAt !== null ? FLAG.reloads : 0) | (this.work ? FLAG.works : 0);
    return { who, team: teamOf(who), x, y, z, turn, tilt, crouch, speedX, speedZ, flags, hands: this.handsNow() };
  }

  /** Remembers this moment, and keeps the last hit of the player for the end of the round. */
  private remember(others: readonly Seen[]): void {
    const { reel, clock, link, struck } = this;
    if (reel.isDue(clock)) reel.keep(clock, { seen: this.mine === null ? others : [...others, this.ownSeen(this.mine)], snowmen: new Map(link.snowmen) });
    if (!struck || clock < struck.at + HIT.after) return;
    const clip = reel.cut(struck.at, HIT.before, HIT.after);
    if (clip) this.best = { clip, by: struck.by, who: struck.who };
    this.struck = null;
  }

  /** After the round the player sees their last hit once more, if there was one and nothing has to be done any more. */
  private beginReplay(): void {
    const { best, link } = this;
    this.replayAt = this.best = null;
    if (!best || link.phase !== "over") return;
    const { before } = takesAt(best.clip, best.clip.top);
    const by = before.seen.find(({ who }) => who === best.by);
    const beaten = before.seen.find(({ who }) => who === best.who) ?? before.snowmen.get(best.who);
    if (!by || !beaten || !takeFilm("replay")) return;
    this.scene.effects.clear();
    this.isHurried = false;
    this.shake = 0;
    this.replay = { clip: best.clip, by: { x: by.x, y: by.y, z: by.z }, beaten: { x: beaten.x, y: beaten.y, z: beaten.z }, seconds: 0, long: replaySeconds(best.clip) };
  }

  /** As far as one can go from one place to another before something is in the way. */
  private readonly most = (from: Spot, to: Spot): Spot => {
    const { way, far } = wayTo(from, to);
    const free = max(0.3, (firstStruck(from, way, far + 0.3)?.far ?? far + 0.3) - 0.3);
    return { x: from.x + way.x * free, y: from.y + way.y * free, z: from.z + way.z * free };
  };

  private drawReplay(dt: number): void {
    const { link, labels } = this;
    const replay = this.replay!;
    const { clip, by, beaten } = replay;
    const passed = dt * (this.isHurried ? FILM_HURRY : 1);
    const last = replay.seconds === 0 ? -Infinity : momentOf(clip, replay.seconds);
    replay.seconds += passed;
    const at = momentOf(clip, replay.seconds);
    const { before, after, share } = takesAt(clip, at);
    const seen = before.seen.map((one) => {
      const next = after.seen.find(({ who }) => who === one.who) ?? one;
      const mix = (key: "x" | "y" | "z" | "tilt" | "crouch") => one[key] + (next[key] - one[key]) * share;
      return { ...one, x: mix("x"), y: mix("y"), z: mix("z"), tilt: mix("tilt"), crouch: mix("crouch"), turn: one.turn + turnBetween(one.turn, next.turn) * share };
    });
    const { eye, look } = hitSight(by, beaten, at - clip.top, this.most);
    const view = this.viewFrom(eye, look);
    this.scene.showSnowmen(before.snowmen, teamOf, (who) => !link.people[who]);
    // In slow motion the snow in the air is slow as well.
    const pace = replay.seconds < replay.long ? (at - max(last, clip.from)) / max(0.0001, passed) : 1;
    this.scene.draw({
      view,
      fighters: seen.map((one) => this.shown(one)),
      hands: null,
      clouds: [],
      thrown: [],
      cannon: link.cannon,
      hurry: 0,
      rope: (this.clock * LIFT_PACE) % LOOP,
      now: this.now,
      clock: this.clock,
      dt: passed * min(1, max(0.2, pace)),
    });
    for (const cue of clip.cues) if (cue.at > last && cue.at <= at) cue.show();
    this.sounds.listen(view.eye, view.turn);
    this.sounds.goOn({ wind: 0, cannon: 0, joy: this.scene.scenery.cheering });
    labels.layer.begin();
    labels.layer.veil("#ffffff", 1 - replay.seconds / 0.3);
    this.report();
    if (replay.seconds >= replay.long) this.endReplay();
  }

  private viewFrom(eye: Spot, look: Spot): View {
    const { way } = wayTo(eye, look);
    return { eye, turn: atan2(way.x, way.z), tilt: asin(way.y), roll: 0, zoom: 1 };
  }

  /** The film before the ride: somebody jumps from the real edge, and then the camera flies to the chair of the player. */
  private openWith(seat: View, dt: number): { view: View; jumper: ShownFighter; metres: number | null } | null {
    if (this.opening === null) return null;
    const long = FILM_SECONDS.jump;
    const before = this.opening;
    const seconds = (this.opening = before + dt * (this.isHurried ? FILM_HURRY : 1));
    if (seconds >= long) {
      this.opening = null;
      this.isHurried = false;
      return null;
    }
    const { leaves, lands } = JUMP_SCENES;
    const { x, y, z, speed, flies } = jumperAt(seconds);
    if (before < leaves && seconds >= leaves) this.scene.scenery.cheer(1.2);
    if (before < lands && seconds >= lands) {
      this.scene.effects.snowIn({ x, y: y - 0.8, z });
      this.scene.scenery.cheer(1.4);
      this.sounds.play("landing");
      this.sounds.play("target");
    }
    const { eye, look } = jumpSight(seconds);
    const from = this.viewFrom(eye, look);
    const share = landedAt(seconds, long);
    const view: View = {
      eye: bowTo(eye, seat.eye, share),
      turn: from.turn + turnBetween(from.turn, seat.turn) * share,
      tilt: from.tilt + (seat.tilt - from.tilt) * share,
      roll: seat.roll * share,
      zoom: 1,
    };
    const flags = flies ? 0 : FLAG.stands;
    const seen: Seen = { who: JUMPER, team: 1, x, y, z, turn: 0, tilt: 0, crouch: flies ? 0 : 1, speedX: 0, speedZ: speed, flags, hands: "flake" };
    const jumper: ShownFighter = { seen, look: randomLook(this.link.seed % 997), launcher: "launcher-classic", skis: flies ? "air" : "track" };
    return { view, jumper, metres: seconds > leaves ? jumpLength(min(z, jumperAt(lands).z)) : null };
  }

  private showJump(who: number, metres: number): void {
    const { link, sounds } = this;
    const isPerson = (link.drivers[who] ?? null) !== null;
    const isRecord = isPerson && metres > (link.best?.jump ?? 0);
    if (isRecord) link.best = { name: link.driverOf(who)!.name, jump: metres };
    this.scene.scenery.cheer(metres > 115 ? 1.3 : 0.6);
    if (metres > 110) sounds.play("target", link.figure(who), 0.7);
    if (isPerson || metres > 100) this.tell.news({ type: "jump", who, metres, isRecord });
    const seen = link.figure(who);
    if (who === this.mine) this.flight = { metres, until: this.clock + 2.6 };
    else if (seen) this.labels.layer.float(`${metres.toFixed(1).replace(".", ",")} m`, seen.x, seen.y + 2.3, seen.z, true);
  }

  // Watching -------------------------------------------------------------------------------------------------------------

  private get watchable(): Seen[] {
    const seen = this.link.figures();
    const friends = seen.filter(({ team }) => team === this.link.team);
    return friends.length > 0 ? friends : seen;
  }

  private firstToWatch(by: number | null): number {
    const all = this.watchable;
    const { x, z } = this.own.runner;
    const [closest] = [...all].sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z));
    return closest?.who ?? by ?? this.link.you;
  }

  watchNext(by: 1 | -1): void {
    const all = this.watchable.map(({ who }) => who).sort((a, b) => a - b);
    if (all.length === 0) return;
    const at = all.indexOf(this.watched);
    this.watched = all[(at + by + all.length) % all.length];
    this.sounds.play("tick");
  }

  /** From behind the shoulder of somebody else, or around what is left to see. */
  private watchView(dt: number): View {
    const { link, watch } = this;
    let seen = link.figure(this.watched);
    if (!seen) {
      this.watched = this.firstToWatch(null);
      seen = link.figure(this.watched);
    }
    const share = min(1, dt * 7);
    if (!seen) {
      const { cannon } = link;
      const at = "at" in cannon ? cannon.at : { x: 0, y: 1, z: 20 };
      const turn = watch.turn + dt * 0.2;
      const goal = { x: at.x - sin(turn) * 11, y: at.y + 6, z: at.z - cos(turn) * 11 };
      watch.turn = turn;
      watch.tilt += (-0.45 - watch.tilt) * share;
      for (const axis of ["x", "y", "z"] as const) watch.eye[axis] += (goal[axis] - watch.eye[axis]) * share * 0.5;
      return watch;
    }
    watch.turn += turnBetween(watch.turn, seen.turn) * share;
    watch.tilt += (max(-0.7, min(0.5, seen.tilt)) - 0.1 - watch.tilt) * share;
    const head = { x: seen.x, y: seen.y + (seen.crouch > 0.5 ? 1.3 : 1.75), z: seen.z };
    const way = wayOf(watch.turn, watch.tilt);
    const back = { x: -way.x, y: -way.y, z: -way.z };
    const free = max(0.4, (firstStruck(head, back, 3.1)?.far ?? 3.1) - 0.25);
    const goal = { x: head.x + back.x * free - cos(watch.turn) * 0.45, y: head.y + back.y * free + 0.12, z: head.z + back.z * free + sin(watch.turn) * 0.45 };
    const isFar = hypot(goal.x - watch.eye.x, goal.z - watch.eye.z) > 9;
    for (const axis of ["x", "y", "z"] as const) watch.eye[axis] += (goal[axis] - watch.eye[axis]) * (isFar ? 1 : min(1, dt * 12));
    return watch;
  }

  private rideView(): View {
    const seat = this.ride!.seat(this.rideShare);
    return { eye: seat, turn: this.own.turn, tilt: this.own.tilt, roll: sin(this.clock * 1.1) * 0.012, zoom: 1 };
  }

  /** In the first part of the ride a list shows who comes along, and it covers those on the chairs ahead. */
  private get isEarly(): boolean {
    return this.rideShare < 0.45;
  }

  private get rideShare(): number {
    if (!this.ride) return 1;
    const { link } = this;
    // At the beginning of a match everybody arrives at the same moment.
    return this.isShort ? this.ride.age / this.rideSeconds : 1 - (link.until - link.now) / SECONDS.ride;
  }

  // The game loop -----------------------------------------------------------------------------------------------------------

  /** One small step in time, always the same one. */
  step(dt: number): void {
    const { own, link } = this;
    if (!link.isThere) return;
    const isFree = this.isFree && this.now >= 0;
    if (this.mine !== null && !this.ride) {
      let wants = this.work ? { ...this.wants, stick: null, jumps: false, crouches: true } : this.wants;
      if (this.settings.oneHand && this.isTouch && wants.stick) wants = { ...wants, stick: this.turnWithStick(dt, wants.stick) };
      const before = own.runner.z;
      const moments = own.step(dt, this.now, wants, isFree);
      for (const moment of moments) {
        if (moment.type === "jumped") this.sounds.play("landing", null, 0.4);
        if (moment.type === "tookOff") this.scene.scenery.cheer(0.9);
        if (moment.type === "landed" && moment.hard > 3) {
          this.sounds.play("landing", null, min(1.4, moment.hard / 9));
          this.shake = min(1, this.shake + moment.hard * 0.012);
        }
      }
      if (own.isNews(dt, moments, before)) link.step(own.line(this.now));
    }
    for (const flight of this.flying) {
      flight.left += dt;
      while (flight.left >= THROW_STEP) {
        flight.left -= THROW_STEP;
        if (flown(flight.ball, THROW_STEP)) this.sounds.play("bounce", flight.ball.at);
      }
    }
    if (this.ride && this.isShooting) this.fireAtTargets();
  }

  draw(dt: number): void {
    const { link, own, labels } = this;
    this.clock += dt;
    if (!link.isThere) {
      labels.layer.begin();
      return;
    }
    if (this.ride) {
      this.drawRide(dt);
      link.flush();
      return;
    }
    if (this.replayAt !== null && this.clock >= this.replayAt) this.beginReplay();
    if (this.replay) {
      this.drawReplay(dt);
      link.flush();
      return;
    }
    const seen = link.figures();
    this.aimAt(seen, dt);
    if (this.isFree) this.pullTrigger();
    const isMine = this.mine !== null;
    const scope = own.arm ? ARMS[own.arm].scope : undefined;
    const wanted = isMine && own.scoped && scope ? scope.zoom : 1;
    this.zoom += (wanted - this.zoom) * min(1, dt * 16);
    if (abs(this.zoom - wanted) < 0.02) this.zoom = wanted;
    this.lean *= max(0, 1 - dt * 7);
    this.shake = max(0, this.shake - dt * 2.8);
    const view = isMine ? this.ownView() : this.watchView(dt);
    const others = seen.filter(({ who }) => who !== this.mine);
    this.remember(others);
    this.walkAlong(others, dt);
    this.scene.showSnowmen(link.snowmen, teamOf, (who) => link.people[who] === null || link.people[who] === undefined);
    this.scene.showDrops(link.drops);
    const { cannon } = link;
    const hurry = cannon.state === "set" ? max(0, min(1, 1 - (link.until - this.now) / SECONDS.planted)) : 0;
    this.beep(hurry, dt);
    const [turned, tilted] = [turnBetween(this.lastLook.turn, own.turn), own.tilt - this.lastLook.tilt];
    this.lastLook = { turn: own.turn, tilt: own.tilt };
    this.scene.draw({
      view,
      fighters: others.map((other) => this.shown(other)),
      hands: isMine ? { speed: own.speed, stands: own.runner.stands, turned, tilted, isScoped: own.scoped && this.zoom > 1.3, works: this.work !== null, crouch: own.runner.crouch } : null,
      clouds: link.clouds,
      thrown: this.flying.map(({ ball }) => ({ what: ball.what, at: ball.at })),
      cannon,
      hurry,
      rope: (this.clock * LIFT_PACE) % LOOP,
      now: this.now,
      clock: this.clock,
      dt,
    });
    this.scene.scenery.screen.show(this.screenNews());
    this.sounds.listen(view.eye, view.turn);
    this.sounds.goOn({
      wind: isMine && (own.runner.flies || own.runner.floor === "ice") ? min(1, own.speed / 15) : 0,
      cannon: cannon.state === "set" ? (0.35 + hurry * 0.65) / (1 + (hypot(cannon.at.x - view.eye.x, cannon.at.z - view.eye.z) / 11) ** 1.6) : 0,
      joy: this.scene.scenery.cheering,
    });
    this.write(view, others, dt);
    this.drawRadar(view, seen);
    this.report();
    link.flush();
    this.arrive();
  }

  private arrive(): void {
    if (this.isReady) return;
    this.isReady = true;
    this.tell.ready();
  }

  private ownView(): View {
    const { own, shake } = this;
    const { up, right } = own.aim(this.now);
    // The eye goes up half as far as the shots do, as everybody expects who has ever held one.
    return {
      eye: own.eyes,
      turn: own.turn - right * DEGREE * 0.5 + sin(this.clock * 61) * shake * 0.009,
      tilt: max(-1.5, min(1.5, own.tilt + up * DEGREE * 0.5 + sin(this.clock * 73) * shake * 0.009)),
      roll: this.lean + sin(this.clock * 47) * shake * 0.006,
      zoom: this.zoom,
    };
  }

  private shown(seen: Seen): ShownFighter {
    const { link } = this;
    const person = link.people[seen.who] ?? null;
    // Whoever steers a robot of the team is still seen as that robot; only its name tells.
    const isPerson = person !== null && link.drivers[seen.who] === seen.who;
    return { seen, look: isPerson ? person.look : null, launcher: this.launcherOf(seen.who) };
  }

  private drawRide(dt: number): void {
    const { link, own, labels } = this;
    const ride = this.ride!;
    ride.draw(dt);
    const share = this.rideShare;
    if (this.isShort && (share >= 1 || (link.phase === "buying" && this.findMine() !== null))) {
      this.endRide();
      return;
    }
    const seat = this.rideView();
    const opening = this.openWith(seat, dt);
    const view = opening?.view ?? seat;
    const riders = ride.riders(min(1, share), link.you, () => "flake", this.clock);
    const [turned, tilted] = [turnBetween(this.lastLook.turn, own.turn), own.tilt - this.lastLook.tilt];
    this.lastLook = { turn: own.turn, tilt: own.tilt };
    this.scene.draw({
      view,
      fighters: [
        ...riders.map((rider) => ({ seen: rider, look: link.people[rider.who]?.look ?? null, launcher: this.launcherOf(rider.who) })),
        ...(opening ? [opening.jumper] : []),
      ],
      hands: opening ? null : { speed: 0, stands: true, turned, tilted, isScoped: false, works: false, crouch: 0 },
      clouds: [],
      thrown: [],
      cannon: { state: "carried", by: 0 },
      hurry: 0,
      rope: ride.rope(min(1, share)),
      now: this.now,
      clock: this.clock,
      dt,
    });
    this.scene.scenery.screen.show(this.screenNews());
    this.sounds.listen(view.eye, view.turn);
    this.sounds.goOn({ wind: opening ? 0.4 : 0.12, cannon: 0, joy: opening ? this.scene.scenery.cheering : 0 });
    this.sounds.ride(dt);
    labels.layer.begin();
    if (opening) {
      if (opening.metres !== null && landedAt(this.opening ?? 0, FILM_SECONDS.jump) < 0.5) labels.metres(opening.metres, (this.opening ?? 0) >= JUMP_SCENES.lands);
      labels.layer.veil("#ffffff", 1 - ride.age / 0.9);
      this.report();
      this.arrive();
      return;
    }
    if (!this.isEarly || this.size.width > this.size.height) for (const rider of riders) this.nameOf(rider, view.eye, 40);
    labels.crosshair({ up: 0, right: 0, wide: 0.6 }, false, true);
    labels.answers(view.eye, view.turn, dt);
    labels.layer.veil("#ffffff", 1 - ride.age / 0.9);
    this.drawStick();
    labels.layer.drawFloats(dt);
    this.report();
    this.arrive();
  }

  /** The names over the heads: always for friends, and for a rival only while one aims at them. */
  private nameOf(seen: Seen, eye: Spot, most: number): void {
    const { link } = this;
    const far = hypot(seen.x - eye.x, seen.y - eye.y, seen.z - eye.z);
    const isFriend = seen.team === link.team;
    if (!isFriend && !(this.target?.who === seen.who && hypot(this.target.turn, this.target.tilt) < 2.5 * DEGREE) && !this.ride) return;
    const driver = link.driverOf(seen.who);
    const person = driver ?? (this.ride ? (link.people[seen.who] ?? null) : null);
    this.labels.name({ x: seen.x, y: seen.y + (seen.crouch > 0.5 ? 1.5 : FIGURE_TOP), z: seen.z }, person?.name ?? robotName(link.seed, seen.who), seen.team, person === null, far < most || !isFriend);
  }

  private write(view: View, others: readonly Seen[], dt: number): void {
    const { labels, link, own } = this;
    const { layer } = labels;
    layer.begin();
    const isMine = this.mine !== null;
    if (!own.scoped || !isMine) for (const seen of others) this.nameOf(seen, view.eye, 24);
    if (!(isMine && own.scoped)) this.drawMarks(view);

    // Inside of a blizzard one sees nothing but snow.
    let thick = 0;
    for (const { at, since } of link.clouds) {
      const radius = cloudRadius(this.now - since);
      const gap = hypot(view.eye.x - at.x, view.eye.y - at.y - 1, view.eye.z - at.z);
      if (radius > 0) thick = max(thick, min(1, max(0, (radius - gap) / (radius * 0.35) + 0.35)));
    }
    layer.veil("#e9f0f7", thick * 0.9);
    if (isMine) {
      const warmth = link.own?.warmth ?? 100;
      labels.frost(max(0, 1 - warmth / 70) * 0.85);
      if (own.scoped && this.zoom > 1.3) labels.scope(own.speed * 3);
      else if (own.held !== "cannon" && this.now > 0) labels.crosshair(this.half(own.aim(this.now)), this.target?.isOn ?? false, own.isReady(this.now) || own.arm === null);
      if (isThrow(own.held)) this.drawThrow();
    }
    labels.answers(view.eye, view.turn, dt);
    layer.drawFloats(dt);
    this.drawFlight();
    this.drawStick();
    const blind = this.blindUntil - this.now;
    if (isMine && blind > 0) layer.veil("#ffffff", min(1, (blind / this.blindFor) * 1.7));
  }

  /** The eye has gone half of the way with the kick already, so only the other half is left to show. */
  private half({ up, right, wide }: { up: number; right: number; wide: number }): { up: number; right: number; wide: number } {
    return { up: up * 0.5, right: right * 0.5, wide };
  }

  private drawStick(): void {
    const { stick } = this.wants;
    if (this.stickAt && stick) this.labels.layer.stick(this.stickAt, STICK_RADIUS, stick.x, stick.y);
  }

  private drawMarks({ eye }: View): void {
    const { labels, link } = this;
    const { cannon } = link;
    this.pings = this.pings.filter(({ until }) => until > this.clock);
    const far = (at: Spot) => hypot(at.x - eye.x, at.z - eye.z);
    if (link.phase !== "planted" && link.phase !== "over") {
      const carries = this.mine !== null && this.own.hasCannon;
      for (const site of ["a", "b"] as const) {
        const { x, z } = middleOfSite(site);
        const at = placeAt(x, z);
        labels.mark({ text: site.toUpperCase(), at: { ...at, y: at.y + 3.4 }, paint: "rgba(224, 108, 12, 0.95)", stays: carries, far: far(at) > 14 ? far(at) : null });
      }
    }
    if (cannon.state === "set" || (cannon.state === "lying" && link.team === link.attackers)) {
      labels.mark({ text: "❄", at: { ...cannon.at, y: cannon.at.y + 1.9 }, paint: cannon.state === "set" ? "#d9341f" : "#d99a1f", stays: true, far: far(cannon.at) });
    }
    for (const { at, text } of this.pings) labels.mark({ text, at: { ...at, y: at.y + 1.6 }, paint: "rgba(40, 52, 70, 0.92)", stays: true, far: far(at) });
  }

  /** The way a throw would take, as a row of dots. */
  private drawThrow(): void {
    const { own, labels } = this;
    if (!isThrow(own.held) || this.now < own.readyAt || (this.isTouch === false && !this.isShooting)) return;
    const pen = this.canvas.getContext("2d")!;
    pen.fillStyle = "rgba(255, 255, 255, 0.85)";
    const dots: Spot[] = [];
    const end = flightOf(own.held, own.eyes, own.turn, own.tilt, 1, (at) => dots.push(at));
    for (const dot of dots.slice(1)) {
      const { x, y, ahead, scale } = labels.layer.project(dot.x, dot.y, dot.z);
      if (!ahead) continue;
      pen.beginPath();
      pen.arc(x, y, max(1.4, min(5, scale * 0.04)), 0, PI * 2);
      pen.fill();
    }
    const { x, y, ahead, scale } = labels.layer.project(end.x, end.y, end.z);
    if (!ahead) return;
    pen.strokeStyle = TEAM_CSS[this.link.team];
    pen.lineWidth = 3;
    pen.beginPath();
    pen.ellipse(x, y, max(7, scale * 0.5), max(4, scale * 0.22), 0, 0, PI * 2);
    pen.stroke();
  }

  private drawFlight(): void {
    const { own, flight, labels } = this;
    if (this.mine !== null && own.runner.flies && own.runner.z > TABLE.z) {
      labels.metres(jumpLength(own.runner.z), false);
      return;
    }
    if (!flight) return;
    if (this.clock > flight.until) this.flight = null;
    else labels.metres(flight.metres, true);
  }

  private drawRadar(view: View, seen: readonly Seen[]): void {
    const { link } = this;
    const { cannon } = link;
    const dots = seen.map((one) => ({ seen: one, isRobot: (link.drivers[one.who] ?? null) === null, isOwn: one.who === this.mine }));
    const isKnown = cannon.state === "set" || (cannon.state === "lying" && link.team === link.attackers);
    this.radar.draw(view.eye, view.turn, link.team, dots, isKnown && "at" in cannon ? cannon.at : null, this.pings, this.clock);
  }

  /** Steps of everybody: what one hears of them, and what is left in the snow. */
  private walkAlong(others: readonly Seen[], dt: number): void {
    for (const seen of others) {
      const { who, flags, crouch } = seen;
      const isWalking = (flags & FLAG.stands) > 0 && skisOf(seen) === "none";
      this.tread(who, seen, isWalking, (flags & FLAG.quiet) > 0 || crouch > 0.5, dt);
    }
    if (this.mine === null) return;
    const { runner } = this.own;
    this.tread(this.mine, runner, runner.stands && runner.floor !== "ice" && !runner.flies, this.wants.quiet || runner.crouch > 0.5, dt);
  }

  private tread(who: number, { x, y, z, speedX, speedZ }: Spot & { speedX: number; speedZ: number }, isWalking: boolean, isQuiet: boolean, dt: number): void {
    const { own, sounds, scene, strides } = this;
    const known = strides.get(who) ?? { far: 0, isLeft: false };
    strides.set(who, known);
    const speed = hypot(speedX, speedZ);
    known.far += speed * dt;
    if (!isWalking || speed < 0.8 || known.far < 1.35 + speed * 0.09) return;
    known.far = 0;
    known.isLeft = !known.isLeft;
    const isOwn = who === this.mine;
    const floor = floorAt(x, z, y + 0.3).solid?.is ?? "snow";
    const sound = floor === "snow" || floor === "deck" ? "snowStep" : floor === "planks" || floor === "stairs" || floor === "wood" ? "woodStep" : "stoneStep";
    if (speed > 2.9 && !isQuiet) sounds.play(sound, isOwn ? null : { x, y, z }, isOwn ? 0.42 : 1);
    if (floor !== "snow" || (!isOwn && hypot(x - own.runner.x, z - own.runner.z) > 45)) return;
    const slope = groundSlope(x, z);
    const tall = hypot(slope.x, 1, slope.z);
    scene.effects.footprint({ x, y, z }, { x: -slope.x / tall, y: 1 / tall, z: -slope.z / tall }, atan2(speedX, speedZ), known.isLeft);
  }

  /** The cannon beeps, faster and faster. */
  private beep(hurry: number, dt: number): void {
    const { cannon } = this.link;
    if (cannon.state !== "set") {
      this.beeped = 0;
      return;
    }
    this.beeped -= dt;
    if (this.beeped > 0) return;
    this.beeped = 1.05 - hurry * 0.9;
    this.sounds.play("beep", cannon.at);
  }

  private screenNews(): { wins: readonly [number, number]; line: string; isSpecial: boolean } {
    const { link, clock } = this;
    const left = max(0, Math.ceil(link.until - this.now));
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (link.phase === "planted") return { wins: link.wins, line: `❄ ${time}`, isSpecial: Math.floor(clock * 2) % 2 === 0 };
    if (link.best && Math.floor(clock / 6) % 3 === 2) return { wins: link.wins, line: `${link.best.jump.toFixed(1).replace(".", ",")} m  ${link.best.name}`, isSpecial: true };
    return { wins: link.wins, line: time, isSpecial: false };
  }

  // For the screen around the picture ------------------------------------------------------------------------------------

  private report(): void {
    const { link, own, ride } = this;
    const { kit } = own;
    const isMine = this.mine !== null;
    const watched = isMine || ride ? null : this.watched;
    const view = isMine ? own.runner : this.watch.eye;
    const report: HillReport = {
      mode: ride ? "ride" : isMine ? "play" : "watch",
      phase: link.phase,
      round: link.round,
      seconds: max(0, Math.ceil(link.until - this.now)),
      wins: link.wins,
      attackers: link.attackers,
      you: link.you,
      warm: Array.from({ length: FIGHTERS }, (_, who) => !link.snowmen.has(who)),
      warmth: isMine ? (link.own?.warmth ?? 0) : 0,
      jacket: kit.jacket,
      helmet: kit.helmet,
      wrench: kit.wrench,
      money: link.own?.money ?? 0,
      held: own.held,
      long: kit.long && { ...kit.long },
      short: { ...kit.short },
      throws: THROW_IDS.filter((what) => kit.throws.includes(what)),
      hasCannon: own.hasCannon,
      chance: isMine ? (link.own?.chance ?? null) : null,
      canShop: isMine && !ride && (link.own?.canShop ?? false),
      scoped: own.scoped,
      zone: ride ? null : zoneAt(isMine ? view : (link.figure(this.watched) ?? view)),
      work: this.work && { what: this.work.what, share: Math.round(min(1, (this.now - this.work.since) / this.work.seconds) * 25) / 25 },
      reloading: own.reloadAt !== null,
      watched: watched === null ? null : { who: watched, canSteer: this.canSteer(watched) },
      ride: ride && { left: max(0, Math.ceil(this.isShort ? this.rideSeconds - ride.age : link.until - this.now)), hits: ride.hits.size, joins: this.isShort, isEarly: this.isEarly },
      isBlind: this.blindUntil > this.now,
      film: this.replay ? "replay" : this.opening !== null ? "jump" : null,
    };
    const summary = JSON.stringify(report);
    if (summary === this.reported) return;
    this.reported = summary;
    this.tell.report(report);
  }

  dispose(): void {
    this.unfollow();
    this.ride?.dispose();
    this.scene.dispose();
  }
}
