"use client";

import { useEffect, useState } from "react";
import { BrickWall, Check, Coins, Copy, Gift, LoaderCircle, PartyPopper, Share2 } from "lucide-react";
import { ask } from "@/components/shared/ask";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { FRIEND_GIFT, giftsWorth } from "@/lib/friends";
import type { Reward } from "@/lib/wallet";

function Worth({ gold, bricks }: Reward) {
  return (
    <p className="flex justify-center gap-6 text-3xl font-semibold tabular-nums">
      <span className="inline-flex items-center gap-2" aria-label={`${pl.game.gold}: +${gold}`}>
        <Coins className="w-9 h-9 text-brass" />+{gold}
      </span>
      <span className="inline-flex items-center gap-2" aria-label={`${pl.game.bricks}: +${bricks}`}>
        <BrickWall className="w-9 h-9 text-terracotta" />+{bricks}
      </span>
    </p>
  );
}

/** The link for a friend, as a picture for a camera and to be sent. */
export function InviteSheet({ onClose }: { onClose: () => void }) {
  const text = pl.friends;
  const [invitation, setInvitation] = useState<{ link: string; qr: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let isOpen = true;
    void ask("/api/invite", {}).then((answer) => {
      if (!isOpen) return;
      if (answer.ok) setInvitation(answer.data as unknown as { link: string; qr: string });
      else setFailed(true);
    });
    return () => {
      isOpen = false;
    };
  }, []);

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  async function send(link: string) {
    try {
      if (canShare) {
        await navigator.share({ title: pl.title, url: link });
      } else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      }
    } catch {
      // Closing the list of apps without choosing one is not a mistake.
    }
  }

  const Picture = copied ? Check : canShare ? Share2 : Copy;
  return (
    <Sheet label={text.invite} onClose={onClose}>
      <div className="overflow-y-auto p-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-center">
        <Gift className="mx-auto w-14 h-14 text-brass" aria-label={text.gift} />
        <Worth {...FRIEND_GIFT} />
        {failed && (
          <p role="alert" className="text-base text-terracotta">
            {text.failed}
          </p>
        )}
        {!failed && !invitation && <LoaderCircle className="mx-auto w-10 h-10 text-ink-subtle animate-spin" />}
        {invitation && (
          <>
            <div
              className="mx-auto w-48 h-48 rounded-2xl overflow-hidden bg-paper-elevated [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: invitation.qr }}
            />
            <p className="text-base text-ink-muted">{text.hint}</p>
            <button type="button" onClick={() => void send(invitation.link)} className={`${bigButton} bg-sage text-paper`}>
              <Picture className="w-8 h-8" />
              {copied ? text.copied : canShare ? text.send : text.copy}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Comes up by itself when a friend has founded a village: there is a present to open. */
export function GiftPanel({ gifts, onOpen }: { gifts: number; onOpen: () => void }) {
  const text = pl.friends;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-shade/35">
      <section
        role="dialog"
        aria-label={text.came}
        className="w-full max-w-sm rounded-3xl bg-paper border border-line p-6 space-y-5 text-center"
      >
        <span className="mx-auto w-28 h-28 rounded-full bg-brass-soft text-brass inline-flex items-center justify-center">
          <PartyPopper className="w-16 h-16" />
        </span>
        <h2 className="text-2xl font-semibold">{text.came}</h2>
        <Worth {...giftsWorth(gifts)} />
        <button type="button" autoFocus aria-label={text.open} onClick={onOpen} className={`${bigButton} h-20 bg-sage text-paper`}>
          <Gift className="w-12 h-12 animate-bounce" />
        </button>
      </section>
    </div>
  );
}
