import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { ACT_SECONDS, poseAt } from "@/lib/avatar-moves";
import { BEAT_SECONDS, DANCES, GOOD_BEAT, MEETING, MOST_DANCERS, PARTING, onBeat, spotAt } from "@/lib/ball";
import { TUNE_BEATS, pitchOf, tune } from "@/lib/ball-tune";
import { parseWord, type LiveMessage, type Step } from "@/lib/live";
import type { RealmId } from "@/lib/realms";
import { LiveWorld } from "@/server/live";

const at = (x: number): Step => ({ x, z: 0, heading: 0, speed: 0 });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function world() {
  const live = new LiveWorld();
  const come = (playerId: number, x: number, realm: RealmId = "palace") => {
    const heard: LiveMessage[] = [];
    const visitor = { village: playerId, name: `Wioska ${playerId}`, look: randomLook(playerId), slot: 0, realm, barracks: 0 };
    const { key, leave } = live.join(playerId, visitor, (message) => message.type !== "here" && heard.push(message))!;
    const { you } = heard[0] as Extract<LiveMessage, { type: "hello" }>;
    const say = (word: unknown) => live.hear(key, parseWord(word)!);
    say({ step: at(x) });
    /** Who is at the ball of this player now, or undefined when nothing has changed. */
    const ball = () => {
      const last = heard.splice(0).filter((message) => message.type === "ball").at(-1);
      return last?.type === "ball" ? last.dancers.map(([who]) => who).sort((a, b) => a - b) : undefined;
    };
    return { who: you, say, leave, ball, heard };
  };
  return { live, come };
}

describe("the ball of the princesses", () => {
  it("begins when two of them meet, and only for them", () => {
    const { come } = world();
    const [ala, ola] = [come(1, 0), come(2, MEETING * 3)];
    const child = come(3, 0, "home");
    const hero = come(4, 0, "arena");
    expect([ala, ola, child, hero].map(({ ball }) => ball())).toEqual([undefined, undefined, undefined, undefined]);
    ola.say({ step: at(MEETING - 1) });
    expect(ala.ball()).toEqual([ala.who, ola.who]);
    expect(ola.ball()).toEqual([ala.who, ola.who]);
    expect([child, hero].map(({ ball }) => ball())).toEqual([undefined, undefined]);
  });

  it("takes in whoever finds the dancers, until the floor is full", () => {
    const { come } = world();
    const guests = Array.from({ length: MOST_DANCERS + 1 }, (_, i) => come(i + 1, 0));
    expect(guests[0].ball()).toHaveLength(MOST_DANCERS);
    expect(guests.at(-1)!.ball()).toBeUndefined();
  });

  it("shows the dances to everybody, and music that began for all at the same moment", () => {
    const { come } = world();
    const [ala, child] = [come(1, 0), come(3, 9, "home")];
    const ola = come(2, 1);
    vi.advanceTimersByTime(5_000);
    const ula = come(4, 2);
    expect(ula.heard.find(({ type }) => type === "ball")).toMatchObject({ playing: 5_000 });
    child.heard.length = 0;
    ola.say({ act: "twirl" });
    for (const one of [ala, child]) expect(one.heard.at(-1)).toEqual({ type: "act", who: ola.who, act: "twirl" });
    expect(JSON.stringify(child.heard)).not.toContain("ball");
  });

  it("does not take somebody back who has just left, but after a little walk it does", () => {
    const { come } = world();
    const [ala, ola] = [come(1, 0), come(2, 1)];
    ala.ball();
    ola.say({ endBall: true });
    expect(ala.ball()).toEqual([ala.who]);
    ola.ball();
    vi.advanceTimersByTime(20_000);
    ola.say({ step: at(1) });
    expect(ola.ball()).toBeUndefined();
    ola.say({ step: at(PARTING + 1) });
    ola.say({ step: at(2) });
    expect(ola.ball()).toEqual([ala.who, ola.who]);
  });

  it("waits for somebody whose line broke", () => {
    const { come } = world();
    const [ala, ola] = [come(1, 0), come(2, 1)];
    ola.leave();
    expect(ala.ball()).toEqual([ala.who]);
    expect(come(2, 1).ball()).toHaveLength(2);
  });

  it("is not for one player with two devices", () => {
    const { come } = world();
    come(1, 0);
    expect(come(1, 1).ball()).toBeUndefined();
  });
});

describe("the music of the ball", () => {
  it("is written in whole bars, with a kick on every beat and no gap in the round", () => {
    expect(pitchOf("A4")).toBe(440);
    expect(pitchOf("C5")).toBeCloseTo(523.25, 1);
    expect(() => pitchOf("H4")).toThrow();
    const sounds = tune();
    expect(TUNE_BEATS % 16).toBe(0);
    expect(sounds.filter(({ voice }) => voice === "kick").map(({ at }) => at)).toEqual(Array.from({ length: TUNE_BEATS }, (_, i) => i));
    for (const { at, length, pitch } of sounds) {
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at + length).toBeLessThanOrEqual(TUNE_BEATS + 0.5);
      expect(pitch).toBeGreaterThan(60);
    }
    // Every bar of the melody is full: its notes and silences are four beats long.
    const melody = sounds.filter(({ voice }) => voice === "melody");
    for (let bar = 0; bar < TUNE_BEATS / 4; bar++) {
      const notes = melody.filter(({ at }) => Math.floor(at / 4) === bar);
      const last = notes.at(-1)!;
      expect(notes[0].at).toBe(bar * 4);
      expect(last.at + last.length - bar * 4).toBeGreaterThanOrEqual(3.5);
      expect(last.at + last.length - bar * 4).toBeLessThanOrEqual(4);
    }
  });
});

describe("dancing", () => {
  it("has room for everybody without touching each other", () => {
    const spots = Array.from({ length: MOST_DANCERS }, (_, i) => spotAt(i));
    spots.forEach((a, i) => {
      expect(Math.abs(a.x)).toBeLessThan(2);
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.3);
    });
  });

  it("goes with the music: every dance is four beats long, and all look different", () => {
    const prints = DANCES.map((dance) => {
      expect(ACT_SECONDS[dance]).toBeCloseTo(4 * BEAT_SECONDS);
      return JSON.stringify([0.3, 0.7, 1.2].map((seconds) => poseAt(0, 0, dance, seconds, 0)));
    });
    expect(new Set(prints).size).toBe(DANCES.length);
    expect(onBeat(3 * BEAT_SECONDS)).toBeCloseTo(1);
    expect(onBeat(3.5 * BEAT_SECONDS)).toBeCloseTo(0);
    // Tapping without listening hits a bit more than half of the time, listening pays.
    expect(GOOD_BEAT).toBeGreaterThan(0.3);
    expect(GOOD_BEAT).toBeLessThan(0.6);
  });
});
