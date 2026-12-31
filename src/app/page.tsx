import { redirect } from "next/navigation";
import { VillageLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf, isWelcomed } from "@/server/players";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The game starts in the village of the player, and for somebody new with a story. */
export default async function VillagePage() {
  const playerId = await requireVillager();
  if (!(await isWelcomed(playerId))) redirect("/welcome");
  const [games, home] = await Promise.all([gamesOf(playerId), homeOf(playerId)]);
  return <VillageLoader player={{ id: playerId, games }} home={home!} />;
}
