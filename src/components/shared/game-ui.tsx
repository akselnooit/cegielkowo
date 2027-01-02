"use client";

import Link from "next/link";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  ArrowDown,
  BrickWall,
  Coins,
  History,
  House,
  LayoutGrid,
  Moon,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { pl } from "@/i18n/pl";
import { SkinPicture } from "@/components/skins/skin-pictures";
import type { SkinId } from "@/lib/skins";
import type { Reward } from "@/lib/wallet";

// The players are children who cannot read yet, so everything here is a picture or a number. The words
// live in the labels for screen readers.

export type Screen = "menu" | "playing" | "paused" | "won" | "lost";
export type Icon = React.ComponentType<{ className?: string }>;

const roundButton =
  "w-12 h-12 rounded-full bg-paper-elevated/95 border border-line text-ink inline-flex items-center justify-center shadow-card hover:border-line-strong transition-colors";
const sideButton =
  "relative flex-1 h-16 rounded-xl bg-paper-elevated border border-line text-ink inline-flex items-center justify-center gap-2 hover:border-line-strong transition-colors";

/** The screen a game is on. It pauses by itself when the page is left, and with Escape or P. */
export function useGameScreen(): [Screen, Dispatch<SetStateAction<Screen>>] {
  const [screen, setScreen] = useState<Screen>("menu");
  useEffect(() => {
    const pause = () => {
      if (document.visibilityState === "hidden") {
        setScreen((current) => (current === "playing" ? "paused" : current));
      }
    };
    const press = (event: KeyboardEvent) => {
      if (event.code !== "Escape" && event.code !== "KeyP") return;
      setScreen((current) =>
        current === "playing" ? "paused" : current === "paused" ? "playing" : current
      );
    };
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("keydown", press);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("keydown", press);
    };
  }, []);
  return [screen, setScreen];
}

export function Panel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex justify-center px-4 pb-4 pt-[7.75rem] bg-shade/35 overflow-y-auto">
      <section
        role="dialog"
        aria-label={label}
        className="my-auto w-full max-w-sm rounded-2xl bg-paper border border-line p-5 space-y-4 text-center"
      >
        {children}
      </section>
    </div>
  );
}

/** The one button that matters most: play, go on, or try again. */
export function PlayButton({
  label,
  level,
  again = false,
  onClick,
}: {
  label: string;
  level?: number;
  again?: boolean;
  onClick: () => void;
}) {
  const Picture = again ? RotateCcw : Play;
  return (
    <button
      type="button"
      data-first
      aria-label={level ? `${label} ${level}` : label}
      onClick={onClick}
      className="w-full h-20 rounded-2xl bg-sage text-paper inline-flex items-center justify-center gap-4 hover:opacity-90 transition-opacity"
    >
      <Picture className={`w-11 h-11 ${again ? "" : "fill-current"}`} />
      {level !== undefined && <span className="text-4xl tabular-nums">{level}</span>}
    </button>
  );
}

/** Opens the shop with the looks of the snake, the car or the squad, and shows the one in use. */
export function SkinDoor({ skin, label, onOpen }: { skin: SkinId; label: string; onOpen: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onOpen} className={`${sideButton} w-full`}>
      <SkinPicture skin={skin} className="h-12 w-24" />
      <Palette className="w-8 h-8 text-brass" />
    </button>
  );
}

/** The way to the village, with the bricks waiting for it, and to the other games. */
export function SideDoors({ bricks }: { bricks: number }) {
  return (
    <div className="flex gap-2">
      <Link href="/" aria-label={`${pl.game.village.title}: ${bricks}`} className={sideButton}>
        <House className="w-8 h-8 text-terracotta" />
        <span className="inline-flex items-center gap-1 text-lg font-semibold tabular-nums">
          <BrickWall className="w-5 h-5 text-terracotta" />
          {bricks}
        </span>
      </Link>
      <Link href="/games" data-back aria-label={pl.game.others} className={sideButton}>
        <LayoutGrid className="w-8 h-8 text-ink-muted" />
      </Link>
    </div>
  );
}

/**
 * A small button for grown-ups that takes a game back to level 1. The question is in words and its big
 * button changes nothing, so that a child who cannot read does not lose a game by tapping around.
 */
export function StartOver({ onConfirm }: { onConfirm: () => void }) {
  const text = pl.game.startOver;
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        aria-label={text.open}
        title={text.open}
        onClick={() => setAsking(true)}
        className="mx-auto w-11 h-11 rounded-full text-ink-subtle inline-flex items-center justify-center hover:text-ink-muted transition-colors"
      >
        <History className="w-5 h-5" />
      </button>
    );
  }
  return (
    <div role="group" aria-label={text.open} className="rounded-xl bg-terracotta-soft border border-line p-4 space-y-3">
      <p className="text-lg text-ink">{text.question}</p>
      <p className="text-sm text-ink-muted">{text.explanation}</p>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="w-full h-14 rounded-xl bg-sage text-paper font-semibold hover:opacity-90 transition-opacity"
      >
        {text.no}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        className="w-full h-11 text-sm text-terracotta underline underline-offset-4"
      >
        {text.yes}
      </button>
    </div>
  );
}

export function PausePanel({
  bricks,
  onResume,
  onRestart,
}: {
  bricks: number;
  onResume: () => void;
  onRestart: () => void;
}) {
  return (
    <Panel label={pl.game.pause}>
      <PlayButton label={pl.game.resume} onClick={onResume} />
      <button
        type="button"
        aria-label={pl.game.restart}
        onClick={onRestart}
        className={`${sideButton} w-full`}
      >
        <RotateCcw className="w-8 h-8 text-ink-muted" />
      </button>
      <SideDoors bricks={bricks} />
    </Panel>
  );
}

/** What a game pays with and what its upgrades cost. */
export interface Currency {
  icon: Icon;
  label: string;
  tone: string;
}

const GOLD: Currency = { icon: Coins, label: pl.game.gold, tone: "text-brass" };
const BRICKS: Currency = { icon: BrickWall, label: pl.game.bricks, tone: "text-terracotta" };

/** Numbers of any size, with a space between the thousands. */
export function grouped(amount: number): string {
  return amount.toLocaleString("pl-PL");
}

function Earned({ currency: { icon: Picture, label, tone }, amount }: { currency: Currency; amount: number }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label={`${label}: +${amount}`}>
      <Picture className={`w-8 h-8 ${tone}`} />+{grouped(amount)}
    </span>
  );
}

/** A cup or another picture for the end of a round, and below it what the round paid. */
export function ResultPicture({
  won,
  reward,
  currency = GOLD,
  otherwise: Otherwise = Moon,
  children,
}: {
  won: boolean;
  reward: Reward;
  /** What `reward.gold` is in a game with money of its own. */
  currency?: Currency;
  /** The picture of a round without a cup. */
  otherwise?: Icon;
  children?: React.ReactNode;
}) {
  const Picture = won ? Trophy : Otherwise;
  return (
    <div className="space-y-3">
      <span
        className={`mx-auto w-24 h-24 rounded-full inline-flex items-center justify-center ${
          won ? "bg-brass-soft text-brass" : "bg-paper-muted text-ink-muted"
        }`}
      >
        <Picture className="w-14 h-14" />
      </span>
      {children}
      <div className="flex justify-center gap-6 text-3xl tabular-nums text-ink">
        <Earned currency={currency} amount={reward.gold} />
        <Earned currency={BRICKS} amount={reward.bricks} />
      </div>
    </div>
  );
}

export interface ShopItem<Id extends string> {
  id: Id;
  icon: Icon;
  label: string;
  owned: number;
  price: number;
  /** What the next step brings, shown instead of the dots for the steps already owned. */
  next?: string;
}

/** Three upgrades side by side: a picture, how many steps are owned, and the price. */
export function Shop<Id extends string>({
  money,
  currency = GOLD,
  items,
  onBuy,
}: {
  money: number;
  currency?: Currency;
  items: ShopItem<Id>[];
  onBuy: (id: Id) => void;
}) {
  const Money = currency.icon;
  return (
    <div className="rounded-xl bg-paper-subtle border border-line p-3 space-y-3">
      <div
        className="flex items-center justify-center gap-2 text-2xl text-ink tabular-nums"
        aria-label={`${currency.label}: ${money}`}
      >
        <Money className={`w-7 h-7 ${currency.tone}`} />
        {grouped(money)}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {items.map(({ id, icon: Picture, label, owned, price, next }) => {
          const affordable = money >= price;
          return (
            <button
              key={id}
              type="button"
              disabled={!affordable}
              aria-label={`${label}${next ? ` ${next}` : ""} (${owned}), ${currency.label}: ${price}`}
              onClick={() => onBuy(id)}
              className={`relative rounded-xl border-2 pt-3 pb-2 flex flex-col items-center gap-1.5 transition-colors ${
                affordable ? "bg-paper-elevated border-sage text-ink" : "bg-paper border-line text-ink-subtle"
              }`}
            >
              <Picture className="w-10 h-10" />
              <span className="h-2 flex items-center gap-0.5" aria-hidden="true">
                {next ? (
                  <span className="text-lg leading-none">{next}</span>
                ) : (
                  Array.from({ length: Math.min(5, owned % 5 || (owned > 0 ? 5 : 0)) }, (_, i) => (
                    <span key={i} className="w-2 h-2 rounded-full bg-sage" />
                  ))
                )}
              </span>
              <span className="inline-flex items-center gap-1 text-base font-semibold tabular-nums">
                <Money className={`w-4 h-4 ${affordable ? currency.tone : ""}`} />
                {grouped(price)}
              </span>
              {affordable && (
                <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-sage text-paper inline-flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </span>
              )}
              {owned > 5 && (
                <span className="absolute top-1 left-1.5 text-xs font-semibold tabular-nums">{owned}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** What does what, told in pictures: the upper one leads to the lower one. */
export function PictureHints({ hints }: { hints: { from: React.ReactNode; to: React.ReactNode }[] }) {
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${hints.length}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {hints.map((hint, i) => (
        <div
          key={i}
          className="rounded-lg bg-paper-subtle border border-line py-2 flex flex-col items-center gap-1 text-ink"
        >
          {hint.from}
          <ArrowDown className="w-4 h-4 text-ink-subtle" />
          {hint.to}
        </div>
      ))}
    </div>
  );
}

/** The bar at the top of a game: its numbers on the left, sound and pause (or leaving) on the right. */
export function GameHeader({
  progress,
  muted,
  playing,
  onMute,
  onPause,
  children,
}: {
  /** Whole percent. */
  progress: number;
  muted: boolean;
  playing: boolean;
  onMute: () => void;
  onPause: () => void;
  children: React.ReactNode;
}) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start gap-2 pointer-events-none">
      <div className="flex-1 min-w-0 max-w-sm rounded-xl bg-paper-elevated/95 border border-line shadow-card px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-lg font-semibold tabular-nums">{children}</div>
        <div className="mt-1.5 h-2 rounded-full bg-paper-muted overflow-hidden">
          <div className="h-full rounded-full bg-sage" style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="ml-auto flex gap-2 pointer-events-auto">
        <button
          type="button"
          className={roundButton}
          aria-label={muted ? pl.game.soundOn : pl.game.soundOff}
          onClick={onMute}
        >
          {muted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
        </button>
        {playing ? (
          <button type="button" className={roundButton} aria-label={pl.game.pause} onClick={onPause}>
            <Pause className="w-6 h-6" />
          </button>
        ) : (
          <Link href="/games" className={roundButton} aria-label={pl.game.others}>
            <X className="w-6 h-6" />
          </Link>
        )}
      </div>
    </header>
  );
}

/** A picture with its number, for the bar at the top. */
export function Counter({
  icon: Picture,
  label,
  value,
  tone = "text-ink-muted",
}: {
  icon: Icon;
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1 text-ink" aria-label={`${label}: ${value}`}>
      <Picture className={`w-5 h-5 ${tone}`} />
      {value}
    </span>
  );
}
