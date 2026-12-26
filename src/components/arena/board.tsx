"use client";

import { useEffect, useState } from "react";
import { Sword, Trophy, User } from "lucide-react";
import { Face } from "@/components/people/face";
import { ask } from "@/components/shared/ask";
import { Sheet } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { POINTS } from "@/lib/duel";
import type { Board, Rank } from "@/lib/world-view";

/** Others win points as well, so the board is read again now and then. */
const REFRESH = 20_000;
const MEDALS = ["🥇", "🥈", "🥉"];

/** The board of the heroes. `wins` changes whenever the player has won points. */
export function useBoard(isHero: boolean, wins: number): Board | null {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    if (!isHero) return;
    let isOpen = true;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      const answer = await ask("/api/board");
      if (isOpen && answer.ok) setBoard(answer.data.board as Board);
    };
    // The points of a moment ago have to be written down first.
    const first = window.setTimeout(read, wins > 0 ? 400 : 0);
    const timer = window.setInterval(read, REFRESH);
    return () => {
      isOpen = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [isHero, wins]);
  return board;
}

function Ranks({ best, own }: { best: readonly Rank[]; own: number }) {
  return (
    <ol className="space-y-1.5">
      {best.map(({ village, name, look, points }, i) => (
        <li
          key={village}
          aria-label={`${i + 1}. ${name}, ${pl.arena.points}: ${points}`}
          className={`h-12 px-2 rounded-xl border inline-flex w-full items-center gap-2 ${
            village === own ? "bg-terracotta-soft border-terracotta" : "bg-paper-elevated border-line"
          }`}
        >
          <span className="w-7 text-center text-lg font-semibold tabular-nums">{MEDALS[i] ?? i + 1}</span>
          <Face look={look} className="w-9 h-9 shrink-0" />
          <span className="flex-1 min-w-0 truncate text-base font-semibold">{name}</span>
          <span className="text-lg font-semibold tabular-nums text-brass">{points}</span>
        </li>
      ))}
    </ol>
  );
}

/** Always there beside the world on a computer. */
export function BoardSide({ board, own }: { board: Board; own: number }) {
  return (
    <aside
      aria-label={pl.arena.board}
      className="hidden lg:flex absolute right-3 top-20 z-10 w-60 max-h-[calc(100%-28rem)] flex-col gap-2 rounded-2xl bg-paper/95 border border-line shadow-card p-2"
    >
      <p className="px-1 flex items-center justify-between text-base font-semibold tabular-nums">
        <Trophy className="w-5 h-5 text-brass" />
        <span aria-label={`${pl.arena.points}: ${board.own.points}`}>{board.own.points}</span>
      </p>
      <div className="overflow-y-auto">
        <Ranks best={board.best.slice(0, 5)} own={own} />
      </div>
    </aside>
  );
}

export function BoardButton({ board, onOpen }: { board: Board | null; onOpen: () => void }) {
  const points = board?.own.points ?? 0;
  return (
    <button
      type="button"
      aria-label={`${pl.arena.board}. ${pl.arena.points}: ${points}`}
      onClick={onOpen}
      className="lg:hidden absolute left-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+7.5rem)] z-10 h-12 px-4 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center gap-2 text-xl font-semibold tabular-nums"
    >
      <Trophy className="w-7 h-7 text-brass" />
      {points}
    </button>
  );
}

export function BoardSheet({ board, own, onClose }: { board: Board | null; own: number; onClose: () => void }) {
  const text = pl.arena;
  return (
    <Sheet label={text.board} onClose={onClose}>
      <p className="px-4 pt-4 pb-3 inline-flex items-center gap-2 text-2xl font-semibold tabular-nums">
        <Trophy className="w-7 h-7 text-brass" />
        <span aria-label={`${text.points}: ${board?.own.points ?? 0}`}>{board?.own.points ?? 0}</span>
        {board && board.own.points > 0 && (
          <span className="text-lg text-ink-muted" aria-label={`${text.place}: ${board.own.place}`}>
            #{board.own.place}
          </span>
        )}
      </p>
      <div className="overflow-y-auto overscroll-contain px-4 pb-3">
        {board && board.best.length > 0 ? <Ranks best={board.best} own={own} /> : <p className="py-4 text-base text-ink-muted">{text.empty}</p>}
      </div>
      <p className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center gap-6 text-lg font-semibold tabular-nums">
        <span className="inline-flex items-center gap-1.5" aria-label={`${text.rules.hero}: +${POINTS.hero}`}>
          <Sword className="w-6 h-6 text-sage" />👻 +{POINTS.hero}
        </span>
        <span className="inline-flex items-center gap-1.5" aria-label={`${text.rules.other}: +${POINTS.other}`}>
          <User className="w-6 h-6 text-ink-subtle" />👻 +{POINTS.other}
        </span>
      </p>
    </Sheet>
  );
}
