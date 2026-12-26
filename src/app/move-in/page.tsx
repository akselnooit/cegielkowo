import { MoveInLoader } from "@/components/door/move-in-loader";
import { currentPlayer } from "@/server/auth/session";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/**
 * The old app sends its players here with their things behind the # of the address. The things stay on the
 * device until the player has signed in and named a village.
 */
export default async function MoveInPage() {
  const playerId = await currentPlayer();
  const home = playerId === null ? null : await homeOf(playerId);
  const isEmpty = home?.village.every(({ bricks }) => bricks === 0) ?? true;
  return <MoveInLoader next={playerId === null ? "/login" : home ? null : "/start"} canPlaceVillage={isEmpty} />;
}
