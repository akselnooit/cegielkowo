import { parseLook } from "@/lib/avatar";
import { isBuildingId, isPlot } from "@/lib/village";
import { problemWith, tidyName } from "@/lib/village-name";
import { isCount } from "@/lib/values";
import { Refusal, act, answer } from "@/server/api";
import {
  chooseBuilding,
  collectAt,
  foundVillage,
  homeOf,
  layBricks,
  markPlaying,
  renameVillage,
  saveLook,
} from "@/server/villages";

const MOST_BRICKS_AT_ONCE = 2000;

/** The village of the player. */
export async function GET() {
  return answer(async (playerId) => ({ home: await homeOf(playerId) }));
}

export async function POST(request: Request) {
  return act(request, async (playerId, { action, name: raw, look: dressed, plot, building, bricks }) => {
    if (action === "found" || action === "rename") {
      const name = tidyName(typeof raw === "string" ? raw : "");
      const problem = problemWith(name);
      if (problem) throw new Refusal(400, problem);
      const done = await (action === "found" ? foundVillage(playerId, name) : renameVillage(playerId, name));
      if (done === "taken") throw new Refusal(409, "taken");
      return { home: await homeOf(playerId) };
    }
    if (action === "dress") {
      const look = parseLook(dressed);
      if (!look) throw new Refusal(400, "invalid");
      await saveLook(playerId, look);
      return { home: await homeOf(playerId) };
    }
    if (action === "playing") return { home: await markPlaying(playerId) };

    if (!isPlot(plot)) throw new Refusal(400, "invalid");
    const change =
      action === "build" && isBuildingId(building)
        ? await chooseBuilding(playerId, plot, building)
        : action === "lay" && isCount(bricks, 1, MOST_BRICKS_AT_ONCE)
          ? await layBricks(playerId, plot, bricks)
          : action === "collect"
            ? await collectAt(playerId, plot)
            : null;
    if (!change) throw new Refusal(400, "invalid");
    return change;
  });
}
