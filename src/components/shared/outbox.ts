import { ask } from "@/components/shared/ask";
import { parseGameState, parseMove, type GameMove, type GameState } from "@/lib/games";
import { OTHER_PLAYER } from "@/lib/profiles";
import { fieldsOf } from "@/lib/values";
import { forget, readStored, store } from "@/lib/storage";

const RETRY = 8_000;

interface Letter {
  /** The server plays a move with the same number only once, so it can be sent again without worry. */
  id: string;
  move: GameMove;
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Moves on their way to the server. They wait on the device while there is no connection, also when the
 * page is closed, and go out one after another in the order they were played.
 */
export class Outbox {
  private readonly key: string;
  private letters: Letter[];
  private sending: Promise<boolean> | null = null;
  private timer = 0;
  private onArrived: ((state: GameState) => void) | null = null;

  constructor(playerId: number) {
    this.key = `cegielkowo_outbox_${playerId}`;
    const stored = readStored(this.key);
    this.letters = (Array.isArray(stored) ? stored : []).flatMap((item): Letter[] => {
      const { id, move } = fieldsOf(item);
      const parsed = parseMove(move);
      return typeof id === "string" && parsed ? [{ id, move: parsed }] : [];
    });
  }

  get waiting(): readonly GameMove[] {
    return this.letters.map(({ move }) => move);
  }

  /** Tells the state of the player every time everything has arrived. */
  listen(onArrived: (state: GameState) => void): void {
    this.onArrived = onArrived;
  }

  add(move: GameMove): void {
    this.letters.push({ id: newId(), move });
    this.save();
    void this.deliver();
  }

  /** Sends everything that waits. True when nothing waits any more. */
  deliver(): Promise<boolean> {
    this.sending ??= this.send().finally(() => {
      this.sending = null;
    });
    return this.sending;
  }

  private async send(): Promise<boolean> {
    window.clearTimeout(this.timer);
    let state: GameState | null = null;
    while (this.letters.length > 0) {
      const letter = this.letters[0];
      const answer = await ask("/api/games", letter);
      if (answer.ok) state = parseGameState(answer.data.state);
      const isElsewhere = !answer.ok && (answer.status === 401 || answer.reason === OTHER_PLAYER);
      const lost = isElsewhere || (!answer.ok && (answer.status === null || answer.status >= 500));
      if (lost) {
        this.timer = window.setTimeout(() => void this.deliver(), RETRY);
        return false;
      }
      this.letters.shift();
      this.save();
    }
    if (state) this.onArrived?.(state);
    return true;
  }

  private save(): void {
    if (this.letters.length > 0) store(this.key, this.letters);
    else forget(this.key);
  }

  /** Stops trying again. What still waits goes out when the next page opens. */
  rest(): void {
    window.clearTimeout(this.timer);
  }
}
