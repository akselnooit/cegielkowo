import { isMaterial } from "@/lib/cave-blocks";
import { parseEdits } from "@/lib/cave-edits";
import { CHUNK_COUNT } from "@/lib/cave-grid";
import { parseFlag } from "@/lib/cave-kit";
import { isCount } from "@/lib/values";
import { Refusal, act, answer } from "@/server/api";
import { buyBlocks, changesIn, editCave, plantFlag } from "@/server/cave";
import { liveCave } from "@/server/live";

/** More than anybody sees at once. */
const MOST_CHUNKS = 100;

/** What the players have changed in some chunks of the cave: `?chunks=1225,1226`. */
export async function GET(request: Request) {
  const wanted = new URL(request.url).searchParams.get("chunks") ?? "";
  const chunks = /^\d+(,\d+)*$/.test(wanted) ? wanted.split(",").map(Number) : [];
  const isFine = chunks.length > 0 && chunks.length <= MOST_CHUNKS && chunks.every((chunk) => isCount(chunk, 0, CHUNK_COUNT - 1));
  return answer(async (playerId) => {
    if (!isFine) throw new Refusal(400, "invalid");
    return changesIn(playerId, chunks);
  });
}

/** Digs and builds, buys a pack of blocks, or puts the flag of the player somewhere else. */
export async function POST(request: Request) {
  return act(request, async (playerId, { seat, edits: wanted, buy, flag: place }) => {
    if (buy !== undefined) {
      if (!isMaterial(buy)) throw new Refusal(400, "invalid");
      const { version, bought } = await buyBlocks(playerId, buy);
      if (!bought) throw new Refusal(409, "too-expensive");
      return { version, ...bought };
    }
    if (place !== undefined) {
      const flag = parseFlag(place);
      if (!flag) throw new Refusal(400, "invalid");
      return plantFlag(playerId, flag);
    }

    const edits = parseEdits(wanted);
    if (typeof seat !== "string" || !edits) throw new Refusal(400, "invalid");
    const reach = liveCave().reachOf(seat, playerId, edits.length);
    if (reach === "gone") throw new Refusal(410, reach);
    if (reach === "busy") throw new Refusal(429, reach);
    const { version, kit, places, changed, returned } = await editCave(playerId, edits, reach);
    liveCave().tellEdits(seat, version, changed);
    for (const owner of returned) liveCave().tellKit(owner.playerId, version, owner.kit);
    return { version, kit, places };
  });
}
