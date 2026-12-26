import { bringsAnything, parseMoveIn, readMoveInHash, type MoveIn } from "@/lib/move-in";
import { forget, readStored, store } from "@/lib/storage";

const LUGGAGE = "cegielkowo_luggage";

/** Things from the old app that wait on this device until their owner has a village. */
export function luggage(): MoveIn | null {
  const brought = parseMoveIn(readStored(LUGGAGE));
  return brought && bringsAnything(brought) ? brought : null;
}

/** Takes over what the old app has put behind the # of the address. */
export function receiveLuggage(): void {
  const brought = parseMoveIn(readMoveInHash(window.location.hash));
  if (!brought) return;
  store(LUGGAGE, brought);
  window.history.replaceState(null, "", window.location.pathname);
}

export function unpackLuggage(): void {
  forget(LUGGAGE);
}
