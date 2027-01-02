/**
 * A controller reaches the game as a keyboard, because that is the one thing every phone and every computer
 * accepts from a device somebody has built at home. All keyboards of a device end up in one stream without a
 * name, so every player has keys of their own: that is how one can tell several controllers apart.
 *
 * The same table is in the controller itself (`controller/firmware/include/keys.h`); a test compares the two.
 */
export const CONTROLS = [
  "up",
  "down",
  "left",
  "right",
  "handUp",
  "handDown",
  "handLeft",
  "handRight",
  "green",
  "yellow",
  "pause",
] as const;
export type Control = (typeof CONTROLS)[number];

/** The values of `KeyboardEvent.code`, which do not depend on the language of the keyboard. */
export const PLAYER_KEYS: readonly Readonly<Record<Control, string>>[] = [
  {
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
    handUp: "KeyI",
    handDown: "KeyK",
    handLeft: "KeyJ",
    handRight: "KeyL",
    green: "Space",
    yellow: "KeyB",
    pause: "KeyP",
  },
  {
    up: "KeyW",
    down: "KeyS",
    left: "KeyA",
    right: "KeyD",
    handUp: "KeyT",
    handDown: "KeyG",
    handLeft: "KeyF",
    handRight: "KeyH",
    green: "KeyQ",
    yellow: "KeyZ",
    pause: "KeyX",
  },
  {
    up: "Numpad8",
    down: "Numpad5",
    left: "Numpad4",
    right: "Numpad6",
    handUp: "Numpad9",
    handDown: "Numpad3",
    handLeft: "Numpad7",
    handRight: "Numpad1",
    green: "Numpad0",
    yellow: "NumpadDecimal",
    pause: "NumpadSubtract",
  },
  {
    up: "KeyU",
    down: "KeyM",
    left: "KeyN",
    right: "Comma",
    handUp: "KeyO",
    handDown: "KeyV",
    handLeft: "KeyC",
    handRight: "KeyR",
    green: "Period",
    yellow: "Semicolon",
    pause: "BracketRight",
  },
];

const OWNERS = new Map(
  PLAYER_KEYS.flatMap((keys, player) => CONTROLS.map((control) => [keys[control], { player, control }] as const))
);

/** Who has pressed what on a controller, or null for a key that belongs to none. */
export function controlOf(code: string): { player: number; control: Control } | null {
  return OWNERS.get(code) ?? null;
}

export interface Spot {
  x: number;
  y: number;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const WAYS: Partial<Record<Control, Spot>> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  handUp: { x: 0, y: -1 },
  handDown: { x: 0, y: 1 },
  handLeft: { x: -1, y: 0 },
  handRight: { x: 1, y: 0 },
};

/** Where a stick is pushed while these are held, never longer than 1. Right and down are positive. */
export function pushOf(held: Iterable<Control>): Spot {
  let [x, y] = [0, 0];
  for (const control of held) {
    x += WAYS[control]?.x ?? 0;
    y += WAYS[control]?.y ?? 0;
  }
  const far = Math.hypot(x, y);
  return far > 1 ? { x: x / far, y: y / far } : { x, y };
}

const middle = ({ left, top, right, bottom }: Box): Spot => ({ x: (left + right) / 2, y: (top + bottom) / 2 });
/** More than any screen is wide, in pixels. */
const ASIDE = 100_000;

/** The button the choice jumps to in a menu, or -1 when there is none that way. */
export function nextBox(boxes: readonly Box[], from: number, way: Spot): number {
  const start = boxes[from];
  if (!start) return -1;
  const centre = middle(start);
  let best = -1;
  let least = Infinity;
  boxes.forEach((box, i) => {
    if (i === from) return;
    const { x, y } = middle(box);
    const ahead = (x - centre.x) * way.x + (y - centre.y) * way.y;
    if (ahead < 1) return;
    const [gap, off] =
      way.x !== 0
        ? [Math.max(0, box.top - start.bottom, start.top - box.bottom), Math.abs(y - centre.y)]
        : [Math.max(0, box.left - start.right, start.left - box.right), Math.abs(x - centre.x)];
    // What is in the same row or column always comes first, and only then what lies beside the way.
    const cost = ahead + off * 0.01 + (gap > 0 ? ASIDE + gap : 0);
    if (cost < least) [best, least] = [i, cost];
  });
  return best;
}

export interface Hand extends Spot {
  /** Seconds the stick has been held without a break. */
  held: number;
}

/** Shares of the height of the screen per second: slow at first, so that small things can be met. */
const SLOW = 0.22;
const FAST = 0.95;
const SPEED_UP = 0.7;
/** The hand stays this far inside of the screen, in pixels. */
export const MARGIN = 10;

/** Moves the hand on the screen. `over` is how far the stick has pushed it against an edge. */
export function stepHand(hand: Hand, push: Spot, dt: number, width: number, height: number): { hand: Hand; over: Spot } {
  if (push.x === 0 && push.y === 0) return { hand: { ...hand, held: 0 }, over: { x: 0, y: 0 } };
  const held = hand.held + dt;
  const speed = (SLOW + (FAST - SLOW) * Math.min(1, held / SPEED_UP)) * height * dt;
  const wish = { x: hand.x + push.x * speed, y: hand.y + push.y * speed };
  const x = Math.min(width - MARGIN, Math.max(MARGIN, wish.x));
  const y = Math.min(height - MARGIN, Math.max(MARGIN, wish.y));
  return { hand: { x, y, held }, over: { x: wish.x - x, y: wish.y - y } };
}
