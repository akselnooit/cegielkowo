/**
 * Rules of the game with cars and a slingshot. The road is always straight. The player lets the car go and
 * then only keeps it on the road; the finish is where the car stops by itself. Drawing lives elsewhere.
 */

import {
  NO_CAR_UPGRADES,
  launchSpeed,
  moneyFactor,
  rollTime,
  type CarUpgrades,
} from "@/lib/car-upgrades";
import { createRandom } from "@/lib/random";
import { ROUND_BRICKS } from "@/lib/wallet";

/** From the middle of the road to its edge. A car whose middle is over the edge has left the road. */
export const ROAD_HALF = 4.4;
/** Red and white strips along both edges. They shake and slow the car, as a warning. */
export const CURB = 0.8;
export const CAR_HALF = 0.85;
/** How far ahead the road is filled with banknotes. */
export const SIGHT = 150;

const STRETCH_SECONDS = 0.9;
/** The part of the full speed that even the shortest pull gives. */
const WEAKEST_SHOT = 0.6;
const FRICTION = 1.2;
const CURB_FRICTION = 7;
const STANDING = 0.5;
const STEERING = 7;
const NOTE_REACH = 1.35;
const NOTES_IN_ROW = 4;
/** Enough for the first upgrade right after the very first ride. */
const SMALLEST_PAY = 5;
const METRES_PER_COIN = 5;
const METRES_PER_BRICK = 100;

export type PlaceId = "city" | "forest" | "space" | "country";
export const PLACES: readonly PlaceId[] = ["city", "forest", "space", "country"];

/** Every next ride goes through another place, and the first one through the city. */
export function placeOfRide(rides: number): PlaceId {
  return PLACES[rides % PLACES.length];
}

export interface RideOptions {
  place: PlaceId;
  upgrades?: CarUpgrades;
  /** The longest ride so far, in whole metres; 0 before the first one. */
  best?: number;
  seed: number;
}

export interface Note {
  id: number;
  /** Metres from the slingshot. */
  at: number;
  x: number;
}

export interface CarRide {
  /** `waiting` in the slingshot, just `released`, `rolling`, `stopped` at its finish, or `off` the road. */
  status: "waiting" | "released" | "rolling" | "stopped" | "off";
  place: PlaceId;
  holding: boolean;
  /** How far the slingshot is stretched, from 0 to 1. */
  pull: number;
  distance: number;
  speed: number;
  x: number;
  /** Speed to the side; positive is to the right. */
  slide: number;
  /** Where on the road the finger points, or null when nobody touches the screen. */
  goal: number | null;
  /** Steering with keys. */
  turn: -1 | 0 | 1;
  /** The car never runs quite straight: this is how hard it pulls to a side, from -1 to 1. */
  drift: number;
  driftGoal: number;
  driftFor: number;
  notes: Note[];
  collected: number;
  nextRowAt: number;
  nextId: number;
  best: number;
  upgrades: CarUpgrades;
  random: () => number;
}

export type CarEvent =
  | { type: "launched" | "rumbled" | "leftRoad" | "record" }
  | { type: "collected"; note: Note }
  | { type: "finished"; record: boolean };

export function createRide({ place, upgrades = NO_CAR_UPGRADES, best = 0, seed }: RideOptions): CarRide {
  const ride: CarRide = {
    status: "waiting",
    place,
    holding: false,
    pull: 0,
    distance: 0,
    speed: 0,
    x: 0,
    slide: 0,
    goal: null,
    turn: 0,
    drift: 0,
    driftGoal: 0,
    driftFor: 0,
    notes: [],
    collected: 0,
    nextRowAt: 24,
    nextId: 1,
    best,
    upgrades,
    random: createRandom(seed),
  };
  layNotes(ride);
  return ride;
}

export function isRideOver(ride: CarRide): boolean {
  return ride.status === "stopped" || ride.status === "off";
}

/** Whole metres, the way they are shown and paid. */
export function metresOf(ride: CarRide): number {
  return Math.floor(ride.distance);
}

export function isOnCurb(x: number): boolean {
  return Math.abs(x) + CAR_HALF > ROAD_HALF - CURB;
}

/** Stretches the slingshot while it is held; letting go shoots the car. */
export function holdSling(ride: CarRide, holding: boolean): void {
  if (ride.status !== "waiting") return;
  // Once let go the car flies, even when the finger is back before the next step of the game.
  if (!holding && ride.holding) ride.status = "released";
  ride.holding = holding;
}

function layNotes(ride: CarRide): void {
  while (ride.nextRowAt < ride.distance + SIGHT) {
    // Rows lead a little to a side, so that collecting them takes some steering, but never onto a curb.
    const from = (ride.random() * 2 - 1) * 2.4;
    const to = (ride.random() * 2 - 1) * 2.4;
    for (let i = 0; i < NOTES_IN_ROW; i++) {
      const x = from + ((to - from) * i) / (NOTES_IN_ROW - 1);
      ride.notes.push({ id: ride.nextId++, at: ride.nextRowAt + i * 4, x });
    }
    ride.nextRowAt += 36 + ride.random() * 16;
  }
}

function steer(ride: CarRide, dt: number): void {
  ride.driftFor -= dt;
  if (ride.driftFor <= 0) {
    ride.driftFor = 1.1 + ride.random() * 1.3;
    ride.driftGoal = (ride.random() < 0.5 ? -1 : 1) * (0.5 + ride.random() * 0.5);
  }
  ride.drift += (ride.driftGoal - ride.drift) * Math.min(1, dt * 2.5);

  const wish =
    ride.goal === null ? ride.turn : Math.min(1, Math.max(-1, (ride.goal - ride.x) * 0.55));
  // The further the ride, the harder the car pulls to a side, but steering is always stronger.
  const pulling = 2.4 + Math.min(1.8, ride.distance / 300);
  // A car that hardly rolls cannot slide sideways either.
  const grip = Math.min(1, ride.speed / 8);
  ride.slide += ((wish * STEERING + ride.drift * pulling) * grip - ride.slide) * Math.min(1, dt * 6);
  ride.x += ride.slide * dt;
}

/** One step of the rules. */
export function stepRide(ride: CarRide, dt: number): CarEvent[] {
  if (isRideOver(ride)) return [];
  if (ride.status === "waiting") {
    if (ride.holding) ride.pull = Math.min(1, ride.pull + dt / STRETCH_SECONDS);
    return [];
  }
  if (ride.status === "released") {
    ride.status = "rolling";
    ride.speed = launchSpeed(ride.upgrades.sling) * (WEAKEST_SHOT + (1 - WEAKEST_SHOT) * ride.pull);
    return [{ type: "launched" }];
  }

  const events: CarEvent[] = [];
  const before = ride.distance;
  steer(ride, dt);
  const onCurb = isOnCurb(ride.x);
  if (onCurb) events.push({ type: "rumbled" });
  const braking = ride.speed / rollTime(ride.upgrades.car) + FRICTION + (onCurb ? CURB_FRICTION : 0);
  ride.speed = Math.max(0, ride.speed - braking * dt);
  ride.distance += ride.speed * dt;

  layNotes(ride);
  ride.notes = ride.notes.filter((note) => {
    if (note.at > ride.distance + 1) return true;
    if (note.at >= before - 1 && Math.abs(note.x - ride.x) < NOTE_REACH) {
      ride.collected++;
      events.push({ type: "collected", note });
      return false;
    }
    // Missed notes stay in sight for a moment behind the car.
    return note.at > ride.distance - 12;
  });

  const beaten = ride.best > 0 && metresOf(ride) > ride.best;
  if (beaten && Math.floor(before) <= ride.best) events.push({ type: "record" });
  if (Math.abs(ride.x) > ROAD_HALF) {
    ride.status = "off";
    events.push({ type: "leftRoad" });
  } else if (ride.speed <= STANDING) {
    ride.status = "stopped";
    events.push({ type: "finished", record: metresOf(ride) > ride.best });
  }
  return events;
}

export interface RidePay {
  /** Before it is multiplied: some for every ride, for every few metres and for every banknote. */
  base: number;
  factor: number;
  money: number;
  bricks: number;
}

/** What a ride is worth, also one that left the road. Only the money is multiplied, the bricks never are. */
export function ridePay(distance: number, collected: number, upgrades: CarUpgrades): RidePay {
  const base = SMALLEST_PAY + Math.floor(distance / METRES_PER_COIN) + collected;
  const factor = moneyFactor(upgrades.money);
  return {
    base,
    factor,
    money: base * factor,
    bricks: Math.min(ROUND_BRICKS, 1 + Math.floor(distance / METRES_PER_BRICK)),
  };
}
