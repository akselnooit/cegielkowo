import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, serial, smallint, text, timestamp } from "drizzle-orm/pg-core";

const moment = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => moment("created_at").notNull().defaultNow();

/** Whoever has signed in. Only the number of the Telegram account is kept, no name and no picture. */
export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  createdAt: createdAt(),
});

/** Somebody who plays. Every child of a family has a village, so an account can have several players. */
export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  gold: integer("gold").notNull().default(0),
  bricks: integer("bricks").notNull().default(0),
  /** How far the player has got in each game; read with the parsers in `src/lib`. */
  creatures: jsonb("creatures").notNull().default({}),
  snakes: jsonb("snakes").notNull().default({}),
  cars: jsonb("cars").notNull().default({}),
  race: jsonb("race").notNull().default({}),
  /** How the figure of the player looks; null until it has been dressed for the first time. */
  look: jsonb("look"),
  /** What the player has bought for gold, and what is in use; read with `src/lib/skins.ts`. */
  closet: jsonb("closet").notNull().default({}),
  /** The code in the link for friends; null until the player asks for it. */
  inviteCode: text("invite_code").unique(),
  /** How many friends came through the link, never who they are, and how many gifts for that still wait. */
  friends: integer("friends").notNull().default(0),
  gifts: integer("gifts").notNull().default(0),
  /** The realm the player is in, see `src/lib/realms.ts`. Others hear of it only when they are there as well. */
  realm: text("realm").notNull().default("home"),
  /** Won in fights. They never go away, also when the player leaves the heroes. */
  points: integer("points").notNull().default(0),
  /** The bag and the flag of the player in the cave, see `src/lib/cave-kit.ts`; null until the first visit. */
  cave: jsonb("cave"),
  /** Whether the creatures have already told the player what the game is about. */
  welcomed: boolean("welcomed").notNull().default(false),
  createdAt: createdAt(),
});

/** Devices that are signed in. The cookie holds a random key, the database only its hash. */
export const sessions = pgTable("sessions", {
  keyHash: text("key_hash").primaryKey(),
  /** Whose device it is, and who plays on it right now. */
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  playerId: integer("player_id")
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** Players of other accounts who may play here as well, because a grown-up has said so, see `src/lib/profiles.ts`. */
export const visits = pgTable(
  "visits",
  {
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** Until when; null for good. */
    until: moment("until"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.playerId] })]
);

/** The questions a grown-up has to answer before a player of another account may play here. One at a time. */
export const quizzes = pgTable("quizzes", {
  accountId: integer("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  /** Who wants to play. */
  playerId: integer("player_id")
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  /** See `src/lib/quiz.ts`; null once they were answered, rightly or not. */
  questions: jsonb("questions"),
  /** Wrong answers in a row. */
  misses: integer("misses").notNull().default(0),
  changedAt: moment("changed_at").notNull().defaultNow(),
});

/** A device that waits for its owner to say yes in Telegram. */
export const loginRequests = pgTable("login_requests", {
  id: text("id").primaryKey(),
  /** Only the device that asked knows the key and can pick up the answer. */
  keyHash: text("key_hash").notNull(),
  /** Pictures shown on both sides, so that nobody says yes to the device of somebody else. */
  signs: text("signs").notNull(),
  answer: text("answer", { enum: ["yes", "no"] }),
  telegramId: text("telegram_id"),
  createdAt: createdAt(),
});

/** Every player has one village. The one without an owner belongs to the game and trades with everybody. */
export const villages = pgTable("villages", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id")
    .unique()
    .references(() => players.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  nameKey: text("name_key").notNull().unique(),
  /** The place in the world, counted in a spiral around the first village. */
  slot: integer("slot").notNull().unique(),
  /** The book of the market, see `src/lib/trade.ts`. */
  tradeEarned: bigint("trade_earned", { mode: "number" }).notNull().default(0),
  tradeTaken: integer("trade_taken").notNull().default(0),
  tradeSettledAt: moment("trade_settled_at").notNull().defaultNow(),
  /** The last sign of life of the owner. */
  seenAt: moment("seen_at").notNull().defaultNow(),
  createdAt: createdAt(),
});

/** What stands on each plot of a village; free plots have no row. */
export const sites = pgTable(
  "sites",
  {
    villageId: integer("village_id")
      .notNull()
      .references(() => villages.id, { onDelete: "cascade" }),
    plot: integer("plot").notNull(),
    building: text("building").notNull(),
    bricks: integer("bricks").notNull().default(0),
    /** Since when the creatures have been filling the store of the building. */
    gatheringSince: moment("gathering_since").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.villageId, table.plot] })]
);

/** Two villages that trade; the one with the smaller number comes first. */
export const trades = pgTable(
  "trades",
  {
    firstId: integer("first_id")
      .notNull()
      .references(() => villages.id, { onDelete: "cascade" }),
    secondId: integer("second_id")
      .notNull()
      .references(() => villages.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.firstId, table.secondId] }), index("idx_trades_second").on(table.secondId)]
);

/**
 * What players have changed in the cave. Everything else there follows from `src/lib/cave-ground.ts`, so a
 * place that is as it was in the beginning has no row.
 */
export const caveBlocks = pgTable(
  "cave_blocks",
  {
    /** The number of the block and of its chunk, see `src/lib/cave-grid.ts`. */
    place: integer("place").primaryKey(),
    chunk: integer("chunk").notNull(),
    /** What is there now, see `src/lib/cave-blocks.ts`; 0 where something was dug out. */
    block: smallint("block").notNull(),
    /** Whoever has built it gets it back when somebody else takes it away. */
    ownerId: integer("owner_id").references(() => players.id, { onDelete: "set null" }),
  },
  (table) => [index("idx_cave_blocks_chunk").on(table.chunk)]
);

/** Moves already played. A device repeats a move until it gets an answer, and it must not count twice. */
export const moves = pgTable(
  "moves",
  {
    id: text("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    game: text("game").notNull(),
    action: text("action").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("idx_moves_player").on(table.playerId, table.createdAt)]
);
