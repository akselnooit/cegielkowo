"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BrickWall,
  CarFront,
  Coins,
  Crown,
  Flag,
  Flame,
  Magnet,
  Medal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { RaceGarage } from "@/components/race/race-garage";
import { FakeAdModal, ShowcasePoster } from "@/components/race/race-modals";
import { RaceStage, type RaceHudSnapshot, type RaceStageHandle } from "@/components/race/race-stage";
import { SideDoors, grouped, useGameScreen } from "@/components/shared/game-ui";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { pl } from "@/i18n/pl";
import { MAX_AD_REFILLS, type RaceOptions } from "@/lib/race-game";
import {
  canAffordAnything,
  nextLockedCar,
  posterFor,
  racePay,
  raceSetupFor,
  type PosterKind,
  type RacePay,
  type RaceProgress,
} from "@/lib/race-progress";
import type { RaceCarId, RaceUpgradeId } from "@/lib/race-upgrades";

function makeOptions(progress: RaceProgress): RaceOptions {
  return {
    setup: raceSetupFor(progress.races),
    car: progress.car,
    upgrades: progress.upgrades,
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

const INITIAL_HUD: RaceHudSnapshot = {
  status: "countdown",
  place: 1,
  racers: 6,
  progressPct: 0,
  collected: 0,
  combo: 0,
  nitro: 60,
  nitroOn: false,
  adRefillsLeft: MAX_AD_REFILLS,
  power: null,
  powerLeft: 0,
  speedKmh: 0,
};

export function RaceGameView({ player }: { player: Player }) {
  const text = pl.game.race;
  const { games, play } = useGames(player);
  const { race: progress, wallet } = games;
  const { sounds, muted, toggleMuted } = useSounds();
  useGameSurface();
  usePresence();

  const stageRef = useRef<RaceStageHandle>(null);
  const [screen, setScreen] = useGameScreen();
  const [garageOpen, setGarageOpen] = useState(false);
  const [previewCar, setPreviewCar] = useState<RaceCarId>(progress.car);
  const [options, setOptions] = useState<RaceOptions | null>(null);
  const [hud, setHud] = useState<RaceHudSnapshot>(INITIAL_HUD);
  const [lastPay, setLastPay] = useState<RacePay | null>(null);
  const [lastPlace, setLastPlace] = useState(1);
  const [lastWasFinal, setLastWasFinal] = useState(false);

  // Two-tap Start flow with occasional collectible poster ("Tapeta") on the first tap.
  const [armed, setArmed] = useState(false);
  const [posterShownForRace, setPosterShownForRace] = useState<number | null>(null);
  const [activePoster, setActivePoster] = useState<PosterKind>(null);

  // Empty-nitro mini-commercial state.
  const [adOpen, setAdOpen] = useState(false);
  const [adCounter, setAdCounter] = useState(0);

  // Handle Escape cleanly across poster, garage, and mini-ad overlays so screen state never desyncs.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Escape" && event.code !== "KeyP") return;
      if (adOpen) {
        event.stopImmediatePropagation();
        if (event.code === "Escape") {
          setAdOpen(false);
          setScreen("playing");
        }
        return;
      }
      if (event.code === "Escape" && activePoster) {
        event.stopImmediatePropagation();
        setActivePoster(null);
        setArmed(true);
      } else if (event.code === "Escape" && garageOpen) {
        event.stopImmediatePropagation();
        setPreviewCar(progress.car);
        setGarageOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [adOpen, activePoster, garageOpen, progress.car, setScreen]);

  const setup = raceSetupFor(progress.races);
  const affordable = canAffordAnything(progress);

  const launchRace = useCallback(
    (from: RaceProgress) => {
      sounds.unlock();
      sounds.play([{ type: "rev" }]);
      setOptions(makeOptions(from));
      setHud({ ...INITIAL_HUD, racers: raceSetupFor(from.races).racers });
      setArmed(false);
      setActivePoster(null);
      setGarageOpen(false);
      setAdOpen(false);
      setScreen("playing");
    },
    [sounds, setScreen]
  );

  function handleStartTap() {
    sounds.unlock();
    if (armed) {
      launchRace(progress);
      return;
    }
    sounds.play([{ type: "rev" }]);
    const maybePoster = posterShownForRace === progress.races ? null : posterFor(progress);
    if (maybePoster) {
      setPosterShownForRace(progress.races);
      setActivePoster(maybePoster);
    } else {
      setArmed(true);
    }
  }

  function closePoster() {
    setActivePoster(null);
    setArmed(true);
    sounds.play([{ type: "power" }]);
  }

  const handleEnd = useCallback(
    (place: number, collected: number) => {
      // Use the setup of the race just driven in case an outbox sync changed progress.races mid-race.
      const currentSetup = options?.setup ?? raceSetupFor(progress.races);
      const currentUpgrades = options?.upgrades ?? progress.upgrades;
      const pay = racePay(place, currentSetup.racers, currentSetup.isFinal, collected, currentUpgrades);
      setLastPlace(place);
      setLastWasFinal(currentSetup.isFinal);
      setLastPay(pay);
      play({ game: "race", action: "finish", place, collected });
      sounds.play([{ type: place === 1 ? "trophy" : "finished" }]);
      setScreen(place === 1 ? "won" : "lost");
    },
    [options, play, progress.races, progress.upgrades, sounds, setScreen]
  );

  const openAd = useCallback(() => {
    if (hud.adRefillsLeft <= 0 || screen !== "playing") return;
    setAdOpen(true);
    setScreen("paused");
  }, [hud.adRefillsLeft, screen, setScreen]);

  function claimAd() {
    setAdOpen(false);
    setAdCounter((n) => n + 1);
    stageRef.current?.applyAdRefill();
    setScreen("playing");
  }

  function cancelAd() {
    setAdOpen(false);
    setScreen("playing");
  }

  function handleNitroTap() {
    sounds.unlock();
    if (adOpen || screen !== "playing" || hud.status !== "racing") return;
    const result = stageRef.current?.triggerNitro() ?? "inactive";
    if (result === "empty") openAd();
  }

  function buyCar(carId: RaceCarId) {
    const done = play({ game: "race", action: "buyCar", car: carId });
    if (!done) return;
    setPreviewCar(carId);
    sounds.unlock();
    sounds.play([{ type: "trophy" }]);
  }

  function selectCar(carId: RaceCarId) {
    const done = play({ game: "race", action: "selectCar", car: carId });
    if (!done) return;
    setPreviewCar(carId);
    sounds.unlock();
    sounds.play([{ type: "rev" }]);
  }

  function buyUpgrade(upgrade: RaceUpgradeId) {
    const done = play({ game: "race", action: "buyUpgrade", upgrade });
    if (!done) return;
    sounds.unlock();
    sounds.play([{ type: "power" }]);
  }

  function openGarage() {
    sounds.unlock();
    setPreviewCar(progress.car);
    setGarageOpen(true);
  }

  function backToMenu() {
    setOptions(null);
    setArmed(false);
    setAdOpen(false);
    setGarageOpen(false);
    setPreviewCar(progress.car);
    setScreen("menu");
  }

  const cameraMode =
    screen === "playing" || screen === "paused"
      ? "racing"
      : screen === "won" || screen === "lost"
        ? "finish"
        : garageOpen
          ? "garage"
          : "showroom";

  const showNitroAdButton = hud.nitro <= 5 && hud.adRefillsLeft > 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1020] text-white overflow-hidden">
      <RaceStage
        ref={stageRef}
        cameraMode={cameraMode}
        previewCar={previewCar}
        previewTrack={setup.track}
        options={options}
        running={screen === "playing" && !adOpen}
        sounds={sounds}
        onHud={setHud}
        onEmptyNitro={openAd}
        onEnd={handleEnd}
      />

      {/* MENU: clean top bar & bottom dock leaving the live 3D car unobstructed in the center */}
      {screen === "menu" && !garageOpen && (
        <div data-menu className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none">
          <header className="px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-2 pointer-events-auto">
            <div className="flex items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-black text-sm border backdrop-blur ${
                  setup.isFinal
                    ? "bg-amber-400/90 text-slate-950 border-white"
                    : "bg-slate-950/75 text-white border-white/20"
                }`}
                aria-label={setup.isFinal ? text.finalDuel : `${text.cup} ${setup.cup}, ${setup.racers}`}
              >
                {setup.isFinal ? <Trophy className="w-4 h-4" /> : <CarFront className="w-4 h-4 text-cyan-300" />}
                <span className="tabular-nums">{setup.isFinal ? "1v1" : setup.racers}</span>
              </div>
              <div
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 border border-amber-400/35 px-3.5 py-2 text-sm font-black text-amber-300 tabular-nums backdrop-blur"
                aria-label={`${text.coins}: ${progress.money}`}
              >
                <Coins className="w-4 h-4 text-amber-400" />
                {grouped(progress.money)}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={muted ? pl.game.soundOn : pl.game.soundOff}
                onClick={toggleMuted}
                className="w-11 h-11 rounded-full bg-slate-950/80 border border-white/20 inline-flex items-center justify-center backdrop-blur"
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <Link
                href="/games"
                aria-label={pl.game.others}
                className="w-11 h-11 rounded-full bg-slate-950/80 border border-white/20 inline-flex items-center justify-center backdrop-blur"
              >
                <X className="w-5 h-5" />
              </Link>
            </div>
          </header>

          {/* Cup stage progress dots floating gently above the bottom dock */}
          <div className="mt-auto mb-3 flex flex-col items-center gap-2 pointer-events-none">
            <div className="flex items-center gap-2 bg-slate-950/75 border border-white/15 rounded-full px-4 py-1.5 backdrop-blur">
              {[0, 1, 2].map((s) => (
                <span
                  key={s}
                  className={`inline-flex items-center justify-center rounded-full font-black text-xs transition-all ${
                    s === setup.stage
                      ? s === 2
                        ? "w-8 h-8 bg-amber-400 text-slate-950 scale-110"
                        : "w-7 h-7 bg-emerald-400 text-slate-950 scale-110"
                      : s < setup.stage
                        ? "w-6 h-6 bg-emerald-500/40 text-emerald-200"
                        : "w-6 h-6 bg-white/15 text-white/60"
                  }`}
                >
                  {s === 2 ? <Trophy className="w-4 h-4" /> : s === 0 ? "6" : setup.cup % 2 === 1 ? "7" : "8"}
                </span>
              ))}
            </div>
          </div>

          <div className="pointer-events-auto w-full max-w-md mx-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5">
            <div className="flex gap-2.5">
              <button
                type="button"
                aria-label={text.garage}
                onClick={openGarage}
                className="relative w-24 h-20 rounded-2xl bg-slate-900/90 border-2 border-white/25 text-white flex flex-col items-center justify-center gap-1 shadow-xl backdrop-blur hover:border-amber-300 transition-colors"
              >
                <Wrench className="w-8 h-8 text-amber-300" />
                {affordable && (
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-emerald-400 text-slate-950 inline-flex items-center justify-center shadow-lg animate-bounce">
                    <Plus className="w-5 h-5 stroke-[3]" />
                  </span>
                )}
              </button>

              <button
                type="button"
                data-first
                aria-label={armed ? text.startReady : text.start}
                onClick={handleStartTap}
                className={`flex-1 h-20 rounded-2xl font-black text-2xl inline-flex items-center justify-center gap-2 border-2 shadow-2xl transition-all ${
                  armed
                    ? "bg-gradient-to-r from-emerald-400 to-lime-400 border-white text-slate-950 animate-pulse scale-[1.02]"
                    : "bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-200/60 text-white hover:brightness-110"
                }`}
              >
                <Play className="w-10 h-10 fill-current" />
                {armed && <Play className="w-10 h-10 fill-current -ml-4" />}
              </button>
            </div>

            <div className="bg-paper/95 rounded-2xl p-1 text-ink">
              <SideDoors bricks={wallet.bricks} />
            </div>
          </div>
        </div>
      )}

      {/* GARAGE overlay */}
      {screen === "menu" && garageOpen && (
        <RaceGarage
          progress={progress}
          previewCar={previewCar}
          onPreview={(carId) => {
            setPreviewCar(carId);
            sounds.unlock();
            sounds.play([{ type: "coin" }]);
          }}
          onBuyCar={buyCar}
          onSelectCar={selectCar}
          onBuyUpgrade={buyUpgrade}
          onClose={() => {
            setPreviewCar(progress.car);
            setGarageOpen(false);
          }}
        />
      )}

      {/* PLAYING HUD */}
      {(screen === "playing" || (screen === "paused" && adOpen)) && (
        <>
          <header className="absolute inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start gap-2 pointer-events-none">
            <div className="flex-1 min-w-0 max-w-sm rounded-2xl bg-slate-950/80 border border-white/25 px-3 py-2 backdrop-blur space-y-1.5 shadow-lg">
              <div className="flex items-center justify-between gap-2 text-base font-black tabular-nums">
                <span
                  className={`inline-flex items-center gap-1 ${hud.place === 1 ? "text-amber-300" : "text-white"}`}
                  aria-label={`${text.place}: ${hud.place}/${hud.racers}`}
                >
                  {hud.place === 1 && <Crown className="w-5 h-5" />}
                  {hud.place}/{hud.racers}
                </span>
                <span
                  className="inline-flex items-center gap-1 text-amber-300"
                  aria-label={`${text.coins}: ${hud.collected}`}
                >
                  <Coins className="w-4 h-4" />
                  {hud.collected}
                  {hud.combo >= 2 && (
                    <span className="ml-1 rounded-full bg-orange-500 text-white px-1.5 text-xs">×{hud.combo}</span>
                  )}
                </span>
                <span className="text-cyan-300 text-sm" aria-label={`${text.speed}: ${hud.speedKmh}`}>
                  {hud.speedKmh}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-300 transition-all duration-150"
                  style={{ width: `${hud.progressPct}%` }}
                />
                <Flag className="absolute right-0.5 top-1/2 -translate-y-1/2 w-3 h-3 text-white/90" />
              </div>
            </div>

            <div className="flex gap-2 pointer-events-auto">
              <button
                type="button"
                aria-label={muted ? pl.game.soundOn : pl.game.soundOff}
                onClick={toggleMuted}
                className="w-11 h-11 rounded-full bg-slate-950/80 border border-white/20 inline-flex items-center justify-center backdrop-blur"
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <button
                type="button"
                aria-label={pl.game.pause}
                onClick={() => setScreen("paused")}
                className="w-11 h-11 rounded-full bg-slate-950/80 border border-white/20 inline-flex items-center justify-center backdrop-blur"
              >
                <Pause className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Active power-up badge */}
          {hud.power && (
            <div className="absolute top-24 left-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 border border-cyan-300/60 px-3.5 py-1.5 text-sm font-black text-cyan-200 backdrop-blur pointer-events-none">
              {hud.power === "magnet" && <Magnet className="w-5 h-5 text-pink-400" />}
              {hud.power === "shield" && <Shield className="w-5 h-5 text-cyan-300" />}
              {hud.power === "star" && <Star className="w-5 h-5 text-amber-300 fill-current" />}
              <span className="tabular-nums">{hud.powerLeft}s</span>
            </div>
          )}

          {/* Giant thumb Nitro / Empty-Nitro Mini-Ad button */}
          <div className="absolute right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30">
            <button
              type="button"
              aria-label={showNitroAdButton ? text.nitroAd : text.nitro}
              onClick={handleNitroTap}
              disabled={hud.status !== "racing" || (hud.nitro <= 5 && hud.adRefillsLeft <= 0)}
              className={`relative w-20 h-20 rounded-full flex flex-col items-center justify-center shadow-2xl border-4 transition-transform active:scale-95 ${
                hud.nitroOn
                  ? "bg-gradient-to-br from-orange-500 to-amber-300 border-white text-slate-950 animate-pulse"
                  : showNitroAdButton
                    ? "bg-gradient-to-br from-purple-600 to-amber-400 border-white text-white animate-bounce"
                    : hud.nitro > 5
                      ? "bg-gradient-to-br from-cyan-500 to-blue-600 border-cyan-200 text-white"
                      : "bg-slate-800/80 border-white/20 text-slate-400"
              }`}
            >
              {!showNitroAdButton && (
                <svg viewBox="0 0 100 100" className="absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] -rotate-90 pointer-events-none">
                  <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="7" />
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill="none"
                    stroke={hud.nitroOn ? "#ffffff" : "#22d3ee"}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${(hud.nitro / 100) * 289} 289`}
                  />
                </svg>
              )}
              {showNitroAdButton ? (
                <>
                  <Tv className="w-7 h-7" />
                  <Zap className="w-5 h-5 fill-current -mt-1 text-amber-200" />
                </>
              ) : (
                <>
                  <Flame className="w-8 h-8 fill-current" />
                  <span className="text-[11px] font-black tabular-nums leading-none">{hud.nitro}%</span>
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* PAUSE panel (when not in mini-ad) */}
      {screen === "paused" && !adOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <section
            role="dialog"
            aria-label={pl.game.pause}
            className="w-full max-w-xs rounded-3xl bg-slate-900 border border-white/20 p-5 space-y-3 text-center shadow-2xl"
          >
            <button
              type="button"
              data-first
              aria-label={pl.game.resume}
              onClick={() => setScreen("playing")}
              className="w-full h-20 rounded-2xl bg-emerald-500 text-slate-950 font-black inline-flex items-center justify-center"
            >
              <Play className="w-11 h-11 fill-current" />
            </button>
            <button
              type="button"
              aria-label={pl.game.restart}
              onClick={backToMenu}
              className="w-full h-14 rounded-2xl bg-slate-800 border border-white/15 text-white inline-flex items-center justify-center"
            >
              <RotateCcw className="w-7 h-7" />
            </button>
            <div className="bg-paper rounded-2xl p-1 text-ink">
              <SideDoors bricks={wallet.bricks} />
            </div>
          </section>
        </div>
      )}

      {/* FINISH / PODIUM screen */}
      {(screen === "won" || screen === "lost") && lastPay && (
        <div className="absolute inset-0 z-40 flex items-end justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent">
          <section
            role="dialog"
            aria-label={`${text.place}: ${lastPlace}`}
            className="w-full max-w-sm rounded-3xl bg-slate-900/95 border border-white/20 p-5 space-y-4 text-center shadow-2xl backdrop-blur"
          >
            <div className="flex flex-col items-center gap-2">
              <span
                className={`w-20 h-20 rounded-full inline-flex items-center justify-center border-4 shadow-xl ${
                  lastPlace === 1
                    ? "bg-amber-400 border-white text-slate-950"
                    : lastPlace <= 3
                      ? "bg-cyan-400 border-white text-slate-950"
                      : "bg-slate-700 border-white/40 text-white"
                }`}
              >
                {lastPlace === 1 ? (
                  <Trophy className="w-11 h-11" />
                ) : lastPlace <= 3 ? (
                  <Medal className="w-11 h-11" />
                ) : (
                  <Flag className="w-10 h-10" />
                )}
              </span>
              <p className="text-4xl font-black tabular-nums flex items-center gap-2">
                {lastPlace}.
                {lastWasFinal && lastPlace === 1 && <Sparkles className="w-7 h-7 text-amber-300" />}
              </p>
              <div className="flex items-center justify-center gap-6 text-2xl font-black tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <Coins className="w-7 h-7" />+{grouped(lastPay.money)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-orange-300">
                  <BrickWall className="w-7 h-7" />+{lastPay.bricks}
                </span>
              </div>
              {lastPay.factor > 1 && (
                <p className="text-sm text-slate-300 tabular-nums">
                  {grouped(lastPay.base)} × {lastPay.factor.toFixed(2).replace(/\.00$/, "")}
                </p>
              )}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                aria-label={text.garage}
                onClick={() => {
                  backToMenu();
                  setGarageOpen(true);
                }}
                className="relative w-24 h-20 rounded-2xl bg-slate-800 border-2 border-white/25 text-white flex items-center justify-center"
              >
                <Wrench className="w-8 h-8 text-amber-300" />
                {affordable && (
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-emerald-400 text-slate-950 inline-flex items-center justify-center animate-bounce">
                    <Plus className="w-5 h-5 stroke-[3]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                data-first
                aria-label={text.nextRace}
                onClick={backToMenu}
                className="flex-1 h-20 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black inline-flex items-center justify-center gap-2 shadow-xl"
              >
                <Play className="w-10 h-10 fill-current" />
              </button>
            </div>

            <div className="bg-paper rounded-2xl p-1 text-ink">
              <SideDoors bricks={wallet.bricks} />
            </div>
          </section>
        </div>
      )}

      {/* Collectible Showcase Poster ("Tapeta") */}
      {activePoster && (
        <ShowcasePoster
          kind={activePoster}
          cup={setup.cup}
          featuredCar={nextLockedCar(progress)}
          onClose={closePoster}
        />
      )}

      {/* Kid-safe 3-second Cegiełkowo Mini-Commercial for +100% Nitro */}
      {adOpen && <FakeAdModal adIndex={adCounter} onClaim={claimAd} onCancel={cancelAd} />}
    </div>
  );
}
