import { cookies } from "next/headers";
import { isInviteCode } from "@/lib/friends";

/** Remembers on the device of a friend through whose link they came, until their village is founded. */
export const INVITE_COOKIE = "cegielkowo_invite";
export const INVITE_SECONDS = 60 * 60 * 24 * 30;

/** The code of the link this device has come through, if there is one. */
export async function invitedBy(): Promise<string | null> {
  const code = (await cookies()).get(INVITE_COOKIE)?.value;
  return isInviteCode(code) ? code : null;
}

/** A link counts for one village. */
export async function forgetInvite(): Promise<void> {
  (await cookies()).delete(INVITE_COOKIE);
}
