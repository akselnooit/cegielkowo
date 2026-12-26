import { renderSVG } from "uqr";
import { act } from "@/server/api";
import { publicUrl } from "@/server/auth/telegram";
import { inviteCodeOf } from "@/server/villages";

/** The link a player can give to friends, and the same link as a QR code. */
export async function POST(request: Request) {
  return act(request, async (playerId) => {
    const link = `${publicUrl() || request.headers.get("origin")}/invite/${await inviteCodeOf(playerId)}`;
    return { link, qr: renderSVG(link, { border: 2 }) };
  });
}
