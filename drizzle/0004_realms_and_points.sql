ALTER TABLE "players" ADD COLUMN "realm" text DEFAULT 'home' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "points" integer DEFAULT 0 NOT NULL;