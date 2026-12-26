import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TogetherLink } from "@/components/shared/together-link";
import { randomLook } from "@/lib/avatar";
import { FIRST_WORN } from "@/lib/skins";
import type { Companion, SnakeSight, TogetherMessage } from "@/lib/together";

type Message = TogetherMessage<SnakeSight>;
const sight = (course: number): SnakeSight => ({ course, x: 0, z: 0, heading: 0, speed: 0, points: 5 });
const companion = (who: number, place: number, course: number | null): Companion<SnakeSight> => ({
  who,
  place,
  village: who,
  name: `Wioska ${who}`,
  look: randomLook(who),
  worn: FIRST_WORN,
  sight: course === null ? null : sight(course),
});

let lines: { onmessage: (event: { data: string }) => void; onerror: () => void; close: () => void }[] = [];
let sent: { seat: string; sight: SnakeSight }[] = [];

beforeEach(() => {
  lines = [];
  sent = [];
  vi.stubGlobal(
    "EventSource",
    class {
      onmessage = () => {};
      onerror = () => {};
      close = () => {};
      constructor() {
        lines.push(this);
      }
    }
  );
  vi.stubGlobal("fetch", async (_: string, { body }: { body: string }) => {
    sent.push(JSON.parse(body));
    return new Response("{}");
  });
});
afterEach(() => void vi.unstubAllGlobals());

function open() {
  const link = new TogetherLink("snakes");
  link.open();
  const tell = (message: Message) => lines.at(-1)!.onmessage({ data: JSON.stringify(message) });
  return { link, tell };
}

describe("the line to friends in a game", () => {
  it("lets only the later one move, so that two who come at once end up on the same meadow", () => {
    const [first, second] = [open(), open()];
    const tellFirst = (message: Message) => lines[0].onmessage({ data: JSON.stringify(message) });
    tellFirst({ type: "hello", seat: "a", you: companion(1, 0, null), others: [] });
    second.tell({ type: "hello", seat: "b", you: companion(2, 1, null), others: [companion(1, 0, 10)] });
    // The second one still shows the old meadow for a moment.
    tellFirst({ type: "joined", companion: companion(2, 1, null) });
    tellFirst({ type: "sights", sights: [[2, sight(20)]] });
    expect(second.link.hostCourse).toBe(10);
    expect(first.link.hostCourse).toBeNull();
    expect(first.link.courses).toEqual([20]);
  });

  it("forgets everybody when it breaks, and begins anew with the next hello", () => {
    const { link, tell } = open();
    const change = vi.fn();
    const stop = link.listen({ change, meet: () => {} });
    tell({ type: "hello", seat: "a", you: companion(5, 2, null), others: [companion(4, 1, 3), companion(3, 0, 3)] });
    expect(link.others.map(({ who }) => who)).toEqual([3, 4]);
    expect(link.you?.place).toBe(2);
    lines[0].onerror();
    expect([link.others, link.you]).toEqual([[], null]);
    tell({ type: "hello", seat: "b", you: companion(9, 0, null), others: [] });
    expect(link.you?.who).toBe(9);
    stop();
    const heard = change.mock.calls.length;
    tell({ type: "joined", companion: companion(10, 1, null) });
    expect(change).toHaveBeenCalledTimes(heard);
  });

  it("says nothing before it has a seat, and does not repeat what has not changed", async () => {
    vi.useFakeTimers();
    const { link, tell } = open();
    link.show(sight(1));
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(20_000);
    tell({ type: "hello", seat: "key", you: companion(2, 1, null), others: [companion(1, 0, 1)] });
    for (let i = 0; i < 30; i++) {
      link.show(sight(1));
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(sent).toEqual([{ seat: "key", sight: sight(1) }]);
    for (let i = 0; i < 10; i++) {
      link.show({ ...sight(1), x: i });
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(sent.length).toBeGreaterThan(9);
    vi.useRealTimers();
  });
});
