import { LaneGameLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";

export const dynamic = "force-dynamic";

export default async function CreaturesPage() {
  const playerId = await requireVillager();
  return <LaneGameLoader player={{ id: playerId, games: await gamesOf(playerId) }} />;
}
