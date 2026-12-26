/** Often enough that no router on the way takes the silence for the end. */
const HEARTBEAT = 20_000;

/**
 * An answer that goes on for as long as the page is open. `join` gets the way to send a message and gives
 * back how to say goodbye, or null when there is no room.
 */
export function eventStream<Message>(
  request: Request,
  join: (send: (message: Message) => void) => { leave: () => void } | null
): Response {
  const encoder = new TextEncoder();
  let leave = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          // The page was closed a moment ago.
          leave();
        }
      };
      const heartbeat = setInterval(() => write(": here\n\n"), HEARTBEAT);
      const seat = join((message) => write(`data: ${JSON.stringify(message)}\n\n`));
      leave = () => {
        clearInterval(heartbeat);
        seat?.leave();
      };
      const end = () => {
        leave();
        try {
          controller.close();
        } catch {
          // Closed already.
        }
      };
      if (!seat) end();
      request.signal.addEventListener("abort", end);
    },
    cancel: () => leave(),
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      // Packing the stream would hold everything back until there is enough to pack.
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
