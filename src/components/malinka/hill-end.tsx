"use client";

import { ArrowDownRight, ArrowUpRight, BrickWall, Coins, House, Medal, Play, Snowflake, Star, Trophy } from "lucide-react";
import type { Crew } from "@/components/malinka/hill-crew";
import type { HillReport } from "@/components/malinka/hill-game";
import { SwapButton, TeamTables, MateTag } from "@/components/malinka/hill-table";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { rankOf, winsToNextRank, type HillRecord } from "@/lib/malinka-record";
import type { Reward } from "@/lib/wallet";

const text = pl.malinka;

export interface Ending {
  won: boolean;
  before: HillRecord;
  record: HillRecord;
}

/** How far somebody has got: the rank, and a dot for every match that is missing for the next one. */
export function RankCard({ record, before }: { record: HillRecord; before?: HillRecord }) {
  const rank = rankOf(record.won);
  const missing = winsToNextRank(record.won);
  const isNew = before !== undefined && rankOf(before.won) < rank;
  return (
    <div role="group" aria-label={`${text.rank}: ${text.ranks[rank - 1]}`} className={`rounded-2xl border-2 p-3 flex items-center gap-3 text-left ${isNew ? "border-brass bg-brass-soft" : "border-line bg-paper-elevated"}`}>
      <span className="shrink-0 w-14 h-14 rounded-full bg-brass text-paper inline-flex items-center justify-center relative">
        <Medal className="w-9 h-9" />
        <span className="absolute -right-1 -bottom-1 min-w-6 h-6 px-1 rounded-full bg-ink text-paper text-sm font-bold tabular-nums inline-flex items-center justify-center">{rank}</span>
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight">{text.ranks[rank - 1]}</span>
        {missing !== null && (
          <span className="block text-sm text-ink-muted">
            {text.end.toRank} <b className="tabular-nums">{missing}</b>
          </span>
        )}
        {record.jump > 0 && (
          <span className="block text-sm text-ink-muted">
            {text.jump.own}:{" "}
            <b className="tabular-nums">
              {(record.jump / 2).toLocaleString("pl-PL")} {text.jump.metres}
            </b>
          </span>
        )}
      </span>
    </div>
  );
}

/** After a match: how it has gone, what it was good for, and that the next one begins by itself. */
export function HillEnd({
  report,
  crew,
  ending,
  earned,
  onSwap,
  onLeave,
  onClose,
}: {
  report: HillReport;
  crew: Crew;
  /** Null for somebody who has only just come. */
  ending: Ending | null;
  /** What this match has brought for the village. */
  earned: Reward;
  onSwap: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const own = report.you < 5 ? 0 : 1;
  const won = ending?.won ?? report.wins[own] > report.wins[own === 0 ? 1 : 0];
  const best = crew.mates.reduce((first, mate) => (mate.score.stars * 2 + mate.score.outs + mate.score.helps * 0.5 > first.score.stars * 2 + first.score.outs + first.score.helps * 0.5 ? mate : first));
  const change = ending ? ending.record.level - ending.before.level : 0;
  const Picture = won ? Trophy : Snowflake;
  return (
    <Sheet label={won ? text.end.won : text.end.lost} isWide="always" onClose={onClose}>
      <div className="overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 text-center">
        <div className="flex items-center justify-center gap-4 px-10">
          <span className={`shrink-0 w-20 h-20 rounded-full inline-flex items-center justify-center ${won ? "bg-brass-soft text-brass" : "bg-paper-muted text-ink-muted"}`}>
            <Picture className="w-12 h-12" />
          </span>
          <span>
            <span className="block text-2xl font-bold leading-tight">{won ? text.end.won : text.end.lost}</span>
            <span className="block text-3xl font-bold tabular-nums">
              {report.wins[own]} : {report.wins[own === 0 ? 1 : 0]}
            </span>
          </span>
        </div>
        <div className="grid gap-3 short:grid-cols-2 lg:grid-cols-2">
          <RankCard record={crew.record} before={ending?.before} />
          <div className="rounded-2xl border border-line bg-paper-elevated p-3 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink-muted">{text.end.earned}</span>
            <span className="inline-flex items-center gap-4 text-2xl font-bold tabular-nums">
              <span className="inline-flex items-center gap-1.5" aria-label={`${pl.game.gold}: +${earned.gold}`}>
                <Coins className="w-7 h-7 text-brass" />+{earned.gold}
              </span>
              <span className="inline-flex items-center gap-1.5" aria-label={`${pl.game.bricks}: +${earned.bricks}`}>
                <BrickWall className="w-7 h-7 text-terracotta" />+{earned.bricks}
              </span>
            </span>
          </div>
        </div>
        {change !== 0 && (
          <p className="inline-flex items-center justify-center gap-2 text-base font-semibold">
            {change > 0 ? <ArrowUpRight className="w-6 h-6 text-sage" /> : <ArrowDownRight className="w-6 h-6 text-ink-muted" />}
            {change > 0 ? text.end.levelUp : text.end.levelDown}
          </p>
        )}
        <div className="rounded-2xl border border-line bg-paper-elevated p-3 flex items-center gap-3">
          <Star className="w-8 h-8 shrink-0 text-brass fill-current" />
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm text-ink-muted">{text.end.best}</span>
            <MateTag mate={best} />
          </span>
        </div>
        <button type="button" onClick={onClose} className={`${bigButton} bg-sage text-paper !text-xl`}>
          <Play className="w-8 h-8 fill-current" />
          {text.end.stay}
          <span className="tabular-nums" aria-label={`${text.end.next} ${report.seconds}`}>
            ({report.seconds})
          </span>
        </button>
        <SwapButton report={report} crew={crew} onSwap={onSwap} />
        <TeamTables report={report} crew={crew} />
        <button type="button" onClick={onLeave} className="w-full h-14 rounded-2xl border-2 border-line-strong inline-flex items-center justify-center gap-2 text-lg font-semibold">
          <House className="w-6 h-6" />
          {text.leave}
        </button>
      </div>
    </Sheet>
  );
}
