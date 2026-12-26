import { VillageLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The game starts in the village of the player. */
export default async function VillagePage() {
  const playerId = await requireVillager();
  const [games, home] = await Promise.all([gamesOf(playerId), homeOf(playerId)]);
  return <VillageLoader player={{ id: playerId, games }} home={home!} />;
}
