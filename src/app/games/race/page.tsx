import { RaceGameLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";

export const dynamic = "force-dynamic";

export default async function RacePage() {
  const playerId = await requireVillager();
  return <RaceGameLoader player={{ id: playerId, games: await gamesOf(playerId) }} />;
}
