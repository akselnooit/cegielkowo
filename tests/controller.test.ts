import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTROLS, MARGIN, PLAYER_KEYS, controlOf, nextBox, pushOf, stepHand, type Box, type Hand } from "@/lib/controller";

const box = (left: number, top: number, width = 100, height = 60): Box => ({ left, top, right: left + width, bottom: top + height });

describe("the keys of the controllers", () => {
  it("are different for every player and every control, so that four can play on one screen", () => {
    const all = PLAYER_KEYS.flatMap((keys) => CONTROLS.map((control) => keys[control]));
    expect(all).toHaveLength(44);
    expect(new Set(all).size).toBe(44);
  });

  it("leave alone what the games and the browser use themselves", () => {
    for (const code of ["Enter", "Tab", "Escape", "KeyE", "ShiftLeft", "Digit1", "Digit5", "F5", "Backspace"]) {
      expect(controlOf(code)).toBeNull();
    }
  });

  it("say who has pressed what", () => {
    expect(controlOf("Space")).toEqual({ player: 0, control: "green" });
    expect(controlOf("KeyW")).toEqual({ player: 1, control: "up" });
    expect(controlOf("NumpadDecimal")).toEqual({ player: 2, control: "yellow" });
    expect(controlOf("BracketRight")).toEqual({ player: 3, control: "pause" });
  });
});

describe("the program of the controller", () => {
  /** Numbers of the HID usage table "Keyboard/Keypad" and what a browser calls those keys. */
  const USAGES: Record<number, string> = {
    0x2c: "Space", 0x30: "BracketRight", 0x33: "Semicolon", 0x36: "Comma", 0x37: "Period",
    0x4f: "ArrowRight", 0x50: "ArrowLeft", 0x51: "ArrowDown", 0x52: "ArrowUp",
    0x56: "NumpadSubtract", 0x62: "Numpad0", 0x63: "NumpadDecimal",
    ...Object.fromEntries(Array.from({ length: 26 }, (_, i) => [0x04 + i, `Key${String.fromCharCode(65 + i)}`])),
    ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [0x59 + i, `Numpad${i + 1}`])),
  };

  it("sends the keys the game listens to", () => {
    const source = readFileSync("controller/firmware/include/keys.h", "utf8");
    const rows = [...source.matchAll(/^ {4}\{((?:0x[0-9A-F]{2}(?:, )?)+)\}/gm)].map(([, row]) => row.split(", ").map(Number));
    expect(rows.map((row) => row.map((usage) => USAGES[usage]))).toEqual(
      PLAYER_KEYS.map((keys) => CONTROLS.map((control) => keys[control]))
    );
  });
});

describe("a stick", () => {
  it("is not faster across the corner", () => {
    const { x, y } = pushOf(["up", "right"]);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(x).toBeGreaterThan(0);
    expect(y).toBeLessThan(0);
  });

  it("rests when it is pushed both ways, and buttons do not push it", () => {
    expect(pushOf(["left", "right", "green", "pause"])).toEqual({ x: 0, y: 0 });
  });
});

describe("the choice in a menu", () => {
  // As in the menu of a game: one wide button, a row of three, and a row of two.
  const menu = [box(0, 0, 320, 80), box(0, 100), box(110, 100), box(220, 100), box(0, 180, 155), box(165, 180, 155)];
  const down = { x: 0, y: 1 };
  const up = { x: 0, y: -1 };
  const right = { x: 1, y: 0 };

  it("goes to the next row and not past it", () => {
    expect([1, 2, 3]).toContain(nextBox(menu, 0, down));
    expect(nextBox(menu, 1, down)).toBe(4);
    expect(nextBox(menu, 3, down)).toBe(5);
    expect(nextBox(menu, 2, up)).toBe(0);
  });

  it("goes along a row", () => {
    expect(nextBox(menu, 1, right)).toBe(2);
    expect(nextBox(menu, 2, right)).toBe(3);
  });

  it("stays where it is at the end", () => {
    expect(nextBox(menu, 0, up)).toBe(-1);
    expect(nextBox(menu, 5, down)).toBe(-1);
    expect(nextBox([], 0, down)).toBe(-1);
  });

  it("reaches every button from every other one", () => {
    const ways = [down, up, right, { x: -1, y: 0 }];
    for (let start = 0; start < menu.length; start++) {
      const reached = new Set([start]);
      for (const at of reached) for (const way of ways) if (nextBox(menu, at, way) >= 0) reached.add(nextBox(menu, at, way));
      expect(reached.size).toBe(menu.length);
    }
  });
});

describe("the hand on the screen", () => {
  const STEP = 1 / 60;
  const push = (hand: Hand, x: number, y: number, seconds: number, width = 1920, height = 1080) => {
    let over = { x: 0, y: 0 };
    for (let time = 0; time < seconds; time += STEP) ({ hand, over } = stepHand(hand, { x, y }, STEP, width, height));
    return { hand, over };
  };
  const centre: Hand = { x: 960, y: 540, held: 0 };

  it("begins slowly and crosses a television in less than three seconds", () => {
    const first = push(centre, 1, 0, 0.1).hand.x - centre.x;
    expect(first).toBeGreaterThan(10);
    expect(first).toBeLessThan(50);
    expect(push({ x: MARGIN, y: 540, held: 0 }, 1, 0, 3).hand.x).toBe(1920 - MARGIN);
  });

  it("is as slow again after a rest", () => {
    const { hand } = push(centre, 1, 0, 1);
    expect(stepHand(hand, { x: 0, y: 0 }, STEP, 1920, 1080).hand.held).toBe(0);
  });

  it("stays on the screen and says how hard it is pushed against the edge", () => {
    const { hand, over } = push(centre, 1, 0, 4, 375, 812);
    expect(hand.x).toBe(375 - MARGIN);
    expect(over.x).toBeGreaterThan(0);
    expect(over.y).toBe(0);
  });
});
