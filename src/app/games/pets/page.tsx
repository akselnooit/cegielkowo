import { PetGameLoader } from "@/components/game-loaders";
import { requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";

export const dynamic = "force-dynamic";

export default async function PetsPage() {
  const playerId = await requireVillager();
  return <PetGameLoader player={{ id: playerId, games: await gamesOf(playerId) }} />;
}
