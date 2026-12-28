import type { InHands } from "@/components/malinka/launcher-models";
import { LiveLine } from "@/components/shared/live-line";
import type { Spot } from "@/lib/cave-grid";
import { spotOfTriple, teamOf, type Cannon, type Happening, type Phase, type Score, type Team, type Triple } from "@/lib/malinka-match";
import { FIRST_HILL_RECORD, type HillRecord } from "@/lib/malinka-record";
import { FLAG, HANDS, spotOfPose, type Act, type HillBest, type HillMessage, type HillPerson, type Own, type Pose, type StepLine } from "@/lib/malinka-words";
import type { Cloud } from "@/lib/malinka-throws";
import type { ArmId } from "@/lib/malinka-arms";
import type { Reward } from "@/lib/wallet";
import { turnBetween } from "@/lib/walking";

/** At most this often a device tells what its figure does, in milliseconds. */
const SAY_PAUSE = 62;
/** Also somebody who only watches says now and then that they are still there. */
const SIGN_OF_LIFE = 6_000;
/** The others are shown so many seconds late, so that there is always a picture before and one after it. */
const DELAY = 0.13;
/** When no picture comes for a while, the figures go on for a moment and then stop. */
const LONGEST_GUESS = 0.16;
const MEMORY = 1.2;

/** One of the ten as they are drawn right now. */
export interface Seen extends Spot {
  who: number;
  team: Team;
  turn: number;
  tilt: number;
  crouch: number;
  speedX: number;
  speedZ: number;
  flags: number;
  hands: InHands;
}

export interface Drop {
  id: number;
  arm: ArmId;
  at: Spot;
}

export interface HillListener {
  /** The match is there, for the first time or after the line was broken. */
  hello: () => void;
  happening: (happening: Happening) => void;
  own: (own: Own) => void;
  people: () => void;
  scores: () => void;
  paid: (reward: Reward) => void;
  record: (news: { won: boolean; before: HillRecord; record: HillRecord; best: HillBest | null }) => void;
  asleep: () => void;
  /** `isOver` when the server does not let the player in any more. */
  broke: (isOver: boolean) => void;
}

/** The line to the match, and everything the device knows about it. */
export class HillLink extends LiveLine<HillMessage> {
  private listener: HillListener | null = null;
  /** The place of the player among the ten. */
  you = 0;
  seed = 0;
  level = 1;
  phase: Phase = "ride";
  until = 0;
  round = 0;
  game = 1;
  wins: [number, number] = [0, 0];
  attackers: Team = 0;
  people: (HillPerson | null)[] = [];
  drivers: (number | null)[] = [];
  scores: Score[] = [];
  cannon: Cannon = { state: "carried", by: 0 };
  drops: Drop[] = [];
  clouds: Cloud[] = [];
  /** Those who are snowmen, and where they stand. */
  readonly snowmen = new Map<number, Spot>();
  own: Own | null = null;
  record: HillRecord = FIRST_HILL_RECORD;
  best: HillBest | null = null;
  /** What has to be added to the clock of the device to get the seconds of the match. */
  private gap: number | null = null;
  private readonly tracks = new Map<number, { time: number; pose: Pose }[]>();
  private steps: StepLine[] = [];
  private acts: Act[] = [];
  private epoch = 0;
  /** How often every figure was put somewhere, as far as this device has heard. */
  private readonly epochs = new Map<number, number>();
  private saidAt = 0;
  private isTalking = false;

  constructor() {
    super("/api/malinka/live");
  }

  listen(listener: HillListener): () => void {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  get isThere(): boolean {
    return this.isSeated;
  }

  get team(): Team {
    return teamOf(this.you);
  }

  /** The seconds of the match right now, as far as a device can know them. */
  get now(): number {
    return performance.now() / 1000 + (this.gap ?? 0);
  }

  /** The moment that is shown of the others. */
  get seenAt(): number {
    return this.now - DELAY;
  }

  protected forget(): void {
    this.gap = null;
    this.tracks.clear();
    this.epochs.clear();
    this.steps = [];
    this.acts = [];
    this.own = null;
  }

  protected broke(isOver: boolean): void {
    this.listener?.broke(isOver);
  }

  protected hear(message: HillMessage): void {
    const { listener } = this;
    switch (message.type) {
      case "hello": {
        this.sitDown(message.seat);
        const { picture } = message;
        this.you = message.you;
        this.record = message.record;
        this.best = message.best;
        const { seed, level, phase, until, round, game, wins, attackers, people, drivers, scores, cannon } = picture;
        Object.assign(this, { seed, level, phase, until, round, game, wins, attackers, people, drivers, scores, cannon });
        this.drops = picture.drops.map(({ id, arm, at }) => ({ id, arm, at: spotOfTriple(at) }));
        this.clouds = picture.clouds.map(({ id, at, since }) => ({ id, at: spotOfTriple(at), since }));
        this.snowmen.clear();
        for (const [who, at] of picture.snowmen) this.snowmen.set(who, spotOfTriple(at));
        this.gap = picture.time - performance.now() / 1000;
        listener?.hello();
        return;
      }
      case "tick":
        this.keepTime(message.time);
        for (const pose of message.poses) this.track(message.time, pose);
        for (const happening of message.happenings) this.take(happening);
        // Only now, because a snowman stands where somebody has been until a moment ago.
        for (const who of [...this.tracks.keys()]) if (!message.poses.some((pose) => pose[0] === who)) this.tracks.delete(who);
        if (message.own) {
          this.own = message.own;
          if (message.own.drives !== null) this.epochs.set(message.own.drives, message.own.epoch);
          listener?.own(message.own);
        }
        return;
      case "people":
        this.you = message.you;
        this.people = message.people;
        this.level = message.level;
        listener?.people();
        return;
      case "scores":
        this.scores = message.scores;
        listener?.scores();
        return;
      case "paid":
        listener?.paid(message.reward);
        return;
      case "record":
        this.record = message.record;
        this.best = message.best;
        listener?.record(message);
        return;
      case "asleep":
        listener?.asleep();
        this.close();
    }
  }

  /** The quickest message tells the time best; the others were only longer on their way. */
  private keepTime(time: number): void {
    const gap = time - performance.now() / 1000;
    if (this.gap === null || Math.abs(gap - this.gap) > 1.5) this.gap = gap;
    else this.gap += (gap - this.gap) * (gap > this.gap ? 0.35 : 0.012);
  }

  private track(time: number, pose: Pose): void {
    const track = this.tracks.get(pose[0]) ?? [];
    track.push({ time, pose });
    while (track.length > 2 && track[0].time < time - MEMORY) track.shift();
    this.tracks.set(pose[0], track);
  }

  /** What the device has to remember of something that has happened. */
  private take(happening: Happening): void {
    switch (happening.type) {
      case "phase": {
        const { phase, until, round, game, wins, attackers } = happening;
        Object.assign(this, { phase, until, round, game, wins, attackers });
        if (phase === "buying") {
          this.snowmen.clear();
          this.drops = [];
          this.clouds = [];
        }
        break;
      }
      case "out": {
        const at = this.figure(happening.who);
        this.snowmen.set(happening.who, at ? { x: at.x, y: at.y, z: at.z } : { x: 0, y: 0, z: 0 });
        this.tracks.delete(happening.who);
        break;
      }
      case "cannon":
        this.cannon = happening.by === null ? { state: "lying", at: spotOfTriple(happening.at!) } : { state: "carried", by: happening.by };
        break;
      case "set":
        this.cannon = { state: "set", at: spotOfTriple(happening.at), site: happening.site, since: this.now, by: happening.who };
        break;
      case "disarmed":
        if (this.cannon.state === "set") this.cannon = { state: "disarmed", at: this.cannon.at, site: this.cannon.site };
        break;
      case "boom":
        if (this.cannon.state === "set") this.cannon = { state: "burst", at: this.cannon.at, site: this.cannon.site };
        break;
      case "dropped":
        this.drops = [...this.drops, { id: happening.id, arm: happening.arm, at: spotOfTriple(happening.at) }];
        break;
      case "taken":
        this.drops = this.drops.filter(({ id }) => id !== happening.id);
        break;
      case "burst":
        if (happening.what === "smoke") this.clouds = [...this.clouds.filter(({ since }) => since > this.now - 20), { id: happening.id, at: spotOfTriple(happening.at), since: this.now }];
        break;
      case "placed":
        this.epochs.set(happening.who, happening.epoch);
        break;
      case "driver":
        this.drivers = this.drivers.map((driver, who) => (who === happening.who ? happening.driver : driver));
        break;
    }
    this.listener?.happening(happening);
  }

  /**
   * The figure the player steers right now, or null while they only watch. Whoever goes on with a robot keeps
   * their own place as well, so the snowman there must not be taken for the figure.
   */
  get mine(): number | null {
    const who = this.drivers.findIndex((driver, place) => driver === this.you && !this.snowmen.has(place));
    return who < 0 ? null : who;
  }

  /** The person who steers a figure right now, or null for a robot. */
  driverOf(who: number): HillPerson | null {
    const driver = this.drivers[who] ?? null;
    return driver === null ? null : (this.people[driver] ?? null);
  }

  /** Everybody who is not a snowman, as they were a moment ago. */
  figures(): Seen[] {
    return [...this.tracks.keys()].flatMap((who) => this.figure(who) ?? []);
  }

  /** Where the match has a figure by its last word, and not as it is shown a moment later. */
  placeOf(who: number): (Spot & { turn: number; epoch: number }) | null {
    const track = this.tracks.get(who);
    const last = track?.[track.length - 1];
    return last ? { ...spotOfPose(last.pose), turn: last.pose[4] / 1000, epoch: this.epochs.get(who) ?? 0 } : null;
  }

  figure(who: number): Seen | null {
    const track = this.tracks.get(who);
    if (!track || track.length === 0) return null;
    const at = this.seenAt;
    let after = track.findIndex(({ time }) => time >= at);
    if (after < 0) after = track.length - 1;
    const [to, from] = [track[after], track[Math.max(0, after - 1)]];
    const long = to.time - from.time;
    const guess = Math.min(LONGEST_GUESS, at - to.time);
    const share = long > 0 ? Math.max(0, (at > to.time ? long + guess : at - from.time) / long) : 1;
    const [a, b] = [from.pose, to.pose];
    // Whoever was put somewhere else does not glide there.
    const isFar = Math.hypot(b[1] - a[1], b[3] - a[3]) > 300;
    const mix = (i: 1 | 2 | 3 | 5 | 6) => (isFar ? b[i] : a[i] + (b[i] - a[i]) * share);
    const turn = isFar ? b[4] / 1000 : a[4] / 1000 + turnBetween(a[4] / 1000, b[4] / 1000) * share;
    const pace = isFar || long <= 0 || at > to.time + 0.4 ? 0 : 1 / (long * 100);
    return {
      who,
      team: teamOf(who),
      x: mix(1) / 100,
      y: mix(2) / 100,
      z: mix(3) / 100,
      turn,
      tilt: mix(5) / 1000,
      crouch: Math.min(1, Math.max(0, mix(6) / 100)),
      speedX: (b[1] - a[1]) * pace,
      speedZ: (b[3] - a[3]) * pace,
      flags: b[7],
      hands: HANDS[b[8]] ?? "shovel",
    };
  }

  /** Whether the own team sees a rival right now. */
  isSpotted({ flags }: Seen): boolean {
    return (flags & FLAG.seen) > 0;
  }

  // Speaking --------------------------------------------------------------------------------------------------

  /** The figure was put somewhere else; steps from before must not count any more. */
  restart(epoch: number): void {
    this.epoch = epoch;
    this.steps = [];
  }

  step(line: StepLine): void {
    // After a long break on the line only the last part of the way matters.
    if (this.steps.length >= 20) this.steps.shift();
    this.steps.push(line);
  }

  act(act: Act): void {
    if (this.acts.length < 36) this.acts.push(act);
  }

  /** Sends what has piled up, as soon as the last words have arrived. */
  flush(isUrgent = false): void {
    const now = performance.now();
    if (!this.isSeated || this.isTalking) return;
    const isEmpty = this.steps.length === 0 && this.acts.length === 0;
    if (now - this.saidAt < (isEmpty ? SIGN_OF_LIFE : isUrgent ? 0 : SAY_PAUSE)) return;
    const { steps, acts, epoch } = this;
    this.steps = [];
    this.acts = [];
    this.saidAt = now;
    this.isTalking = true;
    void this.say({ steps, acts, epoch }).finally(() => {
      this.isTalking = false;
    });
  }
}

export function tripleAt({ x, y, z }: Spot): Triple {
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100];
}
