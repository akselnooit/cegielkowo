/** What the robots of a team know and plan together. They tell each other what they see, as people do over the radio. */

import type { Spot } from "@/lib/cave-grid";
import { chance } from "@/lib/cave-hills";
import { ROUNDS_TO_WIN, HALF_ROUNDS, type Fighter, type Match, type Team } from "@/lib/malinka-match";
import { SITES, middleOfSite, type SiteId } from "@/lib/malinka-places";
import { PLANTS, POSTS, ROUTES, type Route } from "@/lib/malinka-tactics";

/** A rival somebody has seen or heard. */
export interface Sighting {
  who: number;
  at: Spot;
  time: number;
  /** Seen with eyes; what was only heard is somewhere around there. */
  isSure: boolean;
}

/** What one robot has to do in this round. */
export interface Duty {
  /** The site it belongs to, or the middle between them. */
  post: SiteId | "middle";
  route: Route | null;
  /** The place among the posts where it begins to wait. */
  spot: Spot;
}

/** So long a team believes that somebody is still where they were seen. */
const FRESH = 7;
/** Seconds of the round when the attackers go at the latest, wherever the others are. */
const LATEST_GO = 42;
/** A person who says where to go is right for so long. */
const CALL_LASTS = 25;

export class TeamMind {
  readonly seen = new Map<number, Sighting>();
  readonly duties = new Map<number, Duty>();
  /** Where friends have become snowmen in this round. */
  readonly dangers: Spot[] = [];
  site: SiteId = "a";
  /** Whether the attackers go in now, and not only close to the site. */
  isGoing = false;
  /** This round there is hardly any money, so it is saved for the next one. */
  isSaving = false;
  private round = -1;
  private lookedAt = -1;
  private readonly fallen = new Set<number>();
  private calledAt = -Infinity;
  /** How often each site has worked, so that a team does not always do the same. */
  private readonly luck: Record<SiteId, number> = { a: 1, b: 1 };
  private wonBefore = 0;

  constructor(
    private readonly match: Match,
    private readonly team: Team
  ) {}

  /** Everything is worked out ten times a second at most, whoever asks. */
  refresh(): void {
    const { match } = this;
    if (match.round !== this.round) this.plan();
    if (match.time < this.lookedAt + 0.1) return;
    this.lookedAt = match.time;
    for (const fighter of match.fighters) {
      if (fighter.team !== this.team) continue;
      if (fighter.warmth <= 0) {
        if (!this.fallen.has(fighter.who)) {
          this.fallen.add(fighter.who);
          this.dangers.push({ ...fighter.runner });
        }
        continue;
      }
      for (const who of fighter.sees) this.notice(who, match.fighters[who].runner, true);
    }
    for (const [who, { time }] of this.seen) if (match.time > time + FRESH || match.fighters[who].warmth <= 0) this.seen.delete(who);
    this.listen();
    this.hearCalls();
    if (match.sideOf(this.team) === "attack") this.decide();
  }

  private notice(who: number, { x, y, z }: Spot, isSure: boolean): void {
    const known = this.seen.get(who);
    // What somebody has seen a moment ago is better than a noise.
    if (!isSure && known?.isSure && this.match.time < known.time + 1.5) return;
    this.seen.set(who, { who, at: { x, y, z }, time: this.match.time, isSure });
  }

  /** Shots and quick steps give away where somebody is, but only about. */
  private listen(): void {
    const { match } = this;
    for (const { at, by, time, loud } of match.noises) {
      if (match.fighters[by].team === this.team || time < this.lookedAt - 0.35) continue;
      const isHeard = match.standing(this.team).some(({ runner }) => Math.hypot(runner.x - at.x, runner.z - at.z) < loud);
      if (!isHeard) continue;
      const wrong = loud > 30 ? 3 : 1.6;
      this.notice(by, { x: at.x + (match.random() - 0.5) * 2 * wrong, y: at.y, z: at.z + (match.random() - 0.5) * 2 * wrong }, false);
    }
  }

  /** Rivals who were seen near a place in the last seconds. */
  near(place: { x: number; z: number }, reach: number, since = FRESH): Sighting[] {
    return [...this.seen.values()].filter(({ at, time }) => this.match.time <= time + since && Math.hypot(at.x - place.x, at.z - place.z) < reach);
  }

  // Before a round -----------------------------------------------------------------------------------------

  private get members(): Fighter[] {
    return this.match.fighters.filter(({ team }) => team === this.team);
  }

  private plan(): void {
    const { match } = this;
    if (this.round >= 0 && match.wins[this.team] > this.wonBefore) this.luck[this.site] += 0.6;
    else if (this.round >= 0) this.luck[this.site] *= 0.75;
    this.wonBefore = match.wins[this.team];
    this.round = match.round;
    this.seen.clear();
    this.duties.clear();
    this.dangers.length = 0;
    this.fallen.clear();
    this.isGoing = false;
    this.calledAt = -Infinity;
    const { random } = match;
    const money = this.members.reduce((sum, member) => sum + member.money, 0) / this.members.length;
    const isLast = match.round === HALF_ROUNDS || match.wins.some((wins) => wins === ROUNDS_TO_WIN - 1);
    // Half rich is the worst: either everybody can buy something good, or all of them wait for a round.
    this.isSaving = !isLast && match.round !== 1 && match.round !== HALF_ROUNDS + 1 && money < 2900 && random() < 0.75;
    if (match.sideOf(this.team) === "attack") this.planAttack(random() * (this.luck.a + this.luck.b) < this.luck.a ? "a" : "b");
    else this.planDefence();
  }

  private planAttack(site: SiteId): void {
    const { random } = this.match;
    this.site = site;
    const ways = ROUTES[site].map((route) => ({ route, left: route.most }));
    const [main, second] = [...ways].filter(({ route }) => route.name !== "jump").sort(() => random() - 0.5);
    const jump = ways.find(({ route }) => route.name === "jump")!;
    // All together, in two groups, or everybody on another way.
    const style = random();
    const { cannon } = this.match;
    this.members.forEach((member, i) => {
      // Nobody flies through the air with a cannon in their hands.
      const isBold = chance(member.who, this.match.seed % 1000, 71) > 0.6 && !(cannon.state === "carried" && cannon.by === member.who);
      const wanted = isBold && random() < 0.3 ? jump : style < 0.35 ? main : style < 0.8 ? (i % 2 ? second : main) : ways[Math.floor(random() * ways.length)];
      const way = wanted.left > 0 ? wanted : (ways.find(({ left, route }) => left > 0 && route.name !== "jump") ?? main);
      way.left--;
      const posts = POSTS[site];
      this.duties.set(member.who, { post: site, route: way.route, spot: posts[Math.floor(random() * posts.length)] });
    });
  }

  private planDefence(): void {
    const { random } = this.match;
    const shares: (SiteId | "middle")[][] = [
      ["a", "a", "b", "b", "middle"],
      ["a", "a", "b", "b", "middle"],
      ["a", "a", "a", "b", "b"],
      ["a", "a", "b", "b", "b"],
    ];
    const share = [...shares[Math.floor(random() * shares.length)]].sort(() => random() - 0.5);
    const taken = new Set<Spot>();
    this.members.forEach((member, i) => {
      const post = share[i];
      const free = POSTS[post].filter((spot) => !taken.has(spot));
      const spot = free[Math.floor(random() * free.length)];
      taken.add(spot);
      this.duties.set(member.who, { post, route: null, spot });
    });
  }

  // During a round ------------------------------------------------------------------------------------------

  /** People come first: where they want to go, their robots go as well. */
  private hearCalls(): void {
    const call = this.match.calls[this.team];
    if (!call || call.time <= this.calledAt || this.match.time > call.time + 1) return;
    this.calledAt = call.time;
    const { what, at, by } = call;
    if (what === "enemy") {
      // A place without a name for whoever is there; every robot looks there for itself.
      const [closest] = this.match.rivalsOf(this.match.fighters[by]).filter(({ warmth }) => warmth > 0);
      if (closest) this.notice(closest.who, at, false);
    } else if (what === "a" || what === "b") {
      this.goTo(what);
    } else if (what === "wait") {
      this.isGoing = false;
      this.heldUntil = this.match.time + 9;
    }
  }
  private heldUntil = -Infinity;

  /** Whether somebody has just called for help, and where. */
  get helpAt(): Spot | null {
    const call = this.match.calls[this.team];
    return call?.what === "help" && this.match.time < call.time + 10 ? call.at : null;
  }

  private goTo(site: SiteId): void {
    const { match } = this;
    if (match.sideOf(this.team) === "attack") {
      if (match.phase !== "playing" && match.phase !== "buying") return;
      if (this.site !== site) this.planAttack(site);
      this.isGoing = match.phase === "playing" && match.until - match.time < 70;
      return;
    }
    // Two of those who are not there yet come over.
    const others = this.members.filter((member) => match.isRobot(member) && member.warmth > 0 && this.duties.get(member.who)?.post !== site).slice(0, 2);
    for (const member of others) this.sendTo(member.who, site);
  }

  sendTo(who: number, post: SiteId): void {
    const { random } = this.match;
    const free = POSTS[post].filter((spot) => ![...this.duties.values()].some((duty) => duty.spot === spot));
    this.duties.set(who, { post, route: null, spot: free[Math.floor(random() * free.length)] ?? POSTS[post][0] });
  }

  /** When the attackers go in: when enough of them are there, when somebody was caught, or when time runs out. */
  private decide(): void {
    const { match } = this;
    if (match.phase !== "playing") return;
    const left = match.until - match.time;
    const own = match.standing(this.team);
    if (this.isGoing) {
      // Whoever has lost too many without getting in tries the other site while there is time for it.
      const isStuck = own.length <= 3 && left > 35 && this.near(middleOfSite(this.site), 22, 4).length >= 3;
      const isCalled = match.time < this.calledAt + CALL_LASTS;
      if (isStuck && !isCalled && this.turnedIn !== match.round && match.random() < 0.02) {
        this.turnedIn = match.round;
        this.planAttack(this.site === "a" ? "b" : "a");
        this.isGoing = false;
      }
      return;
    }
    if (match.time < this.heldUntil && left > 25) return;
    const robots = own.filter((member) => match.isRobot(member));
    const ready = robots.filter(({ who, runner }) => {
      const gather = this.duties.get(who)?.route?.gather;
      return gather && Math.hypot(gather.x - runner.x, gather.y - runner.y, gather.z - runner.z) < 5;
    });
    const isEnough = ready.length >= Math.min(robots.length, Math.max(2, robots.length - 1));
    if (isEnough || left < LATEST_GO || own.length < 5) this.isGoing = true;
  }
  private turnedIn = -1;

  /** Which site the defenders believe is attacked, and by how many they have seen there. */
  get alarm(): { site: SiteId; count: number } | null {
    const { cannon } = this.match;
    if (cannon.state === "set") return { site: cannon.site, count: 5 };
    // Whoever comes down the hill on one side of the slope will hardly go to the site on the other one.
    const isOnWay = (site: SiteId, { x, z }: Spot) => z > -34 && (site === "a" ? x > 7 : x < -9);
    const sure = [...this.seen.values()].filter(({ isSure, time }) => isSure && this.match.time < time + 7);
    const counts = SITES.map((site) => ({ site, count: sure.filter(({ at }) => isOnWay(site, at)).length }));
    const [most, least] = counts.sort((a, b) => b.count - a.count);
    return most.count > least.count ? most : null;
  }

  /** How many more rivals than friends are known to be around somebody. */
  oddsAt({ x, z }: { x: number; z: number }): number {
    const friends = this.match.standing(this.team).filter(({ runner }) => Math.hypot(runner.x - x, runner.z - z) < 17).length;
    return this.near({ x, z }, 30, 3).length - friends;
  }

  /** The place on the site where the cannon shall stand. */
  get plantAt(): Spot {
    const places = PLANTS[this.site];
    return places[(this.match.round * 3 + this.team) % places.length];
  }
}
