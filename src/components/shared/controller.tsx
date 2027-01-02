"use client";

import { useEffect, useRef } from "react";
import { CONTROLS, PLAYER_KEYS, controlOf, nextBox, pushOf, stepHand, type Control, type Hand, type Spot } from "@/lib/controller";

/**
 * What the page says about itself, so that a controller can do everywhere what fingers do:
 *
 * - `data-hand` on the picture of a game: a hand on the screen touches it. "touch": both sticks move the hand.
 *   "map": the left stick moves the world. "walk": the left stick and the green button belong to the game, and
 *   the yellow button touches.
 * - `data-menu` on buttons to choose from; every dialog is one as well, and so is a page without a picture.
 * - `data-first` on the button that matters most, `data-back` on the one the yellow button presses, and
 *   `data-pause` on the one for the pause button.
 */
const MENUS = "[role=dialog], [data-menu]";
const BUTTONS = "button, a[href]";

const FINGER = 7701;
const DRAGGING = 7702;
/** Less than this is still a tap for the pictures, see `watch-fingers.ts` and `village-gestures.ts`. */
const SLACK = 14;
/** Milliseconds between two looks whether another menu has come up. */
const GLANCE = 250;
/** Milliseconds until a hand nobody moves goes away in a game that is steered without it. */
const REST = 7_000;

const KEY_NAMES: Partial<Record<Control, string>> = { green: " ", yellow: "b", pause: "p", handUp: "i", handDown: "k", handLeft: "j", handRight: "l" };

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches("input, textarea, [contenteditable=true]");

function isSeen(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 4 && height > 4 && !element.closest("[aria-hidden=true], [inert], .sr-only");
}

function lastSeen(within: ParentNode, wanted: string): HTMLElement | null {
  return [...within.querySelectorAll<HTMLElement>(wanted)].filter(isSeen).at(-1) ?? null;
}

/** The menu on top, or the whole page where there is no picture to play on. */
function menuNow(): HTMLElement | null {
  return lastSeen(document, MENUS) ?? (document.querySelector("canvas") ? null : document.body);
}

/** The picture the hand may touch right now. The brickworks are a dialog with a picture inside. */
function pictureNow(menu: HTMLElement | null): HTMLElement | null {
  return lastSeen(menu ?? document, "[data-hand]");
}

const choicesOf = (menu: HTMLElement) =>
  [...menu.querySelectorAll<HTMLElement>(BUTTONS)].filter((item) => isSeen(item) && item.tabIndex >= 0 && !item.matches(":disabled"));

function send(target: EventTarget, type: string, { x, y }: Spot, id: number, buttons: number): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: id,
      pointerType: "mouse",
      isPrimary: id === FINGER,
      button: type === "pointermove" ? -1 : 0,
      buttons,
      clientX: x,
      clientY: y,
    })
  );
}

/** Lets somebody play with a controller instead of a finger. As long as nobody uses one, it does nothing. */
export function Controller() {
  const handRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const held = new Set<Control>();
    let hand: Hand = { x: 0, y: 0, held: 0 };
    let isShown = false;
    let isPlaced = false;
    let lastMoved = 0;
    let frame = 0;
    let glance = 0;
    /** The menu in which something has been chosen already. */
    let chosenIn: HTMLElement | null = null;
    let touch: { by: Control; on: Element; at: Spot } | null = null;
    let drag: { on: Element; start: Spot; at: Spot; isMoving: boolean } | null = null;

    const draw = () => {
      const figure = handRef.current;
      if (!figure) return;
      figure.style.opacity = isShown ? "1" : "0";
      figure.style.transform = `translate(${hand.x}px, ${hand.y}px) scale(${touch ? 0.82 : 1})`;
    };
    const show = () => {
      if (!isPlaced) hand = { x: window.innerWidth / 2, y: window.innerHeight * 0.55, held: 0 };
      isPlaced = true;
      isShown = true;
      lastMoved = performance.now();
      draw();
    };
    const hide = () => {
      isShown = false;
      draw();
    };

    const release = () => {
      if (!touch) return;
      const { on, at } = touch;
      touch = null;
      send(on, "pointerup", at, FINGER, 0);
      on.closest<HTMLElement>(BUTTONS)?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: at.x, clientY: at.y })
      );
      draw();
    };
    const press = (on: Element, at: Spot, by: Control) => {
      release();
      touch = { by, on, at };
      send(on, "pointerdown", at, FINGER, 1);
      draw();
    };
    const underHand = () => document.elementFromPoint(hand.x, hand.y);
    const pressHand = (by: Control) => {
      const on = underHand();
      if (on) press(on, { x: hand.x, y: hand.y }, by);
    };

    const choose = (item: HTMLElement | undefined, menu: HTMLElement) => {
      if (!item) return;
      chosenIn = menu;
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "nearest" });
    };
    /** What the choice is on, or null when this menu has only just come up. */
    const chosen = (menu: HTMLElement) => {
      const now = document.activeElement as HTMLElement | null;
      return chosenIn === menu && now && menu.contains(now) && now.matches(BUTTONS) && !now.matches(":disabled") ? now : null;
    };
    /** A sheet opens with its cross chosen, and that is not where a child should begin. */
    const begin = (menu: HTMLElement) => {
      const all = choicesOf(menu);
      choose(all.find((item) => item.matches("[data-first]")) ?? all.find((item) => !item.matches("[data-back]")) ?? all[0], menu);
    };

    const letGo = () => {
      if (!drag) return;
      if (drag.isMoving) send(drag.on, "pointerup", drag.at, DRAGGING, 0);
      drag = null;
    };
    /** Moves the picture as a finger would that pulls it along, and takes hold of it again before it is far away. */
    const pull = (on: Element, by: Spot) => {
      const box = on.getBoundingClientRect();
      if (drag && (drag.on !== on || Math.hypot(drag.at.x - drag.start.x, drag.at.y - drag.start.y) > box.height * 0.3)) letGo();
      if (!drag) {
        const start = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        drag = { on, start, at: start, isMoving: false };
      }
      drag.at = { x: drag.at.x - by.x, y: drag.at.y - by.y };
      if (!drag.isMoving) {
        if (Math.hypot(drag.at.x - drag.start.x, drag.at.y - drag.start.y) < SLACK) return;
        drag.isMoving = true;
        send(on, "pointerdown", drag.start, DRAGGING, 1);
      }
      send(on, "pointermove", drag.at, DRAGGING, 1);
    };

    let before = 0;
    const move = (now: number) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      const menu = menuNow();
      const picture = pictureNow(menu);
      const does = picture?.dataset.hand;
      const list = [...held];
      const feet = pushOf(list.filter((control) => !control.startsWith("hand")));
      const point = pushOf(does === "touch" ? list : list.filter((control) => control.startsWith("hand")));
      const { hand: next, over } = stepHand(hand, point, dt, window.innerWidth, window.innerHeight);
      const moved = next.x !== hand.x || next.y !== hand.y;
      hand = next;
      if (point.x !== 0 || point.y !== 0) lastMoved = now;
      if (moved) {
        const at = { x: hand.x, y: hand.y };
        if (touch) {
          touch.at = at;
          send(touch.on, "pointermove", at, FINGER, 1);
        } else if (picture) {
          const on = underHand();
          if (on) send(on, "pointermove", at, FINGER, 0);
        }
        draw();
      }
      let along = { x: 0, y: 0 };
      if (does === "map" || does === "walk") along = over;
      if (does === "map") along = { x: along.x + feet.x * dt * window.innerHeight * 0.8, y: along.y + feet.y * dt * window.innerHeight * 0.8 };
      // On the map two fingers at once would mean zooming.
      if (picture && (along.x !== 0 || along.y !== 0) && !(does === "map" && touch)) pull(picture, along);
      else letGo();
      frame = held.size > 0 ? requestAnimationFrame(move) : 0;
      if (frame === 0) letGo();
    };
    const keepMoving = () => {
      if (frame !== 0) return;
      before = performance.now();
      frame = requestAnimationFrame(move);
    };

    const isUsed = () => document.documentElement.classList.contains("with-controller");
    const look = () => {
      const menu = menuNow();
      const picture = pictureNow(menu);
      const does = picture?.dataset.hand;
      if (does === "touch" || does === "map") {
        if (!isShown) show();
      } else if (isShown && (menu || performance.now() - lastMoved > REST)) {
        hide();
      }
      if (menu && !picture && !chosen(menu) && !isTyping(document.activeElement)) begin(menu);
    };
    const take = () => {
      if (isUsed()) return;
      document.documentElement.classList.add("with-controller");
      glance = window.setInterval(look, GLANCE);
    };
    const leave = () => {
      window.clearInterval(glance);
      document.documentElement.classList.remove("with-controller");
      chosenIn = null;
      hide();
    };

    /** True when the controller has done something and the game should not do anything as well. */
    const act = (control: Control, isRepeated: boolean): boolean => {
      const menu = menuNow();
      const picture = pictureNow(menu);
      const does = picture?.dataset.hand;
      const isHand = control.startsWith("hand");
      const isStick = pushOf([control]).x !== 0 || pushOf([control]).y !== 0;

      if (isHand) {
        // In a menu both sticks do the same, because a small child does not care which one it is.
        if (menu && !picture) return step(menu, control);
        if (!isShown) show();
        held.add(control);
        keepMoving();
        return true;
      }
      if (isStick) {
        if (menu && !picture) return step(menu, control);
        if (does !== "touch" && does !== "map") return false;
        held.add(control);
        keepMoving();
        return true;
      }
      if (control === "green") {
        if (isRepeated) return touch !== null || menu !== null || does === "touch" || does === "map";
        if (isShown && underHand()?.closest(BUTTONS)) {
          pressHand(control);
          return true;
        }
        if (menu && !picture) {
          const item = chosen(menu);
          if (!item) {
            begin(menu);
            return true;
          }
          const box = item.getBoundingClientRect();
          press(item, { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }, control);
          return true;
        }
        if (does !== "touch" && does !== "map") return false;
        if (isShown) pressHand(control);
        else show();
        return true;
      }
      if (control === "yellow") {
        if (isRepeated) return touch !== null;
        if (does === "walk") {
          if (!isShown) show();
          pressHand(control);
          return true;
        }
        const back = lastSeen(menu ?? document, "[data-back]");
        back?.click();
        return back !== null;
      }
      if (menu || isRepeated) return false;
      const pause = lastSeen(document, "[data-pause]");
      pause?.click();
      return pause !== null;
    };
    const step = (menu: HTMLElement, control: Control): boolean => {
      const now = chosen(menu);
      if (!now) {
        begin(menu);
        return true;
      }
      const all = choicesOf(menu);
      const next = nextBox(
        all.map((item) => item.getBoundingClientRect()),
        all.indexOf(now),
        pushOf([control])
      );
      choose(all[next], menu);
      return true;
    };

    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      const found = controlOf(event.code);
      if (!found) return;
      // So far every game has one player, and all controllers steer that one.
      if (found.player !== 0) return translate(event, found.control);
      take();
      if (!act(found.control, event.repeat)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const up = (event: KeyboardEvent) => {
      const found = controlOf(event.code);
      if (!found) return;
      if (found.player !== 0) return isTyping(event.target) ? undefined : translate(event, found.control);
      // Also when a field to write in has come up meanwhile, or the hand would go on for ever.
      held.delete(found.control);
      if (touch?.by === found.control) {
        release();
        // A button must not be pressed once more by the browser itself.
        event.preventDefault();
      }
    };
    const translate = (event: KeyboardEvent, control: Control) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const code = PLAYER_KEYS[0][control];
      event.target?.dispatchEvent(
        new KeyboardEvent(event.type, { code, key: KEY_NAMES[control] ?? code, repeat: event.repeat, bubbles: true, cancelable: true, composed: true })
      );
    };
    const forget = () => {
      for (const control of CONTROLS) held.delete(control);
      touch = null;
      letGo();
      draw();
    };
    // Whoever takes the finger or the mouse again does not need the hand.
    const point = (event: PointerEvent) => {
      if (event.isTrusted && isUsed()) leave();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", forget);
    window.addEventListener("pointerdown", point, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", forget);
      window.removeEventListener("pointerdown", point, true);
      window.clearInterval(glance);
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove("with-controller");
    };
  }, []);

  return (
    <div ref={handRef} aria-hidden="true" className="fixed left-0 top-0 z-[100] pointer-events-none origin-top-left" style={{ opacity: 0 }}>
      {/* The tip of the finger is the spot that is touched. */}
      <svg viewBox="0 0 48 56" className="w-16 h-[4.65rem] -ml-[1.65rem] -mt-1 drop-shadow-lg">
        <path
          d="M20 4a5 5 0 0 1 5 5v15l12 3a7 7 0 0 1 5 8l-2 11a8 8 0 0 1-8 7H22a9 9 0 0 1-7-3L5 37a5 5 0 0 1 7-7l3 3V9a5 5 0 0 1 5-5z"
          className="fill-paper-elevated stroke-ink"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
