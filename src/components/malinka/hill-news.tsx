"use client";

import { Megaphone, MoveRight } from "lucide-react";
import type { Named } from "@/components/malinka/hill-crew";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import { AimSign, CannonSign, LauncherPicture, WhoSign } from "@/components/malinka/hill-pictures";
import type { InHands } from "@/components/malinka/launcher-models";
import { pl } from "@/i18n/pl";
import type { SignalId, Team } from "@/lib/malinka-match";

/** The colours of the teams for letters on a dark ground. */
export const TEAM_INK = ["#9cc9ff", "#ffbe85"] as const;

export type Line = { id: number; until: number } & (
  | { type: "out"; victim: Named; by: Named | null; helper: Named | null; with: InHands; head: boolean }
  | { type: "signal"; by: Named; what: SignalId }
  | { type: "jump"; by: Named; metres: number; isRecord: boolean }
);

function Name({ named }: { named: Named }) {
  return (
    <span className="min-w-0 inline-flex items-center gap-1 font-semibold" style={{ color: TEAM_INK[named.team] }}>
      <WhoSign isRobot={named.isRobot} className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">{named.isYou ? pl.malinka.you : named.name}</span>
    </span>
  );
}

/** What has just happened, the newest at the bottom: who has snowed in whom, signals of friends, and long jumps. */
export function NewsList({ lines }: { lines: readonly Line[] }) {
  const text = pl.malinka;
  return (
    <ul aria-label={text.hud.feed} className="max-w-full flex flex-col items-end gap-1 text-[0.8125rem] leading-none">
      {lines.map((line) => {
        const isOwn = (line.type === "out" && (line.victim.isYou || line.by?.isYou || line.helper?.isYou)) || (line.type !== "out" && line.by.isYou);
        return (
          <li key={line.id} className={`max-w-full h-7 px-2 rounded-lg text-white inline-flex items-center gap-1 sm:gap-1.5 ${isOwn ? "bg-shade/85 ring-1 ring-white/80" : "bg-shade/60"}`}>
            {line.type === "out" && (
              <>
                {line.by && <Name named={line.by} />}
                {line.helper && <span className="shrink-0 text-white/80">+</span>}
                {line.helper && <WhoSign isRobot={line.helper.isRobot} className="w-3.5 h-3.5 shrink-0 text-white/80" />}
                {line.with === "cannon" ? <CannonSign className="w-5 h-5 shrink-0" /> : <LauncherPicture what={line.with} skin="launcher-classic" isPlain className="h-5 w-8 sm:w-10 shrink-0" />}
                {line.head && <AimSign className="w-4 h-4 shrink-0 text-[#ffd34d]" />}
                <Name named={line.victim} />
              </>
            )}
            {line.type === "signal" && (
              <>
                <Megaphone className="w-4 h-4 shrink-0" />
                <Name named={line.by} />
                <span className="truncate">{text.signals[line.what]}</span>
              </>
            )}
            {line.type === "jump" && (
              <>
                <Name named={line.by} />
                <MoveRight className="w-4 h-4 shrink-0" />
                <span className={`shrink-0 font-bold tabular-nums ${line.isRecord ? "text-[#ffd34d]" : ""}`}>
                  {line.metres.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {text.jump.metres}
                </span>
                {line.isRecord && <span className="shrink-0 text-[#ffd34d]">{text.jump.hill}</span>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface Banner {
  id: number;
  title: string;
  detail: string;
  /** The colour of a team, or none. */
  team: Team | null;
  seconds: number;
  picture: "attack" | "defence" | "set" | "star" | "snowed" | "won" | "lost" | "swap" | null;
}

/** Big words in the middle for a moment. They never catch a finger. */
export function BannerCard({ banner, picture: Picture }: { banner: Banner; picture: React.ComponentType<{ className?: string }> | null }) {
  return (
    <div
      key={banner.id}
      role="status"
      className="banner mx-auto w-max max-w-[min(92vw,30rem)] rounded-2xl bg-shade/75 px-5 py-3 short:py-2 text-center text-white border-b-4"
      style={{ animationDuration: `${banner.seconds}s`, borderColor: banner.team === null ? "#ffffff" : TEAM_CSS[banner.team] }}
    >
      <p className="inline-flex items-center justify-center gap-2.5 text-2xl short:text-xl font-bold leading-tight">
        {Picture && <Picture className="w-8 h-8 short:w-6 short:h-6 shrink-0" />}
        {banner.title}
      </p>
      {banner.detail && <p className="mt-0.5 text-base short:text-sm text-white/90">{banner.detail}</p>}
    </div>
  );
}
