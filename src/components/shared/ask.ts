import { leaveTo } from "@/components/shared/leave-to";
import { OTHER_PLAYER, PLAYER_HEADER } from "@/lib/profiles";
import { fieldsOf } from "@/lib/values";

/** What came back from the server. Without a status the server was not reached at all. */
export type Answer =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number | null; reason: string };

/** For whom this page was opened, once that is known. */
let player: number | null = null;

export function askFor(playerId: number): void {
  player = playerId;
}

/** Asks the server something, or tells it something when there is a body. */
export async function ask(path: string, body?: unknown): Promise<Answer> {
  const headers: Record<string, string> = player === null ? {} : { [PLAYER_HEADER]: String(player) };
  try {
    const response = await fetch(path, {
      cache: "no-store",
      ...(body === undefined
        ? { headers }
        : { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = fieldsOf(await response.json().catch(() => null));
    if (response.ok) return { ok: true, data };
    // Signed out on another device or after a very long time: back to the door.
    if (response.status === 401) leaveTo("/login");
    const reason = String(data.error ?? "");
    // Somebody else plays here now, in another tab or because a visit is over. The page begins anew for them.
    if (reason === OTHER_PLAYER) leaveTo("/");
    return { ok: false, status: response.status, reason };
  } catch {
    return { ok: false, status: null, reason: "offline" };
  }
}
