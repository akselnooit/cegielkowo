import { parseLook } from "@/lib/avatar";
import { isRealm } from "@/lib/realms";
import { isBuildingId, isPlot } from "@/lib/village";
import { isCount } from "@/lib/values";
import { Refusal, act, answer, nameFrom } from "@/server/api";
import { forgetInvite, invitedBy } from "@/server/invite";
import { markWelcomed } from "@/server/players";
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
      const name = nameFrom(raw);
      const done = await (action === "found" ? foundVillage(playerId, name, await invitedBy()) : renameVillage(playerId, name));
      if (done === "taken") throw new Refusal(409, "taken");
      await forgetInvite();
      return { home: await homeOf(playerId) };
    }
    if (action === "dress") {
      const look = parseLook(dressed);
      if (!look) throw new Refusal(400, "invalid");
      if (!(await saveLook(playerId, look))) throw new Refusal(409, "not-bought");
      return { home: await homeOf(playerId) };
    }
    if (action === "welcomed") {
      await markWelcomed(playerId);
      return {};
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
