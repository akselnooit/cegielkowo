"use client";

import { ArrowBigUp, Crown, Footprints, Gift, Music, Plus } from "lucide-react";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { BuildingPicture } from "@/components/village/village-panels";
import { pl } from "@/i18n/pl";

/** How far a princess is from the next ball: is anybody else there, and where to go. */
export function BallNotice({ others, walking, onOpen }: { others: number; walking: boolean; onOpen: () => void }) {
  const text = pl.ball;
  const words = others === 0 ? text.alone : walking ? text.follow : text.call;
  return (
    <button
      type="button"
      aria-label={words}
      onClick={onOpen}
      className="absolute left-3 right-3 lg:left-1/2 lg:right-auto lg:-translate-x-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+7.5rem)] lg:top-20 z-10 min-h-14 max-w-md mx-auto px-4 py-2 rounded-2xl bg-paper-elevated/95 border border-line shadow-card inline-flex items-center gap-3 text-left text-base font-semibold"
    >
      <span className="shrink-0 inline-flex items-center text-sage">
        <Crown className="w-8 h-8" />
        {others === 0 ? <span className="text-2xl">?</span> : walking ? <ArrowBigUp className="w-8 h-8 fill-current" /> : <Footprints className="w-7 h-7" />}
      </span>
      {words}
    </button>
  );
}

/** What a ball takes, as pictures for the child and as a sentence for whoever reads it aloud. */
export function BallSheet({ others, onInvite, onClose }: { others: number; onInvite: () => void; onClose: () => void }) {
  const text = pl.ball;
  const crown = (isThere: boolean) => (
    <span className={`w-20 h-20 rounded-full inline-flex items-center justify-center ${isThere ? "bg-sage text-paper" : "border-4 border-dashed border-line-strong text-ink-subtle"}`}>
      {isThere ? <Crown className="w-12 h-12" /> : <span className="text-4xl font-semibold">?</span>}
    </span>
  );
  return (
    <Sheet label={text.title} onClose={onClose}>
      <div className="overflow-y-auto p-4 pt-16 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-center">
        <div className="flex items-center justify-center gap-2" aria-hidden="true">
          {crown(true)}
          <Plus className="w-7 h-7 text-ink-subtle" />
          {crown(others > 0)}
          <span className="text-3xl font-semibold text-ink-subtle">=</span>
          <Music className="w-14 h-14 text-brass animate-bounce" />
        </div>
        <h2 className="text-2xl font-semibold">{others > 0 ? text.follow : text.alone}</h2>
        {others === 0 && (
          <>
            <BuildingPicture id="palace" className="mx-auto w-32 h-32 object-contain" />
            <p className="text-base text-ink-muted">{text.explain}</p>
            <button type="button" aria-label={pl.friends.invite} onClick={onInvite} className={`${bigButton} bg-brass text-paper`}>
              <Gift className="w-9 h-9" />
              {pl.friends.invite}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
