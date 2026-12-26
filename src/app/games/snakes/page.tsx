import { SnakeGameLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";

export const dynamic = "force-dynamic";

export default async function SnakesPage() {
  const playerId = await requireVillager();
  return <SnakeGameLoader player={{ id: playerId, games: await gamesOf(playerId) }} />;
}
