import { isDevLoginOn } from "@/server/auth/dev-login";
import { bodyOf, isFromHere, json } from "@/server/api";
import { playerWithTelegram, startSession } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { isCount } from "@/lib/values";

/** Signs in as one of a few test players, only on a computer of a developer. */
export async function POST(request: Request) {
  if (!isDevLoginOn()) return json({}, 404);
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  const { player } = await bodyOf(request);
  if (!isCount(player, 1, 9)) return json({ error: "invalid" }, 400);
  await startSession(await playerWithTelegram(await getDb(), `test-${player}`));
  return json({});
}
