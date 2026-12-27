import { agePasses } from "@/server/age-pass";
import { Refusal, act, answer } from "@/server/api";
import { currentDevice } from "@/server/auth/session";
import { liveMalinka } from "@/server/live";

export const dynamic = "force-dynamic";

/** Why the line to the match does not open: a browser does not tell a page what the server has answered there. */
export async function GET() {
  return answer(async () => ({ pass: agePasses().stateOf((await currentDevice())!.device), isFull: liveMalinka().isFull }));
}

/**
 * Somebody has said whether they are old enough, or leaves the ski jump and gives the pass back. The day of
 * birth stays on the device; the server hears only yes or no, and keeps even that only in memory.
 */
export async function POST(request: Request) {
  return act(request, async (_, { action, isOldEnough }) => {
    const { device } = (await currentDevice())!;
    if (action === "leave") {
      agePasses().giveBack(device);
      return { pass: agePasses().stateOf(device) };
    }
    if (action !== "age" || typeof isOldEnough !== "boolean") throw new Refusal(400, "invalid");
    return { pass: agePasses().answer(device, isOldEnough) };
  });
}
