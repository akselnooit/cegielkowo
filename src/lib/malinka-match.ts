/**
 * One match in Malinka: five against five, with robots in every place nobody has taken. The attackers want to
 * set up a snow cannon on one of two sites, the defenders keep them from it or switch it off in time. Whoever
 * runs out of warmth is a snowman until the next round. Time comes from outside, so that a test can play a
 * whole match in a moment.
 */

import type { Spot } from "@/lib/cave-grid";
import {
  ARMS,
  BURST_REACH,
  CALM,
  FARTHEST,
  FULL_WARMTH,
  SCOPED_PACE,
  SHOVEL_REACH,
  THROWS,
  armIn,
  burstHarm,
  canHold,
  filled,
  firstKit,
  goodPrice,
  harmOf,
  heatAt,
  heated,
  isThrow,
  shotAngles,
  shotWay,
  wayOf,
  withGood,
  type Aiming,
  type ArmId,
  type GoodId,
  type Held,
  type Kit,
  type Loaded,
  type Part,
  type Side,
  type ThrowId,
  type Trigger,
} from "@/lib/malinka-arms";
import { LANDING_HALF, TABLE, TRACK, TRACK_HALF, groundHeight, heightOn, jumpLength } from "@/lib/malinka-ground";
import { CANNON_MONEY, FIRST_MONEY, earned, lossMoney, winMoney, type Ending } from "@/lib/malinka-money";
import { STARTS, isAtStart, siteAt, type SiteId } from "@/lib/malinka-places";
import { Past, chestOf, headOf, struckAt, type Stance } from "@/lib/malinka-shots";
import { firstStruck, isClear } from "@/lib/malinka-sight";
import { CLOUD_SECONDS, THROW_STEP, blindness, flown, isDone, seesThrough, thrown, type Cloud, type Flying } from "@/lib/malinka-throws";
import {
  EYES,
  HALF,
  RUN_SPEED,
  TALL,
  eyeHeight,
  floorAt,
  hasRoom,
  isInFlightPath,
  run,
  runnerAt,
  type Moment,
  type Runner,
  type Wish,
} from "@/lib/malinka-walking";
import { createRandom } from "@/lib/random";
import { turnBetween } from "@/lib/walking";

export type Team = 0 | 1;
export const TEAM_SIZE = 5;
export const FIGHTERS = TEAM_SIZE * 2;
export const teamOf = (who: number): Team => (who < TEAM_SIZE ? 0 : 1);
export const sideTeam = (attackers: Team, team: Team): Side => (team === attackers ? "attack" : "defence");

/** Whoever has won so many rounds has won the match, and after so many rounds the sides are swapped. */
export const ROUNDS_TO_WIN = 7;
export const HALF_ROUNDS = 6;

/**
 * Up with the lift, a moment for shopping, the round itself, the round with the cannon running, a moment to
 * see how it has ended, and the end of the match.
 */
export type Phase = "ride" | "buying" | "playing" | "planted" | "over" | "finished";
export const SECONDS: Record<Phase, number> = { ride: 24, buying: 12, playing: 95, planted: 36, over: 6, finished: 20 };
/** For so long after the start of a round one can still buy something, as long as one has not left. */
const LATE_SHOPPING = 10;

export const PLANT_SECONDS = 3.2;
export const DISARM_SECONDS = { bare: 8, wrench: 4.5 } as const;
const DISARM_REACH = 2;
/** Everything that close to the cannon is covered with snow when it is done. */
const BOOM_REACH = 13;
const TAKE_REACH = 1.1;
/** What was dropped can be picked up after a moment, or it would never lie anywhere. */
const DROP_REST = 0.7;

/** A shot may come a little too early, because two of them can need a different time to get here. */
const TOLERANCE = 0.86;
/** For the same reason the hands of a person are ready so many seconds before the match thinks so. */
const EARLY = 0.25;
/** Seconds until a device that does not listen is told again where its figure stands. */
const PATIENCE = 1;
/** How fast a device may be at most, and for so many seconds its words may be stuck on their way without any harm. */
const FASTEST = { running: RUN_SPEED * 1.2, flying: 19 };
const LATE = 1;
/** Metres one can be over the ground after a jump. */
const JUMPED = 2.1;
/** Whoever is hit is slower for a moment. */
export const STUMBLE = { seconds: 0.35, pace: 0.62 };

/** Snow is always in the air on the hill: further away than this nobody can be made out. The picture gets lost in it as well. */
export const SIGHT = 54;

/** Metres at which others hear something. */
const LOUD = { shot: 60, step: 15, throwing: 9, reload: 9, work: 16 };

/** Seconds between two signals of the same person. */
const SIGNAL_PAUSE = 0.7;
/** Pictures instead of words: what one can tell the own team. */
export const SIGNALS = ["a", "b", "help", "enemy", "wait", "thanks"] as const;
export type SignalId = (typeof SIGNALS)[number];

export type Triple = [x: number, y: number, z: number];
export const tripleOf = ({ x, y, z }: Spot): Triple => [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100];
export const spotOfTriple = ([x, y, z]: Triple): Spot => ({ x, y, z });

/** What somebody has done in this match. */
export interface Score {
  outs: number;
  helps: number;
  snowed: number;
  stars: number;
  harm: number;
  heads: number;
  /** The longest jump in metres. */
  jump: number;
}
const noScore = (): Score => ({ outs: 0, helps: 0, snowed: 0, stars: 0, harm: 0, heads: 0, jump: 0 });

/** Somebody who takes the place of a robot. `key` is what the server knows them by. */
export interface Guest {
  key: string;
}

export interface Work {
  what: "plant" | "disarm";
  since: number;
  until: number;
  at: Spot;
}

/** One of the ten. */
export interface Fighter {
  readonly who: number;
  readonly team: Team;
  /** The person who has this place. Without one it is a robot. */
  guest: Guest | null;
  /** The place of the person who steers this figure right now: their own, or that of a robot of their team. */
  driver: number | null;
  runner: Runner;
  turn: number;
  tilt: number;
  scoped: boolean;
  quiet: boolean;
  warmth: number;
  kit: Kit;
  held: Held;
  trigger: Trigger;
  /** From when on what is in the hands can be used, and when the launcher is full again. */
  readyAt: number;
  reloadAt: number | null;
  blindUntil: number;
  slowUntil: number;
  money: number;
  work: Work | null;
  /** The warmth everybody has taken from this one in this round. */
  hurtBy: Map<number, number>;
  score: Score;
  /** Who this one sees right now, and who of the others sees this one. */
  sees: Set<number>;
  /** Counts how often this figure was put somewhere, so that late steps from before do not count. */
  epoch: number;
  /** What the match knows about the way of a figure whose device moves it. */
  trail: { x: number; y: number; z: number; at: number; slack: number };
  lastShot: number;
}

export interface Drop {
  id: number;
  what: Loaded;
  at: Spot;
  since: number;
}

export type Cannon =
  | { state: "carried"; by: number }
  | { state: "lying"; at: Spot }
  | { state: "set"; at: Spot; site: SiteId; since: number; by: number }
  | { state: "disarmed" | "burst"; at: Spot; site: SiteId };

/** Something the others can hear. */
export interface Noise {
  at: Spot;
  by: number;
  time: number;
  loud: number;
}

export type Happening =
  | { type: "phase"; phase: Phase; until: number; round: number; game: number; wins: [number, number]; attackers: Team }
  | { type: "ended"; winner: Team; ending: Ending; star: number }
  | { type: "shot"; who: number; arm: ArmId; ends: Triple[] }
  | { type: "hit"; who: number; by: number; part: Part; harm: number }
  | { type: "out"; who: number; by: number | null; with: ArmId | ThrowId | "cannon"; head: boolean; helper: number | null }
  | { type: "thrown"; id: number; what: ThrowId; by: number; at: Triple; speed: Triple }
  | { type: "burst"; id: number; what: ThrowId; at: Triple }
  | { type: "blinded"; who: number; seconds: number }
  | { type: "reload"; who: number }
  | { type: "work"; who: number; what: Work["what"] | null; seconds: number }
  | { type: "set"; who: number; site: SiteId; at: Triple }
  | { type: "disarmed"; who: number }
  | { type: "boom"; at: Triple }
  | { type: "cannon"; by: number | null; at: Triple | null }
  | { type: "dropped"; id: number; arm: ArmId; at: Triple }
  | { type: "taken"; id: number; who: number }
  | { type: "signal"; who: number; what: SignalId; at: Triple }
  | { type: "jump"; who: number; metres: number }
  | { type: "driver"; who: number; driver: number | null }
  | { type: "placed"; who: number; at: Triple; turn: number; epoch: number };

/** Moves a robot: what it wants to do in the next moment. */
export interface Brain {
  think(dt: number): Wish;
  /** A new round begins, or the robot is back after somebody has steered it. */
  wakeUp(): void;
}

/** Where a device says its figure is. */
export interface Report {
  /** Seconds of the match. */
  at: number;
  x: number;
  y: number;
  z: number;
  turn: number;
  tilt: number;
  crouch: number;
  scoped: boolean;
  quiet: boolean;
  epoch: number;
}

/** A shot of a device: the moment its player saw, where they looked, and which shot it was. */
export interface Trial {
  at: number;
  turn: number;
  tilt: number;
  number: number;
}

const { min, max, hypot } = Math;

export class Match {
  readonly fighters: Fighter[];
  /** Seconds since the match has begun. */
  time = 0;
  phase: Phase = "ride";
  until = SECONDS.ride;
  round = 0;
  /** What is added to the skill of the robots of each team, see `helpFor`. */
  edge: [number, number] = [0, 0];
  /** How many matches these people have played together, for the weather and for the server. */
  game = 1;
  readonly wins: [number, number] = [0, 0];
  attackers: Team = 0;
  cannon: Cannon = { state: "carried", by: 0 };
  flying: Flying[] = [];
  clouds: Cloud[] = [];
  drops: Drop[] = [];
  noises: Noise[] = [];
  /** Where everybody was a moment ago, because the players see the others a little late. */
  readonly past = new Past();
  readonly random: () => number;
  /** Ways are the most expensive thing to think about, so in every step only one robot may do it. */
  mayPlot = true;
  private readonly brains = new Map<number, Brain>();
  private happenings: Happening[] = [];
  private readonly lost: [number, number] = [0, 0];
  private lastId = 0;
  private lookIn = 0;
  private flightLeft = 0;
  /** When the round itself has begun. */
  private begun = 0;
  private stepsHeard = 0;

  constructor(
    readonly seed: number,
    /** How good the robots are, from 0 to 1. */
    public skill: number,
    createBrain: (match: Match, who: number) => Brain
  ) {
    this.random = createRandom(seed);
    this.fighters = Array.from({ length: FIGHTERS }, (_, who) => this.newFighter(who));
    for (const { who } of this.fighters) this.brains.set(who, createBrain(this, who));
    this.standAtStart();
  }

  private newFighter(who: number): Fighter {
    return {
      who,
      team: teamOf(who),
      guest: null,
      driver: null,
      runner: runnerAt(0, 0, 0),
      turn: 0,
      tilt: 0,
      scoped: false,
      quiet: false,
      warmth: FULL_WARMTH,
      kit: firstKit(),
      held: "short",
      trigger: CALM,
      readyAt: 0,
      reloadAt: null,
      blindUntil: 0,
      slowUntil: 0,
      money: FIRST_MONEY,
      work: null,
      hurtBy: new Map(),
      score: noScore(),
      sees: new Set(),
      epoch: 0,
      trail: { x: 0, y: 0, z: 0, at: 0, slack: 0 },
      lastShot: 0,
    };
  }

  // Asking ------------------------------------------------------------------------------------------------

  sideOf(team: Team): Side {
    return sideTeam(this.attackers, team);
  }

  /** Those of a team who still have some warmth left. */
  standing(team: Team): Fighter[] {
    return this.fighters.filter((fighter) => fighter.team === team && fighter.warmth > 0);
  }

  rivalsOf({ team }: Fighter): Fighter[] {
    return this.fighters.filter((other) => other.team !== team);
  }

  isRobot(fighter: Fighter): boolean {
    return fighter.driver === null;
  }

  /** The people who are in the match. */
  get guests(): Fighter[] {
    return this.fighters.filter(({ guest }) => guest !== null);
  }

  /** Whether somebody can run and shoot right now. */
  canAct(fighter: Fighter): boolean {
    return fighter.warmth > 0 && (this.phase === "playing" || this.phase === "planted" || this.phase === "over");
  }

  eyesOf({ runner }: Fighter): Spot {
    return { x: runner.x, y: runner.y + eyeHeight(runner.crouch), z: runner.z };
  }

  /** Everything that has happened since somebody asked the last time. */
  takeHappenings(): Happening[] {
    const { happenings } = this;
    this.happenings = [];
    return happenings;
  }

  private tell(happening: Happening): void {
    this.happenings.push(happening);
  }

  private makeNoise(at: Spot, by: number, loud: number): void {
    this.noises.push({ at: { x: at.x, y: at.y, z: at.z }, by, time: this.time, loud });
  }

  /** How fast somebody can run with what they carry. */
  paceOf(fighter: Fighter): number {
    const arm = armIn(fighter.kit, fighter.held);
    const pace = (arm ? ARMS[arm].pace : 5.4) * (fighter.scoped ? SCOPED_PACE : 1);
    return this.time < fighter.slowUntil ? pace * STUMBLE.pace : pace;
  }

  // Coming and going --------------------------------------------------------------------------------------

  /** Gives somebody the place of a robot, in the team with fewer people. Null when ten people are here already. */
  enter(guest: Guest, wanted: Team | null = null): Fighter | null {
    const free = (team: Team) => this.fighters.filter((fighter) => fighter.team === team && !fighter.guest);
    const people = (team: Team) => TEAM_SIZE - free(team).length;
    const team: Team = wanted !== null && free(wanted).length > 0 ? wanted : people(0) < people(1) || free(1).length === 0 ? 0 : people(1) < people(0) || free(0).length === 0 ? 1 : this.random() < 0.5 ? 0 : 1;
    const [place] = free(team);
    if (!place) return null;
    // A robot that somebody steers right now goes on until the round is over.
    const fighter = free(team).find(({ driver }) => driver === null) ?? place;
    fighter.guest = guest;
    fighter.score = noScore();
    // Before the first round everybody can begin at once, and later the robot plays the round to its end.
    if (this.phase === "ride") this.drive(fighter, fighter.who);
    return fighter;
  }

  leave(who: number): void {
    const fighter = this.fighters[who];
    if (!fighter.guest) return;
    fighter.guest = null;
    fighter.score = noScore();
    for (const other of this.fighters) if (other.driver === who) this.drive(other, null);
  }

  /** Whether there is a place in the other team that somebody could go to. */
  canSwap(who: number): boolean {
    const { team, guest } = this.fighters[who];
    return guest !== null && (this.phase === "ride" || this.phase === "finished") && this.fighters.some((other) => other.team !== team && !other.guest);
  }

  /** Goes to the other team. Returns the new place. */
  swap(who: number): number | null {
    if (!this.canSwap(who)) return null;
    const { guest, team } = this.fighters[who];
    this.leave(who);
    return this.enter(guest!, team === 0 ? 1 : 0)?.who ?? null;
  }

  private drive(fighter: Fighter, driver: number | null): void {
    fighter.driver = driver;
    this.stopWork(fighter);
    this.startTrail(fighter);
    if (driver === null) this.brains.get(fighter.who)!.wakeUp();
    this.tell({ type: "driver", who: fighter.who, driver });
  }

  /**
   * Whoever is a snowman can go on with a robot of their team until the round is over, and whoever has come in
   * the middle of a round can take their own place from the robot that plays there.
   */
  steer(who: number, robot: number): boolean {
    const [person, fighter] = [this.fighters[who], this.fighters[robot]];
    if (!person?.guest || !fighter || this.driven(who) !== null) return false;
    if ((person.warmth > 0 && fighter !== person) || fighter.team !== person.team || !this.isRobot(fighter) || !this.canAct(fighter) || this.phase === "over") return false;
    this.drive(fighter, who);
    fighter.epoch++;
    this.tellPlace(fighter);
    return true;
  }

  /** The figure somebody steers right now, or null while they only watch. */
  driven(who: number): Fighter | null {
    return this.fighters.find((fighter) => fighter.driver === who && fighter.warmth > 0) ?? null;
  }

  // Rounds ------------------------------------------------------------------------------------------------

  private enterPhase(phase: Phase): void {
    this.phase = phase;
    this.until = this.time + SECONDS[phase];
    this.tell({ type: "phase", phase, until: this.until, round: this.round, game: this.game, wins: [...this.wins], attackers: this.attackers });
  }

  private put(fighter: Fighter, x: number, z: number, turn: number): void {
    fighter.runner = runnerAt(x, floorAt(x, z, groundHeight(x, z) + 1).y, z);
    fighter.turn = turn;
    fighter.tilt = 0;
    fighter.epoch++;
    this.startTrail(fighter);
    this.tellPlace(fighter);
  }

  /** Tells whoever steers a figure where it stands now. */
  private tellPlace({ who, runner, turn, epoch }: Fighter): void {
    this.placedAt[who] = this.time;
    this.tell({ type: "placed", who, at: tripleOf(runner), turn, epoch });
  }
  private readonly placedAt: number[] = Array.from({ length: FIGHTERS }, () => 0);

  private startTrail(fighter: Fighter): void {
    const { x, y, z } = fighter.runner;
    fighter.trail = { x, y, z, at: this.time, slack: FASTEST.running * LATE };
  }

  private standAtStart(): void {
    for (const team of [0, 1] as const) {
      const { places, turn } = STARTS[this.sideOf(team)];
      const own = this.fighters.filter((fighter) => fighter.team === team);
      const first = Math.floor(this.random() * TEAM_SIZE);
      own.forEach((fighter, i) => {
        const [x, z] = places[(i + first) % TEAM_SIZE];
        this.put(fighter, x, z, turn);
      });
    }
  }

  private beginRound(): void {
    this.round++;
    if (this.round === HALF_ROUNDS + 1) this.swapSides();
    this.flying = [];
    this.clouds = [];
    this.drops = [];
    this.noises = [];
    this.past.forget();
    for (const fighter of this.fighters) {
      const { guest, who } = fighter;
      if (fighter.driver !== (guest ? who : null)) this.drive(fighter, guest ? who : null);
      // Whoever was still warm at the end keeps what they have, filled up again.
      const { long, short } = fighter.kit;
      fighter.kit = fighter.warmth > 0 ? { ...fighter.kit, long: long && filled(long.id), short: filled(short.id) } : firstKit();
      Object.assign(fighter, {
        warmth: FULL_WARMTH,
        held: fighter.kit.long ? "long" : "short",
        trigger: CALM,
        readyAt: 0,
        reloadAt: null,
        blindUntil: 0,
        slowUntil: 0,
        work: null,
        scoped: false,
      });
      fighter.hurtBy.clear();
      fighter.sees.clear();
    }
    this.standAtStart();
    const carriers = this.fighters.filter(({ team }) => team === this.attackers);
    this.cannon = { state: "carried", by: carriers[Math.floor(this.random() * TEAM_SIZE)].who };
    this.tell({ type: "cannon", by: this.cannon.by, at: null });
    this.enterPhase("buying");
    for (const brain of this.brains.values()) brain.wakeUp();
  }

  /** Everybody begins anew on the other side. */
  private swapSides(): void {
    this.attackers = this.attackers === 0 ? 1 : 0;
    this.lost[0] = this.lost[1] = 0;
    for (const fighter of this.fighters) {
      fighter.money = FIRST_MONEY;
      fighter.warmth = 0;
    }
  }

  private endRound(winner: Team, ending: Ending): void {
    if (this.phase !== "playing" && this.phase !== "planted") return;
    this.wins[winner]++;
    const loser: Team = winner === 0 ? 1 : 0;
    this.lost[winner] = 0;
    this.lost[loser]++;
    const hasPlanted = this.cannon.state === "set" || this.cannon.state === "disarmed" || this.cannon.state === "burst";
    for (const fighter of this.fighters) {
      const extra = hasPlanted && fighter.team === loser && this.sideOf(loser) === "attack" ? CANNON_MONEY.side : 0;
      fighter.money = earned(fighter.money, fighter.team === winner ? winMoney(ending) : lossMoney(this.lost[loser]) + extra);
    }
    const star = this.starOf(winner, ending);
    star.score.stars++;
    this.tell({ type: "ended", winner, ending, star: star.who });
    this.enterPhase("over");
  }

  /** The best one of a round: whoever has done it with the cannon, or whoever has taken the most warmth. */
  private starOf(winner: Team, ending: Ending): Fighter {
    if (ending === "disarmed" && this.disarmedBy !== null) return this.fighters[this.disarmedBy];
    const harmBy = (who: number) => this.rivalsOf(this.fighters[who]).reduce((sum, rival) => sum + (rival.hurtBy.get(who) ?? 0), 0);
    const own = this.fighters.filter(({ team }) => team === winner);
    return own.reduce((best, fighter) => (harmBy(fighter.who) > harmBy(best.who) ? fighter : best));
  }
  private disarmedBy: number | null = null;

  /** Another match with the same people. */
  private beginAnew(): void {
    this.round = 0;
    this.game++;
    this.wins[0] = this.wins[1] = 0;
    this.lost[0] = this.lost[1] = 0;
    this.attackers = this.attackers === 0 ? 1 : 0;
    for (const fighter of this.fighters) {
      fighter.score = noScore();
      fighter.money = FIRST_MONEY;
      fighter.warmth = 0;
    }
    this.beginRound();
  }

  private passPhase(): void {
    if (this.time < this.until) return;
    if (this.phase === "ride") this.beginRound();
    else if (this.phase === "buying") {
      this.begun = this.time;
      this.disarmedBy = null;
      for (const fighter of this.fighters) this.startTrail(fighter);
      this.enterPhase("playing");
    } else if (this.phase === "playing") {
      this.endRound(this.attackers === 0 ? 1 : 0, "time");
    } else if (this.phase === "planted") {
      this.boom();
    } else if (this.phase === "over") {
      if (max(...this.wins) >= ROUNDS_TO_WIN) this.enterPhase("finished");
      else this.beginRound();
    } else {
      this.beginAnew();
    }
  }

  /** The team that has won the match, or null as long as it goes on. */
  get winner(): Team | null {
    return this.phase !== "finished" ? null : this.wins[0] > this.wins[1] ? 0 : 1;
  }

  private checkEnd(): void {
    if (this.phase !== "playing" && this.phase !== "planted") return;
    const defenders: Team = this.attackers === 0 ? 1 : 0;
    if (this.standing(defenders).length === 0) this.endRound(this.attackers, "out");
    else if (this.phase === "playing" && this.standing(this.attackers).length === 0) this.endRound(defenders, "out");
  }

  // One step ----------------------------------------------------------------------------------------------

  /** One small step in time for everything. */
  step(dt: number): void {
    this.time += dt;
    this.mayPlot = true;
    this.passPhase();
    this.noises = this.noises.filter(({ time }) => time > this.time - 1.2);
    this.clouds = this.clouds.filter(({ since }) => this.time < since + CLOUD_SECONDS);
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.1;
      this.lookAround();
    }
    this.stepsHeard -= dt;
    const isHeard = this.stepsHeard <= 0;
    if (isHeard) this.stepsHeard = 0.3;
    for (const fighter of this.fighters) {
      if (fighter.warmth <= 0) continue;
      if (this.isRobot(fighter)) this.moveRobot(fighter, dt);
      if (isHeard) this.listenTo(fighter);
      this.passReload(fighter);
      this.passWork(fighter);
      this.pickUp(fighter);
    }
    this.fly(dt);
    this.past.remember(this.time, this.fighters.map(({ warmth, runner }) => (warmth > 0 ? { x: runner.x, y: runner.y, z: runner.z, crouch: runner.crouch } : null)));
    this.checkEnd();
  }

  private moveRobot(fighter: Fighter, dt: number): void {
    const wish = this.brains.get(fighter.who)!.think(dt);
    fighter.quiet = wish.quiet;
    if (!this.canAct(fighter)) return;
    const still = fighter.work ? { ...wish, ahead: 0, right: 0, jumps: false } : wish;
    const before = { x: fighter.runner.x, z: fighter.runner.z };
    const moments = run(fighter.runner, { ...still, pace: min(wish.pace, this.paceOf(fighter)) }, dt);
    fighter.trail = { ...fighter.trail, ...before };
    this.note(fighter, moments);
  }

  /** What the judges and the ears of the others notice about a move. */
  note(fighter: Fighter, moments: readonly Moment[]): void {
    for (const moment of moments) {
      if (moment.type !== "landed") continue;
      if (moment.hard > 5) this.makeNoise(fighter.runner, fighter.who, LOUD.step);
      if (moment.metres === null) continue;
      const owner = this.fighters[fighter.driver ?? fighter.who];
      owner.score.jump = max(owner.score.jump, moment.metres);
      this.tell({ type: "jump", who: fighter.who, metres: moment.metres });
    }
  }

  private listenTo(fighter: Fighter): void {
    if (!this.canAct(fighter) || fighter.quiet || fighter.runner.crouch > 0.5 || !fighter.runner.stands) return;
    if (this.speedOf(fighter) > 2.9) this.makeNoise(fighter.runner, fighter.who, LOUD.step);
  }

  /** Metres a second over the ground. For a person it follows from their last steps. */
  speedOf(fighter: Fighter): number {
    return hypot(fighter.runner.speedX, fighter.runner.speedZ);
  }

  /** Who sees whom. It is worked out ten times a second for everybody, for the robots and for the map. */
  private lookAround(): void {
    for (const fighter of this.fighters) {
      fighter.sees.clear();
      if (fighter.warmth <= 0 || !this.canAct(fighter) || this.time < fighter.blindUntil) continue;
      const eyes = this.eyesOf(fighter);
      const way = wayOf(fighter.turn, fighter.tilt);
      for (const rival of this.rivalsOf(fighter)) {
        if (rival.warmth > 0 && this.canSee(eyes, way, fighter.scoped, rival)) fighter.sees.add(rival.who);
      }
    }
  }

  private canSee(eyes: Spot, way: Spot, scoped: boolean, rival: Fighter): boolean {
    const stance: Stance = { ...rival.runner };
    const chest = chestOf(stance);
    const [x, y, z] = [chest.x - eyes.x, chest.y - eyes.y, chest.z - eyes.z];
    const far = hypot(x, y, z);
    if (far > SIGHT) return false;
    const ahead = far < 0.5 ? 1 : (x * way.x + y * way.y + z * way.z) / far;
    // As wide as one sees on a screen; close by one also notices somebody at the side.
    if (ahead < (scoped ? 0.93 : far < 3 ? 0.1 : 0.62)) return false;
    return [headOf(stance), chest].some((spot) => isClear(eyes, spot) && seesThrough(eyes, spot, this.clouds, this.time));
  }

  // Steps of a device --------------------------------------------------------------------------------------

  /**
   * Takes over where a device says its figure is. False when nobody can have got there; then the figure stays
   * where it was, and the device has to go back to it.
   */
  report(who: number, report: Report): boolean {
    const fighter = this.driven(who);
    // What was sent before the figure was put somewhere else, or arrives in the wrong order, does not count any more.
    if (!fighter || report.at <= this.reportedAt[fighter.who]) return true;
    if (report.epoch !== fighter.epoch) {
      // A device that still does not know about it after a while is told once more, or it would never get on.
      if (this.time > this.placedAt[fighter.who] + PATIENCE) this.tellPlace(fighter);
      return true;
    }
    // Nobody knows what comes; a step from there would keep all honest ones out.
    if (report.at > this.time + 1) return true;
    fighter.turn = report.turn;
    fighter.tilt = max(-1.55, min(1.55, report.tilt));
    const arm = armIn(fighter.kit, fighter.held);
    fighter.scoped = report.scoped && arm !== null && ARMS[arm].scope !== undefined;
    fighter.quiet = report.quiet;
    if (!this.canAct(fighter)) return true;
    const { runner, trail } = fighter;
    const { x, y, z } = report;
    const far = hypot(x - trail.x, z - trail.z);
    const isFlying = isInFlightPath(x, z) && z >= trail.z - 0.5;
    const pace = isFlying ? FASTEST.flying : FASTEST.running;
    const possible = trail.slack + max(0, this.time - trail.at) * pace;
    if (far > possible || !this.isPossible(trail, report, isFlying)) {
      fighter.epoch++;
      fighter.trail = { ...trail, at: this.time, slack: pace * LATE };
      this.tellPlace(fighter);
      return false;
    }
    const lasted = max(0.02, report.at - this.reportedAt[fighter.who]);
    const share = min(1, lasted / 0.05);
    // From one step to the next, evened out a little because the clock of a device is not exact.
    const [speedX, speedZ] = [(x - runner.x) / lasted, (z - runner.z) / lasted];
    if (lasted < 0.5) {
      runner.speedX += (speedX - runner.speedX) * share;
      runner.speedZ += (speedZ - runner.speedZ) * share;
    } else {
      runner.speedX = runner.speedZ = 0;
    }
    this.reportedAt[fighter.who] = report.at;
    if (fighter.work && hypot(x - fighter.work.at.x, z - fighter.work.at.z) > 0.3) this.stopWork(fighter);
    const before = { x: runner.x, y: runner.y, z: runner.z };
    Object.assign(runner, { x, y, z, crouch: max(0, min(1, report.crouch)) });
    runner.stands = y < floorAt(x, z, y + 0.3).y + 0.12;
    runner.speedY = (y - before.y) / lasted;
    fighter.trail = { x, y, z, at: this.time, slack: min(pace * LATE, possible - far) };
    this.measure(fighter, before);
    return true;
  }
  private readonly reportedAt: number[] = Array.from({ length: FIGHTERS }, () => 0);

  /** Whether a figure has room there, stands or jumps, and has not come through a wall. */
  private isPossible(from: Spot, to: Report, isFlying: boolean): boolean {
    const { x, y, z } = to;
    if (![x, y, z].every(Number.isFinite) || y < groundHeight(x, z) - 0.45 || !hasRoom(x, y, z, TALL.crouched, 0.14)) return false;
    if (!isFlying && y > from.y + 0.6 && y > floorAt(x, z, y + 0.3).y + JUMPED) return false;
    const far = hypot(x - from.x, z - from.z);
    if (far < HALF) return true;
    const way = { x: (x - from.x) / far, y: (y - from.y) / far, z: (z - from.z) / far };
    const long = hypot(way.x, way.y, way.z);
    const struck = firstStruck({ x: from.x, y: from.y + 1.02, z: from.z }, { x: way.x / long, y: way.y / long, z: way.z / long }, far * long);
    return !struck?.solid;
  }

  /** Whoever has left the track over its edge is measured where they stand again. A device tells that place at once. */
  private measure(fighter: Fighter, before: Spot): void {
    const { x, y, z, stands } = fighter.runner;
    // Right behind the edge it still carries the heels, so a jump can seem to begin a little later.
    const wasOnTrack = before.z <= TABLE.z + 0.6 && Math.abs(before.x) <= TRACK_HALF + 0.3 && before.y > heightOn(TRACK, before.z) - 0.5;
    if (wasOnTrack && z > TABLE.z && !stands) this.inAir.add(fighter.who);
    if (!stands || !this.inAir.delete(fighter.who)) return;
    if (z > TABLE.z + 1 && Math.abs(x) <= LANDING_HALF && y < groundHeight(x, z) + 4.2) this.note(fighter, [{ type: "landed", hard: 10, metres: jumpLength(z) }]);
  }
  private readonly inAir = new Set<number>();

  // Shooting ----------------------------------------------------------------------------------------------

  /** What somebody does right now, as far as it matters for a shot. */
  aimingOf(fighter: Fighter): Aiming {
    const { runner, scoped } = fighter;
    return { speed: this.speedOf(fighter), flies: !runner.stands, crouch: runner.crouch, scoped };
  }

  /** A shot of a person. What they saw at that moment is what counts, as long as it is not too long ago. */
  shoot(who: number, { at, turn, tilt, number }: Trial): boolean {
    const fighter = this.driven(who);
    if (!fighter || number <= fighter.lastShot || number > fighter.lastShot + 60) return false;
    fighter.lastShot = number;
    fighter.turn = turn;
    fighter.tilt = max(-1.55, min(1.55, tilt));
    if (fighter.reloadAt !== null && this.time > fighter.reloadAt - EARLY) this.fill(fighter);
    return this.fire(fighter, max(this.past.since, min(this.time, at)), number);
  }

  /**
   * One shot, or one stroke with the shovel. False when it is not possible right now. Several shots of a person
   * can arrive at once. Then the moments they were made at have to be far enough from each other, and as nobody
   * can shoot in the future, that is as good as looking at the clock.
   */
  fire(fighter: Fighter, at = this.time, number = ++fighter.lastShot): boolean {
    const arm = armIn(fighter.kit, fighter.held);
    if (!arm || !this.canAct(fighter)) return false;
    const { pause } = ARMS[arm];
    if (at < fighter.trigger.at + pause * TOLERANCE || this.time < fighter.readyAt - EARLY) return false;
    this.stopWork(fighter);
    if (arm === "shovel") return this.strike(fighter, at);
    const launcher = fighter.held === "long" ? fighter.kit.long! : fighter.kit.short;
    if (launcher.loaded <= 0) return false;
    if (fighter.reloadAt !== null) fighter.reloadAt = null;
    const heat = heatAt(arm, fighter.trigger, at);
    fighter.trigger = heated(arm, fighter.trigger, at);
    launcher.loaded--;
    const eyes = this.eyesOf(fighter);
    const harm = new Map<number, { warmth: number; jacket: number; part: Part; far: number }>();
    const ends = shotAngles(arm, this.aimingOf(fighter), heat, this.seedOf(fighter.who, number)).map((angles) => {
      const way = shotWay(fighter.turn, fighter.tilt, angles);
      const wall = firstStruck(eyes, way, FARTHEST);
      let [closest, victim]: [number, { rival: Fighter; part: Part } | null] = [wall?.far ?? FARTHEST, null];
      for (const rival of this.rivalsOf(fighter)) {
        if (rival.warmth <= 0) continue;
        const stance = this.isRobot(fighter) ? rival.runner : this.past.stanceOf(rival.who, at);
        const hit = stance && struckAt(eyes, way, stance);
        if (hit && hit.far < closest) [closest, victim] = [hit.far, { rival, part: hit.part }];
      }
      if (victim) {
        const { rival, part } = victim;
        const one = harmOf(arm, part, closest, rival.kit);
        const sum = harm.get(rival.who);
        harm.set(rival.who, { warmth: one.warmth + (sum?.warmth ?? 0), jacket: one.jacket + (sum?.jacket ?? 0), part: sum?.part === "head" ? "head" : part, far: closest });
      }
      return tripleOf({ x: eyes.x + way.x * closest, y: eyes.y + way.y * closest, z: eyes.z + way.z * closest });
    });
    this.tell({ type: "shot", who: fighter.who, arm, ends });
    this.makeNoise(eyes, fighter.who, LOUD.shot);
    for (const [victim, { warmth, jacket, part }] of harm) this.cool(this.fighters[victim], fighter, warmth, jacket, arm, part);
    return true;
  }
  /** The number that decides where a shot goes. The device works out the same one. */
  seedOf(who: number, number: number): number {
    return (this.seed % 9973) * 31 + who * 7919 + number;
  }

  private strike(fighter: Fighter, at: number): boolean {
    fighter.trigger = { heat: 0, at };
    const eyes = this.eyesOf(fighter);
    const way = wayOf(fighter.turn, fighter.tilt);
    this.tell({ type: "shot", who: fighter.who, arm: "shovel", ends: [] });
    let best: { rival: Fighter; far: number } | null = null;
    for (const rival of this.rivalsOf(fighter)) {
      const stance = rival.warmth > 0 ? (this.isRobot(fighter) ? rival.runner : this.past.stanceOf(rival.who, at)) : null;
      if (!stance) continue;
      const chest = chestOf(stance);
      const [x, y, z] = [chest.x - eyes.x, chest.y - eyes.y, chest.z - eyes.z];
      const far = hypot(x, y, z);
      // A shovel is wide, so one does not have to aim exactly.
      if (far > SHOVEL_REACH + 0.3 || (x * way.x + y * way.y + z * way.z) / far < 0.7 || !isClear(eyes, chest)) continue;
      if (far < (best?.far ?? Infinity)) best = { rival, far };
    }
    if (best) {
      const { rival } = best;
      const looks = Math.atan2(fighter.runner.x - rival.runner.x, fighter.runner.z - rival.runner.z);
      const { warmth, jacket } = harmOf("shovel", "body", 0, rival.kit, Math.abs(turnBetween(rival.turn, looks)) > 2);
      this.cool(rival, fighter, warmth, jacket, "shovel", "body");
    }
    return true;
  }

  /** Takes warmth from somebody. */
  private cool(victim: Fighter, by: Fighter, warmth: number, jacket: number, arm: ArmId | ThrowId, part: Part): void {
    if (victim.warmth <= 0 || warmth <= 0) return;
    const taken = min(victim.warmth, warmth);
    victim.warmth -= taken;
    victim.kit = { ...victim.kit, jacket: max(0, victim.kit.jacket - jacket) };
    victim.slowUntil = this.time + STUMBLE.seconds;
    victim.hurtBy.set(by.who, (victim.hurtBy.get(by.who) ?? 0) + taken);
    const owner = this.fighters[by.driver ?? by.who];
    owner.score.harm += taken;
    this.tell({ type: "hit", who: victim.who, by: by.who, part, harm: taken });
    if (victim.warmth <= 0) this.snowIn(victim, by, arm, part === "head");
  }

  /** Somebody has no warmth left and is a snowman until the next round. */
  private snowIn(victim: Fighter, by: Fighter | null, arm: ArmId | ThrowId | "cannon", isHead: boolean): void {
    victim.warmth = 0;
    this.stopWork(victim);
    const [helper] = [...victim.hurtBy].filter(([who, harm]) => who !== by?.who && harm >= 40).sort((a, b) => b[1] - a[1]);
    const ownerOf = (fighter: Fighter) => this.fighters[fighter.driver ?? fighter.who].score;
    ownerOf(victim).snowed++;
    if (helper) ownerOf(this.fighters[helper[0]]).helps++;
    if (by) {
      const owner = ownerOf(by);
      owner.outs++;
      if (isHead) owner.heads++;
      by.money = earned(by.money, arm !== "cannon" && !isThrow(arm) ? ARMS[arm].bonus : 300);
    }
    this.tell({ type: "out", who: victim.who, by: by?.who ?? null, with: arm, head: isHead, helper: helper?.[0] ?? null });
    const { long } = victim.kit;
    if (long) this.drop(long, victim.runner);
    victim.kit = { ...victim.kit, long: null };
    if (this.cannon.state === "carried" && this.cannon.by === victim.who) this.layCannon(victim.runner);
    // Whoever has steered a robot watches again.
    if (victim.driver !== null && victim.driver !== victim.who) this.drive(victim, null);
  }

  private drop(what: Loaded, { x, y, z }: Spot): void {
    const id = ++this.lastId;
    const at = { x, y: floorAt(x, z, y + 0.4).y, z };
    this.drops.push({ id, what, at, since: this.time });
    this.tell({ type: "dropped", id, arm: what.id, at: tripleOf(at) });
  }

  private layCannon({ x, y, z }: Spot): void {
    const at = { x, y: floorAt(x, z, y + 0.4).y, z };
    this.cannon = { state: "lying", at };
    this.tell({ type: "cannon", by: null, at: tripleOf(at) });
  }

  // Hands ---------------------------------------------------------------------------------------------------

  /** Takes something else into the hands. */
  take(fighter: Fighter, held: Held): boolean {
    const hasCannon = this.cannon.state === "carried" && this.cannon.by === fighter.who;
    if (fighter.warmth <= 0 || fighter.held === held || !canHold(fighter.kit, held, hasCannon)) return false;
    fighter.held = held;
    fighter.reloadAt = null;
    fighter.scoped = false;
    fighter.trigger = CALM;
    const arm = armIn(fighter.kit, held);
    fighter.readyAt = this.time + (arm ? ARMS[arm].raise : 0.45);
    return true;
  }

  private bestHeld({ kit }: Fighter): Held {
    return kit.long ? "long" : "short";
  }

  reload(fighter: Fighter): boolean {
    const arm = armIn(fighter.kit, fighter.held);
    if (!arm || arm === "shovel" || fighter.warmth <= 0 || fighter.reloadAt !== null) return false;
    const launcher = fighter.held === "long" ? fighter.kit.long! : fighter.kit.short;
    if (launcher.spare <= 0 || launcher.loaded >= ARMS[arm].holds) return false;
    fighter.reloadAt = max(this.time, fighter.readyAt) + ARMS[arm].reload;
    this.tell({ type: "reload", who: fighter.who });
    this.makeNoise(fighter.runner, fighter.who, LOUD.reload);
    return true;
  }

  private passReload(fighter: Fighter): void {
    if (fighter.reloadAt !== null && this.time >= fighter.reloadAt) this.fill(fighter);
  }

  private fill(fighter: Fighter): void {
    fighter.reloadAt = null;
    const launcher = fighter.held === "long" ? fighter.kit.long : fighter.held === "short" ? fighter.kit.short : null;
    if (!launcher) return;
    const missing = min(launcher.spare, ARMS[launcher.id].holds - launcher.loaded);
    launcher.loaded += missing;
    launcher.spare -= missing;
  }

  /** Throws what is in the hands. `strength` is 0 for a soft throw and 1 for a hard one. */
  toss(fighter: Fighter, turn: number, tilt: number, strength: number): boolean {
    const { held } = fighter;
    if (!isThrow(held) || !this.canAct(fighter) || this.time < fighter.readyAt - EARLY) return false;
    fighter.turn = turn;
    fighter.tilt = tilt;
    fighter.kit = { ...fighter.kit, throws: fighter.kit.throws.filter((what) => what !== held) };
    const ball = thrown(++this.lastId, held, fighter.who, this.eyesOf(fighter), turn, tilt, max(0, min(1, strength)));
    this.flying.push(ball);
    this.tell({ type: "thrown", id: ball.id, what: held, by: fighter.who, at: tripleOf(ball.at), speed: tripleOf(ball.speed) });
    this.makeNoise(fighter.runner, fighter.who, LOUD.throwing);
    this.take(fighter, this.bestHeld(fighter));
    return true;
  }

  private fly(dt: number): void {
    this.flightLeft += dt;
    while (this.flightLeft >= THROW_STEP) {
      this.flightLeft -= THROW_STEP;
      this.flying = this.flying.filter((ball) => {
        flown(ball, THROW_STEP);
        if (!isDone(ball)) return true;
        this.burst(ball);
        return false;
      });
    }
  }

  private burst({ id, what, at, by }: Flying): void {
    const thrower = this.fighters[by];
    this.tell({ type: "burst", id, what, at: tripleOf(at) });
    if (what === "smoke") {
      this.clouds.push({ id, at: { ...at }, since: this.time });
      return;
    }
    if (what === "burst") {
      this.makeNoise(at, by, LOUD.shot);
      for (const rival of this.rivalsOf(thrower)) {
        if (rival.warmth <= 0) continue;
        const chest = chestOf(rival.runner);
        const far = hypot(chest.x - at.x, chest.y - at.y, chest.z - at.z);
        if (far > BURST_REACH || !isClear({ ...at, y: at.y + 0.15 }, chest)) continue;
        const { warmth, jacket } = burstHarm(far, rival.kit);
        this.cool(rival, thrower, warmth, jacket, "burst", "body");
      }
      return;
    }
    for (const fighter of this.fighters) {
      // Friends turn away in time; only whoever has thrown it has to be careful.
      if (fighter.warmth <= 0 || (fighter.team === thrower.team && fighter !== thrower)) continue;
      const seconds = blindness(at, this.eyesOf(fighter), fighter.turn, fighter.tilt, this.clouds, this.time);
      if (seconds < 0.15) continue;
      fighter.blindUntil = max(fighter.blindUntil, this.time + seconds);
      this.tell({ type: "blinded", who: fighter.who, seconds: Math.round(seconds * 100) / 100 });
    }
  }

  // Shopping ------------------------------------------------------------------------------------------------

  canShop(fighter: Fighter): boolean {
    if (this.phase === "ride" || this.phase === "buying") return true;
    return this.phase === "playing" && this.time < this.begun + LATE_SHOPPING && fighter.warmth > 0 && isAtStart(this.sideOf(fighter.team), fighter.runner);
  }

  buy(fighter: Fighter, good: GoodId): boolean {
    if (this.phase === "ride" || !this.canShop(fighter) || fighter.money < goodPrice(good)) return false;
    const before = fighter.kit.long;
    const kit = withGood(fighter.kit, good, this.sideOf(fighter.team));
    if (!kit) return false;
    if (before && kit.long !== before) this.drop(before, fighter.runner);
    fighter.kit = kit;
    fighter.money -= goodPrice(good);
    if (kit.long !== before) this.take(fighter, "long");
    else if (fighter.held === "short") fighter.readyAt = max(fighter.readyAt, this.time);
    return true;
  }

  // The cannon ----------------------------------------------------------------------------------------------

  /** What somebody could do with their hands where they stand. */
  chance(fighter: Fighter): Work["what"] | "swap" | null {
    if (!this.canAct(fighter) || !fighter.runner.stands) return null;
    const { cannon } = this;
    if (cannon.state === "carried" && cannon.by === fighter.who && this.phase === "playing" && siteAt(fighter.runner)) return "plant";
    if (cannon.state === "set" && this.sideOf(fighter.team) === "defence" && this.phase === "planted") {
      const { x, y, z } = cannon.at;
      if (hypot(x - fighter.runner.x, z - fighter.runner.z) <= DISARM_REACH && Math.abs(y - fighter.runner.y) < 1.5) return "disarm";
    }
    return this.dropAt(fighter) && fighter.kit.long ? "swap" : null;
  }

  private dropAt({ runner }: Fighter, reach = TAKE_REACH * 1.5): Drop | null {
    const near = (drop: Drop) => hypot(drop.at.x - runner.x, drop.at.z - runner.z);
    const [closest] = this.drops.filter((drop) => near(drop) <= reach && Math.abs(drop.at.y - runner.y) < 1.2).sort((a, b) => near(a) - near(b));
    return closest ?? null;
  }

  /** Begins to set the cannon up or to switch it off, or takes another launcher from the ground. */
  use(fighter: Fighter): boolean {
    const chance = this.chance(fighter);
    if (!chance || fighter.work) return false;
    if (chance === "swap") {
      const drop = this.dropAt(fighter)!;
      const old = fighter.kit.long!;
      this.pick(fighter, drop);
      this.drop(old, fighter.runner);
      return true;
    }
    const seconds = chance === "plant" ? PLANT_SECONDS : fighter.kit.wrench ? DISARM_SECONDS.wrench : DISARM_SECONDS.bare;
    const { x, y, z } = fighter.runner;
    fighter.work = { what: chance, since: this.time, until: this.time + seconds, at: { x, y, z } };
    fighter.reloadAt = null;
    fighter.scoped = false;
    this.tell({ type: "work", who: fighter.who, what: chance, seconds });
    this.makeNoise(fighter.runner, fighter.who, LOUD.work);
    return true;
  }

  stopWork(fighter: Fighter): void {
    if (!fighter.work) return;
    fighter.work = null;
    this.tell({ type: "work", who: fighter.who, what: null, seconds: 0 });
  }

  private passWork(fighter: Fighter): void {
    const { work } = fighter;
    if (!work) return;
    if (this.chance(fighter) !== work.what) {
      this.stopWork(fighter);
      return;
    }
    if (this.time < work.until) return;
    fighter.work = null;
    this.tell({ type: "work", who: fighter.who, what: null, seconds: 0 });
    if (work.what === "plant") {
      const site = siteAt(fighter.runner)!;
      const at = { x: fighter.runner.x + Math.sin(fighter.turn) * 0.5, y: fighter.runner.y, z: fighter.runner.z + Math.cos(fighter.turn) * 0.5 };
      if (!hasRoom(at.x, at.y, at.z, TALL.crouched)) Object.assign(at, { x: fighter.runner.x, z: fighter.runner.z });
      at.y = floorAt(at.x, at.z, at.y + 0.4).y;
      this.cannon = { state: "set", at, site, since: this.time, by: fighter.who };
      fighter.money = earned(fighter.money, CANNON_MONEY.by);
      if (fighter.held === "cannon") this.take(fighter, this.bestHeld(fighter));
      this.tell({ type: "set", who: fighter.who, site, at: tripleOf(at) });
      this.enterPhase("planted");
      return;
    }
    const { cannon } = this;
    if (cannon.state !== "set") return;
    this.cannon = { state: "disarmed", at: cannon.at, site: cannon.site };
    fighter.money = earned(fighter.money, CANNON_MONEY.by);
    this.disarmedBy = fighter.who;
    this.tell({ type: "disarmed", who: fighter.who });
    this.endRound(fighter.team, "disarmed");
  }

  /** The cannon has done its work, and the whole site is covered with snow. */
  private boom(): void {
    const { cannon } = this;
    if (cannon.state !== "set") return;
    this.cannon = { state: "burst", at: cannon.at, site: cannon.site };
    this.tell({ type: "boom", at: tripleOf(cannon.at) });
    this.endRound(this.attackers, "burst");
    for (const fighter of this.fighters) {
      const { x, z } = fighter.runner;
      if (fighter.warmth > 0 && hypot(x - cannon.at.x, z - cannon.at.z) < BOOM_REACH) this.snowIn(fighter, null, "cannon", false);
    }
  }

  /** Whoever walks over the cannon or a launcher and has room for it takes it along. */
  private pickUp(fighter: Fighter): void {
    if (!this.canAct(fighter)) return;
    const { cannon } = this;
    const { x, y, z } = fighter.runner;
    if (cannon.state === "lying" && fighter.team === this.attackers && hypot(cannon.at.x - x, cannon.at.z - z) < TAKE_REACH && Math.abs(cannon.at.y - y) < 1.2) {
      this.cannon = { state: "carried", by: fighter.who };
      this.tell({ type: "cannon", by: fighter.who, at: null });
    }
    if (fighter.kit.long) return;
    const drop = this.dropAt(fighter, TAKE_REACH);
    if (drop && this.time > drop.since + DROP_REST) this.pick(fighter, drop);
  }

  private pick(fighter: Fighter, drop: Drop): void {
    this.drops = this.drops.filter((other) => other !== drop);
    fighter.kit = { ...fighter.kit, long: drop.what };
    this.tell({ type: "taken", id: drop.id, who: fighter.who });
    const wasLong = fighter.held === "long";
    if (wasLong) fighter.held = "short";
    if (wasLong || fighter.held === "short") this.take(fighter, "long");
  }

  /** Lays the cannon down for somebody else to take. */
  passCannon(fighter: Fighter): boolean {
    if (this.cannon.state !== "carried" || this.cannon.by !== fighter.who || !this.canAct(fighter)) return false;
    const { x, y, z } = fighter.runner;
    const way = wayOf(fighter.turn, 0);
    const there = { x: x + way.x * 1.7, y, z: z + way.z * 1.7 };
    this.stopWork(fighter);
    if (fighter.held === "cannon") this.take(fighter, this.bestHeld(fighter));
    this.layCannon(hasRoom(there.x, there.y, there.z, EYES.crouched) ? there : { x, y, z });
    return true;
  }

  // Signals -------------------------------------------------------------------------------------------------

  /** What a person has last asked their robots for, and when. */
  readonly calls: [{ what: SignalId; by: number; at: Spot; time: number } | null, { what: SignalId; by: number; at: Spot; time: number } | null] = [null, null];

  signal(who: number, what: SignalId, at: Spot): void {
    const fighter = this.fighters[who];
    // Whoever hammers on the button is not heard any better.
    if (this.time < this.signalledAt[who] + SIGNAL_PAUSE) return;
    this.signalledAt[who] = this.time;
    this.calls[fighter.team] = { what, by: who, at, time: this.time };
    this.tell({ type: "signal", who, what, at: tripleOf(at) });
  }

  private readonly signalledAt: number[] = Array.from({ length: FIGHTERS }, () => -Infinity);

  /** Seconds that are left for a throw to burst; robots turn away from a flash. */
  fuseOf({ what, age }: Flying): number {
    return THROWS[what].fuse - age;
  }
}
