"use client";

import {
  Check,
  Coins,
  Compass,
  Flame,
  Gauge,
  Lock,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { grouped } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import type { RaceProgress } from "@/lib/race-progress";
import {
  MAX_RACE_UPGRADE,
  RACE_CARS,
  RACE_UPGRADES,
  carSpec,
  raceUpgradePrice,
  type RaceCarId,
  type RaceUpgradeId,
} from "@/lib/race-upgrades";

const CAR_SWATCH: Record<RaceCarId, string> = {
  coupe: "from-red-500 to-rose-700",
  muscle: "from-blue-500 to-indigo-700",
  formula: "from-emerald-400 to-teal-700",
  monster: "from-orange-400 to-amber-700",
  hyper: "from-purple-500 to-cyan-500",
  rocket: "from-amber-400 to-red-600",
};

const UPGRADE_ICON = {
  engine: Gauge,
  nitro: Flame,
  bonus: Coins,
} as const;

function StatBars({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2" aria-label={`${label}: ${value}/5`}>
      <Icon className="w-4 h-4 shrink-0 text-slate-300" />
      <div className="flex-1 flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${i <= value ? color : "bg-white/15"}`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Bottom-sheet motorsport garage that leaves the upper 45% open so the player admires each
 * sculpted 3D car rotating live on the showroom turntable.
 */
export function RaceGarage({
  progress,
  previewCar,
  onPreview,
  onBuyCar,
  onSelectCar,
  onBuyUpgrade,
  onClose,
}: {
  progress: RaceProgress;
  previewCar: RaceCarId;
  onPreview: (car: RaceCarId) => void;
  onBuyCar: (car: RaceCarId) => void;
  onSelectCar: (car: RaceCarId) => void;
  onBuyUpgrade: (upgrade: RaceUpgradeId) => void;
  onClose: () => void;
}) {
  const text = pl.game.race;
  const spec = carSpec(previewCar);
  const owned = progress.ownedCars.includes(previewCar);
  const equipped = progress.car === previewCar;
  const canBuy = !owned && progress.money >= spec.price;

  return (
    <div
      role="dialog"
      aria-label={text.garage}
      className="absolute inset-0 z-40 flex flex-col justify-between pointer-events-none"
    >
      {/* Top bar: coins + huge X close */}
      <div className="px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between pointer-events-auto">
        <div
          className="inline-flex items-center gap-2 rounded-full bg-slate-950/80 border border-amber-400/40 px-4 py-2 text-lg font-extrabold text-amber-300 tabular-nums backdrop-blur"
          aria-label={`${text.coins}: ${progress.money}`}
        >
          <Coins className="w-5 h-5 text-amber-400" />
          {grouped(progress.money)}
        </div>
        <button
          type="button"
          data-back
          aria-label={text.close}
          onClick={onClose}
          className="w-12 h-12 rounded-full bg-slate-950/85 border border-white/25 text-white inline-flex items-center justify-center shadow-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-7 h-7" />
        </button>
      </div>

      {/* Bottom sleek dock keeping the upper viewport unobstructed for the 3D car */}
      <section className="pointer-events-auto w-full max-w-lg mx-auto rounded-t-3xl bg-slate-950/90 border-t border-white/15 px-3 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] text-white backdrop-blur-md space-y-2.5 shadow-2xl">
        {/* Selected car title, stat bars & buy/select action */}
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0 space-y-1">
            <h2 className="text-base font-black tracking-wide text-white truncate">
              {text.cars[previewCar]}
            </h2>
            <StatBars icon={Gauge} label={text.stats.speed} value={spec.rating.speed} color="bg-cyan-400" />
            <StatBars icon={Flame} label={text.stats.nitro} value={spec.rating.nitro} color="bg-orange-400" />
            <StatBars icon={Compass} label={text.stats.handling} value={spec.rating.handling} color="bg-emerald-400" />
          </div>
          <div className="w-28 shrink-0">
            {equipped ? (
              <div
                aria-label={text.selected}
                className="h-16 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 flex flex-col items-center justify-center gap-0.5 font-black"
              >
                <Check className="w-7 h-7" />
              </div>
            ) : owned ? (
              <button
                type="button"
                aria-label={`${text.select}: ${text.cars[previewCar]}`}
                onClick={() => onSelectCar(previewCar)}
                className="w-full h-16 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center justify-center gap-1 shadow-lg transition-colors"
              >
                <Check className="w-7 h-7" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canBuy}
                aria-label={`${text.buy}: ${text.cars[previewCar]}, ${spec.price}`}
                onClick={() => onBuyCar(previewCar)}
                className={`w-full h-16 rounded-2xl font-black flex flex-col items-center justify-center gap-0.5 border-2 transition-colors ${
                  canBuy
                    ? "bg-amber-400 border-amber-200 text-slate-950 shadow-lg hover:bg-amber-300"
                    : "bg-slate-800/80 border-white/10 text-slate-400"
                }`}
              >
                {canBuy ? <Sparkles className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                <span className="inline-flex items-center gap-1 text-sm tabular-nums">
                  <Coins className="w-4 h-4" />
                  {grouped(spec.price)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Horizontal car strip */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {RACE_CARS.map((car) => {
            const isOwned = progress.ownedCars.includes(car.id);
            const isPreview = previewCar === car.id;
            const isEquipped = progress.car === car.id;
            const affordable = !isOwned && progress.money >= car.price;
            return (
              <button
                key={car.id}
                type="button"
                aria-label={`${text.cars[car.id]}${isOwned ? "" : `, ${car.price}`}`}
                onClick={() => onPreview(car.id)}
                className={`relative shrink-0 w-20 h-16 rounded-2xl border-2 p-1.5 flex flex-col items-center justify-between transition-all bg-gradient-to-br ${CAR_SWATCH[car.id]} ${
                  isPreview ? "border-white scale-105 shadow-lg" : "border-white/20 opacity-85"
                }`}
              >
                <span className="text-[11px] font-black text-white drop-shadow leading-tight truncate w-full text-center">
                  {text.cars[car.id]}
                </span>
                {isEquipped ? (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-400 text-slate-950">
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                ) : isOwned ? (
                  <span className="text-[10px] font-bold bg-black/35 rounded-full px-2 py-0.5 text-white">✓</span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-black rounded-full px-1.5 py-0.5 tabular-nums ${
                      affordable ? "bg-amber-300 text-slate-950" : "bg-black/45 text-white/90"
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5" />
                    {car.price}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3 chunky upgrades */}
        <div className="grid grid-cols-3 gap-2">
          {RACE_UPGRADES.map((id) => {
            const Icon = UPGRADE_ICON[id];
            const level = progress.upgrades[id];
            const maxed = level >= MAX_RACE_UPGRADE;
            const price = raceUpgradePrice(id, level);
            const affordable = !maxed && progress.money >= price;
            return (
              <button
                key={id}
                type="button"
                disabled={!affordable}
                aria-label={`${text.upgrades[id]} (${level}/${MAX_RACE_UPGRADE})${maxed ? "" : `, ${price}`}`}
                onClick={() => onBuyUpgrade(id)}
                className={`relative rounded-2xl border-2 py-2 px-1.5 flex flex-col items-center gap-1 transition-colors ${
                  affordable
                    ? "bg-slate-800 border-emerald-400 text-white hover:bg-slate-700"
                    : "bg-slate-900/80 border-white/10 text-slate-400"
                }`}
              >
                <div className="flex items-center gap-1">
                  <Icon className={`w-5 h-5 ${affordable ? "text-emerald-300" : ""}`} />
                  <Wrench className="w-3.5 h-3.5 opacity-60" />
                </div>
                <div className="flex gap-0.5" aria-hidden="true">
                  {Array.from({ length: MAX_RACE_UPGRADE }, (_, i) => (
                    <span
                      key={i}
                      className={`w-1.5 h-1.5 rounded-full ${
                        i < level ? "bg-amber-400" : "bg-white/20"
                      }`}
                    />
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-black tabular-nums">
                  {maxed ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <>
                      <Coins className={`w-3.5 h-3.5 ${affordable ? "text-amber-400" : ""}`} />
                      {grouped(price)}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
