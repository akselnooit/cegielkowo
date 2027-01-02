"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Backpack, BrickWall, ChevronsUp, CloudOff, Pickaxe, Pointer, SmilePlus, Users, Volume2, VolumeX, X } from "lucide-react";
import { BlockPicture } from "@/components/cave/bag-sheet";
import { JumpButton } from "@/components/people/travel";
import type { Stick } from "@/components/people/walker";
import { DanceIcon, FlipIcon, JacksIcon, WaveIcon } from "@/components/shared/game-icons";
import type { Icon } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import { EMOTES, type ActId } from "@/lib/avatar-moves";
import type { Material } from "@/lib/cave-blocks";
import { countIn, type Bag } from "@/lib/cave-kit";
import { CAVE_JUMP_PAUSE } from "@/lib/cave-travel";

const GREETINGS: [Exclude<ActId, "jump">, Icon][] = [
  ["wave", WaveIcon],
  ["jacks", JacksIcon],
  ["flip", FlipIcon],
  ["dance", DanceIcon],
];
const WAYS: Record<string, [number, number]> = {
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const plain = "bg-paper-elevated/95 border border-line shadow-card";
const round = "pointer-events-auto shrink-0 w-14 h-14 short:w-12 short:h-12 rounded-full inline-flex items-center justify-center active:scale-90 transition-transform";

/** What somebody who is here for the first time should try next. */
export type Lesson = "walk" | "dig" | "take" | "build";

/** One place of the bar at the bottom: the pickaxe, something to build with, or the bag. */
function Slot({
  label,
  isChosen,
  isHinted = false,
  onChoose,
  children,
}: {
  label: string;
  isChosen: boolean;
  isHinted?: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isChosen}
      onClick={onChoose}
      className={`pointer-events-auto flex-1 max-w-20 short:max-w-[3.6rem] h-[4.25rem] short:h-[3.6rem] rounded-2xl border-4 short:border-[3px] flex flex-col items-center justify-center transition-transform active:scale-95 ${
        isChosen ? "bg-paper-elevated border-sage -translate-y-1.5 shadow-card" : "bg-paper-elevated/90 border-transparent"
      } ${isHinted ? "animate-bounce border-brass" : ""}`}
    >
      {children}
    </button>
  );
}

/** The buttons around the picture of the cave. What lies in the hand decides what a touch on the cave does. */
export function CaveControls({
  bag,
  bricks,
  slots,
  hand,
  lesson,
  others,
  online,
  muted,
  attacks,
  onHand,
  onBag,
  onUp,
  onPlaces,
  onMuted,
  onStick,
  onJump,
  onAct,
  onEmote,
}: {
  bag: Bag;
  bricks: number;
  /** What is at hand for building. */
  slots: readonly Material[];
  /** Null for the pickaxe. */
  hand: Material | null;
  /** Null for somebody who knows how everything works. */
  lesson: Lesson | null;
  /** How many others are in the cave. */
  others: number;
  online: boolean;
  muted: boolean;
  /** Only heroes have these. */
  attacks?: React.ReactNode;
  onHand: (material: Material | null) => void;
  onBag: () => void;
  onUp: () => void;
  onPlaces: () => void;
  onMuted: () => void;
  /** The keys of a computer do what the finger does on a phone. */
  onStick: (stick: Stick | null) => void;
  onJump: (isPressed: boolean) => void;
  onAct: (act: ActId) => void;
  onEmote: (emote: number) => void;
}) {
  const text = pl.cave;
  const [greeting, setGreeting] = useState(false);
  const isHero = attacks !== undefined;
  const live = useRef({ onStick, onJump, onHand, onBag, slots, isHero });
  useEffect(() => {
    live.current = { onStick, onJump, onHand, onBag, slots, isHero };
  });

  useEffect(() => {
    const pressed = new Set<string>();
    const push = () => {
      let [x, y] = [0, 0];
      for (const code of pressed) {
        x += WAYS[code][0];
        y += WAYS[code][1];
      }
      const far = Math.hypot(x, y);
      live.current.onStick(far > 0 ? { x: x / far, y: y / far } : null);
    };
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey) return;
      const digit = /^Digit([1-5])$/.exec(event.code);
      const isButton = event.target instanceof HTMLButtonElement;
      if (event.code in WAYS) {
        pressed.add(event.code);
        push();
      } else if (event.code === "ShiftLeft" || (event.code === "Space" && !live.current.isHero && !isButton)) {
        live.current.onJump(true);
      } else if (event.code === "KeyE") {
        live.current.onBag();
      } else if (digit && !live.current.isHero) {
        const place = Number(digit[1]) - 1;
        live.current.onHand(place === 0 ? null : (live.current.slots[place - 1] ?? null));
      } else {
        return;
      }
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      if (pressed.delete(event.code)) push();
      if (event.code === "Space" || event.code === "ShiftLeft") live.current.onJump(false);
    };
    const forget = () => {
      pressed.clear();
      live.current.onStick(null);
      live.current.onJump(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", forget);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", forget);
    };
  }, []);

  const Sound = muted ? VolumeX : Volume2;
  return (
    <div className="absolute inset-0 z-10 pointer-events-none">
      <header className="absolute left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] short:pt-2 flex items-start gap-2">
        <button type="button" data-pause aria-label={text.goUp} title={text.goUp} onClick={onUp} className={`${round} ${plain}`}>
          <ChevronsUp className="w-9 h-9" />
        </button>
        <button
          type="button"
          aria-label={`${text.here}: ${others + 1}`}
          onClick={onPlaces}
          className={`pointer-events-auto h-14 short:h-12 px-4 rounded-full inline-flex items-center gap-2 text-xl font-semibold tabular-nums ${plain}`}
        >
          <Users className="w-7 h-7 text-sage" />
          {others + 1}
        </button>
        {!online && (
          <span role="status" aria-label={pl.game.village.offline} className="w-14 h-14 rounded-full bg-terracotta text-paper inline-flex items-center justify-center">
            <CloudOff className="w-7 h-7" />
          </span>
        )}
        <span className="ml-auto flex gap-2">
          <button type="button" aria-label={muted ? pl.game.soundOn : pl.game.soundOff} onClick={onMuted} className={`${round} ${plain}`}>
            <Sound className="w-7 h-7" />
          </button>
          <JumpButton className={`${round} ${plain}`} onOpen={onPlaces} title={text.travel} pause={CAVE_JUMP_PAUSE} />
        </span>
      </header>

      {/* White, because the hints lie on the picture of the cave and not on paper. */}
      {lesson === "walk" && (
        <div
          aria-hidden="true"
          className="absolute left-[calc(env(safe-area-inset-left)+1.5rem)] bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6.25rem)] short:bottom-6 w-32 h-32 short:w-28 short:h-28 rounded-full border-4 border-white/80 bg-white/25 inline-flex items-center justify-center"
        >
          <Pointer className="w-12 h-12 text-white drop-shadow animate-bounce" />
        </div>
      )}
      {(lesson === "dig" || lesson === "build") && (
        <span aria-hidden="true" className="absolute left-[42%] top-[38%]">
          <span className="absolute -left-3 -top-4 w-14 h-14 rounded-full border-4 border-white animate-ping" />
          <Pointer className="w-14 h-14 text-white fill-shade/40 drop-shadow-lg" />
        </span>
      )}

      {/* Held upright the buttons are above the bar, and held sideways they are beside it. */}
      <div className="absolute right-[calc(env(safe-area-inset-right)+0.75rem)] bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5.25rem)] short:bottom-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col short:flex-row items-end gap-2">
        {greeting && (
          <ul className={`pointer-events-auto grid grid-cols-4 gap-1 rounded-2xl p-2 short:absolute short:w-max short:bottom-[4rem] ${isHero ? "short:right-[13rem]" : "short:right-20"} ${plain}`}>
            {GREETINGS.map(([act, Picture]) => (
              <li key={act}>
                <button
                  type="button"
                  aria-label={pl.walk.acts[act]}
                  onClick={() => {
                    onAct(act);
                    setGreeting(false);
                  }}
                  className="w-[3.25rem] h-[3.25rem] rounded-xl inline-flex items-center justify-center active:scale-90 transition-transform"
                >
                  <Picture className="w-10 h-10 text-terracotta" />
                </button>
              </li>
            ))}
            {EMOTES.map((emote, i) => (
              <li key={emote}>
                <button
                  type="button"
                  aria-label={`${pl.walk.emote}: ${emote}`}
                  onClick={() => {
                    onEmote(i);
                    setGreeting(false);
                  }}
                  className="w-[3.25rem] h-[3.25rem] rounded-xl text-4xl leading-none active:scale-90 transition-transform"
                >
                  {emote}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={`flex gap-2 short:flex-col short:items-end ${isHero ? "" : "flex-col items-end"}`}>
          <button
            type="button"
            aria-label={text.greet}
            aria-expanded={greeting}
            title={text.greet}
            onClick={() => setGreeting(!greeting)}
            className={`${round} ${greeting ? plain : "bg-brass text-paper shadow-card"}`}
          >
            {greeting ? <X className="w-8 h-8" /> : <SmilePlus className="w-9 h-9" />}
          </button>
          <button
            type="button"
            aria-label={text.jump}
            title={text.jump}
            onPointerDown={() => onJump(true)}
            onPointerUp={() => onJump(false)}
            onPointerLeave={() => onJump(false)}
            onPointerCancel={() => onJump(false)}
            // A click without a finger comes from a screen reader or a key.
            onClick={(event) => {
              if (event.detail > 0) return;
              onJump(true);
              window.setTimeout(() => onJump(false), 120);
            }}
            className={`${round} ${plain} ${isHero ? "" : "!w-[4.5rem] !h-[4.5rem]"}`}
          >
            <ArrowBigUpDash className={isHero ? "w-9 h-9" : "w-12 h-12"} />
          </button>
        </div>
        {attacks && <div className="short:-ml-8 short:-mt-11 short:scale-[0.8] origin-bottom-right">{attacks}</div>}
      </div>

      <nav
        aria-label={text.hand}
        className={`absolute inset-x-0 bottom-0 mx-auto max-w-lg px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:pb-[max(0.4rem,env(safe-area-inset-bottom))] flex justify-center gap-1.5 short:gap-1 ${
          isHero ? "short:right-32" : ""
        }`}
      >
        <Slot label={text.dig} isChosen={hand === null} onChoose={() => onHand(null)}>
          <Pickaxe className="w-10 h-10 short:w-8 short:h-8 text-terracotta" />
        </Slot>
        {slots.map((material, i) => {
          const count = countIn(bag, material);
          return (
            <Slot
              key={material}
              label={`${text.build}: ${text.materials[material]}, ${text.left}: ${count}`}
              isChosen={hand === material}
              isHinted={lesson === "take" && i === 0}
              onChoose={() => onHand(material)}
            >
              <BlockPicture material={material} className={`h-9 short:h-7 object-contain ${count === 0 ? "opacity-35" : ""}`} />
              <span className={`text-base leading-5 font-semibold tabular-nums ${count === 0 ? "text-terracotta" : ""}`}>{count}</span>
            </Slot>
          );
        })}
        <Slot label={`${text.bag}. ${pl.game.bricks}: ${bricks}`} isChosen={false} onChoose={onBag}>
          <Backpack className="w-9 h-9 short:w-7 short:h-7 text-ink-muted" />
          <span className="inline-flex items-center gap-0.5 text-sm leading-4 font-semibold tabular-nums">
            <BrickWall className="w-3.5 h-3.5 text-terracotta" />
            {bricks}
          </span>
        </Slot>
      </nav>
    </div>
  );
}
