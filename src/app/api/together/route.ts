import { isTogetherGame, type TogetherMessage } from "@/lib/together";
import { bodyOf, isFromHere, json } from "@/server/api";
import { currentPlayer } from "@/server/auth/session";
import { eventStream } from "@/server/event-stream";
import { gameRooms } from "@/server/live";
import { visitorOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** Sits down with a few others who play the same game, and hears what they do. */
export async function GET(request: Request) {
  const game = new URL(request.url).searchParams.get("game");
  if (!isTogetherGame(game)) return json({ error: "invalid" }, 400);
  const playerId = await currentPlayer();
  const visitor = playerId === null ? null : await visitorOf(playerId);
  if (playerId === null || !visitor) return json({ error: "signed-out" }, 401);
  return eventStream<TogetherMessage>(request, (send) => gameRooms().join(playerId, visitor, game, send));
}

/** Shows the others where one is in the game. As in the world, the key of the seat is proof enough. */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const { seat, sight } = await bodyOf(request);
  if (typeof seat !== "string") return json({ error: "invalid" }, 400);
  const heard = gameRooms().hear(seat, sight);
  if (heard === "heard") return json({});
  return heard === "gone" ? json({ error: "gone" }, 410) : json({ error: "invalid" }, 400);
}
