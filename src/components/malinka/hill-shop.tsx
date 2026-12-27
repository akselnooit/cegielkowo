"use client";

import { Check, Clock, Gauge, Palette, Sparkles, Zap } from "lucide-react";
import type { HillReport } from "@/components/malinka/hill-game";
import { Key, clockOf } from "@/components/malinka/hill-hud";
import { AimSign, GoodPicture } from "@/components/malinka/hill-pictures";
import { Sheet, bigButton } from "@/components/shared/sheet";
import type { Icon } from "@/components/shared/game-ui";
import { SkinPicture } from "@/components/skins/skin-pictures";
import { pl } from "@/i18n/pl";
import { ARMS, goodPrice, goodsFor, isArm, isThrow, withGood, type ArmId, type GoodId, type Kit, type Side } from "@/lib/malinka-arms";
import type { LauncherSkin } from "@/lib/skins";

const text = pl.malinka;

/** From 0 to 1: how much one shot takes, how fast they come, and how well they go where one aims. */
function strengthOf(arm: ArmId): { power: number; rate: number; precision: number } {
  const { harm, pellets, pause, spread, kick, scope } = ARMS[arm];
  const still = spread.still + kick.up * 0.35;
  return { power: Math.min(1, (harm * pellets) / 112), rate: Math.min(1, 0.08 / pause + 0.06), precision: Math.max(0.12, 1 - (scope ? spread.still : still) / 2.6) };
}

function Strength({ arm }: { arm: ArmId }) {
  const values = strengthOf(arm);
  const rows: [string, Icon, number][] = [
    [text.shop.power, Zap, values.power],
    [text.shop.rate, Gauge, values.rate],
    [text.shop.precision, AimSign, values.precision],
  ];
  return (
    <span className="w-full space-y-1" role="img" aria-label={rows.map(([label, , value]) => `${label}: ${Math.round(value * 100)}%`).join(", ")}>
      {rows.map(([label, Picture, value]) => (
        <span key={label} className="flex items-center gap-1">
          <Picture className="w-3 h-3 shrink-0 text-ink-subtle" />
          <span className="flex-1 h-1.5 rounded-full bg-paper-muted overflow-hidden">
            <span className="block h-full rounded-full bg-brass" style={{ width: `${value * 100}%` }} />
          </span>
        </span>
      ))}
    </span>
  );
}

function Good({ good, kit, side, money, skin, onBuy }: { good: GoodId; kit: Kit; side: Side; money: number; skin: LauncherSkin; onBuy: () => void }) {
  const price = goodPrice(good);
  const hasIt = withGood(kit, good, side) === null;
  const canPay = money >= price;
  return (
    <button
      type="button"
      disabled={hasIt || !canPay}
      onClick={onBuy}
      aria-label={`${text.goods[good]}. ${text.about[good as keyof typeof text.about]}. ${hasIt ? text.shop.have : `$${price}`}`}
      className={`relative w-full h-full rounded-2xl border-2 px-2 pt-2 pb-1.5 flex flex-col items-center gap-1 text-center transition-colors active:scale-[0.98] ${
        hasIt ? "bg-sage-soft border-sage" : canPay ? "bg-paper-elevated border-line-strong" : "bg-paper border-line opacity-55"
      }`}
    >
      <GoodPicture good={good} skin={skin} className={isArm(good) ? "w-full h-12 short:h-10" : "h-10 short:h-9 w-16"} />
      <span className="text-base font-bold leading-tight">{text.goods[good]}</span>
      <span className="text-[0.8125rem] leading-tight text-ink-muted">{text.about[good as keyof typeof text.about]}</span>
      {isArm(good) && <Strength arm={good} />}
      <span className="mt-auto h-6 inline-flex items-center text-lg font-bold tabular-nums">{hasIt ? <Check className="w-6 h-6 text-sage" /> : `$${price}`}</span>
    </button>
  );
}

/** Before a round: one touch buys what helps the most, and whoever knows better chooses. */
export function HillShop({
  report,
  side,
  skin,
  isTouch,
  onBuy,
  onSmart,
  onPaint,
  onClose,
}: {
  report: HillReport;
  side: Side;
  skin: LauncherSkin;
  isTouch: boolean;
  onBuy: (good: GoodId) => void;
  onSmart: () => void;
  onPaint: () => void;
  onClose: () => void;
}) {
  const { money, long, short, jacket, helmet, wrench, throws, seconds, phase } = report;
  const kit = { long, short, jacket, helmet, wrench, throws } as Kit;
  const goods = goodsFor(side);
  const groups: [string, GoodId[], string][] = [
    [text.shop.launchers, goods.filter(isArm), "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"],
    [text.shop.gear, goods.filter((good) => !isArm(good) && !isThrow(good)), "grid-cols-3"],
    [text.shop.throws, goods.filter(isThrow), "grid-cols-3"],
  ];
  return (
    <Sheet label={text.shop.title} isWide="always" onClose={onClose}>
      <header className="px-4 pt-3 pb-2 flex items-center gap-4 text-2xl font-bold tabular-nums">
        <span aria-label={`${text.shop.money}: ${money}`}>${money}</span>
        {phase === "buying" && (
          <span className="inline-flex items-center gap-1.5 text-lg text-ink-muted" aria-label={`${text.hud.time}: ${clockOf(seconds)}`}>
            <Clock className="w-5 h-5" />
            {seconds}
          </span>
        )}
      </header>
      <div className="px-4 pb-2">
        <button type="button" onClick={onSmart} className={`${bigButton} h-14 bg-sage text-paper !text-xl`}>
          <Sparkles className="w-7 h-7" />
          {text.shop.smart}
          {!isTouch && <Key>V</Key>}
        </button>
      </div>
      <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
        {groups.map(([title, all, columns]) => (
          <section key={title} aria-label={title}>
            <h2 className="mb-1.5 text-sm font-semibold text-ink-muted">{title}</h2>
            <ul className={`grid gap-2 ${columns}`}>
              {all.map((good) => (
                <li key={good}>
                  <Good good={good} kit={kit} side={side} money={money} skin={skin} onBuy={() => onBuy(good)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button type="button" onClick={onPaint} className="w-full h-14 rounded-2xl border-2 border-line-strong bg-paper-elevated px-3 inline-flex items-center justify-center gap-3 text-lg font-semibold">
          <SkinPicture skin={skin} className="w-20 h-9" />
          {text.shop.paint}
          <Palette className="w-6 h-6 text-brass" />
        </button>
      </div>
    </Sheet>
  );
}
