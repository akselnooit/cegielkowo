import { parseCaveWord, type LiveMessage } from "@/lib/live";
import { bodyOf, isFromHere, json } from "@/server/api";
import { currentPlayer } from "@/server/auth/session";
import { eventStream } from "@/server/event-stream";
import { liveCave } from "@/server/live";
import { visitorOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** A device in the cave hears who else is there and what they dig and build. */
export async function GET(request: Request) {
  const playerId = await currentPlayer();
  const visitor = playerId === null ? null : await visitorOf(playerId);
  if (playerId === null || !visitor) return json({ error: "signed-out" }, 401);
  return eventStream<LiveMessage>(request, (send) => liveCave().join(playerId, visitor, send));
}

/** Where somebody is in the cave and what they do. As in the world, the key of the seat is proof enough. */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const body = await bodyOf(request);
  const word = parseCaveWord(body);
  if (typeof body.seat !== "string" || !word) return json({ error: "invalid" }, 400);
  return liveCave().hear(body.seat, word) ? json({}) : json({ error: "gone" }, 410);
}
