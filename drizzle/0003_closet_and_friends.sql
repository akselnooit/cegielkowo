ALTER TABLE "players" ADD COLUMN "closet" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "invite_code" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "friends" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "gifts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_invite_code_unique" UNIQUE("invite_code");