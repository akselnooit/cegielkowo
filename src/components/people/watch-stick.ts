import type { Walker } from "@/components/people/walker";

/** Close to the middle the finger only rests, it does not push. */
const DEAD = 0.16;
/** Radians for every pixel the second finger moves. */
const LOOK = 0.008;

interface Stage {
  walker: Walker | null;
  stickAt: { x: number; y: number } | null;
}

/**
 * On foot the first finger, wherever it comes down, is the stick: away from there means walking that way.
 * A second finger looks around. Returns the way to stop watching.
 */
export function watchStick(stage: HTMLElement, scene: Stage, radius: number): () => void {
  let push: { id: number; x: number; y: number } | null = null;
  let look: { id: number; x: number } | null = null;

  const spotOf = (event: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const press = (event: PointerEvent) => {
    if (!scene.walker || event.button !== 0) return;
    const spot = spotOf(event);
    if (!push) {
      push = { id: event.pointerId, ...spot };
      scene.stickAt = spot;
      scene.walker.stick = { x: 0, y: 0 };
    } else if (!look) {
      look = { id: event.pointerId, x: spot.x };
    }
  };
  const move = (event: PointerEvent) => {
    const { walker } = scene;
    if (!walker) return;
    const spot = spotOf(event);
    if (look?.id === event.pointerId) {
      walker.turn -= (spot.x - look.x) * LOOK;
      look.x = spot.x;
    }
    if (push?.id !== event.pointerId) return;
    let [x, y] = [(spot.x - push.x) / radius, (push.y - spot.y) / radius];
    const far = Math.hypot(x, y);
    if (far > 1) {
      // The stick comes along, so that turning back does not take the whole way back.
      push.x += (x - x / far) * radius;
      push.y -= (y - y / far) * radius;
      [x, y] = [x / far, y / far];
    }
    scene.stickAt = { x: push.x, y: push.y };
    walker.stick = far < DEAD ? { x: 0, y: 0 } : { x, y };
  };
  const release = (event: PointerEvent) => {
    if (look?.id === event.pointerId) look = null;
    if (push?.id !== event.pointerId) return;
    push = null;
    scene.stickAt = null;
    if (scene.walker) scene.walker.stick = null;
  };
  stage.addEventListener("pointerdown", press);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  return () => {
    stage.removeEventListener("pointerdown", press);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
  };
}
