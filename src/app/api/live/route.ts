import { randomLook } from "@/lib/avatar";
import { parseWord } from "@/lib/live";
import { fieldsOf } from "@/lib/values";
import { isFromHere, json } from "@/server/api";
import { currentPlayer } from "@/server/auth/session";
import { liveWorld } from "@/server/live";
import { homeOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** Often enough that no router on the way takes the silence for the end. */
const HEARTBEAT = 20_000;

/** A device listens to what happens in the world, for as long as the page is open. */
export async function GET(request: Request) {
  const playerId = await currentPlayer();
  const home = playerId === null ? null : await homeOf(playerId);
  if (playerId === null || !home) return json({ error: "signed-out" }, 401);
  const visitor = { village: home.id, name: home.name, look: home.look ?? randomLook(home.id) };

  const encoder = new TextEncoder();
  let leave = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          // The page was closed a moment ago.
          leave();
        }
      };
      const heartbeat = setInterval(() => write(": here\n\n"), HEARTBEAT);
      const seat = liveWorld().join(playerId, visitor, (message) => write(`data: ${JSON.stringify(message)}\n\n`));
      leave = () => {
        clearInterval(heartbeat);
        seat?.leave();
      };
      const end = () => {
        leave();
        try {
          controller.close();
        } catch {
          // Closed already.
        }
      };
      if (!seat) end();
      request.signal.addEventListener("abort", end);
    },
    cancel: () => leave(),
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      // Packing the stream would hold everything back until there is enough to pack.
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

/**
 * A device tells where its figure is or what it does. The key of its seat is proof enough, so that a step
 * costs no look into the database.
 */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const body = fieldsOf(await request.json().catch(() => null));
  const word = parseWord(body);
  if (typeof body.seat !== "string" || !word) return json({ error: "invalid" }, 400);
  return liveWorld().hear(body.seat, word) ? json({}) : json({ error: "gone" }, 410);
}
