import { isCount } from "@/lib/values";
import { Refusal, act, answer } from "@/server/api";
import { homeOf, neighboursOf, setTrade } from "@/server/villages";

const MOST_VILLAGES = 2 ** 31 - 1;

/** The villages around the one of the player, and one more that somebody wants to see. */
export async function GET(request: Request) {
  const wanted = Number(new URL(request.url).searchParams.get("village"));
  return answer(async (playerId) => ({
    neighbours: await neighboursOf(playerId, isCount(wanted, 1, MOST_VILLAGES) ? wanted : null),
  }));
}

/** Starts or ends the trade with another village. */
export async function POST(request: Request) {
  return act(request, async (playerId, { village, trade }) => {
    if (!isCount(village, 1, MOST_VILLAGES) || typeof trade !== "boolean") throw new Refusal(400, "invalid");
    if (!(await setTrade(playerId, village, trade))) throw new Refusal(409, "no-market");
    return { home: await homeOf(playerId), neighbours: await neighboursOf(playerId) };
  });
}
