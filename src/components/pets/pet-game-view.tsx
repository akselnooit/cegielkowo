"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { BrickWall, Check, House, PawPrint, X } from "lucide-react";
import { MateFaces } from "@/components/shared/mates";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { useTogether } from "@/components/shared/use-together";
import { toolPicture } from "@/components/pets/pet-scene";
import { PetRequests, PetStage, type PetReport } from "@/components/pets/pet-stage";
import { pl } from "@/i18n/pl";
import { NEEDS } from "@/lib/pet-care";
import { ROUND_BRICKS } from "@/lib/wallet";

const pill =
  "h-12 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center";

/** The calm game for the youngest: choose a dog or a cat and look after it. Nothing here can be lost. */
export function PetGameView({ player }: { player: Player }) {
  const text = pl.game.pets;
  const { games, play } = useGames(player);
  const { wallet } = games;
  const [report, setReport] = useState<PetReport | null>(null);
  const { sounds } = useSounds();
  const [requests] = useState(() => new PetRequests());
  const { link, mates } = useTogether("pets");
  useGameSurface();
  usePresence();

  const pay = useCallback(() => {
    play({ game: "pets", action: "finish" });
  }, [play]);

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <PetStage link={link} sounds={sounds} requests={requests} onReport={setReport} onCared={pay} />

      <header className="absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between pointer-events-none">
        <Link
          href="/"
          aria-label={`${pl.game.village.title}, ${pl.game.bricks}: ${wallet.bricks}`}
          className={`${pill} pointer-events-auto px-4 gap-2 text-2xl font-semibold tabular-nums`}
        >
          <House className="w-7 h-7 text-terracotta" />
          <BrickWall className="w-6 h-6 text-terracotta" />
          {wallet.bricks}
        </Link>
        <MateFaces mates={mates} />
        {report ? (
          <button
            type="button"
            data-back
            aria-label={text.back}
            onClick={() => requests.leave()}
            className={`${pill} pointer-events-auto w-16 h-16`}
          >
            <PawPrint className="w-9 h-9 text-terracotta" />
          </button>
        ) : (
          <Link href="/games" data-back aria-label={pl.game.others} className={`${pill} pointer-events-auto w-12`}>
            <X className="w-6 h-6" />
          </Link>
        )}
      </header>

      {report && !report.cared && (
        <nav className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center gap-2">
          {NEEDS.map((need) => {
            const ready = report.done[need] >= 10;
            const chosen = report.tool === need;
            return (
              <button
                key={need}
                type="button"
                aria-label={text.tools[need]}
                aria-pressed={chosen}
                disabled={!report.usable[need]}
                onClick={() => requests.pickTool(need)}
                className={`relative flex-1 max-w-28 h-24 rounded-2xl border-4 inline-flex items-center justify-center overflow-hidden transition-colors ${
                  chosen && !ready
                    ? "bg-terracotta-soft border-terracotta"
                    : ready
                      ? "bg-sage-soft border-sage"
                      : "bg-paper-elevated border-line"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`text-5xl leading-none ${report.usable[need] ? "" : "opacity-40"}`}
                >
                  {toolPicture(need, report.kind)}
                </span>
                {ready ? (
                  <span className="absolute top-1 right-1 w-7 h-7 rounded-full bg-sage text-paper inline-flex items-center justify-center">
                    <Check className="w-5 h-5" />
                  </span>
                ) : (
                  <span
                    className="absolute bottom-0 left-0 h-2 bg-sage transition-[width]"
                    style={{ width: `${report.done[need] * 10}%` }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      )}

      {report?.cared && (
        <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-4">
          <span
            role="status"
            aria-label={`${pl.game.bricks}: +${ROUND_BRICKS}`}
            className={`${pill} h-16 px-6 gap-3 text-4xl tabular-nums`}
          >
            <BrickWall className="w-9 h-9 text-terracotta" />+{ROUND_BRICKS}
          </span>
          <button
            type="button"
            aria-label={text.next}
            onClick={() => requests.leave()}
            className="w-full max-w-sm h-24 rounded-2xl bg-sage text-paper inline-flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <PawPrint className="w-14 h-14" />
          </button>
        </div>
      )}
    </div>
  );
}
