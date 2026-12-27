/**
 * Rules of the three-lane family game, free of any drawing so that they can be tested. Creatures under a
 * spell walk towards a squad that stands at z = 0 and shoots by itself; the player only picks the lane.
 * Distances run along the lane, times are in seconds.
 */

import {
  NO_ARMY_UPGRADES,
  extraSoldiers,
  powerFactor,
  shieldFactor,
  type ArmyUpgrades,
} from "@/lib/lane-upgrades";
import { createRandom } from "@/lib/random";

export type Lane = 0 | 1 | 2;
export type WeaponId = "bow" | "blaster";
export type CreatureSize = "small" | "medium" | "big" | "boss";
export type EntityKind = "creature" | "pickup" | "roll" | "statue";

export const LANES: readonly Lane[] = [0, 1, 2];
export const SPAWN_Z = 56;
export const FIRST_SQUAD = 3;
export const PICKUP_SPEED = 9;

/** Both weapons give the same strength per second, so the choice is a matter of taste. */
export const WEAPONS: Record<WeaponId, { interval: number; power: number; speed: number }> = {
  bow: { interval: 0.5, power: 2, speed: 42 },
  blaster: { interval: 0.25, power: 1, speed: 58 },
};
export const POWER_PER_SECOND = WEAPONS.bow.power / WEAPONS.bow.interval;

const LANE_CHANGE_SPEED = 9;
const PICKUP_REACH = 0.6;
const LANE_SPEED = 6;
const ROLL_EMIT_INTERVAL = 0.42;

const CREATURES: Record<
  CreatureSize,
  { speed: number; weight: number; lossShare: number; minLoss: number }
> = {
  small: { speed: 6.6, weight: 1, lossShare: 0.03, minLoss: 1 },
  medium: { speed: 5.4, weight: 3, lossShare: 0.06, minLoss: 2 },
  big: { speed: 4.6, weight: 7, lossShare: 0.12, minLoss: 3 },
  boss: { speed: 3.4, weight: 0, lossShare: 0.05, minLoss: 1 },
};

const BOSS_STOP_Z = 5;
const BOSS_TICKLE_INTERVAL = 0.9;
const BOSS_HOP_INTERVAL = 4;
const BOSS_LAST_HOP_Z = 14;

export interface Entity {
  id: number;
  kind: EntityKind;
  size: CreatureSize;
  lane: Lane;
  z: number;
  speed: number;
  /** Stars still needed: to break the spell, open the carpet or shake the gold off. */
  hp: number;
  maxHp: number;
  /** Soldiers this gives: per tile, per statue, or per tile sliding down a carpet. */
  value: number;
  opened: boolean;
  tilesLeft: number;
  timer: number;
}

export interface Shot {
  id: number;
  lane: Lane;
  z: number;
  damage: number;
}

export interface Spawn {
  at: number;
  kind: EntityKind;
  size: CreatureSize;
  lane: Lane;
  hp: number;
  value: number;
  tiles: number;
}

export type GameEvent =
  | { type: "shot" }
  | { type: "bossCame" }
  | { type: "hit"; entity: Entity }
  | { type: "tamed"; entity: Entity }
  | { type: "opened"; entity: Entity }
  | { type: "freed"; entity: Entity }
  | { type: "collected"; entity: Entity }
  | { type: "caught"; entity: Entity; lost: number }
  | { type: "won" }
  | { type: "lost" };

export interface GameState {
  level: number;
  weapon: WeaponId;
  upgrades: ArmyUpgrades;
  status: "playing" | "won" | "lost";
  time: number;
  squad: number;
  /** Soldiers of an upgrade: they come for one level and do not stay in the squad. */
  visiting: number;
  /** Place of the squad across the lanes: 0 is the left lane, 2 the right one. */
  x: number;
  targetLane: Lane;
  tamed: number;
  entities: Entity[];
  shots: Shot[];
  plan: Spawn[];
  spawned: number;
  cooldown: number;
  nextId: number;
}

export interface LevelOptions {
  level: number;
  squad: number;
  weapon: WeaponId;
  seed: number;
  upgrades?: ArmyUpgrades;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Soldiers on one `+` tile: they grow with the levels, so that a tile still counts for a large squad. */
export function tileValue(level: number): number {
  return 1 + Math.floor(level / 3);
}

type Segment = "tiles" | "statue" | "roll" | "horde";
const FIRST_LEVEL: Segment[] = ["tiles", "statue", "tiles", "roll", "horde", "statue", "roll"];
const LATER_LEVELS: Segment[] = ["tiles", "tiles", "statue", "statue", "roll", "roll", "horde", "horde"];

/** How much of the strength of the squad a level asks for. It grows for ever, and so do the upgrades. */
function levelLoad(level: number): number {
  return 1.15 * (1 + (level - 1) * 0.1) ** 2;
}

/**
 * Everything that will walk down the lanes. Strengths follow the squad the player can be expected to
 * have at that moment, so a level is as hard for 5 soldiers as for 200.
 */
export function buildLevelPlan({
  level,
  squad,
  seed,
}: Pick<LevelOptions, "level" | "squad" | "seed">): Spawn[] {
  const random = createRandom(seed);
  const plan: Spawn[] = [];
  const value = tileValue(level);
  const duration = Math.max(5.4, 6.7 - level * 0.12);
  const load = levelLoad(level);
  let expected = squad;
  let start = 0.6;

  const add = (spawn: Partial<Spawn> & Pick<Spawn, "at" | "kind" | "lane">) =>
    plan.push({ size: "small", hp: 0, value: 0, tiles: 0, ...spawn });

  const addCreatures = (lanes: Lane[], budget: number, withBig: boolean) => {
    const sizes: CreatureSize[] = [];
    const count = 4 + Math.min(level, 5);
    for (let i = 0; i < count; i++) sizes.push(level > 1 && random() < 0.25 ? "medium" : "small");
    if (withBig) sizes.push("big");
    const total = sizes.reduce((sum, size) => sum + CREATURES[size].weight, 0);
    sizes.forEach((size, i) =>
      add({
        at: start + (i / sizes.length) * duration + random() * 0.25,
        kind: "creature",
        size,
        lane: lanes[Math.floor(random() * lanes.length)],
        hp: Math.max(1, Math.round((budget * CREATURES[size].weight) / total)),
      })
    );
  };

  const segments = level === 1 ? FIRST_LEVEL : shuffle(LATER_LEVELS, random);
  for (const segment of segments) {
    const [a, b, c] = shuffle(LANES, random);
    const strength = expected * POWER_PER_SECOND;
    const budget = strength * duration * load;
    let gain = 0;
    if (segment === "tiles") {
      const tiles = 5;
      for (let i = 0; i < tiles; i++) add({ at: start + 0.5 + i * 0.75, kind: "pickup", lane: a, value });
      addCreatures([b], budget, false);
      gain = tiles * value;
    } else if (segment === "statue") {
      const soldiers = 4 * value + Math.floor(random() * 3);
      add({ at: start + 0.3, kind: "statue", lane: a, hp: Math.round(strength * 1.7), value: soldiers });
      addCreatures([b], budget * 0.7, false);
      gain = soldiers;
    } else if (segment === "roll") {
      const tiles = 7;
      add({ at: start + 0.3, kind: "roll", lane: a, hp: Math.round(strength * 1.5), value, tiles });
      addCreatures([b], budget * 0.7, false);
      gain = tiles * value;
    } else {
      add({ at: start + duration * 0.6, kind: "pickup", lane: a, value: value * 2 });
      addCreatures([b, c], budget * 1.2, level > 1);
      gain = value * 2;
    }
    expected += gain * 0.7;
    start += duration;
  }

  add({
    at: start + 1.5,
    kind: "creature",
    size: "boss",
    lane: 1,
    hp: Math.round(expected * POWER_PER_SECOND * (7 + load * 4)),
  });
  return plan.sort((p, q) => p.at - q.at);
}

export function createGame(options: LevelOptions): GameState {
  const upgrades = options.upgrades ?? NO_ARMY_UPGRADES;
  const visiting = extraSoldiers(upgrades.soldiers, options.squad);
  return {
    level: options.level,
    weapon: options.weapon,
    upgrades,
    status: "playing",
    time: 0,
    squad: options.squad + visiting,
    visiting,
    x: 1,
    targetLane: 1,
    tamed: 0,
    entities: [],
    shots: [],
    plan: buildLevelPlan(options),
    spawned: 0,
    cooldown: 0.3,
    nextId: 1,
  };
}

/** The squad that goes on to the next level. */
export function stayingSoldiers(state: GameState): number {
  return Math.max(FIRST_SQUAD, state.squad - state.visiting);
}

export function laneAt(x: number): Lane {
  return Math.min(2, Math.max(0, Math.round(x))) as Lane;
}

/** How far the level is, from 0 to 1. */
export function levelProgress(state: GameState): number {
  const last = state.plan[state.plan.length - 1].at + SPAWN_Z / CREATURES.boss.speed;
  return state.status === "won" ? 1 : Math.min(1, state.time / last);
}

function spawnEntity(state: GameState, spawn: Omit<Spawn, "at">, z: number): void {
  const speed =
    spawn.kind === "creature"
      ? CREATURES[spawn.size].speed
      : spawn.kind === "pickup"
        ? PICKUP_SPEED
        : LANE_SPEED;
  state.entities.push({
    id: state.nextId++,
    kind: spawn.kind,
    size: spawn.size,
    lane: spawn.lane,
    z,
    speed,
    hp: spawn.hp,
    maxHp: spawn.hp,
    value: spawn.value,
    opened: false,
    tilesLeft: spawn.tiles,
    timer: 0,
  });
}

function canBeHit(entity: Entity): boolean {
  return entity.kind !== "pickup" && entity.hp > 0;
}

function loseSoldiers(state: GameState, entity: Entity, events: GameEvent[]): void {
  const { lossShare, minLoss } = CREATURES[entity.size];
  const lost = Math.min(state.squad, Math.max(1, Math.round(Math.max(minLoss, state.squad * lossShare) * shieldFactor(state.upgrades.shield))));
  state.squad -= lost;
  events.push({ type: "caught", entity, lost });
}

function moveShots(state: GameState, dt: number, events: GameEvent[]): void {
  const speed = WEAPONS[state.weapon].speed;
  for (const shot of state.shots) {
    const from = shot.z;
    shot.z += speed * dt;
    while (shot.damage > 0) {
      let target: Entity | null = null;
      for (const entity of state.entities) {
        if (entity.lane !== shot.lane || !canBeHit(entity)) continue;
        if (entity.z < from - 0.8 || entity.z > shot.z) continue;
        if (!target || entity.z < target.z) target = entity;
      }
      if (!target) break;
      const damage = Math.min(shot.damage, target.hp);
      shot.damage -= damage;
      target.hp -= damage;
      events.push({ type: "hit", entity: target });
      if (target.hp > 0) continue;
      if (target.kind === "creature") {
        state.tamed++;
        events.push({ type: "tamed", entity: target });
      } else if (target.kind === "statue") {
        state.squad += target.value;
        events.push({ type: "freed", entity: target });
      } else {
        target.opened = true;
        target.speed = 0;
        target.timer = 0.5;
        events.push({ type: "opened", entity: target });
      }
    }
  }
  state.shots = state.shots.filter((shot) => shot.damage > 0 && shot.z < SPAWN_Z);
}

function moveBoss(state: GameState, boss: Entity, dt: number, events: GameEvent[]): void {
  boss.timer += dt;
  if (boss.z > BOSS_STOP_Z) {
    boss.z = Math.max(BOSS_STOP_Z, boss.z - boss.speed * dt);
    if (boss.z > BOSS_LAST_HOP_Z && boss.timer >= BOSS_HOP_INTERVAL) {
      boss.timer = 0;
      boss.lane = boss.lane === 1 ? (boss.id + Math.floor(state.time)) % 2 === 0 ? 0 : 2 : 1;
    }
    if (boss.z === BOSS_STOP_Z) boss.timer = 0;
  } else if (boss.timer >= BOSS_TICKLE_INTERVAL) {
    boss.timer = 0;
    loseSoldiers(state, boss, events);
  }
}

/** Moves the game on by `dt` seconds and tells what happened, for the picture and the sounds. */
export function stepGame(state: GameState, dt: number): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.status !== "playing") return events;
  state.time += dt;

  while (state.spawned < state.plan.length && state.plan[state.spawned].at <= state.time) {
    spawnEntity(state, state.plan[state.spawned], SPAWN_Z);
    if (state.plan[state.spawned].size === "boss") events.push({ type: "bossCame" });
    state.spawned++;
  }

  const way = state.targetLane - state.x;
  state.x += Math.sign(way) * Math.min(Math.abs(way), LANE_CHANGE_SPEED * dt);

  state.cooldown -= dt;
  if (state.cooldown <= 0) {
    const weapon = WEAPONS[state.weapon];
    state.cooldown += weapon.interval;
    state.shots.push({
      id: state.nextId++,
      lane: laneAt(state.x),
      z: 0.5,
      damage: Math.max(1, Math.round(state.squad * weapon.power * powerFactor(state.upgrades.power))),
    });
    events.push({ type: "shot" });
  }
  moveShots(state, dt, events);

  const gone = new Set<number>();
  for (const entity of [...state.entities]) {
    if (entity.kind === "roll" && entity.opened) {
      entity.timer -= dt;
      if (entity.timer > 0) continue;
      if (entity.tilesLeft > 0) {
        spawnEntity(
          state,
          { kind: "pickup", size: "small", lane: entity.lane, hp: 0, value: entity.value, tiles: 0 },
          entity.z
        );
        entity.tilesLeft--;
        entity.timer = entity.tilesLeft > 0 ? ROLL_EMIT_INTERVAL : entity.z / PICKUP_SPEED;
      } else {
        gone.add(entity.id);
      }
      continue;
    }
    if (entity.kind !== "pickup" && entity.hp <= 0) {
      gone.add(entity.id);
      continue;
    }
    if (entity.size === "boss") {
      moveBoss(state, entity, dt, events);
      continue;
    }
    entity.z -= entity.speed * dt;
    if (entity.z > 0) continue;
    gone.add(entity.id);
    if (entity.kind === "creature") {
      loseSoldiers(state, entity, events);
    } else if (entity.kind === "pickup" && Math.abs(state.x - entity.lane) < PICKUP_REACH) {
      state.squad += entity.value;
      events.push({ type: "collected", entity });
    }
  }
  if (gone.size > 0) state.entities = state.entities.filter((entity) => !gone.has(entity.id));

  if (state.squad <= 0) {
    state.status = "lost";
    state.shots = [];
    events.push({ type: "lost" });
  } else if (state.spawned === state.plan.length && state.entities.length === 0) {
    state.status = "won";
    state.shots = [];
    events.push({ type: "won" });
  }
  return events;
}
