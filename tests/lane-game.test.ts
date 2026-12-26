import { describe, expect, it } from "vitest";
import { FIRST_LANE_PROGRESS, finishLevel, parseLaneProgress, startOver } from "@/lib/lane-progress";
import {
  FIRST_SQUAD,
  buildLevelPlan,
  createGame,
  laneAt,
  stayingSoldiers,
  stepGame,
  type Entity,
  type GameEvent,
  type GameState,
  type Lane,
  type WeaponId,
} from "@/lib/lane-game";
import {
  ARMY_UPGRADES,
  NO_ARMY_UPGRADES,
  extraSoldiers,
  powerFactor,
  shieldFactor,
  type ArmyUpgrades,
} from "@/lib/lane-upgrades";
import { addReward, payForUpgrade, roundReward, EMPTY_WALLET, type Wallet } from "@/lib/wallet";

const DT = 1 / 60;

function emptyGame(squad = 5, weapon: WeaponId = "bow"): GameState {
  const state = createGame({ level: 1, squad, weapon, seed: 1 });
  // A far away last item keeps the level going while a test looks at single things.
  state.plan = [{ ...state.plan[state.plan.length - 1], at: 1000 }];
  return state;
}

function put(state: GameState, entity: Partial<Entity> & Pick<Entity, "kind" | "lane" | "z">): Entity {
  const full: Entity = {
    id: state.nextId++,
    size: "small",
    speed: 6,
    hp: 0,
    maxHp: entity.hp ?? 0,
    value: 0,
    opened: false,
    tilesLeft: 0,
    timer: 0,
    ...entity,
  };
  state.entities.push(full);
  return full;
}

function run(state: GameState, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...stepGame(state, DT));
  return events;
}

/** Plays like a child who has understood the game: tiles close by first, then gifts, then creatures. */
function pickLane(state: GameState): Lane {
  const near = (kind: Entity["kind"], limit: number) =>
    state.entities
      .filter((e) => e.kind === kind && e.z < limit && !e.opened && (kind === "pickup" || e.hp > 0))
      .sort((p, q) => p.z - q.z)[0];
  const target =
    near("pickup", 5) ?? near("creature", 14) ?? near("statue", 40) ?? near("roll", 40) ?? near("creature", 60);
  return target?.lane ?? laneAt(state.x);
}

function play(
  level: number,
  squad: number,
  weapon: WeaponId,
  seed: number,
  player: "careful" | "idle",
  upgrades = NO_ARMY_UPGRADES
) {
  const state = createGame({ level, squad, weapon, seed, upgrades });
  let steps = 0;
  while (state.status === "playing" && steps < 60 * 240) {
    // A person reacts about four times a second, not on every frame.
    if (player === "careful" && steps % 15 === 0) state.targetLane = pickLane(state);
    stepGame(state, DT);
    steps++;
  }
  return { state, seconds: steps * DT };
}

/** Buys upgrades evenly for as long as the gold lasts. */
function spendAll(wallet: Wallet, upgrades: ArmyUpgrades): [Wallet, ArmyUpgrades] {
  const cheapest = ARMY_UPGRADES.reduce((a, b) => (upgrades[b] < upgrades[a] ? b : a));
  const paid = payForUpgrade(wallet, upgrades[cheapest]);
  return paid ? spendAll(paid, { ...upgrades, [cheapest]: upgrades[cheapest] + 1 }) : [wallet, upgrades];
}

describe("lane game rules", () => {
  it("adds the soldiers of a tile only when the squad stands in its lane", () => {
    const state = emptyGame(5);
    put(state, { kind: "pickup", lane: 1, z: 3, value: 1 });
    put(state, { kind: "pickup", lane: 0, z: 3, value: 1 });
    const events = run(state, 1);
    expect(state.squad).toBe(6);
    expect(events.filter((e) => e.type === "collected")).toHaveLength(1);
  });

  it("frees the soldiers of a golden statue and keeps those the squad had", () => {
    const state = emptyGame(5);
    put(state, { kind: "statue", lane: 1, z: 30, hp: 20, maxHp: 20, value: 4 });
    const events = run(state, 3);
    expect(events.some((e) => e.type === "freed")).toBe(true);
    expect(state.squad).toBe(9);
    expect(state.entities).toHaveLength(0);
  });

  it("lets a statue pass without harm when its gold is still on", () => {
    const state = emptyGame(5);
    put(state, { kind: "statue", lane: 0, z: 5, hp: 20, maxHp: 20, value: 4 });
    run(state, 2);
    expect(state.squad).toBe(5);
    expect(state.entities).toHaveLength(0);
  });

  it("sends the tiles down a carpet once it is shot open", () => {
    const state = emptyGame(5);
    put(state, { kind: "roll", lane: 1, z: 30, hp: 20, maxHp: 20, value: 1, tilesLeft: 7 });
    const events = run(state, 10);
    expect(events.filter((e) => e.type === "opened")).toHaveLength(1);
    expect(events.filter((e) => e.type === "collected")).toHaveLength(7);
    expect(state.squad).toBe(12);
    expect(state.entities).toHaveLength(0);
  });

  it("breaks the spell on a creature in the lane of the squad and passes the rest of a shot on", () => {
    const state = emptyGame(5);
    put(state, { kind: "creature", lane: 1, z: 20, hp: 4, maxHp: 4 });
    put(state, { kind: "creature", lane: 1, z: 20.3, hp: 6, maxHp: 6 });
    const events = run(state, 0.9);
    expect(events.filter((e) => e.type === "tamed")).toHaveLength(2);
    expect(state.tamed).toBe(2);
    expect(state.squad).toBe(5);
  });

  it("sends soldiers for a rest when a creature gets through, whatever its lane", () => {
    const state = emptyGame(5);
    put(state, { kind: "creature", lane: 0, z: 2, hp: 50, maxHp: 50 });
    run(state, 1);
    expect(state.squad).toBe(4);
    expect(state.status).toBe("playing");
  });

  it("ends the level when nobody is left, never below zero", () => {
    const state = emptyGame(1);
    put(state, { kind: "creature", size: "big", lane: 0, z: 1, hp: 50, maxHp: 50 });
    put(state, { kind: "creature", size: "big", lane: 2, z: 1, hp: 50, maxHp: 50 });
    const events = run(state, 1);
    expect(state.squad).toBe(0);
    expect(state.status).toBe("lost");
    expect(events.filter((e) => e.type === "lost")).toHaveLength(1);
  });

  it("gives both weapons the same strength over time", () => {
    const left = (["bow", "blaster"] as const).map((weapon) => {
      const state = emptyGame(5, weapon);
      const wall = put(state, { kind: "statue", lane: 1, z: 20, speed: 0, hp: 10000, maxHp: 10000 });
      run(state, 10);
      return wall.hp;
    });
    expect(Math.abs(left[0] - left[1])).toBeLessThanOrEqual(15);
  });
});

describe("lane game levels", () => {
  it("builds the same level from the same seed, with every kind of gift and one boss at the end", () => {
    for (let level = 1; level <= 12; level++) {
      const plan = buildLevelPlan({ level, squad: 20, seed: level });
      expect(plan).toEqual(buildLevelPlan({ level, squad: 20, seed: level }));
      for (const kind of ["pickup", "statue", "roll", "creature"]) {
        expect(plan.some((spawn) => spawn.kind === kind)).toBe(true);
      }
      expect(plan.filter((spawn) => spawn.size === "boss")).toHaveLength(1);
      expect(plan[plan.length - 1].size).toBe("boss");
      expect(plan.every((spawn) => spawn.kind === "pickup" || spawn.hp >= 1)).toBe(true);
    }
  });

  it("asks for more of the squad with every level", () => {
    const strength = (level: number) =>
      buildLevelPlan({ level, squad: 60, seed: 7 })
        .filter((spawn) => spawn.size === "boss")
        .reduce((sum, spawn) => sum + spawn.hp, 0);
    for (let level = 1; level < 15; level++) expect(strength(level + 1)).toBeGreaterThan(strength(level));
  });

  it("is lost now and then, and won in the end with what the gold of every round buys", () => {
    let rounds = 0;
    let lost = 0;
    for (let run = 0; run < 6; run++) {
      let squad = FIRST_SQUAD;
      let wallet: Wallet = EMPTY_WALLET;
      let upgrades = NO_ARMY_UPGRADES;
      for (let level = 1, tries = 1; level <= 7; tries++) {
        expect(tries, `run ${run}, level ${level}`).toBeLessThanOrEqual(15);
        const { state } = play(level, squad, "bow", run * 1000 + rounds, "careful", upgrades);
        const won = state.status === "won";
        rounds++;
        if (!won) lost++;
        wallet = { ...wallet, gold: wallet.gold + roundReward(level, won, 0.7, tries - 1).gold };
        if (won) {
          squad = stayingSoldiers(state);
          level++;
          tries = 0;
        }
        [wallet, upgrades] = spendAll(wallet, upgrades);
      }
    }
    expect(lost / rounds).toBeGreaterThan(0.15);
    expect(lost / rounds).toBeLessThan(0.6);
  });

  it("lets a squad without upgrades and gold catch up on a high level after a few losses", () => {
    for (let run = 1; run <= 3; run++) {
      let wallet: Wallet = EMPTY_WALLET;
      let upgrades = NO_ARMY_UPGRADES;
      let losses = 0;
      while (play(23, 300, "bow", run * 100 + losses, "careful", upgrades).state.status !== "won") {
        wallet = addReward(wallet, roundReward(23, false, 0.3, losses));
        losses++;
        expect(losses, `run ${run}`).toBeLessThanOrEqual(6);
        [wallet, upgrades] = spendAll(wallet, upgrades);
      }
      expect(losses).toBeGreaterThan(0);
    }
  });

  it("does not play itself: standing still is not enough on later levels", () => {
    const wins = [1, 2, 3, 4, 5, 6].filter(
      (seed) => play(5, 80, "bow", seed, "idle").state.status === "won"
    );
    expect(wins.length).toBeLessThanOrEqual(1);
  });
});

describe("upgrades of the squad", () => {
  it("make every step count, however many there are", () => {
    for (let owned = 0; owned < 60; owned++) {
      expect(powerFactor(owned + 1)).toBeGreaterThan(powerFactor(owned));
      expect(extraSoldiers(owned + 1, 3)).toBeGreaterThan(extraSoldiers(owned, 3));
      expect(shieldFactor(owned + 1)).toBeLessThan(shieldFactor(owned));
    }
  });

  it("bring soldiers for one level, make the stars stronger and the losses smaller", () => {
    const options = { level: 1, squad: 50, weapon: "bow" as const, seed: 1 };
    const upgrades = { power: 5, soldiers: 5, shield: 4 };
    const state = createGame({ ...options, upgrades });
    expect(state.squad).toBe(70);
    expect(stayingSoldiers(state)).toBe(50);
    expect(state.plan).toEqual(createGame(options).plan);

    const loss = (shield: number) => {
      const game = createGame({ ...options, upgrades: { power: 0, soldiers: 0, shield } });
      put(game, { kind: "creature", size: "big", lane: 0, z: 0.01, hp: 9999, maxHp: 9999 });
      stepGame(game, DT);
      return 50 - game.squad;
    };
    expect(loss(4)).toBe(loss(0) / 2);
  });
});

describe("lane game progress", () => {
  const upgrades = { power: 4, soldiers: 2, shield: 1 };
  const saved = { level: 7, squad: 41, losses: 2, tamed: 120, upgrades, weapon: "blaster" as const };

  it("starts anew when nothing usable is stored, and reads back what was saved", () => {
    for (const value of [null, "", [], 7, { level: -2, squad: "many", upgrades: 3 }]) {
      expect(parseLaneProgress(value)).toEqual(FIRST_LANE_PROGRESS);
    }
    expect(parseLaneProgress(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("goes on with the squad after a win and counts the losses in a row", () => {
    const result = { level: 7, reached: 0.5, tamed: 9, staying: 55 };
    const lost = finishLevel(saved, { ...result, won: false });
    expect(lost.progress).toEqual({ ...saved, losses: 3, tamed: 129 });
    expect(lost.reward).toEqual(roundReward(7, false, 0.5, 2));
    const won = finishLevel(saved, { ...result, won: true });
    expect(won.progress).toEqual({ ...saved, level: 8, squad: 55, losses: 0, tamed: 129 });
    expect(won.reward).toEqual(roundReward(7, true, 1));
  });

  it("still pays for a level that was passed on another device in the meantime, without going back", () => {
    const late = finishLevel(saved, { level: 5, won: true, reached: 1, tamed: 3, staying: 12 });
    expect(late.progress).toEqual({ ...saved, tamed: 123 });
    expect(late.reward).toEqual(roundReward(5, true, 1));
  });

  it("starts over from level 1 and keeps only the weapon", () => {
    expect(startOver(saved)).toEqual({ ...FIRST_LANE_PROGRESS, weapon: "blaster" });
  });
});
