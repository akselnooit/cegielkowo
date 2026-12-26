import { THEME } from "@/components/theme/theme";
import type { RealmId } from "@/lib/realms";
import { readStored, store } from "@/lib/storage";
import { THEME_OF } from "@/lib/themes";

const TURNED = "cegielkowo_turned";
/** A page that still has the wrong style after it was loaded anew is not loaded over and over again. */
const PATIENCE = 15_000;

/**
 * Everything on a page is drawn for one style. When the player is in another realm than the page was made
 * for, because they have moved there on another device, the page begins anew. Moves that wait for the server
 * are kept on the device.
 */
export function matchStyle(realm: RealmId): void {
  if (THEME_OF[realm] === THEME) return;
  const last = readStored(TURNED);
  if (typeof last === "number" && Math.abs(Date.now() - last) < PATIENCE) return;
  store(TURNED, Date.now());
  window.location.reload();
}
