import type { HillLink } from "@/components/malinka/hill-link";
import { pl } from "@/i18n/pl";
import { FIGHTERS, teamOf, type Score, type Team } from "@/lib/malinka-match";
import type { HillRecord } from "@/lib/malinka-record";
import type { HillBest, HillPerson } from "@/lib/malinka-words";

/** One of the ten places, and who has it. */
export interface Mate {
  who: number;
  team: Team;
  name: string;
  /** Null for a robot. */
  person: HillPerson | null;
  isYou: boolean;
  /** Somebody else steers this robot until the round is over. */
  driver: string | null;
  score: Score;
}

/** Everybody in the match, as it was when something about them has changed. */
export interface Crew {
  mates: Mate[];
  level: number;
  record: HillRecord;
  best: HillBest | null;
  /** The money of the own team, in the order of the places. */
  purse: number[];
}

/** Robots have the names of the mountains around, the same ones for everybody in the match. */
export function robotName(seed: number, who: number): string {
  const names = pl.malinka.robots;
  return names[(seed + who) % names.length];
}

export function crewOf(link: HillLink): Crew {
  const mates = Array.from({ length: FIGHTERS }, (_, who): Mate => {
    const person = link.people[who] ?? null;
    const driver = link.drivers[who] ?? null;
    return {
      who,
      team: teamOf(who),
      name: person?.name ?? robotName(link.seed, who),
      person,
      isYou: who === link.you,
      driver: driver === null || driver === who ? null : (link.people[driver]?.name ?? null),
      score: link.scores[who] ?? { outs: 0, helps: 0, snowed: 0, stars: 0, harm: 0, heads: 0, jump: 0 },
    };
  });
  return { mates, level: link.level, record: link.record, best: link.best, purse: link.own?.purse ?? [] };
}

/** Somebody as they stand in the list of what has happened: whoever steers a robot is named instead of it. */
export interface Named {
  who: number;
  team: Team;
  name: string;
  isRobot: boolean;
  isYou: boolean;
}

export function namedOf(link: HillLink, who: number): Named {
  const driver = link.driverOf(who);
  return { who, team: teamOf(who), name: driver?.name ?? robotName(link.seed, who), isRobot: driver === null, isYou: (link.drivers[who] ?? null) === link.you };
}
