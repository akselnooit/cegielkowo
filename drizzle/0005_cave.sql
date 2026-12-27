CREATE TABLE "cave_blocks" (
	"place" integer PRIMARY KEY NOT NULL,
	"chunk" integer NOT NULL,
	"block" smallint NOT NULL,
	"owner_id" integer
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "cave" jsonb;--> statement-breakpoint
ALTER TABLE "cave_blocks" ADD CONSTRAINT "cave_blocks_owner_id_players_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_cave_blocks_chunk" ON "cave_blocks" USING btree ("chunk");