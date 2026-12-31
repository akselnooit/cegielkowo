"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Hammer, House, LoaderCircle, Plus, Search, Smartphone, X } from "lucide-react";
import { Door } from "@/components/door/door";
import { GrownUp } from "@/components/door/grown-up";
import { NameForm } from "@/components/door/name-form";
import { Face } from "@/components/people/face";
import { ask } from "@/components/shared/ask";
import { leaveTo } from "@/components/shared/leave-to";
import { pl } from "@/i18n/pl";
import { MOST_PROFILES, type Profile } from "@/lib/profiles";
import { LONGEST_NAME } from "@/lib/village-name";

type Step = { what: "choose" | "new" | "find" } | { what: "ask"; guest: Profile };

/** Milliseconds until a name counts as typed. */
const TYPING = 350;

/** Goes back one step. */
function Back({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      aria-label={pl.profiles.back}
      onClick={onBack}
      className="absolute left-4 top-4 w-12 h-12 rounded-full border border-line-strong bg-paper-elevated inline-flex items-center justify-center"
    >
      <ArrowLeft className="w-7 h-7" />
    </button>
  );
}

/** The way for a child whose village is on another phone. The picture says it without words. */
function ElsewhereButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full min-h-16 px-4 py-3 rounded-2xl border-2 border-line-strong bg-paper-elevated flex items-center justify-center gap-3 text-left text-base text-ink-muted"
    >
      <span className="shrink-0 inline-flex items-center gap-1 text-ink" aria-hidden="true">
        <Smartphone className="w-8 h-8" />
        <ArrowRight className="w-5 h-5" />
        <House className="w-8 h-8 text-terracotta" />
      </span>
      {pl.profiles.elsewhere}
    </button>
  );
}

/** Villages of players who usually play somewhere else. Children know their own figure; a grown-up can type the name. */
function Finder({ onFound }: { onFound: (guest: Profile) => void }) {
  const text = pl.profiles;
  const [name, setName] = useState("");
  const [found, setFound] = useState<Profile[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let isLatest = true;
    const timer = window.setTimeout(
      async () => {
        const answer = await ask(`/api/profiles?name=${encodeURIComponent(name)}`);
        if (!isLatest) return;
        setFailed(!answer.ok);
        if (answer.ok) setFound(answer.data.found as Profile[]);
      },
      name === "" ? 0 : TYPING
    );
    return () => {
      isLatest = false;
      window.clearTimeout(timer);
    };
  }, [name]);

  return (
    <>
      <h2 className="px-12 min-h-12 flex items-center justify-center text-2xl font-semibold text-ink">{text.find}</h2>
      <label className="h-14 px-4 rounded-2xl border-2 border-line-strong bg-paper-elevated flex items-center gap-3 focus-within:border-terracotta">
        <Search className="w-6 h-6 shrink-0 text-ink-subtle" />
        <input
          type="search"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label={text.search}
          placeholder={text.search}
          maxLength={LONGEST_NAME}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-lg text-ink select-text focus:outline-none"
        />
      </label>
      {failed && (
        <p role="alert" className="text-base text-terracotta">
          {text.failed}
        </p>
      )}
      {!found && !failed && <LoaderCircle className="mx-auto w-10 h-10 text-ink-subtle animate-spin" />}
      {found?.length === 0 && (
        <p role="status" className="text-base text-ink-muted">
          {text.nobody}
        </p>
      )}
      <ul className="space-y-2">
        {found?.map((guest) => (
          <li key={guest.village}>
            <button
              type="button"
              onClick={() => onFound(guest)}
              className="w-full h-20 pl-3 pr-4 rounded-2xl border-2 border-line bg-paper-elevated flex items-center gap-3 text-left hover:border-sage transition-colors"
            >
              <Face look={guest.look} className="w-14 h-14 shrink-0" />
              <span className="flex-1 min-w-0 truncate text-xl font-semibold text-ink">{guest.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Everybody who may play here, with their figures, and a place for somebody new. */
function Chooser({ profiles, current, onNew }: { profiles: readonly Profile[]; current: number | null; onNew: () => void }) {
  const text = pl.profiles;
  const busy = useRef(false);
  const [failed, setFailed] = useState(false);
  const own = profiles.filter(({ isGuest }) => !isGuest).length;

  async function tell(action: "play" | "end-visit", village: number) {
    if (busy.current) return;
    busy.current = true;
    const answer = await ask("/api/profiles", { action, village });
    busy.current = false;
    // The list of the page may be old: somebody has gone home since then.
    if (answer.ok || answer.status === 403) leaveTo(answer.ok && action === "play" ? "/" : "/profiles");
    else setFailed(true);
  }

  return (
    <>
      <h2 className="text-2xl font-semibold text-ink">{text.who}</h2>
      <ul className="grid grid-cols-2 gap-3">
        {profiles.map(({ village, name, look, isGuest }) => (
          <li key={village} className="relative">
            <button
              type="button"
              aria-current={village === current || undefined}
              onClick={() => void tell("play", village)}
              className={`w-full h-36 px-2 rounded-3xl border-4 bg-paper-elevated flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform ${
                village === current ? "border-sage" : "border-line"
              }`}
            >
              <Face look={look} className="w-20 h-20" />
              <span className="w-full truncate text-lg font-semibold text-ink">{name}</span>
              {isGuest && <span className="sr-only">{text.guest}</span>}
            </button>
            {isGuest && (
              <button
                type="button"
                aria-label={`${text.endVisit}: ${name}`}
                title={text.endVisit}
                onClick={() => void tell("end-visit", village)}
                className="absolute -right-2 -top-2 w-11 h-11 rounded-full border border-line-strong bg-paper text-ink-muted shadow-card inline-flex items-center justify-center"
              >
                <X className="w-6 h-6" />
              </button>
            )}
          </li>
        ))}
        {own < MOST_PROFILES && (
          <li>
            <button
              type="button"
              onClick={onNew}
              className="w-full h-36 px-2 rounded-3xl border-4 border-dashed border-line-strong flex flex-col items-center justify-center gap-1 text-ink-muted active:scale-95 transition-transform"
            >
              <Plus className="w-20 h-20 p-2 text-sage" />
              <span className="text-lg font-semibold">{text.add}</span>
            </button>
          </li>
        )}
      </ul>
      {failed && (
        <p role="alert" className="text-base text-terracotta">
          {text.failed}
        </p>
      )}
    </>
  );
}

/**
 * Who plays on this device. Somebody of the family taps on their own figure, somebody new names a village, and for a
 * child who is a guest a grown-up has to answer first.
 */
export function ProfileDoor({ profiles, current = null }: { profiles: readonly Profile[]; current?: number | null }) {
  const isEmpty = profiles.length === 0;
  const begin: Step = { what: isEmpty ? "new" : "choose" };
  const [step, setStep] = useState<Step>(begin);

  if (step.what === "ask") {
    return (
      <Door isSmall corner={<Back onBack={() => setStep({ what: "find" })} />}>
        <GrownUp guest={step.guest} onNo={() => setStep({ what: "find" })} />
      </Door>
    );
  }
  if (step.what === "find") {
    return (
      <Door isSmall corner={<Back onBack={() => setStep(begin)} />}>
        <Finder onFound={(guest) => setStep({ what: "ask", guest })} />
      </Door>
    );
  }
  return (
    <Door isSmall={!isEmpty} corner={!isEmpty && step.what === "new" && <Back onBack={() => setStep(begin)} />}>
      {step.what === "choose" ? (
        <Chooser profiles={profiles} current={current} onNew={() => setStep({ what: "new" })} />
      ) : (
        <>
          <h2 className={`text-2xl font-semibold text-ink ${isEmpty ? "" : "px-12"}`}>{pl.naming.question}</h2>
          <NameForm
            action={isEmpty ? "found" : "add"}
            submit={
              <>
                <Hammer className="w-8 h-8" />
                {pl.naming.found}
              </>
            }
            onNamed={() => leaveTo("/")}
          />
        </>
      )}
      {(isEmpty || step.what === "choose") && <ElsewhereButton onOpen={() => setStep({ what: "find" })} />}
    </Door>
  );
}
