import { leaveTo } from "@/components/shared/leave-to";
import { fieldsOf } from "@/lib/values";

/** What came back from the server. Without a status the server was not reached at all. */
export type Answer =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number | null; reason: string };

/** Asks the server something, or tells it something when there is a body. */
export async function ask(path: string, body?: unknown): Promise<Answer> {
  try {
    const response = await fetch(path, {
      cache: "no-store",
      ...(body === undefined
        ? {}
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = fieldsOf(await response.json().catch(() => null));
    if (response.ok) return { ok: true, data };
    // Signed out on another device or after a very long time: back to the door.
    if (response.status === 401) leaveTo("/login");
    return { ok: false, status: response.status, reason: String(data.error ?? "") };
  } catch {
    return { ok: false, status: null, reason: "offline" };
  }
}
