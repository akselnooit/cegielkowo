import { parseMove } from "@/lib/games";
import { Refusal, act } from "@/server/api";
import { playMove } from "@/server/players";

/** A finished round, an upgrade that was bought, or a choice in one of the games. */
export async function POST(request: Request) {
  return act(request, async (playerId, { id, move: raw }) => {
    const move = parseMove(raw);
    if (typeof id !== "string" || !/^[\w-]{16,64}$/.test(id) || !move) throw new Refusal(400, "invalid");
    const state = await playMove(playerId, id, move);
    if (!state) throw new Refusal(429, "too-many");
    return { state };
  });
}
