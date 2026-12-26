import { CarGameLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";

export const dynamic = "force-dynamic";

export default async function CarsPage() {
  const playerId = await requireVillager();
  return <CarGameLoader player={{ id: playerId, games: await gamesOf(playerId) }} />;
}
