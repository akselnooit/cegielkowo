import { parseHillWord, type HillMessage } from "@/lib/malinka-words";
import { agePasses } from "@/server/age-pass";
import { bodyOf, isFromHere, json } from "@/server/api";
import { currentDevice } from "@/server/auth/session";
import { eventStream } from "@/server/event-stream";
import { liveMalinka } from "@/server/live";
import { hillBest, hillRecordOf } from "@/server/malinka";
import { visitorOf } from "@/server/villages";

export const dynamic = "force-dynamic";

/** Takes a place in a match. Only a device whose player has said that they are old enough gets one. */
export async function GET(request: Request) {
  const here = await currentDevice();
  const visitor = here && (await visitorOf(here.playerId));
  if (!here || !visitor) return json({ error: "signed-out" }, 401);
  const { playerId, device } = here;
  if (agePasses().stateOf(device) !== "open") return json({ error: "age" }, 403);
  if (liveMalinka().isFull) return json({ error: "full" }, 503);
  const [record, best] = await Promise.all([hillRecordOf(playerId), hillBest()]);
  return eventStream<HillMessage>(request, (send) =>
    liveMalinka().join(playerId, visitor, record, best, send, () => agePasses().keep(device))
  );
}

/** What somebody does in the match. As everywhere, the key of the seat is proof enough. */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const body = await bodyOf(request);
  const word = parseHillWord(body);
  if (typeof body.seat !== "string" || !word) return json({ error: "invalid" }, 400);
  return liveMalinka().hear(body.seat, word) ? json({}) : json({ error: "gone" }, 410);
}
