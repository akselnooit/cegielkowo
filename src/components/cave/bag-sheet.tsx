"use client";

import { Backpack, BrickWall, Coins, Pickaxe, Plus } from "lucide-react";
import { blockPicture } from "@/components/cave/block-tiles";
import { Sheet } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { MATERIALS, PACK, priceOf, type Material } from "@/lib/cave-blocks";
import { countIn, type Bag } from "@/lib/cave-kit";
import type { Wallet } from "@/lib/wallet";

/** What one buys comes first, because digging is explained by itself. */
const IN_ORDER = [...MATERIALS].sort((a, b) => Number(priceOf(b) !== null) - Number(priceOf(a) !== null));

export function BlockPicture({ material, className }: { material: Material; className: string }) {
  return <img src={blockPicture(material)} alt="" draggable={false} className={className} />;
}

/** The bag: a touch on a block takes it into the hand, and the button below it buys more of them. */
export function BagSheet({
  bag,
  wallet,
  hand,
  isBuying,
  onTake,
  onBuy,
  onClose,
}: {
  bag: Bag;
  wallet: Wallet;
  hand: Material | null;
  isBuying: boolean;
  onTake: (material: Material) => void;
  onBuy: (material: Material) => void;
  onClose: () => void;
}) {
  const text = pl.cave;
  return (
    <Sheet label={text.bag} isWide onClose={onClose}>
      <p className="px-4 pt-4 pb-3 short:pt-3 short:pb-2 pr-16 flex items-center gap-4 text-2xl font-semibold tabular-nums">
        <Backpack className="w-8 h-8 text-ink-muted" />
        <span className="inline-flex items-center gap-2" aria-label={`${pl.game.bricks}: ${wallet.bricks}`}>
          <BrickWall className="w-7 h-7 text-terracotta" />
          {wallet.bricks}
        </span>
        <span className="inline-flex items-center gap-1.5 text-lg" aria-label={`${pl.game.gold}: ${wallet.gold}`}>
          <Coins className="w-5 h-5 text-brass" />
          {wallet.gold}
        </span>
      </p>
      <ul className="grid grid-cols-3 short:grid-cols-6 gap-2 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {IN_ORDER.map((material) => {
          const count = countIn(bag, material);
          const price = priceOf(material);
          const cost = price?.bricks ?? price?.gold ?? 0;
          const isAffordable = price !== null && wallet.bricks >= (price.bricks ?? 0) && wallet.gold >= (price.gold ?? 0);
          const [Money, tone] = price?.gold ? [Coins, "text-brass"] : [BrickWall, "text-terracotta"];
          const name = text.materials[material];
          return (
            <li key={material} className={`rounded-2xl border-2 bg-paper-elevated flex flex-col ${hand === material ? "border-sage" : "border-line"}`}>
              <button
                type="button"
                disabled={count === 0}
                aria-label={`${text.build}: ${name}, ${text.left}: ${count}`}
                onClick={() => onTake(material)}
                className="w-full pt-2 flex flex-col items-center"
              >
                <BlockPicture material={material} className={`h-16 object-contain ${count === 0 ? "opacity-35" : ""}`} />
                <span className="w-full px-1 truncate text-center text-xs text-ink-muted">{name}</span>
                <span className={`text-2xl leading-8 font-semibold tabular-nums ${count === 0 ? "text-ink-subtle" : ""}`}>{count}</span>
              </button>
              {price ? (
                <button
                  type="button"
                  disabled={!isAffordable || isBuying}
                  aria-label={`${text.pack}: ${name}, ${PACK}. ${price.gold ? pl.game.gold : pl.game.bricks}: ${cost}`}
                  onClick={() => onBuy(material)}
                  className={`m-1.5 mt-1 h-11 rounded-xl inline-flex items-center justify-center gap-1 text-base font-semibold tabular-nums ${
                    isAffordable ? "bg-sage text-paper" : "bg-paper-muted text-ink-subtle"
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  {PACK}
                  <Money className={`ml-1 w-4 h-4 ${isAffordable ? "" : tone}`} />
                  {cost}
                </button>
              ) : (
                <span className="m-1.5 mt-1 h-11 inline-flex items-center justify-center" aria-label={text.toDig}>
                  <Pickaxe className="w-6 h-6 text-ink-subtle" />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
