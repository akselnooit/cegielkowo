import { Face } from "@/components/people/face";
import { grouped, type Icon } from "@/components/shared/game-ui";
import type { Mate } from "@/components/shared/use-together";
import { pl } from "@/i18n/pl";

/** Only the faces, for a game in which the figures themselves can be seen. */
export function MateFaces({ mates }: { mates: readonly Mate[] }) {
  return (
    <ul aria-label={pl.game.together} className="flex gap-1.5">
      {mates.map(({ who, name, look }) => (
        <li
          key={who}
          aria-label={name}
          className="w-12 h-12 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center"
        >
          <Face look={look} className="w-9 h-9" />
        </li>
      ))}
    </ul>
  );
}

/** Whoever plays the same game right now, with a face and the number that counts in it. */
export function Mates({ mates, icon: Picture, label }: { mates: readonly Mate[]; icon: Icon; label: string }) {
  if (mates.length === 0) return null;
  return (
    <ul
      aria-label={pl.game.together}
      className="absolute left-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)] z-30 flex gap-2 pointer-events-none"
    >
      {mates.map(({ who, name, look, score }) => (
        <li
          key={who}
          aria-label={score === null ? name : `${name}, ${label}: ${score}`}
          className="h-10 pl-1 pr-3 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center gap-1.5 text-base font-semibold tabular-nums"
        >
          <Face look={look} className="w-8 h-8" />
          <Picture className="w-4 h-4 text-ink-muted" />
          {score === null ? "–" : grouped(score)}
        </li>
      ))}
    </ul>
  );
}
