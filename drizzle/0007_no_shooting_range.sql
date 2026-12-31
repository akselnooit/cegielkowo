ALTER TABLE "players" DROP COLUMN "malinka";--> statement-breakpoint
-- The shooting range is gone from every village, and its plot is free again.
DELETE FROM "sites" WHERE "building" = 'range';--> statement-breakpoint
-- So are the snow launchers, which were only of use there.
UPDATE "players" SET "closet" = jsonb_set(
  "closet" #- '{worn,launcher}',
  '{owned}',
  COALESCE(
    (SELECT jsonb_agg(skin ORDER BY place)
      FROM jsonb_array_elements("closet" -> 'owned') WITH ORDINALITY AS bought(skin, place)
      WHERE skin #>> '{}' NOT LIKE 'launcher-%'),
    '[]'::jsonb
  )
) WHERE jsonb_typeof("closet" -> 'owned') = 'array' AND "closet"::text LIKE '%"launcher%';
