"use client";

import { useEffect, useState } from "react";
import {
  BrickWall,
  CarFront,
  Check,
  Coins,
  Flame,
  IceCreamCone,
  PawPrint,
  Sparkles,
  Trophy,
  Tv,
  X,
  Zap,
} from "lucide-react";
import { grouped } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import type { PosterKind } from "@/lib/race-progress";
import type { RaceCarSpec } from "@/lib/race-upgrades";

/**
 * Full-screen collectible showcase poster ("tapeta") triggered occasionally on the first tap of Start.
 * Closing it with the big X reveals the ready-to-launch race screen.
 */
export function ShowcasePoster({
  kind,
  cup,
  featuredCar,
  onClose,
}: {
  kind: Exclude<PosterKind, null>;
  cup: number;
  featuredCar: RaceCarSpec | null;
  onClose: () => void;
}) {
  const text = pl.game.race;
  const isFinal = kind === "final" || !featuredCar;

  return (
    <div
      role="dialog"
      aria-label={isFinal ? text.poster.final : text.poster.car}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 overflow-hidden ${
        isFinal
          ? "bg-gradient-to-br from-[#0F172A] via-[#581C87] to-[#EA580C]"
          : "bg-gradient-to-br from-[#082F49] via-[#1D4ED8] to-[#9333EA]"
      }`}
    >
      {/* Animated collector sunburst rays */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20 animate-[spin_28s_linear_infinite]"
        style={{
          background:
            "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.45) 0deg 14deg, transparent 14deg 30deg)",
        }}
      />

      <button
        type="button"
        data-back
        aria-label={text.close}
        onClick={onClose}
        className="absolute top-[max(1.25rem,env(safe-area-inset-top))] right-4 z-10 w-16 h-16 rounded-full bg-white text-slate-950 inline-flex items-center justify-center shadow-2xl border-4 border-amber-300 hover:scale-105 transition-transform"
      >
        <X className="w-9 h-9 stroke-[3]" />
      </button>

      <div className="relative z-10 flex flex-col items-center text-center gap-5">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/30 px-5 py-2 text-amber-200 font-black text-lg backdrop-blur">
          <Sparkles className="w-6 h-6" />
          <span>{isFinal ? `${text.cup} #${cup}` : text.poster.car}</span>
        </div>

        <div className="w-40 h-40 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 border-4 border-white/70 shadow-2xl flex items-center justify-center animate-bounce">
          {isFinal ? (
            <Trophy className="w-24 h-24 text-slate-950" />
          ) : (
            <CarFront className="w-24 h-24 text-slate-950" />
          )}
        </div>

        {isFinal ? (
          <div className="flex items-center gap-4 text-4xl font-black text-white drop-shadow-lg">
            <span>1</span>
            <Flame className="w-10 h-10 text-amber-300" />
            <span>1</span>
          </div>
        ) : (
          featuredCar && (
            <div className="space-y-2">
              <p className="text-4xl font-black text-white drop-shadow-lg">{text.cars[featuredCar.id]}</p>
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-300 text-slate-950 px-5 py-2 text-2xl font-black tabular-nums shadow-lg">
                <Coins className="w-7 h-7" />
                {grouped(featuredCar.price)}
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

const MINI_ADS = [
  { id: "icecream", icon: IceCreamCone, bg: "from-pink-500 via-rose-500 to-amber-400" },
  { id: "brickworks", icon: BrickWall, bg: "from-orange-500 via-red-500 to-amber-500" },
  { id: "pets", icon: PawPrint, bg: "from-emerald-500 via-teal-500 to-cyan-400" },
  { id: "cup", icon: Trophy, bg: "from-indigo-600 via-purple-600 to-amber-400" },
] as const;

const AD_SECONDS = 3;

/**
 * Kid-safe in-game mini-commercial for Cegiełkowo that refills Nitro to 100% after 3 seconds.
 * Contains zero external ads, zero tracking, and zero links out of the game.
 */
export function FakeAdModal({
  adIndex,
  onClaim,
  onCancel,
}: {
  adIndex: number;
  onClaim: () => void;
  onCancel: () => void;
}) {
  const text = pl.game.race;
  const ad = MINI_ADS[Math.abs(adIndex) % MINI_ADS.length];
  const AdIcon = ad.icon;
  const [left, setLeft] = useState(AD_SECONDS);

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  const ready = left <= 0;
  const ringPct = ((AD_SECONDS - left) / AD_SECONDS) * 100;

  return (
    <div
      role="dialog"
      aria-label={text.nitroAd}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-gradient-to-br ${ad.bg}`}
    >
      <button
        type="button"
        data-back
        aria-label={text.close}
        onClick={onCancel}
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 w-12 h-12 rounded-full bg-black/40 border border-white/40 text-white inline-flex items-center justify-center"
      >
        <X className="w-6 h-6" />
      </button>

      <div className="flex flex-col items-center gap-6 text-center max-w-xs w-full">
        <span className="inline-flex items-center gap-2 rounded-full bg-black/30 px-4 py-1.5 text-white font-bold text-sm">
          <Tv className="w-4 h-4" />
          <span>{text.ads[ad.id]}</span>
        </span>

        <div className="relative w-40 h-40 rounded-full bg-white/20 backdrop-blur border-4 border-white/60 flex items-center justify-center shadow-2xl">
          <AdIcon className="w-24 h-24 text-white drop-shadow-lg animate-bounce" />
          <svg
            viewBox="0 0 100 100"
            className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] -rotate-90 pointer-events-none"
          >
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="6" />
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#fde047"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${(ringPct / 100) * 289} 289`}
              className="transition-all duration-700"
            />
          </svg>
        </div>

        {ready ? (
          <button
            type="button"
            data-first
            aria-label={text.adClaim}
            onClick={onClaim}
            className="w-full h-20 rounded-3xl bg-amber-300 hover:bg-amber-200 text-slate-950 font-black text-2xl inline-flex items-center justify-center gap-3 border-4 border-white shadow-2xl animate-pulse"
          >
            <Zap className="w-9 h-9 fill-current" />
            <span>+100%</span>
            <Check className="w-8 h-8 stroke-[3]" />
          </button>
        ) : (
          // A button that does nothing yet: with only the cross to choose, the next press for nitro on a
          // controller would close everything.
          <button
            type="button"
            data-first
            aria-disabled="true"
            aria-label={`${text.adWait}: ${left}`}
            className="w-20 h-20 rounded-full bg-black/35 border-4 border-white/70 text-white font-black text-4xl tabular-nums inline-flex items-center justify-center cursor-default"
          >
            {left}
          </button>
        )}
      </div>
    </div>
  );
}
