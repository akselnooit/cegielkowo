import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomLook } from "@/lib/avatar";
import { FIRST_WORN } from "@/lib/skins";
import {
  MOST_TOGETHER,
  nextCourse,
  parseSight,
  scoreOf,
  type CarSight,
  type LaneSight,
  type SnakeSight,
  type TogetherGame,
  type TogetherMessage,
} from "@/lib/together";
import { LiveWorld } from "@/server/live";
import { GameRooms } from "@/server/rooms";

const visitor = (village: number) => ({
  village,
  name: `Wioska ${village}`,
  look: randomLook(village),
  worn: FIRST_WORN,
  slot: 0,
  realm: "arena" as const,
  barracks: 2,
});
const snake = (x: number): SnakeSight => ({ course: 7, x, z: 0, heading: 1, speed: 6, points: 9 });
const car: CarSight = { course: 3, at: 42.5, x: 1, speed: 20, slide: 0.5, pull: 0, state: "rolling", car: 2 };
const lane: LaneSight = {
  level: 4,
  weapon: "bow",
  seed: 99,
  first: 8,
  squad: 12,
  power: 1,
  time: 3.25,
  lane: 2,
  state: "playing",
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A device that plays a game, with everything it has heard. */
function device(rooms: GameRooms, playerId: number, game: TogetherGame = "snakes") {
  const heard: TogetherMessage[] = [];
  const seat = rooms.join(playerId, visitor(playerId), game, (message) => heard.push(message))!;
  const last = () => heard.filter((message) => message.type === "hello").at(-1) as Extract<TogetherMessage, { type: "hello" }>;
  return {
    ...seat,
    get who() {
      return last().you.who;
    },
    get place() {
      return last().you.place;
    },
    hello: last,
    take: () => heard.splice(0),
    show: (sight: unknown) => rooms.hear(seat.key, sight),
  };
}

describe("playing side by side", () => {
  it("brings a few players of the same game together, each at a place of their own", () => {
    const rooms = new GameRooms();
    const three = [1, 2, 3].map((id) => device(rooms, id));
    expect(three.map(({ place }) => place)).toEqual([0, 1, 2]);
    expect(three[2].hello().others.map(({ name }) => name)).toEqual(["Wioska 1", "Wioska 2"]);
    expect(three).toHaveLength(MOST_TOGETHER);
    // The fourth one gets a new room, and somebody in another game is not there at all.
    expect(device(rooms, 4).hello().others).toEqual([]);
    expect(device(rooms, 5, "cars").hello().others).toEqual([]);
    expect(device(rooms, 6).hello().others.map(({ name }) => name)).toEqual(["Wioska 4"]);
  });

  it("shows where the others are, only to those in the same room, many moves at once", () => {
    const rooms = new GameRooms();
    const [ala, ola, ula] = [1, 2, 3].map((id) => device(rooms, id));
    const far = device(rooms, 4);
    for (const one of [ala, ola, ula, far]) one.take();
    const who = 1;
    for (let x = 1; x <= 5; x++) expect(ala.show(snake(x))).toBe("heard");
    expect(ola.take()).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(ola.take()).toEqual([{ type: "sights", sights: [[who, snake(5)]] }]);
    expect(ula.take()).toHaveLength(1);
    expect(ala.take()).toEqual([]);
    expect(far.take()).toEqual([]);
  });

  it("tells a newcomer at once where everybody is", () => {
    const rooms = new GameRooms();
    device(rooms, 1).show(snake(3));
    expect(device(rooms, 2).hello().others[0].sight).toEqual(snake(3));
  });

  it("moves those who are left over together", () => {
    const rooms = new GameRooms();
    const [ala, , ula, ela] = [1, 2, 3, 4].map((id) => device(rooms, id));
    ela.show(snake(8));
    vi.advanceTimersByTime(100);
    expect(ela.hello().others).toEqual([]);
    ula.take();
    ala.leave();
    // Now there is room for the lonely one, who keeps the key and is seen where they were.
    expect(ula.take()).toMatchObject([
      { type: "left", who: 1 },
      { type: "joined", companion: { name: "Wioska 4", place: 0, sight: snake(8) } },
    ]);
    expect(ela.hello()).toMatchObject({ seat: ela.key, others: [{ name: "Wioska 2" }, { name: "Wioska 3" }] });
    expect(ela.show(snake(9))).toBe("heard");
    vi.advanceTimersByTime(100);
    expect(ula.take()).toEqual([{ type: "sights", sights: [[4, snake(9)]] }]);
  });

  it("listens to nobody without a seat, and to nothing that belongs to another game", () => {
    const rooms = new GameRooms();
    const ala = device(rooms, 1);
    expect(rooms.hear("somebody-else", snake(1))).toBe("gone");
    expect(ala.show(car)).toBe("invalid");
    expect(ala.show({ text: "hello" })).toBe("invalid");
    ala.leave();
    expect(ala.show(snake(1))).toBe("gone");
  });

  it("does not let one device drown out the others", () => {
    const rooms = new GameRooms();
    const [ala, ola] = [1, 2].map((id) => device(rooms, id));
    ola.take();
    for (let x = 0; x < 200; x++) ala.show(snake(x % 20));
    vi.advanceTimersByTime(100);
    const [message] = ola.take() as Extract<TogetherMessage, { type: "sights" }>[];
    // Only as many moves count as somebody may make in a second.
    expect(message.sights[0][1]).toEqual(snake(14));
  });

  it("tells nothing about a person but the village and how things look", () => {
    const rooms = new GameRooms();
    const ala = device(rooms, 77);
    const [seen] = device(rooms, 2).hello().others;
    expect(Object.keys(seen).sort()).toEqual(["look", "name", "place", "sight", "village", "who", "worn"]);
    expect(JSON.stringify(seen)).not.toContain(ala.key);
  });
});

describe("who plays right now", () => {
  it("lists every player once, with what they do", () => {
    const rooms = new GameRooms();
    const world = new LiveWorld(Date.now, () => rooms.players());
    const plain = (id: number) => ({ ...visitor(id), realm: "home" as const });
    const walking = world.join(1, plain(1), () => {})!;
    world.join(1, plain(1), () => {});
    world.join(2, plain(2), () => {});
    device(rooms, 2, "cars");
    world.join(3, plain(3), () => {});
    world.hear(walking.key, { step: { x: 1, z: 1, heading: 0, speed: 0 } });
    const list = world.everybody();
    expect(list.map(({ village, doing }) => [village, doing])).toEqual([[1, "walking"], [2, "cars"], [3, "looking"]]);
    expect(list.map(({ who }) => who !== null)).toEqual([true, false, false]);
    expect(Object.keys(list[0]).sort()).toEqual(["doing", "look", "name", "village", "who"]);
  });

  it("is told to everybody in the world whenever somebody comes or goes, also in a game", () => {
    const rooms: GameRooms = new GameRooms(Date.now, () => world.announceList());
    const world: LiveWorld = new LiveWorld(Date.now, () => rooms.players());
    const counts: number[] = [];
    world.join(1, visitor(1), (message) => message.type === "here" && counts.push(message.count));
    vi.advanceTimersByTime(1_000);
    const other = device(rooms, 2, "pets");
    vi.advanceTimersByTime(1_000);
    other.leave();
    vi.advanceTimersByTime(1_000);
    expect(counts).toEqual([1, 2, 1]);
  });
});

describe("what is shown of a game", () => {
  it("is cut down to what is needed", () => {
    expect(parseSight("snakes", { ...snake(1.23456), note: "hi" })).toEqual(snake(1.23));
    expect(parseSight("cars", car)).toEqual(car);
    expect(parseSight("creatures", lane)).toEqual(lane);
    expect(parseSight("pets", { pet: 3, tool: null })).toEqual({ pet: 3, tool: null });
  });

  it("is refused when it makes no sense", () => {
    for (const [game, sight] of [
      ["snakes", null],
      ["snakes", { ...snake(1), x: 900 }],
      ["snakes", { ...snake(1), points: 0 }],
      ["snakes", { ...snake(1), heading: NaN }],
      ["cars", { ...car, state: "flying" }],
      ["cars", { ...car, at: -1 }],
      ["cars", { ...car, pull: 2 }],
      ["creatures", { ...lane, weapon: "toString" }],
      ["creatures", { ...lane, lane: 3 }],
      ["creatures", { ...lane, level: 0 }],
      ["pets", { pet: 8, tool: null }],
      ["pets", { pet: null, tool: 9 }],
      ["pets", {}],
    ] as [TogetherGame, unknown][]) {
      expect(parseSight(game, sight), `${game} ${JSON.stringify(sight)}`).toBeNull();
    }
  });

  it("has one number that says how it is going, except for the pets", () => {
    expect(scoreOf("snakes", snake(1))).toBe(9);
    expect(scoreOf("cars", car)).toBe(42);
    expect(scoreOf("creatures", lane)).toBe(12);
    expect(scoreOf("pets", { pet: 1, tool: null })).toBeNull();
    expect(scoreOf("cars", null)).toBeNull();
  });
});

describe("the next meadow or road", () => {
  it("is a new one alone, and the same one for a group that plays at different speeds", () => {
    expect(nextCourse(4, [])).toBe(5);
    let [fast, slow] = [4, 4];
    for (let round = 0; round < 6; round++) {
      fast = nextCourse(fast, [slow]);
      if (round % 2 === 1) slow = nextCourse(slow, [fast]);
    }
    expect(slow).toBe(fast);
    expect(nextCourse(3, [9, 5])).toBe(9);
    expect(nextCourse(9, [3])).toBe(10);
  });
});
