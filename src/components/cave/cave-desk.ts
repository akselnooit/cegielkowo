import type { CaveLand } from "@/components/cave/cave-land";
import type { LiveEvent } from "@/components/people/live-link";
import { ask } from "@/components/shared/ask";
import { AIR, BLOCK, materialOf, type Material } from "@/lib/cave-blocks";
import { MOST_EDITS, canBuild, canDig, leftBehind, type ChunkChanges, type Edit, type PlaceNow } from "@/lib/cave-edits";
import { chunkAt, chunksAround, placeAt, spotOf, type Spot } from "@/lib/cave-grid";
import { changedBag, countIn, type Bag, type Kit } from "@/lib/cave-kit";
import type { Wallet } from "@/lib/wallet";

/** Milliseconds in which quick fingers put a few edits into one letter. */
const GATHER = 70;
/** How long to wait before the server is asked again. */
const RETRY = 2_000;
/** The most chunks in one request, as many as the server allows. */
const MOST_CHUNKS = 100;

/** What was heard about a place last. */
interface News {
  version: number;
  block: number;
  isOwn: boolean;
}

/** An edit that the device has made already and the server does not know yet, or has not answered. */
interface Pending extends Edit {
  material: Material;
  /** What it does to the bag. */
  by: number;
  /** What was there before, in case it was not possible. */
  before: { block: number; isOwn: boolean | null };
}

interface Listener {
  /** The bag or the flag has changed. */
  kit: (kit: Kit) => void;
  /** A block is different, and the light so many blocks around it. */
  change: (place: number, around: number) => void;
  /** A chunk has come in. */
  learn: (chunk: number) => void;
  /** Whether the server can be reached. */
  online: (isOnline: boolean) => void;
}

/**
 * Everything between the cave on this device and the one on the server. The device digs and builds at once,
 * so nobody waits, and the server tells afterwards what has really come of it. News comes in on two ways,
 * with every answer and from the line to the others, and the version says which of them is the last.
 */
export class CaveDesk {
  private readonly news = new Map<number, News>();
  private waiting: Pending[] = [];
  private sent: Pending[] = [];
  private isBusy = false;
  private timer = 0;
  private version = -1;
  private readonly asked = new Set<number>();
  private isClosed = false;

  constructor(
    private readonly land: CaveLand,
    private kit: Kit,
    /** The key of the seat in the cave, or null while there is none. */
    private readonly seat: () => string | null,
    private readonly tell: Listener
  ) {}

  /** The bag with everything that is still on its way. */
  get bag(): Bag {
    return [...this.sent, ...this.waiting].reduce((bag, { material, by }) => changedBag(bag, material, by), this.kit.bag);
  }

  private showKit(): void {
    this.tell.kit({ bag: this.bag, flag: this.kit.flag });
  }

  private takeKit(kit: Kit, version: number): void {
    if (version < this.version) return;
    this.version = version;
    this.kit = kit;
  }

  // Digging and building --------------------------------------------------------------------------------

  /** Takes a block out, or returns null when that is not possible. */
  dig(spot: Spot): Material | null {
    const { land } = this;
    if (!canDig(land, spot)) return null;
    const place = placeAt(spot.x, spot.y, spot.z);
    const material = materialOf(land.blockAt(spot.x, spot.y, spot.z))!;
    this.edit(place, { block: AIR, shown: leftBehind(land.blockAt, spot), material, by: land.isMine(place) ? 1 : 0 });
    return material;
  }

  /** Puts a block down. False when there is no room for it, or none left in the bag. */
  build(spot: Spot, material: Material): boolean {
    if (!canBuild(this.land, spot) || countIn(this.bag, material) < 1) return false;
    this.edit(placeAt(spot.x, spot.y, spot.z), { block: BLOCK[material], shown: BLOCK[material], material, by: -1 });
    return true;
  }

  private edit(place: number, { block, shown, material, by }: { block: number; shown: number; material: Material; by: number }): void {
    const { x, y, z } = spotOf(place);
    const { land } = this;
    const before = { block: land.blockAt(x, y, z), isOwn: land.isBuilt(place) ? land.isMine(place) : null };
    this.waiting.push({ place, block, material, by, before });
    this.show(place, shown, block !== AIR);
    this.showKit();
    this.send(GATHER);
  }

  private show(place: number, block: number, isOwn: boolean | null): void {
    const around = this.land.put(place, block, isOwn);
    if (around > 0) this.tell.change(place, around);
  }

  /** Sends what waits, one letter after the other. */
  private send(wait = 0): void {
    if (this.isBusy || this.isClosed) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.deliver(), wait);
  }

  private async deliver(): Promise<void> {
    const seat = this.seat();
    // Without a seat the edits wait until the line is open again.
    if (this.isBusy || this.waiting.length === 0 || !seat) return;
    this.isBusy = true;
    this.sent = this.waiting.splice(0, MOST_EDITS);
    const answer = await ask("/api/cave", { seat, edits: this.sent.map(({ place, block }) => [place, block]) });
    this.isBusy = false;
    if (this.isClosed) return;
    const { sent } = this;
    const isLater = !answer.ok && (answer.status === null || answer.status >= 500 || answer.status === 410 || answer.status === 429);
    this.tell.online(answer.ok || (answer.status !== null && answer.status < 500));
    this.sent = [];
    if (isLater) {
      this.waiting = [...sent, ...this.waiting];
      this.send(RETRY);
      return;
    }
    if (answer.ok) {
      const { version, kit, places } = answer.data as unknown as { version: number; kit: Kit; places: PlaceNow[] };
      this.takeKit(kit, version);
      for (const [place, block, isOwn] of places) this.hear(place, { version, block, isOwn });
    }
    for (const { place, before } of sent) {
      if (this.isPending(place)) continue;
      const { block, isOwn } = this.news.get(place) ?? before;
      this.show(place, block, isOwn);
    }
    this.showKit();
    if (this.waiting.length > 0) this.send();
  }

  private isPending(place: number): boolean {
    return [...this.sent, ...this.waiting].some((edit) => edit.place === place);
  }

  // News ------------------------------------------------------------------------------------------------

  /** Remembers what is at a place, and shows it unless the player has just changed it. */
  private hear(place: number, news: News): void {
    if ((this.news.get(place)?.version ?? -1) > news.version) return;
    this.news.set(place, news);
    const { x, z } = spotOf(place);
    if (!this.isPending(place) && this.land.isKnown(chunkAt(x, z))) this.show(place, news.block, news.isOwn);
  }

  /** What others do, and what comes back into the bag because of it. */
  follow(event: LiveEvent): void {
    if (event.type === "edits") {
      for (const [place, block] of event.edits) this.hear(place, { version: event.version, block, isOwn: false });
    } else if (event.type === "kit") {
      this.takeKit(event.kit, event.version);
      this.showKit();
    } else if (event.type === "hello") {
      // The line is new. Nobody knows what has happened in the meantime, so everything is asked for once more.
      this.news.clear();
      this.version = -1;
      this.asked.clear();
      this.send();
    }
  }

  /** Asks for all chunks around a place that have not come in since the line is open. */
  async explore(x: number, z: number, reach: number): Promise<void> {
    if (!this.seat()) return;
    const wanted = chunksAround(x, z, reach)
      .filter((chunk) => !this.asked.has(chunk))
      .slice(0, MOST_CHUNKS);
    if (wanted.length === 0) return;
    for (const chunk of wanted) this.asked.add(chunk);
    const answer = await ask(`/api/cave?chunks=${wanted.join(",")}`);
    if (this.isClosed) return;
    this.tell.online(answer.ok || answer.status !== null);
    if (!answer.ok) {
      window.setTimeout(() => wanted.forEach((chunk) => this.asked.delete(chunk)), RETRY);
      return;
    }
    const { version, chunks } = answer.data as unknown as { version: number; chunks: ChunkChanges[] };
    for (const changes of chunks) this.learn(changes, version);
  }

  private learn(changes: ChunkChanges, version: number): void {
    const { chunk } = changes;
    this.land.learn(changes);
    const isHere = (place: number) => {
      const { x, z } = spotOf(place);
      return chunkAt(x, z) === chunk;
    };
    // What came in while the answer was on its way is newer.
    for (const [place, news] of this.news) if (news.version > version && isHere(place)) this.land.put(place, news.block, news.isOwn);
    for (const edit of [...this.sent, ...this.waiting]) if (isHere(edit.place)) this.land.put(edit.place, edit.block, edit.block !== AIR);
    this.tell.learn(chunk);
  }

  /** Forgets chunks that are far away; they are asked for again when somebody comes back. */
  tidy(x: number, z: number, reach: number): void {
    const near = new Set(chunksAround(x, z, reach));
    for (const chunk of [...this.land.known]) {
      if (near.has(chunk)) continue;
      this.land.forget(chunk);
      this.asked.delete(chunk);
    }
  }

  // Everything else -------------------------------------------------------------------------------------

  /** Buys a pack of blocks. Returns what is left in the wallet, or null when it did not work. */
  async buy(material: Material): Promise<Wallet | null> {
    const answer = await ask("/api/cave", { buy: material });
    if (!answer.ok) return null;
    const { version, kit, wallet } = answer.data as unknown as { version: number; kit: Kit; wallet: Wallet };
    this.takeKit(kit, version);
    this.showKit();
    return wallet;
  }

  async plantFlag(flag: Spot): Promise<boolean> {
    const answer = await ask("/api/cave", { flag });
    if (!answer.ok) return false;
    const { version, kit } = answer.data as unknown as { version: number; kit: Kit };
    this.takeKit(kit, version);
    this.showKit();
    return true;
  }

  close(): void {
    this.isClosed = true;
    window.clearTimeout(this.timer);
  }
}
