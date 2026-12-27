import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { SECONDS, teamOf } from "@/lib/malinka-match";
import { FIRST_HILL_RECORD, HILL_PAY, afterMatch, type HillRecord } from "@/lib/malinka-record";
import { parseHillWord, type HillMessage } from "@/lib/malinka-words";
import { FIRST_WORN } from "@/lib/skins";
import { LiveMalinka, type Keeper } from "@/server/live-malinka";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Heard<Type extends HillMessage["type"]> = Extract<HillMessage, { type: Type }>;

function hill() {
  const paid: [number, boolean][] = [];
  const saved: number[] = [];
  const records = new Map<number, HillRecord>();
  const keeper: Keeper = {
    pay: async (playerId, won) => {
      paid.push([playerId, won]);
      return HILL_PAY[won ? "won" : "lost"];
    },
    save: async (playerId, result) => {
      const before = records.get(playerId) ?? FIRST_HILL_RECORD;
      const record = afterMatch(before, result);
      records.set(playerId, record);
      saved.push(playerId);
      return { before, record };
    },
    best: async () => ({ name: "Wioska 1", jump: 120 }),
    paint: async () => "launcher-tiger",
  };
  const changes = vi.fn();
  const live = new LiveMalinka(Date.now, keeper, changes);
  const come = (playerId: number, record: HillRecord = FIRST_HILL_RECORD) => {
    const heard: HillMessage[] = [];
    const visitor = { village: playerId, name: `Wioska ${playerId}`, look: randomLook(playerId), slot: 3, realm: "home" as const, barracks: 0, worn: FIRST_WORN };
    const alive = vi.fn();
    const seat = live.join(playerId, visitor, record, null, (message) => heard.push(message), alive);
    if (!seat) return null;
    const all = <Type extends HillMessage["type"]>(type: Type) => heard.filter((message) => message.type === type) as Heard<Type>[];
    const place = () => (all("people").at(-1) ?? all("hello")[0]).you;
    const say = (word: unknown) => live.hear(seat.key, parseHillWord(word)!);
    return { ...seat, heard, all, place, say, alive };
  };
  /** Time goes on, and everybody gives a sign of life now and then. */
  const wait = async (seconds: number, ...people: NonNullable<ReturnType<typeof come>>[]) => {
    for (let time = 0; time < seconds; time += 5) {
      for (const { say } of people) say({ acts: [{ do: "reload" }] });
      await vi.advanceTimersByTimeAsync(Math.min(5, seconds - time) * 1000);
    }
  };
  return { live, come, wait, paid, saved, records, changes };
}

describe("matches on the server", () => {
  it("begin with the first player and nine robots, and everybody can see who is what", () => {
    const { live, come } = hill();
    const ala = come(1)!;
    const [{ picture, you }] = ala.all("hello");
    expect(picture.people.filter(Boolean)).toHaveLength(1);
    expect(picture.people[you]).toMatchObject({ village: 1, name: "Wioska 1", rank: 1, launcher: "launcher-classic" });
    expect(picture.drivers.filter((driver) => driver !== null)).toEqual([you]);
    expect(live.players()).toMatchObject([{ playerId: 1, game: "malinka" }]);
    expect(live.matches).toHaveLength(1);
    ala.leave();
  });

  it("bring people together: the next one takes the place of a robot in the same match, on the other side", () => {
    const { live, come } = hill();
    const [ala, ola, ela] = [come(1)!, come(2)!, come(3)!];
    expect(live.matches).toHaveLength(1);
    expect(teamOf(ala.place())).not.toBe(teamOf(ola.place()));
    const { people } = ala.all("people").at(-1)!;
    expect(people.filter(Boolean).map((person) => person!.village).sort()).toEqual([1, 2, 3]);
    // Nothing else about anybody is told.
    expect(Object.keys(people.find(Boolean)!).sort()).toEqual(["launcher", "look", "name", "rank", "village"]);
    ola.leave();
    expect(ala.all("people").at(-1)!.people.filter(Boolean)).toHaveLength(2);
    for (const one of [ala, ela]) one.leave();
    // Robots do not play by themselves.
    expect(live.matches).toHaveLength(0);
    expect(live.players()).toEqual([]);
  });

  it("have room for ten, the eleventh begins another one, and one day the hill is full", () => {
    const { live, come } = hill();
    const all = Array.from({ length: 11 }, (_, i) => come(i + 1)!);
    expect(live.matches.map((match) => match.guests.length)).toEqual([10, 1]);
    expect(live.isFull).toBe(false);
    for (let i = 11; i < 120; i++) all.push(come(i + 1)!);
    expect(live.matches).toHaveLength(12);
    expect(live.isFull).toBe(true);
    expect(come(500)).toBeNull();
    all[0].leave();
    expect(live.isFull).toBe(false);
    for (const one of all) one.leave();
    expect(live.matches).toHaveLength(0);
  });

  it("send pictures all the time, and to nobody what only concerns somebody else", async () => {
    const { come, wait } = hill();
    const [ala, ola] = [come(1)!, come(2)!];
    await wait(1, ala, ola);
    const ticks = ala.all("tick");
    expect(ticks.length).toBeGreaterThan(12);
    expect(ticks.at(-1)!.poses).toHaveLength(10);
    const own = ticks.flatMap(({ own }) => own ?? []).at(-1)!;
    expect(own.drives).toBe(ala.place());
    // The money of the others is no secret in the team, but it is for the rivals.
    expect(own.purse).toHaveLength(5);
    expect(JSON.stringify(ticks)).not.toContain("Wioska");
    for (const one of [ala, ola]) one.leave();
  });

  it("pay every round once to everybody who has begun it, also for a second device of the same player", async () => {
    const { come, wait, paid } = hill();
    const [phone, tablet, ola] = [come(1)!, come(1)!, come(2)!];
    await wait(SECONDS.ride + SECONDS.buying + 1, phone, tablet, ola);
    const late = come(3)!;
    await wait(SECONDS.playing + SECONDS.planted + 2, phone, tablet, ola, late);
    const rounds = phone.all("tick").flatMap(({ happenings }) => happenings).filter(({ type }) => type === "ended").length;
    expect(rounds).toBeGreaterThan(0);
    expect(paid.filter(([playerId]) => playerId === 1)).toHaveLength(rounds);
    expect(paid.filter(([playerId]) => playerId === 2)).toHaveLength(rounds);
    // Whoever has come in the middle is paid from the next round on.
    expect(paid.filter(([playerId]) => playerId === 3)).toHaveLength(rounds - 1);
    expect(phone.all("paid").length + tablet.all("paid").length).toBe(rounds);
    for (const one of [phone, tablet, ola, late]) one.leave();
  });

  it("write down how a match has ended, and the level follows", { timeout: 30_000 }, async () => {
    const { live, come, wait, saved, records } = hill();
    const ala = come(1)!;
    // The end stays on the screen for a while, and only then the next match begins with new points.
    for (let i = 0; i < 240 && saved.length === 0; i++) await wait(5, ala);
    expect(saved).toEqual([1]);
    const [{ won, before, record, best }] = ala.all("record");
    expect(before).toEqual(FIRST_HILL_RECORD);
    expect(record).toEqual(records.get(1));
    expect(record).toMatchObject({ matches: 1, won: won ? 1 : 0, level: won ? 2 : 1 });
    expect(best).toEqual({ name: "Wioska 1", jump: 120 });
    expect(Math.max(...live.matches[0].wins)).toBe(7);
    // The next match begins by itself, with robots of the new level.
    await wait(SECONDS.finished + 2, ala);
    expect(live.matches[0].game).toBe(2);
    expect(ala.all("people").at(-1)!.level).toBe(record.level);
    ala.leave();
  });

  it("give the place back to a robot when somebody has put the phone away, and tell them so", async () => {
    const { live, come, wait } = hill();
    const [ala, ola] = [come(1)!, come(2)!];
    await wait(60, ola);
    expect(ala.all("asleep")).toHaveLength(0);
    await wait(40, ola);
    expect(ala.all("asleep")).toHaveLength(1);
    expect(live.players()).toMatchObject([{ playerId: 2 }]);
    expect(ala.say({})).toBe(false);
    ola.leave();
  });

  it("let friends change sides while they ride up, and paint a launcher at any time", async () => {
    const { come, wait } = hill();
    const [ala, ola] = [come(1)!, come(2)!];
    const before = teamOf(ola.place());
    ola.say({ acts: [{ do: "swap" }] });
    expect(teamOf(ola.place())).not.toBe(before);
    expect(teamOf(ola.place())).toBe(teamOf(ala.place()));
    ola.say({ acts: [{ do: "paint" }] });
    await wait(1, ala, ola);
    expect(ala.all("people").at(-1)!.people[ola.place()]!.launcher).toBe("launcher-tiger");
    for (const one of [ala, ola]) one.leave();
  });

  it("keep the pass of a device for as long as somebody plays there, and no longer listen to who has left", () => {
    const { come } = hill();
    const ala = come(1)!;
    expect(ala.alive).not.toHaveBeenCalled();
    expect(ala.say({})).toBe(true);
    expect(ala.alive).toHaveBeenCalledTimes(1);
    ala.leave();
    expect(ala.say({})).toBe(false);
    expect(ala.alive).toHaveBeenCalledTimes(1);
  });

  it("do not listen to hands that do more than anybody can, and nobody is louder for hammering on a button", async () => {
    const { live, come, wait } = hill();
    const [ala, ola] = [come(1)!, come(2)!];
    ola.say({ acts: [{ do: "swap" }] });
    await wait(SECONDS.ride + SECONDS.buying + 1, ala, ola);
    ola.heard.length = 0;
    const [match] = live.matches;
    const signal = { do: "signal", what: "help", at: [0, 0, 20] };
    for (let i = 0; i < 20; i++) ala.say({ acts: Array.from({ length: 40 }, () => signal) });
    await wait(1, ala, ola);
    const told = () => ola.all("tick").flatMap(({ happenings }) => happenings).filter(({ type }) => type === "signal").length;
    expect(told()).toBe(1);
    // Eight hundred turns of the hands at once: only some of them count.
    const hands = vi.spyOn(match, "take");
    for (let i = 0; i < 20; i++) ala.say({ acts: Array.from({ length: 40 }, (_, k) => ({ do: "take", held: k % 2 ? "short" : "shovel" })) });
    expect(hands.mock.calls.length).toBeLessThanOrEqual(40);
    for (const one of [ala, ola]) one.leave();
  });

  it("help whoever is new with better robots on their side, until somebody plays against them", () => {
    const { live, come } = hill();
    const ala = come(1)!;
    const [match] = live.matches;
    const own = teamOf(ala.place());
    expect(match.edge[own]).toBeGreaterThan(0.1);
    expect(match.edge[own]).toBe(-match.edge[own === 0 ? 1 : 0]);
    const ola = come(2)!;
    expect(match.edge.map(Math.abs)).toEqual([0, 0]);
    // Friends on the same side are helped together.
    ola.say({ acts: [{ do: "swap" }] });
    expect(match.edge[teamOf(ola.place())]).toBeGreaterThan(0.1);
    for (const one of [ala, ola]) one.leave();
    const master = come(3, { ...FIRST_HILL_RECORD, level: 9, best: 9 })!;
    expect(live.matches[0].edge.every((edge) => Math.abs(edge) < 1e-9)).toBe(true);
    master.leave();
  });

  it("are as hard as fits everybody who begins them", () => {
    const { come } = hill();
    const good = { ...FIRST_HILL_RECORD, level: 9, best: 9 };
    const ala = come(1, good)!;
    expect(ala.all("people").at(-1)!.level).toBe(9);
    const ola = come(2)!;
    expect(ola.all("people").at(-1)!.level).toBe(5);
    for (const one of [ala, ola]) one.leave();
  });
});
