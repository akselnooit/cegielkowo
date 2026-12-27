/** What a line says about itself that the browser has given up. */
const CLOSED = 2;

/**
 * A line to the server that stays open: messages come in as a stream of events, and words go out as small
 * requests with the key of the seat.
 */
export abstract class LiveLine<Message> {
  private source: EventSource | null = null;
  private seat: string | null = null;

  constructor(private readonly path: string) {}

  /** What came in. A message that gives a seat has to be passed on to `sitDown`. */
  protected abstract hear(message: Message): void;
  /** Forgets everybody: the line is closed, or it is opened anew. */
  protected abstract forget(): void;
  /** The line has broken. `isOver` tells that the browser does not try again, because the server has said no. */
  protected broke?(isOver: boolean): void;

  protected get isSeated(): boolean {
    return this.seat !== null;
  }

  /** The key of the seat, for requests that do not go over this line. Null while it is closed or broken. */
  get key(): string | null {
    return this.seat;
  }

  protected sitDown(seat: string): void {
    this.forget();
    this.seat = seat;
  }

  open(): void {
    if (this.source) return;
    // The browser connects again by itself whenever the line breaks; then there is a new seat.
    this.source = new EventSource(this.path);
    this.source.onmessage = (event) => this.hear(JSON.parse(event.data) as Message);
    this.source.onerror = () => {
      const isOver = this.source?.readyState === CLOSED;
      this.seat = null;
      this.forget();
      this.broke?.(isOver);
    };
  }

  close(): void {
    this.source?.close();
    this.source = null;
    this.seat = null;
    this.forget();
  }

  /** Opens the line anew, so that the others see what has changed about the player. */
  reopen(): void {
    if (!this.source) return;
    this.close();
    this.open();
  }

  protected async say(word: object, isLast = false): Promise<void> {
    if (!this.seat) return;
    try {
      const response = await fetch(this.path.split("?")[0], {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seat: this.seat, ...word }),
        // The last word when the page is closed has to arrive as well.
        keepalive: isLast,
      });
      if (response.status === 410) this.reopen();
    } catch {
      // The line itself notices that the connection is gone.
    }
  }
}
