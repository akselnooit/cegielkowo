import { isCount } from "@/lib/values";
import { Refusal, act, answer } from "@/server/api";
import { homeOf, neighboursOf, setTrade } from "@/server/villages";

/** The villages around the one of the player. */
export async function GET() {
  return answer(async (playerId) => ({ neighbours: await neighboursOf(playerId) }));
}

/** Starts or ends the trade with another village. */
export async function POST(request: Request) {
  return act(request, async (playerId, { village, trade }) => {
    if (!isCount(village, 1, 2 ** 31 - 1) || typeof trade !== "boolean") throw new Refusal(400, "invalid");
    if (!(await setTrade(playerId, village, trade))) throw new Refusal(409, "no-market");
    return { home: await homeOf(playerId), neighbours: await neighboursOf(playerId) };
  });
}
