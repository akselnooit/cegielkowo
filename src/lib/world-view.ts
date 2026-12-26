/** What a device knows about the world. The server sends it and the device draws it. */

import type { Look } from "@/lib/avatar";
import type { TradeBook } from "@/lib/trade";
import type { RealmId } from "@/lib/realms";
import type { Village } from "@/lib/village";
import type { Wallet } from "@/lib/wallet";

/** The village of the player with everything only its owner may know. */
export interface Home {
  id: number;
  name: string;
  slot: number;
  village: Village;
  book: TradeBook;
  /** Numbers of the villages it trades with. */
  partners: number[];
  wallet: Wallet;
  /** How the figure of the player looks, or null when it has never been dressed. */
  look: Look | null;
  /** Gifts for friends who came, waiting to be opened. */
  gifts: number;
  realm: RealmId;
  /** The clock of the server when this was read, in milliseconds. */
  now: number;
}

/** A line of the board of the heroes. As everywhere there is only the name of the village. */
export interface Rank {
  village: number;
  name: string;
  look: Look;
  points: number;
}

export interface Board {
  best: Rank[];
  /** The player: their place, from 1, and their points. */
  own: { place: number; points: number };
}

/** Somebody else's village, as everybody may see it. */
export interface Neighbour {
  id: number;
  name: string;
  slot: number;
  village: Village;
  partners: number[];
}
