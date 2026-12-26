import { Refusal, answer } from "@/server/api";
import { boardFor } from "@/server/board";

/** The board of the heroes. Nobody else learns that it exists. */
export async function GET() {
  return answer(async (playerId) => {
    const board = await boardFor(playerId);
    if (!board) throw new Refusal(404, "no-hero");
    return { board };
  });
}
