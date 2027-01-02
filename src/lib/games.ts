/**
 * Everything a player owns from the games, and the moves that change it. The device plays a move at once
 * so that nobody waits, and the server plays the same move again: what the server says counts.
 */

import { MOST_BRICKS } from "@/lib/brickworks";
import { FIRST_CAR_PROGRESS, buyCarUpgrade, finishRide, parseCarProgress, type CarProgress } from "@/lib/car-progress";
import { CAR_UPGRADES, type CarUpgradeId } from "@/lib/car-upgrades";
import {
  FIRST_RACE_PROGRESS,
  MOST_RACE_COINS,
  buyRaceCar,
  buyRaceUpgrade,
  finishRace,
  parseRaceProgress,
  selectRaceCar,
  type RaceProgress,
} from "@/lib/race-progress";
import { RACE_UPGRADES, isRaceCarId, type RaceCarId, type RaceUpgradeId } from "@/lib/race-upgrades";
import type { WeaponId } from "@/lib/lane-game";
import {
  FIRST_LANE_PROGRESS,
  buyArmyUpgrade,
  finishLevel,
  parseLaneProgress,
  startOver,
  type LaneProgress,
  type LaneResult,
} from "@/lib/lane-progress";
import { ARMY_UPGRADES, type ArmyUpgradeId } from "@/lib/lane-upgrades";
import { HUNT_SECONDS } from "@/lib/snake-game";
import {
  FIRST_SNAKE_PROGRESS,
  buySnakeUpgrade,
  finishHunt,
  parseSnakeProgress,
  type SnakeProgress,
  type SnakeResult,
} from "@/lib/snake-progress";
import { SNAKE_UPGRADES, type SnakeUpgradeId } from "@/lib/snake-upgrades";
import { FIRST_CLOSET, buySkin, isSkinId, parseCloset, wearSkin, type Closet, type SkinId } from "@/lib/skins";
import { countOr, fieldsOf, isCount } from "@/lib/values";
import { EMPTY_WALLET, ROUND_BRICKS, addReward, type Reward, type Wallet } from "@/lib/wallet";

export interface GameState {
  wallet: Wallet;
  creatures: LaneProgress;
  snakes: SnakeProgress;
  cars: CarProgress;
  /** How the snake, the car and the soldiers look, and what else was bought. */
  closet: Closet;
  race: RaceProgress;
}

export const FIRST_GAME_STATE: GameState = {
  wallet: EMPTY_WALLET,
  creatures: FIRST_LANE_PROGRESS,
  snakes: FIRST_SNAKE_PROGRESS,
  cars: FIRST_CAR_PROGRESS,
  closet: FIRST_CLOSET,
  race: FIRST_RACE_PROGRESS,
};

export function parseGameState(value: unknown): GameState {
  const data = fieldsOf(value);
  const wallet = fieldsOf(data.wallet);
  return {
    wallet: { gold: countOr(wallet.gold, 0, 0), bricks: countOr(wallet.bricks, 0, 0) },
    creatures: parseLaneProgress(data.creatures),
    snakes: parseSnakeProgress(data.snakes),
    cars: parseCarProgress(data.cars),
    closet: parseCloset(data.closet),
    race: parseRaceProgress(data.race),
  };
}

export type GameMove =
  | ({ game: "creatures"; action: "finish" } & LaneResult)
  | { game: "creatures"; action: "buy"; upgrade: ArmyUpgradeId }
  | { game: "creatures"; action: "weapon"; weapon: WeaponId }
  | { game: "creatures"; action: "restart" }
  | ({ game: "snakes"; action: "finish" } & SnakeResult)
  | { game: "snakes"; action: "buy"; upgrade: SnakeUpgradeId }
  | { game: "cars"; action: "finish"; metres: number; collected: number }
  | { game: "cars"; action: "buy"; upgrade: CarUpgradeId }
  | { game: "race"; action: "finish"; place: number; collected: number }
  | { game: "race"; action: "buyCar"; car: RaceCarId }
  | { game: "race"; action: "selectCar"; car: RaceCarId }
  | { game: "race"; action: "buyUpgrade"; upgrade: RaceUpgradeId }
  | { game: "pets"; action: "finish" }
  | { game: "brickworks"; action: "finish"; bricks: number }
  | { game: "closet"; action: "buy" | "wear"; skin: SkinId };

/** Far above anything that can be reached by playing; only nonsense is refused. */
const HIGHEST_LEVEL = 10_000;
const MOST_METRES = 100_000;
const MOST_PEOPLE = 100_000;

/** A move from a request, or null when it makes no sense. */
export function parseMove(value: unknown): GameMove | null {
  const data = fieldsOf(value);
  const { game, action, level, won } = data;
  const played = isCount(level, 1, HIGHEST_LEVEL) && typeof won === "boolean";
  if (game === "creatures") {
    if (action === "restart") return { game, action };
    if (action === "weapon" && (data.weapon === "bow" || data.weapon === "blaster")) {
      return { game, action, weapon: data.weapon };
    }
    if (action === "buy" && ARMY_UPGRADES.includes(data.upgrade as ArmyUpgradeId)) {
      return { game, action, upgrade: data.upgrade as ArmyUpgradeId };
    }
    const { reached, tamed, staying } = data;
    if (
      action === "finish" &&
      played &&
      typeof reached === "number" &&
      reached >= 0 &&
      reached <= 1 &&
      isCount(tamed, 0, MOST_PEOPLE) &&
      isCount(staying, 1, MOST_PEOPLE)
    ) {
      return { game, action, level, won, reached, tamed, staying };
    }
  }
  if (game === "snakes") {
    if (action === "buy" && SNAKE_UPGRADES.includes(data.upgrade as SnakeUpgradeId)) {
      return { game, action, upgrade: data.upgrade as SnakeUpgradeId };
    }
    const { points, seconds } = data;
    if (
      action === "finish" &&
      played &&
      isCount(points, 0, MOST_PEOPLE) &&
      typeof seconds === "number" &&
      seconds >= 0 &&
      seconds <= HUNT_SECONDS * 60
    ) {
      return { game, action, level, won, points, seconds };
    }
  }
  if (game === "cars") {
    if (action === "buy" && CAR_UPGRADES.includes(data.upgrade as CarUpgradeId)) {
      return { game, action, upgrade: data.upgrade as CarUpgradeId };
    }
    const { metres, collected } = data;
    if (action === "finish" && isCount(metres, 0, MOST_METRES) && isCount(collected, 0, MOST_METRES)) {
      return { game, action, metres, collected };
    }
  }
  if (game === "race") {
    if (action === "buyCar" && isRaceCarId(data.car)) return { game, action, car: data.car };
    if (action === "selectCar" && isRaceCarId(data.car)) return { game, action, car: data.car };
    if (action === "buyUpgrade" && RACE_UPGRADES.includes(data.upgrade as RaceUpgradeId)) {
      return { game, action, upgrade: data.upgrade as RaceUpgradeId };
    }
    const { place, collected } = data;
    if (action === "finish" && isCount(place, 1, 8) && isCount(collected, 0, MOST_RACE_COINS)) {
      return { game, action, place, collected };
    }
  }
  if (game === "pets" && action === "finish") return { game, action };
  if (game === "brickworks" && action === "finish" && isCount(data.bricks, 1, MOST_BRICKS)) {
    return { game, action, bricks: data.bricks };
  }
  if (game === "closet" && (action === "buy" || action === "wear") && isSkinId(data.skin)) {
    return { game, action, skin: data.skin };
  }
  return null;
}

/** The state after a move and what it paid, or null when the move is not possible. */
export function applyMove(state: GameState, move: GameMove): { state: GameState; reward: Reward } | null {
  const paid = (reward: Reward, changes: Partial<GameState> = {}) => ({
    reward,
    state: { ...state, ...changes, wallet: addReward(state.wallet, reward) },
  });
  if (move.game === "pets") return paid({ gold: 0, bricks: ROUND_BRICKS });
  if (move.game === "brickworks") return paid({ gold: 0, bricks: move.bricks });

  if (move.game === "closet") {
    if (move.action === "buy") {
      const bought = buySkin(state.closet, state.wallet, move.skin);
      return bought && { state: { ...state, ...bought }, reward: EMPTY_WALLET };
    }
    const closet = wearSkin(state.closet, move.skin);
    return closet && { state: { ...state, closet }, reward: EMPTY_WALLET };
  }

  if (move.game === "cars") {
    if (move.action === "buy") {
      const cars = buyCarUpgrade(state.cars, move.upgrade);
      return cars && { state: { ...state, cars }, reward: EMPTY_WALLET };
    }
    const { progress: cars, pay } = finishRide(state.cars, move.metres, move.collected);
    return paid({ gold: 0, bricks: pay.bricks }, { cars });
  }

  if (move.game === "race") {
    if (move.action === "buyCar") {
      const race = buyRaceCar(state.race, move.car);
      return race && { state: { ...state, race }, reward: EMPTY_WALLET };
    }
    if (move.action === "selectCar") {
      const race = selectRaceCar(state.race, move.car);
      return race && { state: { ...state, race }, reward: EMPTY_WALLET };
    }
    if (move.action === "buyUpgrade") {
      const race = buyRaceUpgrade(state.race, move.upgrade);
      return race && { state: { ...state, race }, reward: EMPTY_WALLET };
    }
    const done = finishRace(state.race, move.place, move.collected);
    return done && paid({ gold: 0, bricks: done.pay.bricks }, { race: done.progress });
  }

  if (move.game === "snakes") {
    if (move.action === "buy") {
      const bought = buySnakeUpgrade(state.snakes, state.wallet, move.upgrade);
      return bought && { state: { ...state, snakes: bought.progress, wallet: bought.wallet }, reward: EMPTY_WALLET };
    }
    if (move.level > state.snakes.level) return null;
    const { progress: snakes, reward } = finishHunt(state.snakes, move);
    return paid(reward, { snakes });
  }

  if (move.action === "buy") {
    const bought = buyArmyUpgrade(state.creatures, state.wallet, move.upgrade);
    return bought && { state: { ...state, creatures: bought.progress, wallet: bought.wallet }, reward: EMPTY_WALLET };
  }
  if (move.action === "weapon") {
    return { state: { ...state, creatures: { ...state.creatures, weapon: move.weapon } }, reward: EMPTY_WALLET };
  }
  if (move.action === "restart") {
    return { state: { ...state, creatures: startOver(state.creatures) }, reward: EMPTY_WALLET };
  }
  if (move.level > state.creatures.level) return null;
  const { progress: creatures, reward } = finishLevel(state.creatures, move);
  return paid(reward, { creatures });
}
