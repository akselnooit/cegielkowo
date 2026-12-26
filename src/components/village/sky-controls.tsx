"use client";

import Link from "next/link";
import {
  BrickWall,
  CarFront,
  CloudOff,
  Coins,
  Footprints,
  House,
  Map as MapIcon,
  PawPrint,
  Pencil,
  Users,
  Worm,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ThemeDoor } from "@/components/theme/theme-door";
import { pl } from "@/i18n/pl";
import type { Wallet } from "@/lib/wallet";

const plain = "bg-paper-elevated/95";
const pill = `${plain} border border-line shadow-card inline-flex items-center justify-center`;
const round = "w-14 h-14 rounded-full border border-line shadow-card inline-flex items-center justify-center";
const GAMES = [
  { href: "/games/pets", icon: PawPrint, title: pl.game.pets.title },
  { href: "/games/snakes", icon: Worm, title: pl.game.snakes.title },
  { href: "/games/creatures", icon: Users, title: pl.game.creatures.title },
  { href: "/games/cars", icon: CarFront, title: pl.game.cars.title },
];

/** The buttons for somebody who looks at the world from above. */
export function SkyControls({
  wallet,
  online,
  place,
  atHome,
  visitors,
  onPlace,
  onMap,
  onHome,
  onEnter,
  onZoom,
}: {
  wallet: Wallet;
  online: boolean;
  /** The name of the village in the middle of the picture, or null on the map. */
  place: string | null;
  atHome: boolean;
  /** How many others walk through the village of the player right now. */
  visitors: number;
  onPlace: () => void;
  onMap: () => void;
  onHome: () => void;
  onEnter: () => void;
  onZoom: (factor: number) => void;
}) {
  const text = pl.game.village;
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between gap-2 pointer-events-none">
        <span className={`${pill} shrink-0 h-12 px-4 rounded-full gap-3 text-2xl font-semibold tabular-nums`}>
          <span className="inline-flex items-center gap-2" aria-label={`${pl.game.bricks}: ${wallet.bricks}`}>
            <BrickWall className="w-7 h-7 text-terracotta" />
            {wallet.bricks}
          </span>
          <span className="inline-flex items-center gap-1.5 text-lg" aria-label={`${pl.game.gold}: ${wallet.gold}`}>
            <Coins className="w-5 h-5 text-brass" />
            {wallet.gold}
          </span>
        </span>
        {!online && (
          <span
            role="status"
            aria-label={text.offline}
            className="w-12 h-12 shrink-0 rounded-full bg-terracotta text-paper inline-flex items-center justify-center"
          >
            <CloudOff className="w-7 h-7" />
          </span>
        )}
        {place && (
          <button
            type="button"
            aria-label={atHome ? `${pl.world.rename}: ${place}` : place}
            onClick={onPlace}
            className={`${pill} pointer-events-auto h-12 min-w-0 px-4 rounded-full gap-2 text-lg font-semibold`}
          >
            <span className="truncate">{place}</span>
            {atHome && <Pencil className="w-5 h-5 shrink-0 text-ink-subtle" />}
          </button>
        )}
      </header>

      <div className="absolute right-3 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+5.5rem)] z-10 flex flex-col gap-2">
        <button
          type="button"
          aria-label={visitors > 0 ? `${pl.walk.visitors}: ${visitors}. ${pl.walk.enter}` : pl.walk.enter}
          onClick={onEnter}
          className={`relative ${round} ${visitors > 0 ? "bg-sage text-paper animate-bounce" : plain}`}
        >
          <Footprints className="w-8 h-8" />
          {visitors > 0 && (
            <span className="absolute -top-1 -right-1 min-w-7 h-7 px-1 rounded-full bg-terracotta text-paper text-lg font-semibold leading-7 tabular-nums">
              {visitors}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-label={atHome ? pl.world.map : pl.world.home}
          onClick={atHome ? onMap : onHome}
          className={`${round} ${atHome ? plain : "bg-terracotta text-paper"}`}
        >
          {atHome ? <MapIcon className="w-8 h-8" /> : <House className="w-8 h-8" />}
        </button>
        <button type="button" aria-label={text.zoomIn} onClick={() => onZoom(0.6)} className={`${round} ${plain}`}>
          <ZoomIn className="w-8 h-8" />
        </button>
        <button type="button" aria-label={text.zoomOut} onClick={() => onZoom(1 / 0.6)} className={`${round} ${plain}`}>
          <ZoomOut className="w-8 h-8" />
        </button>
        <ThemeDoor className={`${round} ${plain} order-first text-brass`} iconClass="w-8 h-8" />
      </div>

      <nav className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center gap-3 pointer-events-none">
        {GAMES.map(({ href, icon: Picture, title }) => (
          <Link
            key={href}
            href={href}
            aria-label={title}
            className="pointer-events-auto flex-1 max-w-36 h-16 rounded-2xl bg-sage text-paper inline-flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <Picture className="w-10 h-10" />
          </Link>
        ))}
      </nav>
    </>
  );
}
