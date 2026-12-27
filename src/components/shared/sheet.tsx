"use client";

import { X } from "lucide-react";
import { pl } from "@/i18n/pl";

/** A sheet at the bottom, so that the world stays in sight; a touch beside it closes it. */
export function Sheet({
  label,
  isWide = false,
  onClose,
  children,
}: {
  label: string;
  /** For many things side by side: on a phone that is held sideways it takes most of the width, and with "always" on a big screen as well. */
  isWide?: boolean | "always";
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-20 flex items-end sm:items-center justify-center">
      <button type="button" aria-hidden="true" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-shade/30" />
      <section
        role="dialog"
        aria-label={label}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className={`relative w-full max-w-md max-h-[78%] short:max-h-[94%] flex flex-col rounded-t-2xl sm:rounded-2xl bg-paper border border-line ${
          isWide ? "short:max-w-[44rem]" : ""
        } ${isWide === "always" ? "lg:max-w-[52rem]" : ""}`}
      >
        <button
          type="button"
          autoFocus
          aria-label={pl.game.village.close}
          onClick={onClose}
          className="absolute right-3 top-3 z-10 w-11 h-11 rounded-full bg-paper-elevated border border-line inline-flex items-center justify-center"
        >
          <X className="w-6 h-6" />
        </button>
        {children}
      </section>
    </div>
  );
}

export const bigButton =
  "w-full h-16 rounded-2xl inline-flex items-center justify-center gap-3 text-2xl font-semibold tabular-nums transition-opacity hover:opacity-90 disabled:opacity-40";
