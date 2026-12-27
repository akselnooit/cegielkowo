"use client";

import { ArrowLeftRight, Flame, Handshake, Mountain, Star } from "lucide-react";
import type { Crew, Mate } from "@/components/malinka/hill-crew";
import type { HillReport } from "@/components/malinka/hill-game";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import { RobotFace, SideSign, SnowmanSign, ThrownSnowball, WhoSign } from "@/components/malinka/hill-pictures";
import { Face } from "@/components/people/face";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { sideTeam, type Team } from "@/lib/malinka-match";

const text = pl.malinka;

const COLUMNS: { label: string; icon: Icon; of: (mate: Mate) => number; isExtra?: boolean }[] = [
  { label: text.table.outs, icon: ThrownSnowball, of: ({ score }) => score.outs },
  { label: text.table.helps, icon: Handshake, of: ({ score }) => score.helps },
  { label: text.table.snowed, icon: SnowmanSign, of: ({ score }) => score.snowed },
  { label: text.table.stars, icon: Star, of: ({ score }) => score.stars },
  // There is room for more only on a big screen.
  { label: text.table.harm, icon: Flame, of: ({ score }) => score.harm, isExtra: true },
  { label: text.table.jump, icon: Mountain, of: ({ score }) => score.jump, isExtra: true },
];

/** The place of a robot or a person: the face, the name, and in words which of both it is. */
export function MateTag({ mate, isSmall = false }: { mate: Mate; isSmall?: boolean }) {
  const { person, team, name, isYou, driver } = mate;
  const size = isSmall ? "w-8 h-8" : "w-9 h-9";
  return (
    <span className="min-w-0 flex items-center gap-2 text-left">
      {person ? <Face look={person.look} className={`${size} shrink-0`} /> : <RobotFace team={team} className={`${size} shrink-0`} />}
      <span className="min-w-0">
        <span className="block truncate text-base font-semibold leading-tight">{name}</span>
        <span className={`inline-flex items-center gap-1 text-xs font-semibold leading-tight ${person ? "text-sage" : "opacity-65"}`}>
          <WhoSign isRobot={person === null} className="w-3 h-3" />
          {isYou ? text.you : person ? `${text.person}, ${text.ranks[person.rank - 1]}` : driver ? `${text.robot} (${driver})` : text.robot}
        </span>
      </span>
    </span>
  );
}

function TeamTable({ team, report, crew }: { team: Team; report: HillReport; crew: Crew }) {
  const mates = crew.mates.filter((mate) => mate.team === team);
  const isOwn = mates.some(({ isYou }) => isYou);
  const sorted = mates.map((mate, i) => ({ mate, money: isOwn ? (crew.purse[i] ?? null) : null })).sort((a, b) => b.mate.score.outs - a.mate.score.outs || b.mate.score.harm - a.mate.score.harm);
  const side = sideTeam(report.attackers, team);
  return (
    <table className="w-full table-fixed text-ink">
      <caption className="mb-1 rounded-xl px-3 h-10 text-white" style={{ background: TEAM_CSS[team] }}>
        <span className="h-full flex items-center gap-2 text-lg font-bold">
          <SideSign side={side} className="w-5 h-5" />
          {text.teams[team]}
          <span className="text-sm font-semibold opacity-90">{text.sides[side]}</span>
          <span className="ml-auto text-2xl tabular-nums">{report.wins[team]}</span>
        </span>
      </caption>
      <thead>
        <tr className="text-ink-subtle">
          <th scope="col" aria-label={`${text.person}, ${text.robot}`} />
          {COLUMNS.map(({ label, icon: Picture, isExtra }) => (
            <th key={label} scope="col" className={`py-0.5 ${isExtra ? "hidden lg:table-cell w-12" : "w-8"}`} title={label} aria-label={label}>
              <Picture className="mx-auto w-4 h-4" />
            </th>
          ))}
          <th scope="col" className="w-12 text-xs font-semibold" title={text.shop.money} aria-label={text.shop.money}>
            {isOwn ? "$" : ""}
          </th>
        </tr>
      </thead>
      <tbody>
        {sorted.map(({ mate, money }) => (
          <tr key={mate.who} className={`border-t border-line ${mate.isYou ? "bg-sage-soft" : ""} ${report.warm[mate.who] ? "" : "opacity-55"}`}>
            <th scope="row" className="py-1 pl-1 font-normal">
              <MateTag mate={mate} />
            </th>
            {COLUMNS.map(({ label, of, isExtra }) => (
              <td key={label} className={`text-center tabular-nums ${isExtra ? "hidden lg:table-cell text-sm text-ink-muted" : "text-lg font-semibold"}`}>
                {of(mate).toLocaleString("pl-PL")}
              </td>
            ))}
            <td className="text-center text-sm tabular-nums text-ink-muted">{money ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TeamTables({ report, crew }: { report: HillReport; crew: Crew }) {
  const own: Team = report.you < 5 ? 0 : 1;
  return (
    <div className="grid gap-3 short:grid-cols-2 lg:grid-cols-2">
      <TeamTable team={own} report={report} crew={crew} />
      <TeamTable team={own === 0 ? 1 : 0} report={report} crew={crew} />
    </div>
  );
}

/** Goes to the other team, as long as a robot has a place there and no round goes on. */
export function SwapButton({ report, crew, onSwap }: { report: HillReport; crew: Crew; onSwap: () => void }) {
  const own: Team = report.you < 5 ? 0 : 1;
  const canSwap = (report.phase === "ride" || report.phase === "finished") && crew.mates.some(({ team, person }) => team !== own && person === null);
  if (!canSwap) return null;
  return (
    <button type="button" onClick={onSwap} className="pointer-events-auto w-full h-12 rounded-2xl border-2 border-line-strong bg-paper-elevated text-ink inline-flex items-center justify-center gap-2 px-2 text-base short:text-sm short:leading-tight font-semibold">
      <ArrowLeftRight className="w-5 h-5 shrink-0" />
      {text.table.swap}
    </button>
  );
}

/** Everything about everybody, with robots and people told apart in every line. */
export function HillTable({ report, crew, onSwap, onClose }: { report: HillReport; crew: Crew; onSwap: () => void; onClose: () => void }) {
  return (
    <Sheet label={text.table.title} isWide="always" onClose={onClose}>
      <h2 className="px-4 pt-3 pb-2 pr-16 text-xl font-bold leading-tight">
        {text.table.title}
        <span className="block text-sm font-semibold text-ink-muted">
          {text.level}: {crew.level}
          {crew.best && ` · ${text.jump.hill}: ${crew.best.jump.toLocaleString("pl-PL")} ${text.jump.metres} (${crew.best.name})`}
        </span>
      </h2>
      <div className="overflow-y-auto overscroll-contain px-3 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
        <TeamTables report={report} crew={crew} />
        <SwapButton report={report} crew={crew} onSwap={onSwap} />
      </div>
    </Sheet>
  );
}
