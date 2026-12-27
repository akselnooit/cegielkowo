import { armIn, isThrow } from "@/lib/malinka-arms";
import { createBrains, helpFor, skillOf } from "@/lib/malinka-bots";
import { Match, spotOfTriple, teamOf, tripleOf, type Fighter, type Happening, type Team } from "@/lib/malinka-match";
import { rankOf, sharedLevel, type HillRecord, type MatchResult } from "@/lib/malinka-record";
import { FLAG, HANDS, type Act, type HillBest, type HillMessage, type HillPerson, type HillWord, type MatchPicture, type Own, type Pose } from "@/lib/malinka-words";
import type { LauncherSkin, Worn } from "@/lib/skins";
import type { Reward } from "@/lib/wallet";
import { Seats, shownOf, type Seat, type Visitor } from "@/server/seats";

/** The rules go on in steps of this length, and after every second one everybody hears about it. */
const STEP = 1 / 30;
const STEPS_A_PICTURE = 2;
/** After a longer break the match goes on from where it was, and does not try to catch up. */
const LONGEST_BREAK = 0.25;
/** Whoever does not touch anything for so long gives the place back to a robot. */
const ASLEEP = 80_000;
/** Every match costs a little of the server, also one with a single player and nine robots. */
const MOST_MATCHES = 12;
/** Steps come much more often than from somebody who only walks through the world. */
const WORDS_A_SECOND = 30;
/** Hands cannot do more than this, however fast they are. A slow line may bring some of it at once. */
const ACTS = { aSecond: 25, atOnce: 40 };

/** Writes down what stays after a match. */
export interface Keeper {
  pay: (playerId: number, won: boolean) => Promise<Reward>;
  save: (playerId: number, result: MatchResult) => Promise<{ before: HillRecord; record: HillRecord }>;
  /** The paint of the launcher of a player. */
  paint: (playerId: number) => Promise<LauncherSkin>;
  best: () => Promise<HillBest | null>;
}

interface Chair extends Seat<HillMessage> {
  table: Table;
  /** The place in the match. */
  place: number;
  person: HillPerson;
  record: HillRecord;
  /** What the device has heard about its own figure the last time. */
  told: string;
  touchedAt: number;
  /** The last thing the hands have done, to tell somebody who plays from somebody who has put the phone away. */
  hands: string;
  /** How much the hands may still do right now, and since when that is known. */
  mayDo: number;
  mayDoAt: number;
  /** Whether the player was there when the round began. */
  takesPart: boolean;
  /** Called with every sign of life. */
  onAlive: () => void;
}

/** One match with everybody who is in it. */
class Table {
  readonly match: Match;
  readonly chairs = new Set<Chair>();
  private readonly timer: ReturnType<typeof setInterval>;
  private last: number;
  private debt = 0;
  private steps = 0;
  level = 1;

  constructor(
    private readonly clock: () => number,
    private readonly keeper: Keeper,
    /** Somebody has fallen asleep. */
    private readonly onAsleep: (chair: Chair) => void
  ) {
    // The same crowd of robots never plays the same match twice.
    this.match = new Match(Math.floor(Math.random() * 1e9), skillOf(1), createBrains());
    this.last = clock();
    this.timer = setInterval(() => this.advance(), STEP * 1000);
  }

  close(): void {
    clearInterval(this.timer);
  }

  /** The robots are as good as fits the people who play now. */
  setLevel(): void {
    this.level = sharedLevel([...this.chairs].map(({ record }) => record.level));
    this.match.skill = skillOf(this.level);
  }

  /** Somebody has come, gone or changed sides. */
  peopleChanged(): void {
    const teams = new Set([...this.chairs].map(({ place }) => teamOf(place)));
    // As soon as people play against each other, nobody gets any help.
    const help = teams.size === 1 ? helpFor(this.level) : 0;
    this.match.edge = teams.has(0) ? [help, -help] : [-help, help];
    this.tellPeople();
  }

  private advance(): void {
    const now = this.clock();
    this.debt += Math.min(LONGEST_BREAK, (now - this.last) / 1000);
    this.last = now;
    while (this.debt >= STEP) {
      this.debt -= STEP;
      this.match.step(STEP);
      if (++this.steps % STEPS_A_PICTURE === 0) this.show(now);
    }
  }

  /** Tells everybody how it looks right now and what has happened since the last picture. */
  private show(now: number): void {
    const { match } = this;
    const happenings = match.takeHappenings();
    const poses = [0, 1].map((team) => this.posesFor(team as Team));
    const time = Math.round(match.time * 1000) / 1000;
    for (const chair of [...this.chairs]) {
      if (chair.touchedAt < now - ASLEEP && match.phase !== "ride" && match.phase !== "finished") {
        this.onAsleep(chair);
        continue;
      }
      const own = this.ownOf(chair);
      const told = JSON.stringify(own);
      const isNew = told !== chair.told;
      chair.told = told;
      chair.send({ type: "tick", time, poses: poses[teamOf(chair.place)], happenings, ...(isNew ? { own } : {}) });
    }
    if (happenings.some(({ type }) => type === "out" || type === "ended" || type === "jump")) this.tellScores();
    for (const happening of happenings) this.settle(happening);
  }

  tellScores(): void {
    const scores = this.match.fighters.map(({ score }) => ({ ...score }));
    for (const chair of this.chairs) chair.send({ type: "scores", scores });
  }

  private posesFor(team: Team): Pose[] {
    const { match } = this;
    const seen = new Set(match.standing(team).flatMap(({ sees }) => [...sees]));
    return match.fighters.filter(({ warmth }) => warmth > 0).map((fighter) => poseOf(match, fighter, seen.has(fighter.who)));
  }

  private ownOf({ place }: Chair): Own {
    const { match } = this;
    const fighter = match.driven(place) ?? match.fighters[place];
    const { kit, held, warmth, money, lastShot, epoch } = fighter;
    return {
      drives: match.driven(place)?.who ?? null,
      warmth,
      jacket: kit.jacket,
      helmet: kit.helmet,
      wrench: kit.wrench,
      money,
      long: kit.long && { ...kit.long },
      short: { ...kit.short },
      throws: kit.throws,
      held,
      hasCannon: match.cannon.state === "carried" && match.cannon.by === fighter.who,
      chance: match.chance(fighter),
      canShop: match.phase !== "ride" && match.canShop(fighter),
      shot: lastShot,
      epoch,
      purse: match.fighters.filter(({ team }) => team === fighter.team).map((friend) => friend.money),
    };
  }

  /** What a round or a match leaves behind for the village. */
  private settle(happening: Happening): void {
    const { match, keeper } = this;
    if (happening.type === "phase" && happening.phase === "buying") {
      for (const chair of this.chairs) chair.takesPart = true;
      if (happening.round === 1) {
        this.setLevel();
        this.peopleChanged();
      }
    }
    if (happening.type === "ended") {
      const paid = new Set<number>();
      for (const chair of this.chairs) {
        // Whoever plays on two devices has only one village.
        if (!chair.takesPart || paid.has(chair.playerId)) continue;
        paid.add(chair.playerId);
        keeper
          .pay(chair.playerId, happening.winner === teamOf(chair.place))
          .then((reward) => chair.send({ type: "paid", reward }))
          .catch((error) => console.error("a round was not paid", error));
      }
    }
    if (happening.type === "phase" && happening.phase === "finished") {
      for (const chair of this.chairs) if (chair.takesPart) void this.write(chair, match.winner === teamOf(chair.place));
    }
  }

  private async write(chair: Chair, won: boolean): Promise<void> {
    const { outs, helps, stars, jump } = this.match.fighters[chair.place].score;
    try {
      const { before, record } = await this.keeper.save(chair.playerId, { won, level: this.level, outs, helps, stars, jump });
      chair.record = record;
      chair.person = { ...chair.person, rank: rankOf(record.won) };
      chair.send({ type: "record", won, before, record, best: await this.keeper.best() });
      this.tellPeople();
    } catch (error) {
      console.error("a match was not saved", error);
    }
  }

  get people(): (HillPerson | null)[] {
    return this.match.fighters.map(({ who }) => [...this.chairs].find(({ place }) => place === who)?.person ?? null);
  }

  tellPeople(): void {
    const { people, level } = this;
    for (const chair of this.chairs) chair.send({ type: "people", you: chair.place, people, level });
  }

  get picture(): MatchPicture {
    const { match, people, level } = this;
    return {
      seed: match.seed,
      level,
      time: match.time,
      phase: match.phase,
      until: match.until,
      round: match.round,
      game: match.game,
      wins: [...match.wins],
      attackers: match.attackers,
      people,
      drivers: match.fighters.map(({ driver }) => driver),
      scores: match.fighters.map(({ score }) => ({ ...score })),
      snowmen: match.fighters.filter(({ warmth }) => warmth <= 0).map(({ who, runner }) => [who, tripleOf(runner)]),
      cannon: match.cannon,
      drops: match.drops.map(({ id, what, at }) => ({ id, arm: what.id, at: tripleOf(at) })),
      clouds: match.clouds.map(({ id, at, since }) => ({ id, at: tripleOf(at), since })),
    };
  }

  private async repaint(chair: Chair): Promise<void> {
    chair.person = { ...chair.person, launcher: await this.keeper.paint(chair.playerId) };
    this.tellPeople();
  }

  /** Does what a device asks for, as far as the rules allow it. */
  hear(chair: Chair, { steps, acts }: HillWord): void {
    const { match } = this;
    for (const step of steps) match.report(chair.place, step);
    const last = steps[steps.length - 1];
    const hands = last ? [last.x, last.z, last.turn, last.tilt].map((value) => value.toFixed(2)).join() : chair.hands;
    if (acts.length > 0 || hands !== chair.hands) chair.touchedAt = this.clock();
    chair.hands = hands;
    const now = this.clock();
    chair.mayDo = Math.min(ACTS.atOnce, chair.mayDo + ((now - chair.mayDoAt) / 1000) * ACTS.aSecond);
    chair.mayDoAt = now;
    for (const act of acts) {
      if (chair.mayDo < 1) return;
      chair.mayDo--;
      this.act(chair, act);
    }
  }

  private act(chair: Chair, act: Act): void {
    const { match } = this;
    const { place } = chair;
    if (act.do === "swap") {
      const next = match.swap(place);
      if (next === null) return;
      chair.place = next;
      this.peopleChanged();
      this.tellScores();
      return;
    }
    if (act.do === "steer") {
      match.steer(place, act.who);
      return;
    }
    if (act.do === "signal") {
      match.signal(place, act.what, spotOfTriple(act.at));
      return;
    }
    if (act.do === "paint") {
      this.repaint(chair).catch((error) => console.error("a launcher was not painted", error));
      return;
    }
    const fighter = match.driven(place);
    if (!fighter) return;
    if (act.do === "shoot") match.shoot(place, act);
    else if (act.do === "take") match.take(fighter, act.held);
    else if (act.do === "reload") match.reload(fighter);
    else if (act.do === "toss") match.toss(fighter, act.turn, act.tilt, act.strength);
    else if (act.do === "use") match.use(fighter);
    else if (act.do === "rest") match.stopWork(fighter);
    else if (act.do === "lay") match.passCannon(fighter);
    else match.buy(fighter, act.good);
  }
}

function poseOf(match: Match, fighter: Fighter, isSeen: boolean): Pose {
  const { who, runner, turn, tilt, kit, held, scoped, quiet, reloadAt, work, blindUntil } = fighter;
  const around = Math.atan2(Math.sin(turn), Math.cos(turn));
  const flags =
    (runner.stands ? FLAG.stands : 0) |
    (scoped ? FLAG.scoped : 0) |
    (reloadAt !== null ? FLAG.reloads : 0) |
    (work ? FLAG.works : 0) |
    (match.time < blindUntil ? FLAG.blind : 0) |
    (isSeen ? FLAG.seen : 0) |
    (quiet ? FLAG.quiet : 0);
  const hands = isThrow(held) || held === "cannon" ? held : (armIn(kit, held) ?? "shovel");
  const whole = (value: number, by: number) => Math.round(value * by);
  return [who, whole(runner.x, 100), whole(runner.y, 100), whole(runner.z, 100), whole(around, 1000), whole(tilt, 1000), whole(runner.crouch, 100), flags, HANDS.indexOf(hands)];
}

/** All matches on the ski jump. Whoever comes takes the place of a robot in the fullest one that has room. */
export class LiveMalinka {
  private readonly tables = new Set<Table>();
  private readonly seats: Seats<HillMessage, Chair>;

  constructor(
    private readonly clock: () => number,
    private readonly keeper: Keeper,
    /** Called when somebody comes or goes. */
    private readonly onChange: () => void = () => {}
  ) {
    this.seats = new Seats(clock, (chair) => this.standUp(chair), WORDS_A_SECOND);
  }

  join(
    playerId: number,
    visitor: Visitor & { worn: Worn },
    record: HillRecord,
    best: HillBest | null,
    send: Chair["send"],
    onAlive: () => void = () => {}
  ): { key: string; leave: () => void } | null {
    const table = this.tableWithRoom();
    if (!table) return null;
    const { worn, ...rest } = visitor;
    const person: HillPerson = { ...shownOf(rest), launcher: worn.launcher, rank: rankOf(record.won) };
    const chair = this.seats.take(
      { playerId, visitor: rest, send },
      { table, place: -1, person, record, told: "", touchedAt: this.clock(), hands: "", mayDo: ACTS.atOnce, mayDoAt: this.clock(), takesPart: false, onAlive }
    );
    const place = chair && table.match.enter({ key: chair.key });
    if (!chair || !place) {
      if (chair) this.seats.leave(chair.key);
      this.closeEmpty();
      return null;
    }
    chair.place = place.who;
    table.chairs.add(chair);
    if (table.match.round === 0) table.setLevel();
    chair.send({ type: "hello", seat: chair.key, you: chair.place, picture: table.picture, record, best });
    table.peopleChanged();
    this.onChange();
    return { key: chair.key, leave: () => this.seats.leave(chair.key) };
  }

  /** People come together: the match with the most of them that still has a place, or a new one. */
  private tableWithRoom(): Table | null {
    const [fullest] = [...this.tables].filter(({ match }) => match.guests.length < match.fighters.length).sort((a, b) => b.match.guests.length - a.match.guests.length);
    if (fullest) return fullest;
    if (this.tables.size >= MOST_MATCHES) return null;
    const table = new Table(this.clock, this.keeper, (chair) => {
      chair.send({ type: "asleep" });
      this.seats.leave(chair.key);
    });
    this.tables.add(table);
    return table;
  }

  private standUp(chair: Chair): void {
    const { table } = chair;
    if (table.chairs.delete(chair)) {
      table.match.leave(chair.place);
      table.peopleChanged();
    }
    this.closeEmpty();
    this.onChange();
  }

  /** Robots do not play by themselves. */
  private closeEmpty(): void {
    for (const table of this.tables) {
      if (table.chairs.size > 0) continue;
      table.close();
      this.tables.delete(table);
    }
  }

  /** Whether somebody who comes now would find no place. */
  get isFull(): boolean {
    return this.tables.size >= MOST_MATCHES && [...this.tables].every(({ match }) => match.guests.length >= match.fighters.length);
  }

  /** False when nobody has this key any more. */
  hear(key: string, word: HillWord): boolean {
    const chair = this.seats.speaker(key);
    if (!chair) return false;
    chair.onAlive();
    if (this.seats.mayTalk(chair)) chair.table.hear(chair, word);
    return true;
  }

  /** Everybody who plays, for the list of those who are there. */
  players(): { playerId: number; visitor: Visitor; game: "malinka" }[] {
    return this.seats.all().map(({ playerId, visitor }) => ({ playerId, visitor, game: "malinka" }));
  }

  /** The matches that are going on, for tests. */
  get matches(): readonly Match[] {
    return [...this.tables].map(({ match }) => match);
  }
}
