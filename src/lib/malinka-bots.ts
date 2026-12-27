/**
 * The robots of a match. They have the same hands, eyes and legs as people: they see only what is in front of
 * them, need a moment to notice it, and have to hold against the kick of a launcher. Better robots are quicker
 * and steadier, but none of them ever cheats.
 */

import type { Spot } from "@/lib/cave-grid";
import { chance } from "@/lib/cave-hills";
import {
  ARMS,
  THROWS,
  armIn,
  heatAt,
  isThrow,
  kickAt,
  shoppingList,
  type ArmId,
  type Held,
  type ThrowId,
} from "@/lib/malinka-arms";
import { TABLE, TRACK } from "@/lib/malinka-ground";
import { DISARM_SECONDS, type Brain, type Fighter, type Match, type Team } from "@/lib/malinka-match";
import { TeamMind, type Duty } from "@/lib/malinka-minds";
import { findPath, isStraight, pathNet, placeNear } from "@/lib/malinka-paths";
import { middleOfSite, siteAt, type SiteId } from "@/lib/malinka-places";
import { chestOf, headOf } from "@/lib/malinka-shots";
import { isClear, wayTo } from "@/lib/malinka-sight";
import { CORNERS, POSTS, REAR, SCREENS } from "@/lib/malinka-tactics";
import { flightOf } from "@/lib/malinka-throws";
import type { Wish } from "@/lib/malinka-walking";
import { turnBetween } from "@/lib/walking";

const { min, max, hypot, abs, sin, cos, atan2, asin, exp, PI } = Math;
const DEGREE = PI / 180;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const gapTo = (a: { x: number; z: number }, b: { x: number; z: number }) => hypot(a.x - b.x, a.z - b.z);

/** The robots of the levels: 0 is somebody who plays for the first time, 1 somebody who has done nothing else for years. */
export function skillOf(level: number): number {
  return 1 - 1 / (1 + max(0, level - 0.4) / 7);
}

/**
 * Whoever plays for the first time gets some help: the robots of the own team are better than those of the
 * rivals, and it gets less with every level until there is nothing left of it.
 */
export function helpFor(level: number): number {
  return 0.15 * max(0, 1 - (level - 1) / 5);
}

/** What a robot goes for at the moment. */
interface Goal {
  at: Spot;
  /** Close enough, in metres. */
  near: number;
  does: "wait" | "plant" | "disarm" | "take" | "gather" | "leave";
}

interface Task {
  what: ThrowId;
  turn: number;
  tilt: number;
  strength: number;
  until: number;
}

/** Seconds between two decisions; between two of them it goes on with what it does. */
const THINKING = 0.25;
/** Whoever does not get on for so long looks for another way. */
const PATIENCE = 0.8;

class Robot implements Brain {
  private readonly fighter: Fighter;
  /** From 0 to 1: how well it aims, how soon it notices something and how much it risks. */
  private skill = 0;
  private readonly bold: number;
  private readonly wish: ArmId | null;
  private goal: Goal | null = null;
  private path: Spot[] = [];
  private pathTo: Spot | null = null;
  private pathAt = -Infinity;
  private decideIn = 0;
  private shopAt = 0;
  private hasShopped = true;
  /** Since when it has each rival in sight. */
  private readonly noticed = new Map<number, number>();
  private foe: number | null = null;
  private foeSeenAt = -Infinity;
  private foeAt: Spot | null = null;
  private aimsHigh = false;
  private wobble = { turn: 0, tilt: 0 };
  private shots = 0;
  private restUntil = 0;
  private strafe = { right: 0, until: 0 };
  private crouchUntil = 0;
  private look: { at: Spot; until: number } | null = null;
  private corners: Spot[] = [];
  private cornersFrom: Spot | null = null;
  private task: Task | null = null;
  private thinksOfThrowing = 0;
  private stuck = { x: 0, z: 0, since: 0, times: 0 };
  private spotUntil = 0;
  private warmth = 100;
  private reached = 0;
  private heardAt = -Infinity;
  /** A place out of sight, for somebody who is hurt, has to fill up the launcher or stands alone against many. */
  private refuge: { at: Spot; until: number } | null = null;
  private refugeAt = -Infinity;

  constructor(
    private readonly match: Match,
    who: number,
    private readonly mind: TeamMind
  ) {
    this.fighter = match.fighters[who];
    const luck = (salt: number) => chance(who, match.seed % 1000, salt);
    this.bold = luck(71);
    const favourite = luck(72);
    this.wish = favourite < 0.16 ? "icicle" : favourite < 0.3 ? "flurry" : favourite < 0.38 ? "avalanche" : null;
  }

  wakeUp(): void {
    const { match } = this;
    // Not everybody is equally good, and nobody is equally good every day.
    this.skill = min(1, max(0, match.skill + match.edge[this.fighter.team] + (chance(this.fighter.who, match.round, 73) - 0.5) * 0.24));
    this.goal = null;
    this.path = [];
    this.pathTo = null;
    this.noticed.clear();
    this.foe = null;
    this.foeAt = null;
    this.refuge = null;
    this.task = null;
    this.look = null;
    this.cornersFrom = null;
    this.decideIn = match.random() * THINKING;
    this.shopAt = match.time + 0.6 + match.random() * 4;
    this.hasShopped = match.phase !== "buying";
    this.spotUntil = 0;
    this.warmth = this.fighter.warmth;
    this.reached = 0;
    this.stuck = { x: this.fighter.runner.x, z: this.fighter.runner.z, since: match.time, times: 0 };
  }

  think(dt: number): Wish {
    const { match, fighter, mind } = this;
    if (match.phase === "ride") return this.stand();
    mind.refresh();
    if (!match.canAct(fighter)) {
      this.shop();
      return this.stand();
    }
    const { runner } = fighter;
    if (runner.floor === "ice" || runner.flies) return this.ski(dt);
    this.feel();
    const foe = this.chooseFoe();
    if (match.time < fighter.blindUntil) return this.grope(dt);
    if (foe && !fighter.work) return this.fight(foe, dt);
    this.decideIn -= dt;
    if (this.decideIn <= 0) {
      this.decideIn = THINKING * (0.8 + match.random() * 0.4);
      this.goal = this.chooseGoal();
      this.thinkOfThrowing();
    }
    if (this.task) return this.throwIt(this.task, dt);
    this.careForArms();
    return this.act(dt);
  }

  private stand(more: Partial<Wish> = {}): Wish {
    return { ahead: 0, right: 0, turn: this.fighter.turn, pace: 5.6, jumps: false, crouches: false, quiet: false, ...more };
  }

  // Shopping -------------------------------------------------------------------------------------------------

  private shop(): void {
    const { match, fighter } = this;
    if (this.hasShopped || match.phase !== "buying" || match.time < this.shopAt) return;
    this.hasShopped = true;
    const side = match.sideOf(fighter.team);
    if (this.mind.isSaving && fighter.money < 4600) return;
    const isRich = fighter.money > 5600;
    const wish = this.wish === "icicle" && !isRich ? null : this.wish;
    for (const good of shoppingList(fighter.money, fighter.kit, side, wish)) match.buy(fighter, good);
  }

  // Seeing and hearing -----------------------------------------------------------------------------------------

  /** Whoever was hit looks where it came from. */
  private feel(): void {
    const { match, fighter } = this;
    if (fighter.warmth < this.warmth) {
      const [last] = [...fighter.hurtBy.keys()].reverse();
      const by = last === undefined ? null : match.fighters[last];
      if (by && !fighter.sees.has(by.who)) this.look = { at: { ...by.runner, y: by.runner.y + 1.3 }, until: match.time + 1.4 };
      if (match.random() < 0.3) this.strafe = { right: match.random() < 0.5 ? -1 : 1, until: match.time + 0.5 };
    }
    this.warmth = fighter.warmth;
  }

  private chooseFoe(): Fighter | null {
    const { match, fighter } = this;
    const { time } = match;
    for (const who of fighter.sees) if (!this.noticed.has(who)) this.noticed.set(who, time);
    for (const who of this.noticed.keys()) {
      if (match.fighters[who].warmth <= 0) this.noticed.delete(who);
      else if (!fighter.sees.has(who) && (who !== this.foe || time > this.foeSeenAt + 0.7)) this.noticed.delete(who);
    }
    const eyes = match.eyesOf(fighter);
    const isStill = match.speedOf(fighter) < 1;
    let best: { foe: Fighter; rank: number } | null = null;
    for (const [who, since] of this.noticed) {
      const foe = match.fighters[who];
      if (!fighter.sees.has(who)) continue;
      const far = gapTo(foe.runner, eyes);
      // Whoever waits for somebody around a corner is quicker than whoever comes running around it.
      const aside = abs(turnBetween(fighter.turn, atan2(foe.runner.x - eyes.x, foe.runner.z - eyes.z)));
      const wait = mix(0.6, 0.2, this.skill) * (isStill ? (aside < 0.3 ? 0.5 : 0.8) : 1.15) * (1 + far / 160);
      if (time < since + wait) continue;
      // The closest one, but nobody lets go of somebody they are already aiming at.
      const rank = far * (who === this.foe ? 0.6 : 1) * (foe.work ? 0.4 : 1) * (0.7 + foe.warmth / 330);
      if (!best || rank < best.rank) best = { foe, rank };
    }
    if (best) {
      if (best.foe.who !== this.foe) this.begin(best.foe, eyes);
      this.foeSeenAt = time;
      this.foeAt = { x: best.foe.runner.x, y: best.foe.runner.y, z: best.foe.runner.z };
      return best.foe;
    }
    // For a moment one keeps aiming at the corner where somebody has disappeared.
    const old = this.foe === null ? null : match.fighters[this.foe];
    if (old && old.warmth > 0 && time < this.foeSeenAt + 0.6) return old;
    if (this.foe !== null && this.foeAt) this.look = { at: { ...this.foeAt, y: this.foeAt.y + 1.4 }, until: time + mix(0.8, 2.2, 1 - this.bold) };
    this.foe = null;
    return null;
  }

  /** A new one: the first look is never exact, the worse the less one is used to it. */
  private begin(foe: Fighter, eyes: Spot): void {
    const { match } = this;
    this.foe = foe.who;
    const size = mix(6.5, 1.9, this.skill) * (0.5 + match.random()) * DEGREE;
    const way = match.random() * 2 * PI;
    this.wobble = { turn: cos(way) * size, tilt: sin(way) * size * 0.55 };
    const far = gapTo(foe.runner, eyes);
    const arm = armIn(this.fighter.kit, this.fighter.held);
    this.aimsHigh = arm !== "icicle" && arm !== "avalanche" && match.random() < mix(0.04, 0.46, this.skill) * (far > 30 ? 0.6 : 1);
    this.shots = 0;
    this.restUntil = 0;
    this.strafe.until = 0;
    if (far > 9 && far < 30 && match.random() < 0.16 + this.skill * 0.1) this.crouchUntil = match.time + 1.6;
  }

  // Aiming ------------------------------------------------------------------------------------------------------

  /** Turns the eyes, not faster than a hand can. Returns how far they are still away from there. */
  private turnTo(turn: number, tilt: number, dt: number, hurry = 1): number {
    const { fighter } = this;
    const fastest = mix(230, 620, this.skill) * DEGREE * hurry * dt;
    const share = min(1, dt * mix(6.5, 15, this.skill) * hurry);
    const [aside, up] = [turnBetween(fighter.turn, turn), max(-1.5, min(1.5, tilt)) - fighter.tilt];
    const far = hypot(aside, up);
    const step = far > 1e-6 ? min(far * share, fastest) / far : 0;
    fighter.turn += aside * step;
    fighter.tilt += up * step;
    return far * (1 - step);
  }

  private lookAt({ x, y, z }: Spot, dt: number, hurry = 0.8): number {
    const eyes = this.match.eyesOf(this.fighter);
    const { way } = wayTo(eyes, { x, y, z });
    return this.turnTo(atan2(way.x, way.z), asin(way.y), dt, hurry);
  }

  private fight(foe: Fighter, dt: number): Wish {
    const { match, fighter, skill } = this;
    const { time } = match;
    const isSeen = fighter.sees.has(foe.who);
    const eyes = match.eyesOf(fighter);
    this.task = null;
    this.takeForFight(gapTo(foe.runner, eyes));
    const arm = armIn(fighter.kit, fighter.held) ?? "flake";
    const { isAutomatic, scope, pause } = ARMS[arm];

    const stance = isSeen || !this.foeAt ? foe.runner : { ...this.foeAt, crouch: 0 };
    const point = this.aimsHigh ? headOf(stance) : chestOf(stance);
    // The kick goes up, so whoever wants to hit the chest begins below it.
    if (!this.aimsHigh) point.y -= 0.16;
    if (isSeen) {
      // The hand follows somebody who runs a little too late.
      const late = mix(0.13, 0.025, skill);
      point.x -= foe.runner.speedX * late;
      point.z -= foe.runner.speedZ * late;
    }
    const { way, far } = wayTo(eyes, point);
    const calmer = exp(-dt / mix(0.6, 0.17, skill));
    this.wobble.turn *= calmer;
    this.wobble.tilt *= calmer;
    const shake = mix(0.85, 0.16, skill) * DEGREE;
    const heat = heatAt(arm, fighter.trigger, time);
    const kick = kickAt(arm, heat);
    const holds = mix(0.25, 0.93, skill);
    const turn = atan2(way.x, way.z) + this.wobble.turn + sin(time * 5.3 + fighter.who) * shake + kick.right * holds * DEGREE;
    const tilt = asin(way.y) + this.wobble.tilt + cos(time * 4.1 + fighter.who * 2) * shake * 0.7 - kick.up * holds * DEGREE;
    const missing = this.turnTo(turn, tilt, dt);

    const isScoped = scope !== undefined && far > 7;
    if (isScoped !== fighter.scoped) {
      fighter.scoped = isScoped;
      this.restUntil = max(this.restUntil, time + mix(0.45, 0.2, skill));
    }
    const isStill = match.speedOf(fighter) < 1.6;
    const needsCalm = arm !== "flurry" && arm !== "avalanche" && arm !== "shovel" && far > 7;
    const isReady = missing < max(0.014, atan2(0.24, far) * mix(1.5, 0.95, skill)) && (!needsCalm || isStill || skill < 0.25);
    if (isSeen && isReady && time >= this.restUntil && match.fire(fighter)) {
      this.shots++;
      const burst = !isAutomatic ? 1 : far < 12 ? 9 : far < 24 ? 5 : 3;
      if (this.shots >= burst) {
        this.shots = 0;
        this.restUntil = time + (isAutomatic ? mix(0.5, 0.24, skill) : pause * mix(0.9, 0.15, skill) + 0.05) * (0.8 + match.random() * 0.5);
      }
    }
    if (arm !== "shovel" && this.isEmpty()) {
      if (fighter.held === "long" && fighter.kit.short.loaded > 0 && far < 16) match.take(fighter, "short");
      else match.reload(fighter);
    }
    this.lookForRefuge(foe, far);
    if (this.refuge) return this.drawBack(this.refuge.at);
    return this.dance(foe, far, arm, isReady && needsCalm);
  }

  /** Out of the line of fire, but only when it is worth it: with nothing in the launcher, hurt, or alone against many. */
  private lookForRefuge(foe: Fighter, far: number): void {
    const { match, fighter, mind } = this;
    const { runner } = fighter;
    if (this.refuge && (match.time > this.refuge.until || gapTo(this.refuge.at, runner) < 0.7)) this.refuge = null;
    if (this.refuge || match.time < this.refugeAt + 1.2 || far < 5) return;
    const isHurt = fighter.warmth < 38 && foe.warmth > 40;
    const isAlone = match.sideOf(fighter.team) === "defence" && match.phase === "playing" && mind.oddsAt(runner) >= 1;
    if (!isHurt && !isAlone && fighter.reloadAt === null) return;
    this.refugeAt = match.time;
    if (match.random() > mix(0.35, 0.9, this.skill) * (1.15 - this.bold * 0.5)) return;
    const net = pathNet();
    const eyes = match.eyesOf(foe);
    let place = placeNear(runner);
    let best: { at: Spot; away: number } | null = null;
    for (let i = 0; i < 26 && place >= 0; i++) {
      const next = net.links[place * 8 + Math.floor(match.random() * 8)];
      // Now and then again from where it stands, so that it does not only look in one direction.
      place = next < 0 || i % 9 === 8 ? placeNear(runner) : next;
      const at = { x: net.x[place], y: net.y[place], z: net.z[place] };
      const away = gapTo(at, runner);
      if (away < 1 || away >= (best?.away ?? 9) || gapTo(at, foe.runner) < far - 2.5 || isClear(eyes, { ...at, y: at.y + 1.1 })) continue;
      best = { at, away };
    }
    if (best) this.refuge = { at: best.at, until: match.time + best.away / 4 + 0.5 };
  }

  /** Backwards into cover, with the eyes and the launcher still on whoever is there. */
  private drawBack(at: Spot): Wish {
    const { fighter } = this;
    const [dx, dz] = [at.x - fighter.runner.x, at.z - fighter.runner.z];
    const long = hypot(dx, dz) || 1;
    return this.stepping(dx / long, dz / long, { jumps: this.isBlocked() });
  }

  /** A direction of the world as somebody feels it who looks somewhere else. */
  private stepping(dx: number, dz: number, more: Partial<Wish> = {}): Wish {
    const [s, c] = [sin(this.fighter.turn), cos(this.fighter.turn)];
    return this.stand({ ahead: dx * s + dz * c, right: -dx * c + dz * s, ...more });
  }

  /** How the feet move in a fight: from side to side, and closer or further away as it suits the launcher. */
  private dance(foe: Fighter, far: number, arm: ArmId, holdsStill: boolean): Wish {
    const { match, fighter, skill, strafe } = this;
    const { time } = match;
    if (time > strafe.until) {
      const stands = arm === "icicle" || arm === "needle" || match.random() > mix(0.35, 0.85, skill);
      strafe.right = stands ? 0 : match.random() < 0.5 ? -1 : 1;
      strafe.until = time + 0.28 + match.random() * 0.55;
    }
    const isHurt = fighter.warmth < 34 && foe.warmth > 45;
    const wantsClose = arm === "avalanche" || arm === "shovel" || (arm === "flurry" && far > 13);
    const ahead = isHurt || fighter.reloadAt !== null ? -0.8 : wantsClose && far > 4 ? 1 : this.bold > 0.75 && far > 14 && !holdsStill ? 0.5 : 0;
    return this.stand({
      ahead: holdsStill ? 0 : ahead,
      right: holdsStill && skill > 0.2 ? 0 : strafe.right,
      crouches: time < this.crouchUntil && !isHurt,
    });
  }

  private isEmpty(): boolean {
    const { kit, held } = this.fighter;
    return (held === "long" ? kit.long?.loaded : held === "short" ? kit.short.loaded : 1) === 0;
  }

  private takeForFight(far: number): void {
    const { match, fighter } = this;
    const { kit, held } = fighter;
    if (held === "long" || held === "short") return;
    if (held === "shovel" && far < 2.4) return;
    match.take(fighter, kit.long && (kit.long.loaded > 0 || kit.long.spare > 0) ? "long" : "short");
  }

  /** Blind: away from where it was, or shooting where somebody has just been. */
  private grope(dt: number): Wish {
    const { match, fighter } = this;
    const isRash = this.foeAt !== null && match.time < this.foeSeenAt + 1.2 && this.bold > 0.45;
    if (isRash && match.random() < 0.3) match.fire(fighter);
    this.turnTo(fighter.turn + sin(match.time * 3 + fighter.who) * 0.4, fighter.tilt * 0.9, dt, 0.5);
    return this.stand({ ahead: isRash ? 0 : -0.7, right: sin(match.time * 2.2 + fighter.who) > 0 ? 0.7 : -0.7, crouches: this.bold < 0.3 });
  }

  /** Between two fights everything is filled up again, and the best launcher is in the hands. */
  private careForArms(): void {
    const { match, fighter } = this;
    const { kit, held } = fighter;
    if (fighter.reloadAt !== null || fighter.work) return;
    const calm = match.time - this.foeSeenAt;
    const best: Held = kit.long && (kit.long.loaded > 0 || kit.long.spare > 0) ? "long" : "short";
    if (held !== best && !isThrow(held)) match.take(fighter, best);
    const launcher = held === "long" ? kit.long : held === "short" ? kit.short : null;
    if (!launcher || launcher.spare <= 0) return;
    const share = launcher.loaded / ARMS[launcher.id].holds;
    if (share === 0 || (share < 0.45 && calm > 1.2) || (share < 0.8 && calm > 4)) match.reload(fighter);
  }

  // Where to go -----------------------------------------------------------------------------------------------

  private get duty(): Duty {
    const { mind, fighter } = this;
    if (!mind.duties.has(fighter.who)) mind.sendTo(fighter.who, mind.site);
    return mind.duties.get(fighter.who)!;
  }

  private chooseGoal(): Goal | null {
    const { match, fighter } = this;
    const { cannon } = match;
    const help = this.mind.helpAt;
    if (help && match.phase === "playing" && this.isAmongClosest(help, 2) && gapTo(help, fighter.runner) > 6) return { at: help, near: 5, does: "wait" };
    return match.sideOf(fighter.team) === "attack" ? this.attack() : cannon.state === "set" ? this.retake(cannon.at, cannon.site) : this.defend();
  }

  /** Whether not more than some robots of the team are closer to a place. */
  private isAmongClosest(place: Spot, count: number): boolean {
    const { match, fighter } = this;
    const own = gapTo(place, fighter.runner);
    const closer = match.standing(fighter.team).filter((other) => other !== fighter && match.isRobot(other) && gapTo(place, other.runner) < own);
    return closer.length < count;
  }

  private attack(): Goal | null {
    const { match, fighter, mind } = this;
    const { cannon } = match;
    const { runner } = fighter;
    if (cannon.state === "lying" && this.isAmongClosest(cannon.at, 1)) return { at: cannon.at, near: 0.5, does: "take" };
    if (cannon.state === "set") {
      if (match.until - match.time < 4.5 && gapTo(cannon.at, runner) < 15) return { at: this.farFrom(cannon.at), near: 2, does: "leave" };
      const isTouched = match.noises.some(({ at, by, time }) => match.time < time + 1 && match.fighters[by].team !== fighter.team && gapTo(at, cannon.at) < 3);
      if (isTouched && gapTo(cannon.at, runner) > 5) return { at: cannon.at, near: 4, does: "wait" };
      return this.guard(cannon.site, cannon.at);
    }
    const isCarrier = cannon.state === "carried" && cannon.by === fighter.who;
    const { route, spot } = this.duty;
    if (isCarrier && mind.isGoing && (this.reached >= (route?.by.length ?? 0) || siteAt(runner) === mind.site)) return { at: mind.plantAt, near: 0.6, does: "plant" };
    if (route) {
      while (this.reached < route.by.length && gapTo(route.by[this.reached], runner) < 4.5 && abs(route.by[this.reached].y - runner.y) < 2.5) this.reached++;
      if (this.reached < route.by.length && !(mind.isGoing && match.until - match.time < 45)) return { at: route.by[this.reached], near: 3, does: "wait" };
      if (!mind.isGoing) return { at: route.gather, near: 1.6 + (fighter.who % 3) * 0.8, does: "gather" };
    }
    if (isCarrier) return { at: mind.plantAt, near: 0.6, does: "plant" };
    return { at: spot, near: 1, does: "wait" };
  }

  /** Waits on a site that has to be held, now here and now there. */
  private guard(site: SiteId, around: Spot): Goal {
    const { match, fighter } = this;
    if (match.time > this.spotUntil || gapTo(this.duty.spot, around) > 26) {
      this.spotUntil = match.time + 7 + match.random() * 9;
      const good = POSTS[site].filter((spot) => gapTo(spot, around) > 4 && gapTo(spot, around) < 17);
      const free = good.filter((spot) => !match.standing(fighter.team).some((other) => other !== fighter && gapTo(other.runner, spot) < 2));
      const spots = free.length > 0 ? free : good;
      this.duty.spot = spots[Math.floor(match.random() * spots.length)] ?? this.duty.spot;
    }
    return { at: this.duty.spot, near: 0.9, does: "wait" };
  }

  private defend(): Goal {
    const { match, fighter, mind } = this;
    const { duty } = this;
    const alarm = mind.alarm;
    if (alarm && duty.post !== alarm.site && match.phase === "playing") {
      const { site, count } = alarm;
      const there = match.standing(fighter.team).filter(({ who }) => mind.duties.get(who)?.post === site).length;
      const left = match.standing(fighter.team).filter(({ who }) => mind.duties.get(who)?.post === duty.post).length;
      // One is enough to send help from the middle. Of the others somebody stays behind in case it is only a trick.
      if (duty.post === "middle" || count >= 4 || (count >= 2 && there < 4 && left > 1)) mind.sendTo(fighter.who, site);
    }
    if (duty.post !== "middle") {
      const site = middleOfSite(duty.post);
      const rivals = mind.near(site, 20, 4).length;
      const friends = match.standing(fighter.team).filter(({ runner }) => gapTo(runner, fighter.runner) < 18 || gapTo(runner, site) < 18).length;
      if (rivals >= friends + 2 && match.standing(fighter.team).length > friends) {
        // Too many for those who are here: behind the site they wait for the others, and then go in together.
        const [rear] = [...REAR[duty.post]].sort((a, b) => this.farForAll(a) - this.farForAll(b));
        return { at: rear, near: 2.2, does: "gather" };
      }
    }
    if (this.spotUntil === 0) this.spotUntil = match.time + 16 + match.random() * 16;
    if (match.time > this.spotUntil) {
      this.spotUntil = match.time + 12 + match.random() * 16;
      const isBusy = this.look !== null || mind.near(fighter.runner, 25, 4).length > 0;
      if (!isBusy) {
        const spots = POSTS[duty.post].filter((spot) => ![...mind.duties.values()].some((other) => other.spot === spot));
        duty.spot = spots[Math.floor(match.random() * spots.length)] ?? duty.spot;
      }
    }
    return { at: duty.spot, near: 0.8, does: "wait" };
  }

  /** How far a place is for all who are left, so that they all choose the same one. */
  private farForAll(place: Spot): number {
    return this.match.standing(this.fighter.team).reduce((sum, { runner }) => sum + gapTo(place, runner), 0);
  }

  /** The cannon is running: back to the site together, one switches it off and the others look around. */
  private retake(at: Spot, site: SiteId): Goal {
    const { match, fighter, mind } = this;
    const left = match.until - match.time;
    const far = gapTo(at, fighter.runner);
    const needed = fighter.kit.wrench ? DISARM_SECONDS.wrench : DISARM_SECONDS.bare;
    const isBusy = match.fighters.some(({ work, team, who }) => work?.what === "disarm" && team === fighter.team && who !== fighter.who);
    if (!isBusy && left < needed + far / 5 - 0.6 && !fighter.work) return { at: this.farFrom(at), near: 2, does: "leave" };
    const friends = match.standing(fighter.team);
    const close = friends.filter(({ runner }) => gapTo(runner, at) < 22);
    const beside = friends.filter(({ runner }) => gapTo(runner, fighter.runner) < 12).length;
    const isTogether = close.length >= min(friends.length, 3) || beside >= min(friends.length, 3) || left < needed + 13;
    if (!isTogether && far > 11) {
      const [rear] = [...REAR[site]].sort((a, b) => this.farForAll(a) - this.farForAll(b));
      return { at: rear, near: 2.2, does: "gather" };
    }
    const danger = mind.near(at, 18, 2.2).filter(({ isSure }) => isSure).length;
    if (!isBusy && this.isAmongClosest(at, 1) && (danger === 0 || left < needed + 4)) return { at, near: 1.3, does: "disarm" };
    return far > 14 ? { at, near: 12, does: "wait" } : this.guard(site, at);
  }

  private farFrom(place: Spot): Spot {
    const all = [...POSTS.a, ...POSTS.b, ...POSTS.middle];
    const { runner } = this.fighter;
    return all.filter((spot) => gapTo(spot, place) > 17).sort((a, b) => gapTo(a, runner) - gapTo(b, runner))[0];
  }

  // Getting there ----------------------------------------------------------------------------------------------

  private act(dt: number): Wish {
    const { match, fighter, goal } = this;
    const { runner } = fighter;
    if (!goal) return this.watch(dt);
    const far = hypot(goal.at.x - runner.x, goal.at.z - runner.z);
    const isThere = far <= goal.near && abs(goal.at.y - runner.y) < 1.6;
    if (!isThere) return this.walk(goal, dt);
    if (goal.does === "plant" || goal.does === "disarm") {
      const nobody = this.noticed.size === 0;
      if (!fighter.work && (nobody || goal.does === "disarm")) match.use(fighter);
      if (goal.does === "disarm") this.lookAt(goal.at, dt);
      return this.stand({ crouches: true });
    }
    return this.watch(dt);
  }

  /** Looks at the corners somebody could come around, and longest where somebody was just heard. */
  private watch(dt: number): Wish {
    const { match, fighter, mind } = this;
    const { runner } = fighter;
    if (!this.cornersFrom || gapTo(this.cornersFrom, runner) > 1.5) {
      this.cornersFrom = { x: runner.x, y: runner.y, z: runner.z };
      const eyes = match.eyesOf(fighter);
      const isAttacker = match.sideOf(fighter.team) === "attack";
      this.corners = CORNERS.filter((corner) => {
        const away = gapTo(corner, runner);
        if (away < 3 || away > 48) return false;
        // Attackers who wait on their way look down the hill, and defenders up to where somebody will come from.
        if (match.phase === "playing" && (isAttacker ? corner.z < runner.z - 4 : corner.z > runner.z + 9)) return false;
        return isClear(eyes, { ...corner, y: corner.y + 1.3 });
      });
    }
    const eyes = match.eyesOf(fighter);
    // Whatever the others see or hear close by is more important than an empty corner.
    const [heard] = mind.near(runner, 34, 2).sort((a, b) => gapTo(a.at, runner) - gapTo(b.at, runner));
    if (heard && heard.time > this.heardAt + mix(0.9, 0.35, this.skill)) {
      this.heardAt = heard.time;
      this.look = { at: this.cornerTowards(eyes, { ...heard.at, y: heard.at.y + 1.3 }), until: match.time + 1.1 + match.random() };
    }
    if (this.look && match.time > this.look.until) this.look = null;
    if (!this.look) {
      if (this.corners.length > 0) {
        const corner = this.corners[Math.floor(match.random() ** 1.5 * this.corners.length)];
        this.look = { at: { ...corner, y: corner.y + 1.35 }, until: match.time + 1.2 + match.random() * 3 };
      } else {
        const turn = fighter.turn + (match.random() - 0.5) * 2.4;
        this.look = { at: { x: eyes.x + sin(turn) * 10, y: eyes.y, z: eyes.z + cos(turn) * 10 }, until: match.time + 1 + match.random() * 2 };
      }
    }
    this.lookAt(this.look.at, dt, 0.55);
    const arm = armIn(fighter.kit, fighter.held);
    fighter.scoped = arm !== null && ARMS[arm].scope !== undefined && gapTo(this.look.at, runner) > 12;
    return this.stand({ crouches: this.bold < 0.35 && this.goal?.does === "wait" && fighter.who % 2 === 0 });
  }

  /** Where somebody will come into sight who is behind something now: the corner closest to them, or straight there. */
  private cornerTowards(eyes: Spot, at: Spot): Spot {
    if (isClear(eyes, at)) return at;
    const turn = atan2(at.x - eyes.x, at.z - eyes.z);
    const aside = (corner: Spot) => abs(turnBetween(turn, atan2(corner.x - eyes.x, corner.z - eyes.z)));
    const [best] = this.corners.filter((corner) => aside(corner) < 0.6 && gapTo(corner, at) < 14).sort((a, b) => gapTo(a, at) - gapTo(b, at));
    return best ? { ...best, y: best.y + 1.35 } : at;
  }

  private plotTo(goal: Goal): void {
    const { match, fighter, mind } = this;
    if (!match.mayPlot) return;
    match.mayPlot = false;
    this.pathAt = match.time;
    this.pathTo = goal.at;
    const salt = fighter.who * 31 + match.round * 7;
    const isDefender = match.sideOf(fighter.team) === "defence";
    const dread = (x: number, z: number) => {
      let more = 1 + 0.35 * chance(Math.floor(x / 5) + 40, Math.floor(z / 5) + 40, salt % 997);
      // In the outrun everybody on the hill can see one, so defenders rather take the bridges.
      if (isDefender && abs(x) < 14 && z > 8 && z < 33) more += 0.8;
      for (const danger of mind.dangers) if (abs(danger.x - x) < 5 && abs(danger.z - z) < 5) more += 0.5;
      return more;
    };
    this.path = findPath(fighter.runner, goal.at, dread) ?? [];
  }

  private walk(goal: Goal, dt: number): Wish {
    const { match, fighter } = this;
    const { runner } = fighter;
    fighter.scoped = false;
    const isOther = !this.pathTo || hypot(this.pathTo.x - goal.at.x, this.pathTo.z - goal.at.z) > 0.8;
    if (isOther || (this.path.length === 0 && match.time > this.pathAt + 1) || match.time > this.pathAt + 9) this.plotTo(goal);
    const { path } = this;
    // The furthest place on the way that one can walk to straight.
    let next = 0;
    let closest = Infinity;
    for (let i = 0; i < min(path.length, 9); i++) {
      const away = hypot(path[i].x - runner.x, (path[i].y - runner.y) * 1.5, path[i].z - runner.z);
      if (away < closest) [closest, next] = [away, i];
    }
    if (next > 0) path.splice(0, next);
    if (closest > 4.5 && path.length > 0) this.plotTo(goal);
    let aim: Spot = this.path[1] ?? this.path[0] ?? goal.at;
    for (let i = min(this.path.length - 1, 7); i > 1; i -= 2) {
      if (abs(this.path[i].y - runner.y) < 2.4 && isStraight(runner, this.path[i])) {
        aim = this.path[i];
        break;
      }
    }
    if (this.path.length <= 1) aim = goal.at;
    let [dx, dz] = [aim.x - runner.x, aim.z - runner.z];
    const long = hypot(dx, dz) || 1;
    [dx, dz] = [dx / long, dz / long];
    // Friends need room as well.
    for (const other of match.fighters) {
      const [awayX, awayZ] = [runner.x - other.runner.x, runner.z - other.runner.z];
      const gap = hypot(awayX, awayZ);
      if (other === fighter || other.warmth <= 0 || gap > 1 || gap < 0.01 || abs(other.runner.y - runner.y) > 1) continue;
      dx += (awayX / gap) * (1 - gap) * 0.9;
      dz += (awayZ / gap) * (1 - gap) * 0.9;
    }

    this.lookAhead(aim, dt);
    const isCareful = goal.does !== "leave" && this.skill > 0.35 && match.phase === "playing" && this.mind.near(runner, 14, 5).length > 0 && this.bold < 0.7;
    return this.stepping(dx, dz, { jumps: this.isBlocked(), quiet: isCareful });
  }

  /** While walking the eyes are on the way, or where somebody was seen or heard. */
  private lookAhead(aim: Spot, dt: number): void {
    const { match, fighter, mind } = this;
    const { runner } = fighter;
    if (this.look && match.time < this.look.until) {
      this.lookAt(this.look.at, dt, 0.8);
      return;
    }
    this.look = null;
    const [heard] = mind.near(runner, 26, 2).sort((a, b) => gapTo(a.at, runner) - gapTo(b.at, runner));
    if (heard && isClear(match.eyesOf(fighter), { ...heard.at, y: heard.at.y + 1.4 })) {
      this.lookAt({ ...heard.at, y: heard.at.y + 1.35 }, dt, 0.8);
      return;
    }
    const further = this.path[min(this.path.length - 1, 6)] ?? aim;
    this.lookAt({ x: further.x, y: further.y + 1.45, z: further.z }, dt, 0.45);
  }

  /** Whether it has not got on for a while. Then it jumps, and looks for another way. */
  private isBlocked(): boolean {
    const { match, stuck } = this;
    const { runner } = this.fighter;
    if (hypot(runner.x - stuck.x, runner.z - stuck.z) > 0.7) {
      Object.assign(stuck, { x: runner.x, z: runner.z, since: match.time, times: 0 });
      return false;
    }
    if (match.time < stuck.since + PATIENCE) return false;
    stuck.since = match.time;
    stuck.times++;
    this.pathTo = null;
    if (stuck.times > 3) this.spotUntil = 0.001;
    return true;
  }

  /** Down the track as the ski jumpers do it: crouched, a jump at the edge, and then on the air. */
  private ski(dt: number): Wish {
    const { fighter, match } = this;
    const { runner } = fighter;
    this.turnTo(0, runner.flies ? -0.45 : -0.3, dt, 0.7);
    const late = 0.25 + (1 - this.skill) * chance(fighter.who, match.round, 74) * 1.6;
    const jumps = runner.stands && runner.z > TABLE.z - late;
    const aside = abs(runner.x) > 1 && runner.z < TRACK[1][0] ? Math.sign(runner.x) * 0.4 : 0;
    this.pathTo = null;
    const isExpert = chance(fighter.who, match.round, 75) < this.skill;
    return this.stand({ ahead: 1, right: aside, turn: 0, crouches: isExpert && runner.stands && !jumps, jumps });
  }

  // Throwing ---------------------------------------------------------------------------------------------------

  private thinkOfThrowing(): void {
    const { match, fighter, mind } = this;
    const { throws } = fighter.kit;
    if (this.task || throws.length === 0 || match.time < this.thinksOfThrowing || match.phase === "over" || fighter.work) return;
    this.thinksOfThrowing = match.time + 0.9;
    const isAttacker = match.sideOf(fighter.team) === "attack";
    const { runner } = fighter;
    const eyes = match.eyesOf(fighter);
    const site = match.cannon.state === "set" ? match.cannon.site : isAttacker ? mind.site : (mind.alarm?.site ?? null);
    const seen = mind.near(runner, 25, 2.6).filter(({ who, isSure, at }) => isSure && !fighter.sees.has(who) && gapTo(at, runner) > 8);
    if (throws.includes("burst") && seen.length > 0 && match.random() < 0.5) {
      this.plan("burst", eyes, seen[0].at);
      if (this.task) return;
    }
    if (!site) return;
    const away = gapTo(middleOfSite(site), runner);
    const isEntering = isAttacker ? mind.isGoing && match.phase === "playing" : match.phase === "planted";
    if (!isEntering || away > 30) return;
    if (throws.includes("smoke") && match.random() < 0.6) {
      const screens = SCREENS[site].filter((at) => gapTo(at, runner) > 7 && gapTo(at, runner) < 24);
      const [at] = screens.sort(() => match.random() - 0.5);
      if (at) this.plan("smoke", eyes, at);
    }
    if (!this.task && throws.includes("flash") && away > 7 && away < 24 && match.random() < 0.6) {
      const { x, z } = middleOfSite(site);
      this.plan("flash", eyes, { x, y: POSTS[site][0].y + 1, z });
    }
  }

  /** Works out how to throw something so that it ends up somewhere, and tries it in the head first. */
  private plan(what: ThrowId, eyes: Spot, at: Spot): void {
    const far = gapTo(at, eyes);
    const high = at.y + 0.2 - eyes.y;
    const pull = 15;
    for (const strength of [1, 0.55]) {
      const pace = 8 + 9 * strength;
      const root = pace ** 4 - pull * (pull * far * far + 2 * high * pace * pace);
      if (root < 0) continue;
      for (const side of [-1, 1]) {
        const rise = Math.atan((pace * pace + side * Math.sqrt(root)) / (pull * far));
        // A little lower, because every throw goes higher than one looks.
        const tilt = rise > 0.14 ? (rise - 0.14) / 0.9125 : (rise - 0.14) / 1.0875;
        if (tilt > 1.2) continue;
        const turn = atan2(at.x - eyes.x, at.z - eyes.z);
        const end = flightOf(what, eyes, turn, tilt, strength);
        if (hypot(end.x - at.x, end.z - at.z) > (what === "flash" ? 6 : 3.2)) continue;
        const wrong = mix(0.06, 0.012, this.skill);
        this.task = {
          what,
          turn: turn + (this.match.random() - 0.5) * wrong,
          tilt: tilt + (this.match.random() - 0.5) * wrong,
          strength,
          until: this.match.time + THROWS[what].fuse + 1.4,
        };
        return;
      }
    }
  }

  private throwIt(task: Task, dt: number): Wish {
    const { match, fighter } = this;
    if (match.time > task.until || !fighter.kit.throws.includes(task.what)) {
      this.task = null;
      return this.stand();
    }
    if (fighter.held !== task.what) match.take(fighter, task.what);
    const missing = this.turnTo(task.turn, task.tilt, dt, 0.8);
    if (missing < 0.02 && match.time >= fighter.readyAt && match.toss(fighter, task.turn, task.tilt, task.strength)) this.task = null;
    return this.stand();
  }
}

/** The robots of a match, with one mind for each team. */
export function createBrains(): (match: Match, who: number) => Brain {
  const minds = new Map<Team, TeamMind>();
  return (match, who) => {
    const { team } = match.fighters[who];
    const mind = minds.get(team) ?? new TeamMind(match, team);
    minds.set(team, mind);
    return new Robot(match, who, mind);
  };
}
