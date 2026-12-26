import { pl } from "@/i18n/pl";
import { stepPrice, type BuildingId } from "@/lib/village";
import { nameKey } from "@/lib/village-name";
import type { Db } from "@/server/db";
import * as schema from "@/server/db/schema";

/** The first village: plot, building and finished steps. It shows newcomers what a village can become. */
const FIRST_VILLAGE: [number, BuildingId, number][] = [
  [40, "castle", 5], [41, "market", 5], [39, "fountain", 5], [31, "ferriswheel", 5], [49, "playground", 5],
  [30, "rocket", 4], [32, "lighthouse", 5], [48, "bakery", 4], [50, "petfarm", 5], [29, "school", 4],
  [33, "mill", 4], [38, "pond", 5], [42, "treehouse", 4], [47, "icecream", 5], [51, "brickworks", 4],
  [22, "garden", 5], [21, "trees", 5], [23, "cottage", 3], [58, "garden", 4], [57, "cabin", 3], [59, "trees", 4],
  [20, "trees", 3], [24, "garden", 3], [56, "garden", 5], [60, "mine", 3], [13, "tower", 4], [67, "farm", 4],
];

/** Puts the first village into an empty world, so that even the first player has somebody to trade with. */
export async function seedWorld(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const [village] = await tx
      .insert(schema.villages)
      .values({ name: pl.world.firstVillage, nameKey: nameKey(pl.world.firstVillage), slot: 0 })
      .onConflictDoNothing()
      .returning({ id: schema.villages.id });
    if (!village) return;
    await tx.insert(schema.sites).values(
      FIRST_VILLAGE.map(([plot, building, floor]) => {
        let bricks = 0;
        for (let step = 1; step <= floor; step++) bricks += stepPrice(building, step);
        return { villageId: village.id, plot, building, bricks };
      })
    );
  });
}
