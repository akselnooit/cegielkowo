import { cookies } from "next/headers";
import { renderSVG } from "uqr";
import { isFromHere, json } from "@/server/api";
import { REQUEST_SECONDS, pickUpLogin, requestLogin } from "@/server/auth/login-requests";
import { cookieOptions, startSession } from "@/server/auth/session";
import { botName, isBotReady } from "@/server/auth/telegram";
import { isTooEager } from "@/server/patience";
import { isShared } from "@/server/profiles";

const REQUEST_COOKIE = "cegielkowo_login";

/** A device wants to sign in: it gets a link to the bot, the same link as a QR code, and three pictures. */
export async function POST(request: Request) {
  if (!isFromHere(request)) return json({ error: "foreign" }, 403);
  if (!isBotReady()) return json({ error: "not-ready" }, 503);
  if (isTooEager(request)) return json({ error: "too-many" }, 429);
  const bot = await botName();
  const { id, key, signs } = await requestLogin();
  const link = `https://t.me/${bot}?start=${id}`;
  (await cookies()).set(REQUEST_COOKIE, `${id}.${key}`, cookieOptions(REQUEST_SECONDS));
  return json({ link, signs, qr: renderSVG(link, { border: 2 }) });
}

/** The device asks whether somebody has said yes. */
export async function GET() {
  const jar = await cookies();
  const [id, key] = (jar.get(REQUEST_COOKIE)?.value ?? "").split(".");
  if (!id || !key) return json({ state: "expired" });
  const login = await pickUpLogin(id, key);
  if (login.state !== "waiting") jar.delete(REQUEST_COOKIE);
  if (login.state !== "confirmed") return json({ state: login.state });
  await startSession(login.signed);
  return json({ state: login.state, isShared: await isShared(login.signed.accountId) });
}
