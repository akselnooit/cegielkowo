import { cookies } from "next/headers";
import { parseLook } from "@/lib/avatar";
import { isInviteCode } from "@/lib/friends";
import { isRealm } from "@/lib/realms";
import { isBuildingId, isPlot } from "@/lib/village";
import { problemWith, tidyName } from "@/lib/village-name";
import { isCount } from "@/lib/values";
import { Refusal, act, answer } from "@/server/api";
import { INVITE_COOKIE } from "@/server/invite";
import {
  chooseBuilding,
  collectAt,
  foundVillage,
  homeOf,
  layBricks,
  markPlaying,
  moveToRealm,
  openGifts,
  renameVillage,
  saveLook,
  sellBuilding,
} from "@/server/villages";

const MOST_BRICKS_AT_ONCE = 2000;

/** The village of the player. */
export async function GET() {
  return answer(async (playerId) => ({ home: await homeOf(playerId) }));
}

export async function POST(request: Request) {
  return act(request, async (playerId, { action, name: raw, look: dressed, plot, building, bricks, realm }) => {
    if (action === "found" || action === "rename") {
      const name = tidyName(typeof raw === "string" ? raw : "");
      const problem = problemWith(name);
      if (problem) throw new Refusal(400, problem);
      const jar = await cookies();
      const invited = jar.get(INVITE_COOKIE)?.value;
      const done = await (action === "found"
        ? foundVillage(playerId, name, isInviteCode(invited) ? invited : null)
        : renameVillage(playerId, name));
      if (done === "taken") throw new Refusal(409, "taken");
      if (invited) jar.delete(INVITE_COOKIE);
      return { home: await homeOf(playerId) };
    }
    if (action === "dress") {
      const look = parseLook(dressed);
      if (!look) throw new Refusal(400, "invalid");
      if (!(await saveLook(playerId, look))) throw new Refusal(409, "not-bought");
      return { home: await homeOf(playerId) };
    }
    if (action === "playing") return { home: await markPlaying(playerId) };
    if (action === "unwrap") return openGifts(playerId);
    if (action === "move" && isRealm(realm)) {
      const change = await moveToRealm(playerId, realm);
      if (change?.home.realm !== realm) throw new Refusal(409, "no-gate");
      return change;
    }

    if (!isPlot(plot)) throw new Refusal(400, "invalid");
    const change =
      action === "build" && isBuildingId(building)
        ? await chooseBuilding(playerId, plot, building)
        : action === "lay" && isCount(bricks, 1, MOST_BRICKS_AT_ONCE)
          ? await layBricks(playerId, plot, bricks)
          : action === "collect"
            ? await collectAt(playerId, plot)
            : action === "sell" && isBuildingId(building)
              ? await sellBuilding(playerId, plot, building)
              : null;
    if (!change) throw new Refusal(400, "invalid");
    return change;
  });
}
