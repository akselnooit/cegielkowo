import { cookies } from "next/headers";
import { isInviteCode } from "@/lib/friends";
import { cookieOptions } from "@/server/auth/session";
import { INVITE_COOKIE, INVITE_SECONDS } from "@/server/invite";

/** A friend opens the link of a player: the device remembers the code, and the game begins at its door. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (isInviteCode(code)) (await cookies()).set(INVITE_COOKIE, code, cookieOptions(INVITE_SECONDS));
  // Without a host, because behind a proxy the server does not know its own name.
  return new Response(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store" } });
}
