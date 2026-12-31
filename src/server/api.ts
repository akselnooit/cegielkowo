import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { OTHER_PLAYER, PLAYER_HEADER } from "@/lib/profiles";
import { fieldsOf } from "@/lib/values";
import { problemWith, tidyName } from "@/lib/village-name";
import { currentPlayer } from "@/server/auth/session";

/** What a request asks for cannot be done, and the player should know why. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly reason: string
  ) {
    super(reason);
  }
}

/** Far more than the biggest honest request. */
const MOST_BYTES = 20_000;

/**
 * The fields of the body of a request. Reading stops at the limit, whatever the request says about its own
 * size, and a body that is too big or not readable counts as empty.
 */
export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let [text, size] = ["", 0];
  while (reader) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MOST_BYTES) {
      await reader.cancel();
      return {};
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return fieldsOf(JSON.parse(text));
  } catch {
    return {};
  }
}

/** The name for a village that somebody has typed, if it is a good one. */
export function nameFrom(typed: unknown): string {
  const name = tidyName(typeof typed === "string" ? typed : "");
  const problem = problemWith(name);
  if (problem) throw new Refusal(400, problem);
  return name;
}

/** Browsers say where a request comes from; other sites may not act in the name of a player. */
export function isFromHere(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Answers a question of a signed-in player. */
export async function answer(work: (playerId: number) => Promise<unknown>): Promise<NextResponse> {
  const playerId = await currentPlayer();
  if (playerId === null) return json({ error: "signed-out" }, 401);
  const meant = (await headers()).get(PLAYER_HEADER);
  if (meant !== null && meant !== String(playerId)) return json({ error: OTHER_PLAYER }, 409);
  return settle(() => work(playerId));
}

/** Does what a signed-in player asks for in the body of a request. */
export async function act(
  request: Request,
  work: (playerId: number, body: Record<string, unknown>) => Promise<unknown>
): Promise<NextResponse> {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  return answer(async (playerId) => work(playerId, await bodyOf(request)));
}

async function settle(work: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return json(await work());
  } catch (error) {
    if (error instanceof Refusal) return json({ error: error.reason }, error.status);
    throw error;
  }
}
