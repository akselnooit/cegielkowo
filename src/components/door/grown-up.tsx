"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, Check, Hourglass, House, LoaderCircle, RotateCcw } from "lucide-react";
import { Face } from "@/components/people/face";
import { ask } from "@/components/shared/ask";
import { leaveTo } from "@/components/shared/leave-to";
import { bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import type { Profile } from "@/lib/profiles";
import type { Question } from "@/lib/quiz";

/** Thousands apart, as one writes them in Polish. */
const written = (number: number) => number.toLocaleString("pl");
const textOf = ({ id, numbers }: Question) =>
  pl.profiles.quiz.questions[id].replace(/\{(\d)\}/g, (_, place: string) => written(numbers[Number(place)]));

/** A whole number as people type it, with spaces, a currency or zeros behind the comma; or null. */
function numberIn(typed: string): number | null {
  const plain = typed.replace(/\s|zł|m$/gi, "").replace(/,0*$/, "");
  return /^\d{1,9}$/.test(plain) ? Number(plain) : null;
}

/** Two tasks that a child cannot solve, and for how long the guest may play. */
function Quiz({ guest }: { guest: Profile }) {
  const text = pl.profiles.quiz;
  const [quiz, setQuiz] = useState<Question[] | null>(null);
  const [typed, setTyped] = useState<string[]>([]);
  const [trouble, setTrouble] = useState<"wrong" | "break" | "failed" | null>(null);
  const [sending, setSending] = useState(false);
  const { village } = guest;

  const fetchQuiz = useCallback(async () => {
    setQuiz(null);
    const answer = await ask("/api/profiles", { action: "ask", village });
    if (answer.ok) {
      setQuiz(answer.data.quiz as Question[]);
      setTyped([]);
    } else {
      setTrouble(answer.reason === "break" ? "break" : "failed");
    }
  }, [village]);
  useEffect(() => {
    const first = window.setTimeout(fetchQuiz, 0);
    return () => window.clearTimeout(first);
  }, [fetchQuiz]);

  const answers = quiz?.map((_, i) => numberIn(typed[i] ?? "")) ?? [];
  const isReady = answers.length > 0 && !answers.includes(null) && !sending;

  async function send(isForGood: boolean) {
    if (!isReady) return;
    setSending(true);
    setTrouble(null);
    const answer = await ask("/api/profiles", { action: "let-in", village, answers, isForGood });
    if (answer.ok) return leaveTo("/");
    setSending(false);
    setTrouble(answer.reason === "wrong" ? "wrong" : "failed");
    // Without a connection the tasks are still the same ones.
    if (answer.reason === "wrong") await fetchQuiz();
  }

  if (trouble === "break") {
    return (
      <p role="alert" className="py-4 space-y-3 text-lg text-ink">
        <Hourglass className="mx-auto w-14 h-14 text-brass" />
        <span className="block">{text.break}</span>
      </p>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send(false);
      }}
    >
      <p className="text-base text-ink-muted">{text.lead}</p>
      {trouble && (
        <p role="alert" className="rounded-2xl bg-terracotta-soft p-3 text-base text-terracotta">
          {trouble === "wrong" ? text.wrong : pl.profiles.failed}
        </p>
      )}
      {!quiz && trouble !== "failed" && <LoaderCircle className="mx-auto w-10 h-10 text-ink-subtle animate-spin" />}
      {quiz?.map((question, i) => (
        <label key={question.id} className="block rounded-2xl bg-paper-subtle p-3 space-y-2 text-left">
          <span className="block text-base text-ink">{textOf(question)}</span>
          <input
            type="text"
            inputMode="numeric"
            value={typed[i] ?? ""}
            onChange={(event) => setTyped(quiz.map((_, j) => (j === i ? event.target.value : (typed[j] ?? ""))))}
            aria-label={`${text.answer} ${i + 1}`}
            placeholder={text.answer}
            maxLength={14}
            autoComplete="off"
            className="w-full h-12 rounded-xl border-2 border-line-strong bg-paper-elevated px-3 text-xl text-ink tabular-nums select-text focus:outline-none focus:border-terracotta"
          />
        </label>
      ))}
      <button
        type="button"
        onClick={() => {
          setTrouble(null);
          void fetchQuiz();
        }}
        className="mx-auto h-12 px-4 rounded-xl border border-line-strong inline-flex items-center gap-2 text-base text-ink-muted"
      >
        <RotateCcw className="w-5 h-5" />
        {text.others}
      </button>
      <button type="submit" disabled={!isReady} className={`${bigButton} bg-sage text-paper text-xl`}>
        <CalendarCheck className="w-7 h-7" />
        {text.today}
      </button>
      <button type="button" disabled={!isReady} onClick={() => void send(true)} className={`${bigButton} bg-brass text-paper text-xl`}>
        <House className="w-7 h-7" />
        {text.forGood}
      </button>
      <p className="text-sm text-ink-muted">{text.about}</p>
    </form>
  );
}

/**
 * Asks the grown-up beside a child who wants to play in a village from another phone. First what this is about, and
 * then something no child could answer. Whoever has read and solved all that has meant it.
 */
export function GrownUp({ guest, onNo }: { guest: Profile; onNo: () => void }) {
  const text = pl.profiles.grownUp;
  const [isMeant, setIsMeant] = useState(false);
  return (
    <>
      <h2 className="px-12 min-h-12 flex items-center justify-center text-xl font-semibold text-ink">
        {isMeant ? pl.profiles.quiz.title : text.title}
      </h2>
      <p className="inline-flex max-w-full items-center gap-3 rounded-2xl bg-paper-subtle pl-3 pr-4 py-2">
        <Face look={guest.look} className="w-14 h-14 shrink-0" />
        <span className="min-w-0 truncate text-xl font-semibold text-ink">{guest.name}</span>
      </p>
      {isMeant ? (
        <Quiz guest={guest} />
      ) : (
        <>
          <p className="text-lg text-ink">{text.about}</p>
          <p className="rounded-2xl bg-brass-soft p-3 text-base text-ink">{text.honest}</p>
          <button type="button" onClick={() => setIsMeant(true)} className={`${bigButton} bg-sage text-paper text-xl`}>
            <Check className="w-7 h-7" />
            {text.yes}
          </button>
          <button type="button" onClick={onNo} className={`${bigButton} border border-line-strong text-ink text-xl`}>
            {text.no}
          </button>
        </>
      )}
    </>
  );
}
