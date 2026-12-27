"use client";

import { useEffect, useState } from "react";
import { Footprints, House, Rocket } from "lucide-react";
import { Sheet } from "@/components/shared/sheet";
import { BuildingPicture } from "@/components/village/village-panels";
import type { Destination } from "@/components/village/world-scene";
import { pl } from "@/i18n/pl";
import { readStored, store } from "@/lib/storage";
import { JUMP_PAUSE } from "@/lib/travel";
import { floorOf, fullPrice, type BuildingId } from "@/lib/village";

const JUMPED = "cegielkowo_jumped";

/** Seconds until the next jump. It is kept on the device, because the server counts as well. */
export function secondsToJump(pause = JUMP_PAUSE): number {
  const at = readStored(JUMPED);
  // A clock that was put back must not lock anybody in.
  const gone = typeof at === "number" ? Date.now() - at : pause;
  return gone < 0 ? 0 : Math.max(0, Math.ceil((pause - gone) / 1000));
}

export function rememberJump(): void {
  store(JUMPED, Date.now());
}

/** The button for a jump, with the seconds until it is possible again. */
export function JumpButton({
  className,
  onOpen,
  title = pl.travel.title,
  pause = JUMP_PAUSE,
}: {
  className: string;
  onOpen: () => void;
  title?: string;
  /** Milliseconds between two jumps. */
  pause?: number;
}) {
  const [left, setLeft] = useState(() => secondsToJump(pause));
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(secondsToJump(pause)), 250);
    return () => window.clearInterval(timer);
  }, [pause]);
  const label = left > 0 ? `${pl.travel.wait} ${left}` : title;
  return (
    <button type="button" aria-label={label} title={title} disabled={left > 0} onClick={onOpen} className={`${className} relative`}>
      <Rocket className={`w-8 h-8 ${left > 0 ? "opacity-25" : "text-terracotta"}`} />
      {left > 0 && <span className="absolute inset-0 inline-flex items-center justify-center text-xl font-semibold tabular-nums">{left}</span>}
    </button>
  );
}

/** The building one recognises a village by: the most expensive one that stands there. */
function landmarkOf({ village }: Destination): BuildingId | null {
  const [best] = village.filter((site) => floorOf(site) > 0).sort((a, b) => fullPrice(b.building) - fullPrice(a.building) || b.bricks - a.bricks);
  return best?.building ?? null;
}

/** Where to jump: the own village first, then the closest ones, each with its landmark and those who are there. */
export function TravelSheet({
  places,
  own,
  onJump,
  onClose,
}: {
  places: readonly Destination[];
  own: number;
  onJump: (village: number) => void;
  onClose: () => void;
}) {
  return (
    <Sheet label={pl.travel.title} onClose={onClose}>
      <p className="px-4 pt-4 pb-3">
        <Rocket className="w-8 h-8 text-terracotta" />
      </p>
      <ul className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2">
        {places.map((place) => {
          const { id, name, people } = place;
          const landmark = landmarkOf(place);
          return (
            <li key={id}>
              <button
                type="button"
                aria-label={people > 0 ? `${name}. ${pl.travel.here}: ${people}` : name}
                onClick={() => onJump(id)}
                className={`w-full h-20 pl-2 pr-4 rounded-2xl border-2 inline-flex items-center gap-3 text-left hover:border-sage transition-colors ${
                  id === own ? "bg-terracotta-soft border-terracotta" : "bg-paper-elevated border-line"
                }`}
              >
                <span className="w-16 h-16 shrink-0 inline-flex items-center justify-center">
                  {id === own || !landmark ? (
                    <House className={`w-10 h-10 ${id === own ? "text-terracotta" : "text-ink-subtle"}`} />
                  ) : (
                    <BuildingPicture id={landmark} className="w-16 h-16 object-contain" />
                  )}
                </span>
                <span className="flex-1 min-w-0 truncate text-lg font-semibold">{name}</span>
                {people > 0 && (
                  <span className="shrink-0 h-9 px-3 rounded-full bg-sage text-paper inline-flex items-center gap-1 text-lg font-semibold tabular-nums">
                    <Footprints className="w-5 h-5" />
                    {people}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
