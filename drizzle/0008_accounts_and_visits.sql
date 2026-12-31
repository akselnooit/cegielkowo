CREATE TABLE "accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"telegram_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_telegram_id_unique" UNIQUE("telegram_id")
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"account_id" integer PRIMARY KEY NOT NULL,
	"player_id" integer NOT NULL,
	"questions" jsonb,
	"misses" integer DEFAULT 0 NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"account_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visits_account_id_player_id_pk" PRIMARY KEY("account_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "account_id" integer;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "welcomed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "account_id" integer;--> statement-breakpoint
-- Everybody who plays already becomes the first player of an account of their own, and stays signed in.
INSERT INTO "accounts" ("telegram_id", "created_at") SELECT "telegram_id", "created_at" FROM "players" ORDER BY "id";--> statement-breakpoint
UPDATE "players" SET "account_id" = "accounts"."id" FROM "accounts" WHERE "accounts"."telegram_id" = "players"."telegram_id";--> statement-breakpoint
UPDATE "sessions" SET "account_id" = "players"."account_id" FROM "players" WHERE "players"."id" = "sessions"."player_id";--> statement-breakpoint
ALTER TABLE "players" ALTER COLUMN "account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ALTER COLUMN "account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" DROP CONSTRAINT "players_telegram_id_unique";--> statement-breakpoint
ALTER TABLE "players" DROP COLUMN "telegram_id";