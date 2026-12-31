import { WelcomeLoader } from "@/components/game-loaders";
import { randomLook } from "@/lib/avatar";
import { requireVillager } from "@/server/auth/session";
import { isWelcomed } from "@/server/players";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The creatures tell what the game is about: once by themselves, and again for whoever wants to hear it. */
export default async function WelcomePage() {
  const playerId = await requireVillager();
  const [home, isAgain] = await Promise.all([homeOf(playerId), isWelcomed(playerId)]);
  const { id, name, look } = home!;
  return <WelcomeLoader player={playerId} star={{ name, look: look ?? randomLook(id) }} isAgain={isAgain} />;
}
