import { isCount } from "@/lib/values";
import { Refusal, act, answer, nameFrom } from "@/server/api";
import { currentSession, type Session } from "@/server/auth/session";
import { forgetInvite, invitedBy } from "@/server/invite";
import { addProfile, askGrownUp, endVisit, findProfiles, letIn, playAs } from "@/server/profiles";

const MOST_VILLAGES = 2 ** 31 - 1;
const LONGEST_SEARCH = 24;

async function session(): Promise<Session> {
  const current = await currentSession();
  if (!current) throw new Refusal(401, "signed-out");
  return current;
}

/** Villages of players who usually play on another device, for a child that is a guest here. */
export async function GET(request: Request) {
  const name = (new URL(request.url).searchParams.get("name") ?? "").slice(0, LONGEST_SEARCH);
  return answer(async () => ({ found: await findProfiles((await session()).accountId, name) }));
}

/** Changes who plays on this device: somebody of the family, somebody new, or a guest whom a grown-up lets in. */
export async function POST(request: Request) {
  return act(request, async (_, { action, name, village, answers, isForGood }) => {
    const current = await session();
    if (action === "add") {
      const done = await addProfile(current, nameFrom(name), await invitedBy());
      if (done !== "founded") throw new Refusal(409, done);
      await forgetInvite();
      return {};
    }
    if (!isCount(village, 1, MOST_VILLAGES)) throw new Refusal(400, "invalid");
    if (action === "play") {
      if (!(await playAs(current, village))) throw new Refusal(403, "not-allowed");
      return {};
    }
    if (action === "ask") {
      const quiz = await askGrownUp(current.accountId, village);
      if (quiz === "unknown") throw new Refusal(404, quiz);
      if (quiz === "break") throw new Refusal(429, quiz);
      return { quiz };
    }
    if (action === "let-in" && typeof isForGood === "boolean") {
      if ((await letIn(current, village, answers, isForGood)) === "wrong") throw new Refusal(409, "wrong");
      return {};
    }
    if (action === "end-visit") {
      await endVisit(current.accountId, village);
      return {};
    }
    throw new Refusal(400, "invalid");
  });
}
