import type { Stick } from "@/components/people/walker";
import type { Held } from "@/lib/malinka-arms";

interface Point {
  x: number;
  y: number;
}

/** What the fingers, the mouse and the keys want. */
export interface HandActs {
  /** Where the stick is pushed, right and up are 1, or null when nobody holds it. `at` is its middle on the screen. */
  stick: (push: Stick | null, at: Point | null) => void;
  /** The view moves along, in radians for the usual sensitivity: to the right and down. */
  look: (right: number, down: number, isTouch: boolean) => void;
  shoot: (isPressed: boolean) => void;
  /** A short touch beside all buttons. */
  tap: () => void;
  scope: () => void;
  jump: (isPressed: boolean) => void;
  crouch: (isPressed: boolean) => void;
  quiet: (isPressed: boolean) => void;
  reload: () => void;
  use: (isPressed: boolean) => void;
  take: (held: Held | "throws") => void;
  /** To the next or the previous thing one can hold. */
  roll: (by: 1 | -1) => void;
  lay: () => void;
  open: (what: "shop" | "signals" | "smart") => void;
  table: (isOpen: boolean) => void;
  /** Whether the mouse belongs to the game now. */
  lock: (isLocked: boolean) => void;
}

const SLACK = 9;
const DEAD = 0.14;
const TAP = 220;
const TOUCH_TURN = 0.0062;
const MOUSE_TURN = 0.0023;

const WAYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
const HOLDS: Record<string, Held | "throws"> = { Digit1: "long", Digit2: "short", Digit3: "shovel", Digit4: "throws", Digit5: "cannon" };

/**
 * The stick is where the left thumb is, however the phone is held, and everywhere else a finger looks around.
 * Whoever plays with one hand has it all over the lower half.
 */
function isAtStick({ x, y }: Point, { width, height }: { width: number; height: number }, isWide: boolean): boolean {
  if (isWide) return y > height * 0.45;
  return width > height ? x < width * 0.4 && y > height * 0.25 : x < width * 0.46 && y > height * 0.52;
}

export interface Hands {
  stop: () => void;
  /** A finger that holds the button for shooting looks around as well. */
  drag: (event: PointerEvent) => void;
}

/**
 * One finger is enough here as well: on the left below it runs, anywhere else it looks around, and the
 * launcher shoots by itself. Two thumbs are faster, and with a mouse and keys everything works as people who
 * play such games are used to.
 */
export function watchHands(stage: HTMLElement, radius: number, isOneHand: () => boolean, acts: HandActs): Hands {
  const fingers = new Map<number, { does: "stick" | "look"; start: Point; now: Point; since: number; moved: boolean; isOnButton?: boolean }>();
  const pressed = new Set<string>();
  const isLocked = () => document.pointerLockElement === stage;
  const spotOf = (event: MouseEvent): Point => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const press = (event: PointerEvent) => {
    if (event.pointerType === "mouse") {
      if (!isLocked()) {
        // The first click only gives the mouse to the game. Where that is not possible one drags the view.
        void Promise.resolve(stage.requestPointerLock?.()).catch(() => {});
        fingers.set(event.pointerId, { does: "look", start: spotOf(event), now: spotOf(event), since: performance.now(), moved: false });
        return;
      }
      if (event.button === 0) acts.shoot(true);
      if (event.button === 2) acts.scope();
      return;
    }
    const start = spotOf(event);
    const isThumb = isAtStick(start, stage.getBoundingClientRect(), isOneHand()) && ![...fingers.values()].some(({ does }) => does === "stick");
    fingers.set(event.pointerId, { does: isThumb ? "stick" : "look", start, now: start, since: performance.now(), moved: false });
    if (isThumb) acts.stick({ x: 0, y: 0 }, start);
  };
  const push = (finger: { start: Point }, spot: Point) => {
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
    if (event.pointerType === "mouse" && isLocked()) {
      // Some browsers report one wild jump now and then.
      if (Math.abs(event.movementX) < 400 && Math.abs(event.movementY) < 400) acts.look(event.movementX * MOUSE_TURN, event.movementY * MOUSE_TURN, false);
      return;
    }
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const [before, spot] = [finger.now, spotOf(event)];
    finger.now = spot;
    if (!finger.moved && Math.hypot(spot.x - finger.start.x, spot.y - finger.start.y) > SLACK) finger.moved = true;
    if (finger.does === "stick") push(finger, spot);
    else if (event.pointerType === "mouse" || finger.moved) acts.look((spot.x - before.x) * TOUCH_TURN, (spot.y - before.y) * TOUCH_TURN, event.pointerType !== "mouse");
  };
  const release = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && isLocked()) {
      if (event.button === 0) acts.shoot(false);
      return;
    }
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    if (finger.does === "stick") acts.stick(null, null);
    else if (!finger.moved && !finger.isOnButton && event.type === "pointerup" && event.pointerType !== "mouse" && performance.now() - finger.since < TAP) acts.tap();
  };
  const drag = (event: PointerEvent) => {
    if (event.pointerType === "mouse") return;
    fingers.set(event.pointerId, { does: "look", start: spotOf(event), now: spotOf(event), since: performance.now(), moved: false, isOnButton: true });
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (Math.abs(event.deltaY) > 2) acts.roll(event.deltaY > 0 ? 1 : -1);
  };
  const noMenu = (event: Event) => event.preventDefault();

  const steer = () => {
    let [x, y] = [0, 0];
    for (const code of pressed) {
      const way = WAYS[code];
      if (!way) continue;
      x += way[0];
      y += way[1];
    }
    const far = Math.hypot(x, y);
    acts.stick(far > 0 ? { x: x / far, y: y / far } : null, null);
  };
  const down = (event: KeyboardEvent) => {
    const { code } = event;
    if (event.metaKey || (event.ctrlKey && !code.startsWith("Control") && !(code in WAYS))) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    // Whoever goes from button to button with the keys presses them with the space bar.
    if ((code === "Space" || code === "Tab" || code === "Enter") && event.target instanceof HTMLButtonElement && !isLocked()) return;
    if (event.repeat) {
      if (code in WAYS || code === "Space" || code === "Tab") event.preventDefault();
      return;
    }
    if (code in WAYS) {
      pressed.add(code);
      steer();
    } else if (code in HOLDS) acts.take(HOLDS[code]);
    else if (code === "Space") acts.jump(true);
    else if (code === "ControlLeft" || code === "KeyC") acts.crouch(true);
    else if (code === "ShiftLeft") acts.quiet(true);
    else if (code === "KeyR") acts.reload();
    else if (code === "KeyE" || code === "KeyF") acts.use(true);
    else if (code === "KeyG") acts.lay();
    else if (code === "KeyB") acts.open("shop");
    else if (code === "KeyV") acts.open("smart");
    else if (code === "KeyZ" || code === "KeyX") acts.open("signals");
    else if (code === "Tab") acts.table(true);
    else return;
    event.preventDefault();
  };
  const up = ({ code }: KeyboardEvent) => {
    if (pressed.delete(code)) steer();
    if (code === "Space") acts.jump(false);
    if (code === "ControlLeft" || code === "KeyC") acts.crouch(false);
    if (code === "ShiftLeft") acts.quiet(false);
    if (code === "KeyE" || code === "KeyF") acts.use(false);
    if (code === "Tab") acts.table(false);
  };
  const forget = () => {
    pressed.clear();
    fingers.clear();
    acts.stick(null, null);
    acts.shoot(false);
    acts.jump(false);
    acts.crouch(false);
    acts.quiet(false);
  };
  const lock = () => {
    if (!isLocked()) forget();
    fingers.clear();
    acts.lock(isLocked());
  };

  stage.addEventListener("pointerdown", press);
  stage.addEventListener("wheel", wheel, { passive: false });
  stage.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", forget);
  document.addEventListener("pointerlockchange", lock);
  const stop = () => {
    if (isLocked()) document.exitPointerLock();
    stage.removeEventListener("pointerdown", press);
    stage.removeEventListener("wheel", wheel);
    stage.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", forget);
    document.removeEventListener("pointerlockchange", lock);
  };
  return { stop, drag };
}
