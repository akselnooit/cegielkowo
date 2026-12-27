"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, FastForward, Palette, Target } from "lucide-react";
import type { Crew } from "@/components/malinka/hill-crew";
import type { HillReport } from "@/components/malinka/hill-game";
import { OfflineSign, RoundButton, SettingsButton } from "@/components/malinka/hill-hud";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import { WhoSign } from "@/components/malinka/hill-pictures";
import { SwapButton } from "@/components/malinka/hill-table";
import { pl } from "@/i18n/pl";
import { sideTeam } from "@/lib/malinka-match";
import { TARGET_SPOTS } from "@/lib/malinka-lift";

const text = pl.malinka;
const TIP_SECONDS = 6_500;

/** Everybody who rides up, team by team: robots with the head of a robot, people with the head of a person. */
function Riders({ crew, report }: { crew: Crew; report: HillReport }) {
  return (
    <div className={`w-full flex justify-between gap-2 transition-opacity duration-500 sm:opacity-100 ${report.ride?.isEarly ? "" : "opacity-0"}`}>
      {([0, 1] as const).map((team) => (
        <section key={team} aria-label={text.teams[team]} className="flex-1 sm:flex-none sm:w-56 short:w-48 min-w-0 rounded-2xl bg-shade/70 text-white overflow-hidden">
          <h2 className="px-2.5 h-8 flex items-center justify-between text-base font-bold" style={{ background: TEAM_CSS[team] }}>
            {text.teams[team]}
            <span className="text-xs font-semibold">{text.sides[sideTeam(report.attackers, team)]}</span>
          </h2>
          <ul className="px-2 py-1.5 space-y-0.5 short:space-y-0">
            {crew.mates
              .filter((mate) => mate.team === team)
              .map(({ who, name, person, isYou }) => (
                <li key={who} className={`flex items-center gap-1.5 text-sm font-semibold leading-6 short:leading-5 ${person ? "" : "text-white/75"}`}>
                  <WhoSign isRobot={person === null} className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className={`shrink-0 text-[0.6875rem] ${isYou ? "rounded-full bg-white text-[#1c2430] px-1.5 leading-4" : "text-white/70"}`}>{isYou ? text.you : person ? text.person : text.robot}</span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** On the way up: where one is, who comes along, what to do there, and targets to warm up. */
export function HillRide({
  report,
  crew,
  isTouch,
  isOneHand,
  online,
  onSkip,
  onSwap,
  onPaint,
  onSettings,
  onLeave,
}: {
  report: HillReport;
  crew: Crew;
  isTouch: boolean;
  isOneHand: boolean;
  online: boolean;
  onSkip: () => void;
  onSwap: () => void;
  onPaint: () => void;
  onSettings: () => void;
  onLeave: () => void;
}) {
  const { ride } = report;
  const { tips } = text.ride;
  const [isUpright] = useState(() => window.innerHeight > window.innerWidth);
  const all = [isTouch ? (isOneHand ? tips.oneHand : tips.touch) : tips.keys, tips.goal, tips.jump, ...(isTouch && isUpright && !isOneHand ? [tips.turn] : [])];
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTip((before) => (before + 1) % all.length), TIP_SECONDS);
    return () => window.clearInterval(timer);
  }, [all.length]);
  if (!ride) return null;
  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] short:pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:pb-2">
      <div className="w-full flex items-start justify-between gap-2">
        <RoundButton label={text.leave} onClick={onLeave}>
          <ArrowLeft className="w-7 h-7" />
        </RoundButton>
        <header className="banner-in min-w-0 text-center text-white [text-shadow:0_1px_6px_rgba(20,40,70,0.75)]">
          <p className="text-lg short:text-base font-bold leading-tight">{text.place}</p>
          <p className="text-sm short:text-xs font-semibold">{text.ride.facts}</p>
        </header>
        <span className="flex gap-2">
          {!online && <OfflineSign />}
          <SettingsButton onOpen={onSettings} />
        </span>
      </div>
      <Riders crew={crew} report={report} />
      <div className="mt-auto w-full max-w-md short:max-w-none flex flex-col short:flex-row-reverse short:items-end items-center gap-2">
        <p className="short:absolute short:inset-x-0 short:top-12 short:mx-auto short:w-max flex items-center gap-4 rounded-2xl bg-shade/65 px-4 py-2 short:py-1.5 text-white text-lg short:text-base font-bold tabular-nums">
          <span className="inline-flex items-center gap-2" aria-label={`${text.ride.targets}: ${ride.hits} / ${TARGET_SPOTS.length}`} title={text.ride.hint}>
            <Target className="w-6 h-6" />
            {ride.hits}/{TARGET_SPOTS.length}
          </span>
          <span aria-label={`${text.ride.waiting} ${ride.left}`}>
            {ride.joins ? text.ride.joining : text.ride.title} <span className="inline-block min-w-[1.6em] text-center">{ride.left}</span>
          </span>
        </p>
        <p key={tip} role="status" className="short:flex-1 rounded-2xl bg-paper/95 text-ink px-4 py-2.5 short:px-3 short:py-1 text-center text-base short:text-sm font-semibold leading-snug shadow-card">
          {all[tip % all.length]}
        </p>
        <div className="w-full short:w-[17rem] shrink-0 flex gap-2">
          <button type="button" onClick={onPaint} aria-label={text.shop.paint} title={text.shop.paint} className="pointer-events-auto h-12 w-14 shrink-0 rounded-2xl border-2 border-line-strong bg-paper-elevated text-ink inline-flex items-center justify-center">
            <Palette className="w-7 h-7 text-brass" />
          </button>
          {ride.joins ? (
            <button type="button" onClick={onSkip} className="pointer-events-auto flex-1 h-12 rounded-2xl bg-sage text-paper inline-flex items-center justify-center gap-2 text-lg font-bold">
              <FastForward className="w-6 h-6 fill-current" />
              {text.ride.skip}
            </button>
          ) : (
            <span className="flex-1">
              <SwapButton report={report} crew={crew} onSwap={onSwap} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
