"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Dices } from "lucide-react";
import { HAIR_COLORS, OUTFITS, SKINS } from "@/components/people/avatar-model";
import { MirrorScene } from "@/components/people/mirror-scene";
import { startGameLoop } from "@/components/shared/game-loop";
import { bigButton, Sheet } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { LOOK_PARTS, changedLook, randomLook, type Look, type LookPart } from "@/lib/avatar";

/** Rows that change a colour show it on their arrows. */
const COLORS: Partial<Record<LookPart, readonly number[]>> = { hairColor: HAIR_COLORS, skin: SKINS, outfit: OUTFITS };

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

/** Dresses the figure of the player. The arrows are beside the part they change, from the hat down to the clothes. */
export function Wardrobe({
  look: firstLook,
  onDone,
  onClose,
}: {
  look: Look;
  onDone: (look: Look) => void;
  onClose: () => void;
}) {
  const text = pl.walk;
  const [look, setLook] = useState(firstLook);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mirrorRef = useRef<MirrorScene | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let mirror: MirrorScene;
    try {
      mirror = new MirrorScene(canvas);
    } catch {
      return;
    }
    mirrorRef.current = mirror;
    const stop = startGameLoop({
      running: () => true,
      step: () => [],
      over: () => false,
      draw: (_, dt) => mirror.draw(dt),
      afterFrame: () => {},
      end: () => {},
    });
    return () => {
      stop();
      mirrorRef.current = null;
      mirror.dispose();
    };
  }, []);
  useEffect(() => {
    mirrorRef.current?.show(look);
  }, [look]);

  const arrows = (by: 1 | -1) => (
    <div className="flex flex-col justify-between">
      {LOOK_PARTS.map((part) => {
        const Arrow = by === 1 ? ChevronRight : ChevronLeft;
        const colors = COLORS[part];
        return (
          <button
            key={part}
            type="button"
            aria-label={`${text.parts[part]}: ${by === 1 ? text.next : text.previous}`}
            onClick={() => setLook(changedLook(look, part, by))}
            className="relative w-14 h-[3.4rem] rounded-2xl bg-paper-elevated border-2 border-line-strong inline-flex items-center justify-center active:scale-90 transition-transform"
          >
            <Arrow className="w-9 h-9" />
            {colors && (
              <span
                className={`absolute top-1/2 -translate-y-1/2 w-3.5 h-8 rounded-full ${by === 1 ? "left-1" : "right-1"}`}
                style={{ background: css(colors[look[part]]) }}
              />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <Sheet label={text.dress} onClose={onClose}>
      <div className="overflow-y-auto p-4 pt-14 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4">
        <div className="flex justify-center gap-2">
          {arrows(-1)}
          <canvas ref={canvasRef} className="w-48 h-80 rounded-3xl bg-[#bfe3f4]" />
          {arrows(1)}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={text.random}
            onClick={() => setLook(randomLook(Math.floor(Math.random() * 2 ** 31)))}
            className="w-16 h-16 shrink-0 rounded-2xl bg-brass text-paper inline-flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <Dices className="w-9 h-9" />
          </button>
          <button type="button" aria-label={text.done} onClick={() => onDone(look)} className={`${bigButton} bg-sage text-paper`}>
            <Check className="w-11 h-11" />
          </button>
        </div>
      </div>
    </Sheet>
  );
}
