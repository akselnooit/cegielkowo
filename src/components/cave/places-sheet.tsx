"use client";

import { ArrowUpDown, Castle, Dices, Flag, FlagTriangleRight, House, Rocket, Users } from "lucide-react";
import { Face } from "@/components/people/face";
import type { Figure } from "@/components/people/people";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { LANDMARKS, surpriseAt } from "@/lib/cave-buildings";
import type { Spot } from "@/lib/cave-grid";
import { LIFT, inFrontOf, type Landing } from "@/lib/cave-travel";

const PLACES: { id: "station" | "house" | "fortress"; icon: Icon; look: string; landing: Landing }[] = [
  { id: "station", icon: ArrowUpDown, look: "bg-ink-muted", landing: { ...LIFT, z: LIFT.z - 5 } },
  { id: "house", icon: House, look: "bg-terracotta", landing: inFrontOf(LANDMARKS.house) },
  { id: "fortress", icon: Castle, look: "bg-ink", landing: inFrontOf(LANDMARKS.fortress) },
];

function PlaceButton({ icon: Picture, name, look, onClick }: { icon: Icon; name: string; look: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-24 rounded-2xl text-paper flex flex-col items-center justify-center gap-1 text-base font-semibold hover:opacity-90 transition-opacity ${look}`}
    >
      <Picture className="w-12 h-12" />
      {name}
    </button>
  );
}

/** Where to jump in the cave: what everybody knows, the own flag, something new, or somebody who is there as well. */
export function PlacesSheet({
  flag,
  others,
  onJump,
  onPlant,
  onClose,
}: {
  flag: Spot | null;
  others: readonly Figure[];
  onJump: (landing: Landing) => void;
  onPlant: () => void;
  onClose: () => void;
}) {
  const text = pl.cave;
  return (
    <Sheet label={text.travel} isWide onClose={onClose}>
      <p className="px-4 pt-4 pb-3 short:pt-3 short:pb-2">
        <Rocket className="w-8 h-8 text-terracotta" />
      </p>
      <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
        <div className="grid grid-cols-2 short:grid-cols-4 gap-2">
          {PLACES.map(({ id, icon, look, landing }) => (
            <PlaceButton key={id} icon={icon} look={look} name={text.places[id]} onClick={() => onJump(landing)} />
          ))}
          <PlaceButton icon={Dices} look="bg-brass" name={text.places.surprise} onClick={() => onJump(inFrontOf(surpriseAt(Math.random())))} />
        </div>
        <div className="flex gap-2">
          {flag && (
            <button
              type="button"
              onClick={() => onJump({ ...flag, heading: Math.PI })}
              className="flex-1 h-16 rounded-2xl bg-sage text-paper inline-flex items-center justify-center gap-3 text-base font-semibold"
            >
              <Flag className="w-9 h-9 fill-current" />
              {text.places.flag}
            </button>
          )}
          <button
            type="button"
            aria-label={text.plant}
            onClick={onPlant}
            className="flex-1 h-16 rounded-2xl border-2 border-sage bg-paper-elevated text-sage inline-flex items-center justify-center gap-2 px-2 text-base font-semibold"
          >
            <FlagTriangleRight className="w-9 h-9 shrink-0" />
            {text.plant}
          </button>
        </div>
        {others.length > 0 && (
          <>
            <p className="pt-1 inline-flex items-center gap-2 text-xl font-semibold tabular-nums" aria-label={`${text.here}: ${others.length + 1}`}>
              <Users className="w-6 h-6 text-sage" />
              {others.length + 1}
            </p>
            <ul className="grid short:grid-cols-2 gap-2">
              {/* Right where they are, because only there it is certain that somebody has room. */}
              {others.map(({ who, name, look, x, y, z, heading }) => (
                <li key={who}>
                  <button
                    type="button"
                    aria-label={`${text.toPerson}: ${name}`}
                    onClick={() => onJump({ x, y, z, heading })}
                    className="w-full h-16 pl-2 pr-3 rounded-2xl border-2 border-line bg-paper-elevated inline-flex items-center gap-3 text-left hover:border-sage transition-colors"
                  >
                    <Face look={look} className="w-12 h-12 shrink-0" />
                    <span className="flex-1 min-w-0 truncate text-lg font-semibold">{name}</span>
                    <Rocket className="w-7 h-7 shrink-0 text-terracotta" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  );
}
