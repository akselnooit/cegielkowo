"use client";

import { Hand, House, Minus, Palette, Plus, Volume2, VolumeX } from "lucide-react";
import type { Settings } from "@/components/malinka/hill-game";
import { AimSign } from "@/components/malinka/hill-pictures";
import type { Quality } from "@/components/malinka/hill-scene";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { fieldsOf } from "@/lib/values";
import { readStored, store } from "@/lib/storage";

const text = pl.malinka.settings;
const STORED = "cegielkowo_malinka_settings";
const PACES = { least: 0.4, most: 2.4, step: 0.2 };
const ALL_QUALITIES: readonly Quality[] = [0, 1, 2];

/** How one likes to play belongs to the device: a phone is not a computer. */
export function storedSettings(isTouch: boolean): Settings {
  const { automatic, oneHand, sensitivity, quality } = fieldsOf(readStored(STORED));
  return {
    automatic: automatic !== false,
    oneHand: oneHand === true,
    sensitivity: typeof sensitivity === "number" && sensitivity >= PACES.least && sensitivity <= PACES.most ? sensitivity : 1,
    quality: ALL_QUALITIES.find((one) => one === quality) ?? (isTouch ? 1 : 2),
  };
}

export function storeSettings(settings: Settings): void {
  store(STORED, settings);
}

function Switch({ label, icon: Picture, isOn, onChange }: { label: string; icon: Icon; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      onClick={() => onChange(!isOn)}
      className="w-full min-h-14 rounded-2xl border border-line bg-paper-elevated px-3 py-2 flex items-center gap-3 text-left text-base font-semibold"
    >
      <Picture className="w-7 h-7 shrink-0 text-sage" />
      <span className="flex-1">{label}</span>
      <span aria-hidden="true" className={`shrink-0 w-14 h-8 rounded-full p-1 transition-colors ${isOn ? "bg-sage" : "bg-line-strong"}`}>
        <span className={`block w-6 h-6 rounded-full bg-paper-elevated transition-transform ${isOn ? "translate-x-6" : ""}`} />
      </span>
    </button>
  );
}

export function HillSettings({
  settings,
  isTouch,
  muted,
  onChange,
  onMuted,
  onPaint,
  onLeave,
  onClose,
}: {
  settings: Settings;
  isTouch: boolean;
  muted: boolean;
  onChange: (settings: Settings) => void;
  onMuted: () => void;
  onPaint: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { automatic, oneHand, sensitivity, quality } = settings;
  const pace = (by: 1 | -1) => onChange({ ...settings, sensitivity: Math.round(Math.min(PACES.most, Math.max(PACES.least, sensitivity + by * PACES.step)) * 10) / 10 });
  const step = "w-14 h-14 rounded-2xl border-2 border-line-strong bg-paper-elevated inline-flex items-center justify-center disabled:opacity-40";
  return (
    <Sheet label={text.title} isWide onClose={onClose}>
      <h2 className="px-4 pt-4 pb-3 pr-16 text-xl font-bold">{text.title}</h2>
      <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
        <button type="button" onClick={onLeave} className={`${bigButton} bg-terracotta text-paper !text-xl`}>
          <House className="w-8 h-8" />
          {pl.malinka.leave}
        </button>
        {isTouch && (
          <>
            <Switch label={text.automatic} icon={AimSign} isOn={automatic} onChange={(isOn) => onChange({ ...settings, automatic: isOn })} />
            <Switch label={text.oneHand} icon={Hand} isOn={oneHand} onChange={(isOn) => onChange({ ...settings, oneHand: isOn })} />
          </>
        )}
        <Switch label={text.sound} icon={muted ? VolumeX : Volume2} isOn={!muted} onChange={onMuted} />
        <div role="group" aria-label={`${text.sensitivity}: ${sensitivity}`} className="rounded-2xl border border-line bg-paper-elevated p-3">
          <p className="mb-2 text-base font-semibold">{text.sensitivity}</p>
          <div className="flex items-center gap-3">
            <button type="button" aria-label={text.less} disabled={sensitivity <= PACES.least} onClick={() => pace(-1)} className={step}>
              <Minus className="w-7 h-7" />
            </button>
            <span className="flex-1 h-3 rounded-full bg-paper-muted overflow-hidden" aria-hidden="true">
              <span className="block h-full rounded-full bg-sage" style={{ width: `${((sensitivity - PACES.least) / (PACES.most - PACES.least)) * 100}%` }} />
            </span>
            <button type="button" aria-label={text.more} disabled={sensitivity >= PACES.most} onClick={() => pace(1)} className={step}>
              <Plus className="w-7 h-7" />
            </button>
          </div>
        </div>
        <div role="group" aria-label={text.quality} className="rounded-2xl border border-line bg-paper-elevated p-3">
          <p className="mb-2 text-base font-semibold">{text.quality}</p>
          <div className="grid grid-cols-3 gap-2">
            {ALL_QUALITIES.map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={quality === one}
                onClick={() => onChange({ ...settings, quality: one })}
                className={`h-12 rounded-xl border-2 text-base font-semibold ${quality === one ? "border-sage bg-sage-soft" : "border-line-strong"}`}
              >
                {text.qualities[one]}
              </button>
            ))}
          </div>
        </div>
        <button type="button" onClick={onPaint} className="w-full h-14 rounded-2xl border-2 border-line-strong bg-paper-elevated inline-flex items-center justify-center gap-3 text-base font-semibold">
          <Palette className="w-7 h-7 text-brass" />
          {pl.malinka.shop.paint}
        </button>
        {!isTouch && (
          <section aria-label={text.keys} className="rounded-2xl border border-line bg-paper-elevated p-3">
            <h3 className="mb-2 text-base font-semibold">{text.keys}</h3>
            <dl className="grid grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              {pl.malinka.keys.map(([key, does]) => (
                <div key={key} className="contents">
                  <dt>
                    <kbd className="rounded-md border border-line-strong bg-paper px-1.5 py-0.5 font-semibold">{key}</kbd>
                  </dt>
                  <dd className="text-ink-muted">{does}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </Sheet>
  );
}
