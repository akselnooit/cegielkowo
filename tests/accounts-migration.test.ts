import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** The steps of one migration, in the order in which they are run. */
const stepsOf = (file: string) => fs.readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint");
const THIS = "0008_accounts_and_visits.sql";

/** A database of its own, as it was when every account had exactly one player. */
const client = new PGlite();
const rows = async (query: string) => (await client.query<Record<string, unknown>>(query)).rows;

beforeAll(async () => {
  const before = fs.readdirSync("drizzle").filter((file) => file.endsWith(".sql") && file < THIS).sort();
  for (const file of before) for (const step of stepsOf(file)) await client.exec(step);
  await client.exec("INSERT INTO players (telegram_id, gold, bricks) VALUES ('77', 70, 30), ('55', 5, 3), ('66', 6, 1)");
  await client.exec("DELETE FROM players WHERE telegram_id = '55'");
  await client.exec("INSERT INTO villages (owner_id, name, name_key, slot) VALUES (1, 'Polana', 'polana', 1), (3, 'Dolina', 'dolina', 2)");
  await client.exec("INSERT INTO sessions (key_hash, player_id) VALUES ('phone', 1), ('tablet', 1), ('other', 3)");
  await client.exec("BEGIN");
  for (const step of stepsOf(THIS)) await client.exec(step);
  await client.exec("COMMIT");
});
afterAll(() => client.close());

describe("accounts with several players", () => {
  it("begin with everybody as they were, each on their own account and still signed in", async () => {
    const players = await rows(
      "SELECT p.id, a.telegram_id, p.gold, p.bricks, p.welcomed, v.name FROM players p JOIN accounts a ON a.id = p.account_id JOIN villages v ON v.owner_id = p.id ORDER BY p.id"
    );
    expect(players).toEqual([
      { id: 1, telegram_id: "77", gold: 70, bricks: 30, welcomed: false, name: "Polana" },
      { id: 3, telegram_id: "66", gold: 6, bricks: 1, welcomed: false, name: "Dolina" },
    ]);
    const sessions = await rows(
      "SELECT s.key_hash, s.player_id, a.telegram_id FROM sessions s JOIN accounts a ON a.id = s.account_id ORDER BY s.key_hash"
    );
    expect(sessions).toEqual([
      { key_hash: "other", player_id: 3, telegram_id: "66" },
      { key_hash: "phone", player_id: 1, telegram_id: "77" },
      { key_hash: "tablet", player_id: 1, telegram_id: "77" },
    ]);
  });

  it("keep the number of the account in one place only", async () => {
    const places = await rows("SELECT table_name FROM information_schema.columns WHERE column_name = 'telegram_id' ORDER BY table_name");
    expect(places.map(({ table_name }) => table_name)).toEqual(["accounts", "login_requests"]);
  });
});
