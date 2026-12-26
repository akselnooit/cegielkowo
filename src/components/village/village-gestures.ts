interface Spot {
  x: number;
  y: number;
}

interface GestureActs {
  tap: (x: number, y: number) => void;
  pan: (from: Spot, to: Spot) => void;
  zoom: (factor: number, x: number, y: number) => void;
}

/** A finger that moves less than this is still a tap; small hands are not steady. */
const TAP_SLACK = 12;

/**
 * One finger or the mouse moves the picture, two fingers or the wheel zoom it, a short touch is a tap.
 * Returns the way to stop watching.
 */
export function watchGestures(stage: HTMLElement, acts: GestureActs): () => void {
  const fingers = new Map<number, Spot>();
  let start: Spot = { x: 0, y: 0 };
  let moved = false;

  const spotOf = (event: MouseEvent): Spot => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const spot = spotOf(event);
    if (fingers.size === 0) {
      start = spot;
      moved = false;
    } else {
      moved = true;
    }
    fingers.set(event.pointerId, spot);
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // The finger is already gone; its release simply follows.
    }
  };
  const move = (event: PointerEvent) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const spot = spotOf(event);
    if (fingers.size === 1) {
      if (!moved && Math.hypot(spot.x - start.x, spot.y - start.y) < TAP_SLACK) return;
      moved = true;
      acts.pan(before, spot);
    } else {
      const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
      const gap = (a: Spot) => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y));
      const middle = (a: Spot): Spot => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
      const centre = middle(spot);
      acts.pan(middle(before), centre);
      acts.zoom(gap(before) / gap(spot), centre.x, centre.y);
    }
    fingers.set(event.pointerId, spot);
  };
  const release = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (event.type === "pointerup" && !moved) acts.tap(start.x, start.y);
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    const { x, y } = spotOf(event);
    // A pinch on a touchpad arrives as a wheel with Ctrl and much smaller steps.
    acts.zoom(Math.exp(Math.max(-100, Math.min(100, event.deltaY)) * (event.ctrlKey ? 0.01 : 0.002)), x, y);
  };
  stage.addEventListener("pointerdown", press);
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("wheel", wheel, { passive: false });
  return () => {
    stage.removeEventListener("pointerdown", press);
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerup", release);
    stage.removeEventListener("pointercancel", release);
    stage.removeEventListener("wheel", wheel);
  };
}
