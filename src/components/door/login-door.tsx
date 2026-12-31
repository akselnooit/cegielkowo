"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, QrCode, RotateCcw, Send } from "lucide-react";
import { Door } from "@/components/door/door";
import { ask } from "@/components/shared/ask";
import { leaveTo } from "@/components/shared/leave-to";
import { bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";

/** How often the device asks whether somebody has said yes in Telegram. */
const PATIENCE = 2_000;

interface Invitation {
  link: string;
  signs: string;
  /** The same link as a picture for the camera of a phone, made by our own server. */
  qr: string;
}
type Trouble = "refused" | "expired" | "notReady" | "failed";

/** Where several children play, one asks first who it is this time. */
const goIn = ({ isShared }: Record<string, unknown>) => leaveTo(isShared === true ? "/profiles" : "/");

/**
 * The way in. On a phone one taps the button and says yes in Telegram; a tablet or a computer without
 * Telegram shows a code for the phone of a grown-up.
 */
export function LoginDoor({ testPlayers }: { testPlayers: boolean }) {
  const text = pl.login;
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [showsQr, setShowsQr] = useState(false);

  const knock = useCallback(async () => {
    setTrouble(null);
    setInvitation(null);
    const answer = await ask("/api/login", {});
    if (answer.ok) setInvitation(answer.data as unknown as Invitation);
    else setTrouble(answer.reason === "not-ready" ? "notReady" : "failed");
  }, []);
  useEffect(() => {
    const first = window.setTimeout(knock, 0);
    return () => window.clearTimeout(first);
  }, [knock]);

  useEffect(() => {
    if (!invitation) return;
    let asking = false;
    const look = async () => {
      if (asking || document.visibilityState !== "visible") return;
      asking = true;
      const answer = await ask("/api/login");
      asking = false;
      if (!answer.ok) return;
      const { state } = answer.data;
      // A full load, so that nothing of the time before signing in is left.
      if (state === "confirmed") goIn(answer.data);
      if (state === "refused" || state === "expired") {
        setInvitation(null);
        setTrouble(state);
      }
    };
    const timer = window.setInterval(look, PATIENCE);
    // Coming back from Telegram is the moment to look at once.
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [invitation]);

  async function enterAs(player: number) {
    const answer = await ask("/api/dev-login", { player });
    if (answer.ok) goIn(answer.data);
  }

  return (
    <Door>
      <p className="text-xl text-ink">{text.lead}</p>
      {trouble && (
        <>
          <p role="alert" className="rounded-2xl bg-terracotta-soft p-3 text-base text-terracotta">
            {text[trouble]}
          </p>
          <button type="button" onClick={() => void knock()} className={`${bigButton} bg-sage text-paper text-lg`}>
            <RotateCcw className="w-7 h-7" />
            {text.again}
          </button>
        </>
      )}
      {!trouble && !invitation && (
        <p role="status" aria-label={text.waiting} className="py-6 flex justify-center">
          <LoaderCircle className="w-10 h-10 text-ink-subtle animate-spin" />
        </p>
      )}
      {invitation && (
        <>
          <a href={invitation.link} target="_blank" rel="noopener" className={`${bigButton} bg-[#2a8fc4] text-paper text-xl`}>
            <Send className="w-7 h-7" />
            {text.button}
          </a>
          <div className="rounded-2xl bg-paper-subtle p-3">
            <p className="text-base text-ink-muted">{text.signs}</p>
            <p className="mt-1 text-4xl tracking-[0.2em]">{invitation.signs}</p>
          </div>
          {showsQr ? (
            <div className="space-y-2">
              <div
                className="mx-auto w-52 h-52 rounded-2xl overflow-hidden bg-paper-elevated [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: invitation.qr }}
              />
              <p className="text-base text-ink-muted">{text.qrHint}</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowsQr(true)}
              className="mx-auto h-12 px-4 rounded-xl border border-line-strong inline-flex items-center gap-2 text-base text-ink-muted"
            >
              <QrCode className="w-6 h-6" />
              {text.qr}
            </button>
          )}
        </>
      )}
      <p className="text-sm text-ink-subtle">{text.privacy}</p>
      {testPlayers && (
        <div className="border-t border-line pt-4">
          <p className="text-sm text-ink-subtle">{text.test}</p>
          <div className="mt-2 flex justify-center gap-2">
            {[1, 2, 3, 4].map((player) => (
              <button
                key={player}
                type="button"
                aria-label={`${text.testPlayer} ${player}`}
                onClick={() => void enterAs(player)}
                className="w-12 h-12 rounded-xl bg-paper-muted text-lg font-semibold"
              >
                {player}
              </button>
            ))}
          </div>
        </div>
      )}
    </Door>
  );
}
