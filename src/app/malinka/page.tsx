import { MalinkaLoader } from "@/components/game-loaders";
import { agePasses } from "@/server/age-pass";
import { currentDevice, requireVillager } from "@/server/auth/session";
import { gamesOf } from "@/server/players";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** Behind the shooting range: a match on the ski jump, for everybody who is old enough. */
export default async function MalinkaPage() {
  const playerId = await requireVillager();
  const [games, home, here] = await Promise.all([gamesOf(playerId), homeOf(playerId), currentDevice()]);
  return <MalinkaLoader player={{ id: playerId, games }} home={home!} pass={agePasses().stateOf(here!.device)} />;
}
