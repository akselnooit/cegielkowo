import { CaveLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { kitOf } from "@/server/cave";
import { gamesOf } from "@/server/players";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The cave below all villages. Everybody digs and builds in the same one. */
export default async function CavePage() {
  const playerId = await requireVillager();
  const [games, home, kit] = await Promise.all([gamesOf(playerId), homeOf(playerId), kitOf(playerId)]);
  return <CaveLoader player={{ id: playerId, games }} home={home!} kit={kit} />;
}
