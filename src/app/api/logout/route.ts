import { isFromHere, json } from "@/server/api";
import { endSession } from "@/server/auth/session";

export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  await endSession();
  return json({});
}
