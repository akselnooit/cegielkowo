import { bringsAnything, parseMoveIn } from "@/lib/move-in";
import { Refusal, act } from "@/server/api";
import { moveIn } from "@/server/players";

/** Takes over what a device has kept from the app the games lived in before. */
export async function POST(request: Request) {
  return act(request, async (playerId, { luggage, withVillage }) => {
    const brought = parseMoveIn(luggage);
    if (!brought || !bringsAnything(brought)) throw new Refusal(400, "invalid");
    if (!(await moveIn(playerId, brought, withVillage === true))) throw new Refusal(409, "used");
    return {};
  });
}
