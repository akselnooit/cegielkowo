interface Point {
  x: number;
  y: number;
}

interface FingerActs {
  /** Where the stick is pushed, right and up are 1, or null when nobody holds it. `at` is its middle on the screen. */
  stick: (push: Point | null, at: Point | null) => void;
  /** The view moves along with a finger, in pixels. */
  look: (right: number, down: number) => void;
  zoom: (factor: number) => void;
  /** A short touch. */
  tap: (at: Point) => void;
  /** A finger rests on something and may move on from there; `isFirst` for the first moment. */
  hold: (at: Point, isFirst: boolean) => void;
  /** The finger that was holding is gone. */
  done: () => void;
  /** What a finger is about to touch or a mouse points to, or null. */
  aim: (at: Point | null) => void;
}

interface Finger {
  does: "nothing" | "stick" | "look" | "hold";
  start: Point;
  now: Point;
  timer: number;
}

/** A finger that moves less than this still taps or holds; small hands are not steady. */
const SLACK = 11;
/** Milliseconds until a finger that stays where it is begins to hold, and between two moments of holding. */
const HOLD = 280;
const HOLDING = 90;
/** Close to the middle the stick only rests, it does not push. */
const DEAD = 0.16;

/** The stick is where the left thumb is, however the phone is held. Everywhere else a finger looks around. */
function isAtStick({ x, y }: Point, { width, height }: { width: number; height: number }): boolean {
  return width > height ? x < width * 0.38 && y > height * 0.25 : x < width * 0.5 && y > height * 0.5;
}

/**
 * One finger is enough in the cave: on the left below it walks, anywhere else it looks around, a short touch
 * digs or builds, and a finger that stays goes on digging or building. Returns the way to stop watching.
 */
export function watchFingers(stage: HTMLElement, radius: number, acts: FingerActs): () => void {
  const fingers = new Map<number, Finger>();

  const spotOf = (event: MouseEvent): Point => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const others = (finger: Finger, does: Finger["does"]) => [...fingers.values()].filter((other) => other !== finger && other.does === does);

  const rest = (finger: Finger) => {
    finger.does = "hold";
    acts.hold(finger.start, true);
    finger.timer = window.setInterval(() => acts.hold(finger.now, false), HOLDING);
  };
  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const start = spotOf(event);
    const finger: Finger = { does: "nothing", start, now: start, timer: 0 };
    fingers.set(event.pointerId, finger);
    const isThumb = event.pointerType !== "mouse" && isAtStick(start, stage.getBoundingClientRect());
    // The thumb rests on the stick before it pushes, and that must not dig.
    if (!isThumb) finger.timer = window.setTimeout(() => rest(finger), HOLD);
    acts.aim(start);
  };
  const push = (finger: Finger, spot: Point) => {
    const { start } = finger;
    let [x, y] = [(spot.x - start.x) / radius, (start.y - spot.y) / radius];
    const far = Math.hypot(x, y);
    if (far > 1) {
      // The stick comes along, so that turning back does not take the whole way back.
      start.x += (x - x / far) * radius;
      start.y -= (y - y / far) * radius;
      [x, y] = [x / far, y / far];
    }
    acts.stick(far < DEAD ? { x: 0, y: 0 } : { x, y }, start);
  };
  const move = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) {
      if (event.pointerType === "mouse" && event.target instanceof HTMLCanvasElement) acts.aim(spotOf(event));
      return;
    }
    const [before, spot] = [finger.now, spotOf(event)];
    if (finger.does === "nothing") {
      if (Math.hypot(spot.x - finger.start.x, spot.y - finger.start.y) < SLACK) return;
      window.clearTimeout(finger.timer);
      const isThumb = event.pointerType !== "mouse" && isAtStick(finger.start, stage.getBoundingClientRect());
      finger.does = isThumb && others(finger, "stick").length === 0 ? "stick" : "look";
      acts.aim(null);
    }
    finger.now = spot;
    if (finger.does === "stick") push(finger, spot);
    else if (finger.does === "look") {
      const [other] = others(finger, "look");
      if (other) {
        const gap = (at: Point) => Math.max(20, Math.hypot(at.x - other.now.x, at.y - other.now.y));
        acts.zoom(gap(before) / gap(spot));
      } else {
        acts.look(spot.x - before.x, spot.y - before.y);
      }
    }
  };
  const release = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    window.clearTimeout(finger.timer);
    window.clearInterval(finger.timer);
    if (finger.does === "stick") acts.stick(null, null);
    if (finger.does === "hold") acts.done();
    if (finger.does === "nothing" && event.type === "pointerup") acts.tap(finger.start);
    if (event.pointerType !== "mouse") acts.aim(null);
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    acts.zoom(Math.exp(Math.max(-100, Math.min(100, event.deltaY)) * (event.ctrlKey ? 0.01 : 0.002)));
  };
  const leave = () => acts.aim(null);
  stage.addEventListener("pointerdown", press);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  stage.addEventListener("pointerleave", leave);
  stage.addEventListener("wheel", wheel, { passive: false });
  return () => {
    for (const { timer } of fingers.values()) {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    }
    stage.removeEventListener("pointerdown", press);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    stage.removeEventListener("pointerleave", leave);
    stage.removeEventListener("wheel", wheel);
  };
}
