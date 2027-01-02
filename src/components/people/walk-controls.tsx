"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsUp, Pointer, Shirt, SmilePlus, X } from "lucide-react";
import type { Stick } from "@/components/people/walker";
import { JumpButton } from "@/components/people/travel";
import { DanceIcon, FlipIcon, JacksIcon, JumpIcon, WaveIcon } from "@/components/shared/game-icons";
import type { Icon } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import { ACTS, EMOTES, type ActId } from "@/lib/avatar-moves";

const ACT_ICONS: Record<ActId, Icon> = {
  wave: WaveIcon,
  jump: JumpIcon,
  jacks: JacksIcon,
  flip: FlipIcon,
  dance: DanceIcon,
};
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
/** What the yellow button of a controller does, one after the other. */
const GREETINGS = ACTS.filter((act) => act !== "jump");
const round =
  "pointer-events-auto w-14 h-14 rounded-full border border-line shadow-card inline-flex items-center justify-center active:scale-90 transition-transform";

const plain = "bg-paper-elevated/95";

/** The buttons for somebody on foot: things to do, pictures to send, and the way back up. */
export function WalkControls({
  place,
  onStick,
  onAct,
  onEmote,
  onDress,
  onJump,
  onLeave,
  attacks,
}: {
  /** The village one is in, or null on the road. */
  place: string | null;
  /** The keys of a computer do what the finger does on a phone. */
  onStick: (stick: Stick | null) => void;
  onAct: (act: ActId) => void;
  onEmote: (emote: number) => void;
  onDress: () => void;
  /** Opens the list of villages to jump to. */
  onJump: () => void;
  onLeave: () => void;
  /** Heroes have these instead of the buttons for greeting. */
  attacks?: React.ReactNode;
}) {
  const text = pl.walk;
  const [choosing, setChoosing] = useState(false);
  const [hinting, setHinting] = useState(true);
  const isHero = attacks !== undefined;
  const greeted = useRef(0);

  useEffect(() => {
    const pressed = new Set<string>();
    const push = () => {
      let [x, y] = [0, 0];
      for (const code of pressed) {
        x += WAYS[code][0];
        y += WAYS[code][1];
      }
      const far = Math.hypot(x, y);
      onStick(far > 0 ? { x: x / far, y: y / far } : null);
    };
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey) return;
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (event.code in WAYS) {
        pressed.add(event.code);
        push();
      } else if (isHero) {
        return;
      } else if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
        onAct("jump");
      } else if (event.code === "KeyB") {
        onAct(GREETINGS[greeted.current++ % GREETINGS.length]);
      } else if (digit && ACTS[Number(digit[1]) - 1]) {
        onAct(ACTS[Number(digit[1]) - 1]);
      } else {
        return;
      }
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      if (pressed.delete(event.code)) push();
    };
    const forget = () => {
      pressed.clear();
      onStick(null);
    };
    // The hint has done its work as soon as somebody touches the world.
    const learn = (event: Event) => {
      if (event.target instanceof HTMLCanvasElement) setHinting(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", forget);
    window.addEventListener("pointerdown", learn);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", forget);
      window.removeEventListener("pointerdown", learn);
    };
  }, [onStick, onAct, isHero]);

  return (
    <div className="absolute inset-0 z-10 pointer-events-none">
      <header className="absolute inset-x-0 top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between gap-2">
        <button type="button" data-pause aria-label={text.above} title={text.above} onClick={onLeave} className={`shrink-0 ${round} ${plain}`}>
          <ChevronsUp className="w-9 h-9" />
        </button>
        {place && (
          <p
            role="status"
            className="min-w-0 h-12 px-4 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center text-lg font-semibold"
          >
            <span className="truncate">{place}</span>
          </p>
        )}
        <span className="shrink-0 flex gap-2">
          <JumpButton className={`${round} ${plain}`} onOpen={onJump} />
          <button type="button" aria-label={text.dress} title={text.dress} onClick={onDress} className={`${round} ${plain}`}>
            <Shirt className="w-8 h-8" />
          </button>
        </span>
      </header>

      {hinting && (
        <div
          aria-hidden="true"
          className="absolute left-6 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+1.5rem)] w-32 h-32 rounded-full border-4 border-paper/80 bg-paper/25 inline-flex items-center justify-center"
        >
          <Pointer className="w-12 h-12 text-paper drop-shadow animate-bounce" />
        </div>
      )}

      <div className="absolute right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-end gap-2">
        {choosing && (
          <ul className="pointer-events-auto grid grid-cols-4 gap-1 rounded-2xl bg-paper-elevated/95 border border-line shadow-card p-2">
            {EMOTES.map((emote, i) => (
              <li key={emote}>
                <button
                  type="button"
                  aria-label={`${text.emote}: ${emote}`}
                  onClick={() => {
                    onEmote(i);
                    setChoosing(false);
                  }}
                  className="w-[3.25rem] h-[3.25rem] rounded-xl text-4xl leading-none active:scale-90 transition-transform"
                >
                  {emote}
                </button>
              </li>
            ))}
          </ul>
        )}
        {attacks}
        <div className={isHero ? "hidden" : "grid grid-cols-2 gap-2"}>
          {ACTS.map((act) => {
            const Picture = ACT_ICONS[act];
            return (
              <button
                key={act}
                type="button"
                aria-label={text.acts[act]}
                title={text.acts[act]}
                onClick={() => onAct(act)}
                className={`${round} ${plain}`}
              >
                <Picture className="w-10 h-10 text-terracotta" />
              </button>
            );
          })}
          <button
            type="button"
            aria-label={text.emote}
            aria-expanded={choosing}
            title={text.emote}
            onClick={() => setChoosing(!choosing)}
            className={`${round} ${choosing ? plain : "bg-brass text-paper"}`}
          >
            {choosing ? <X className="w-8 h-8" /> : <SmilePlus className="w-9 h-9" />}
          </button>
        </div>
      </div>
    </div>
  );
}
