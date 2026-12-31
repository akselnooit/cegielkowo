import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIRST_WORN, parseCloset } from "@/lib/skins";
import { isBuildingId } from "@/lib/village";

/** The steps of one migration, in the order in which they are run. */
const stepsOf = (file: string) => fs.readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint");
const LAST = "0007_no_shooting_range.sql";

/** A database of its own, as it was before the shooting range went away. */
const client = new PGlite();
const rows = async (query: string) => (await client.query<Record<string, unknown>>(query)).rows;

beforeAll(async () => {
  const before = fs.readdirSync("drizzle").filter((file) => file.endsWith(".sql") && file < LAST).sort();
  for (const file of before) for (const step of stepsOf(file)) await client.exec(step);
  const closets = [
    { owned: ["snake-candy", "launcher-ice", "hat-crown", "launcher-gold"], worn: { ...FIRST_WORN, snake: "snake-candy", launcher: "launcher-ice" } },
    { owned: ["car-taxi"], worn: { ...FIRST_WORN, car: "car-taxi" } },
    {},
  ];
  for (const [i, closet] of closets.entries()) {
    await client.query("INSERT INTO players (telegram_id, gold, bricks, closet) VALUES ($1, 70, 30, $2)", [`${i}`, JSON.stringify(closet)]);
    await client.query("INSERT INTO villages (owner_id, name, name_key, slot) VALUES ($1, $2, $2, $1)", [i + 1, `Wioska ${i}`]);
  }
  await client.exec("INSERT INTO sites (village_id, plot, building, bricks) VALUES (1, 3, 'range', 300), (1, 4, 'mine', 15), (2, 3, 'range', 0), (2, 9, 'barracks', 100)");
  for (const step of stepsOf(LAST)) await client.exec(step);
});
afterAll(() => client.close());

describe("the end of the shooting range", () => {
  it("takes it out of every village and leaves everything else there", async () => {
    expect(isBuildingId("range")).toBe(false);
    expect(await rows("SELECT village_id, plot, building, bricks FROM sites ORDER BY village_id, plot")).toEqual([
      { village_id: 1, plot: 4, building: "mine", bricks: 15 },
      { village_id: 2, plot: 9, building: "barracks", bricks: 100 },
    ]);
  });

  it("takes the launchers out of the closets and nothing else from anybody", async () => {
    const players = await rows("SELECT * FROM players ORDER BY id");
    expect(players.map(({ closet }) => closet)).toEqual([
      { owned: ["snake-candy", "hat-crown"], worn: { ...FIRST_WORN, snake: "snake-candy" } },
      { owned: ["car-taxi"], worn: { ...FIRST_WORN, car: "car-taxi" } },
      {},
    ]);
    expect(parseCloset(players[0].closet).worn.snake).toBe("snake-candy");
    for (const player of players) {
      expect(player).toMatchObject({ gold: 70, bricks: 30 });
      expect(player).not.toHaveProperty("malinka");
    }
  });
});
