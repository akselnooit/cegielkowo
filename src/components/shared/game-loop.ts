export const STEP = 1 / 60;
/** After a longer break (another app, a slow frame) the game goes on from where it was, without a jump. */
const LONGEST_FRAME = 0.1;
/** Time to watch the last moment of a level before the result covers the field. */
const LAST_LOOK = 1.8;

interface LoopParts<Event> {
  running: () => boolean;
  /** Keeps passing real frame time even while paused or on a live menu showcase. */
  animate?: () => boolean;
  /** One step of the rules, always `STEP` long. */
  step: () => Event[];
  over: () => boolean;
  draw: (events: Event[], dt: number) => void;
  /** After every frame of a running game. */
  afterFrame: (events: Event[]) => void;
  end: () => void;
}

/** Runs the rules at a steady pace whatever the screen does, and returns the way to stop. */
export function startGameLoop<Event>(parts: LoopParts<Event>): () => void {
  let frame = 0;
  let last = performance.now();
  let waiting = 0;
  let lastLook = LAST_LOOK;
  let ended = false;

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(LONGEST_FRAME, Math.max(0, (now - last) / 1000));
    last = now;
    const events: Event[] = [];
    const active = parts.running();
    if (active) {
      waiting += dt;
      while (waiting >= STEP) {
        events.push(...parts.step());
        waiting -= STEP;
      }
    }
    const drawDt = active || parts.over() || parts.animate?.() ? dt : 0;
    parts.draw(events, drawDt);
    if (!active) return;
    parts.afterFrame(events);
    if (parts.over()) lastLook -= dt;
    if (lastLook <= 0 && !ended) {
      ended = true;
      parts.end();
    }
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
