import { parseWord, type LiveMessage } from "@/lib/live";
import { bodyOf, isFromHere, json } from "@/server/api";
import { currentPlayer } from "@/server/auth/session";
import { eventStream } from "@/server/event-stream";
import { liveWorld } from "@/server/live";
import { visitorOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** A device listens to what happens in the world, for as long as the page is open. */
export async function GET(request: Request) {
  const playerId = await currentPlayer();
  const visitor = playerId === null ? null : await visitorOf(playerId);
  if (playerId === null || !visitor) return json({ error: "signed-out" }, 401);
  const { village, name, look } = visitor;
  return eventStream<LiveMessage>(request, (send) => liveWorld().join(playerId, { village, name, look }, send));
}

/**
 * A device tells where its figure is or what it does. The key of its seat is proof enough, so that a step
 * costs no look into the database.
 */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const body = await bodyOf(request);
  const word = parseWord(body);
  if (typeof body.seat !== "string" || !word) return json({ error: "invalid" }, 400);
  return liveWorld().hear(body.seat, word) ? json({}) : json({ error: "gone" }, 410);
}
