"use client";

import { useState } from "react";
import { ArrowLeft, Check, House, LoaderCircle, Pencil, Play } from "lucide-react";
import { HillBackdrop } from "@/components/malinka/hill-backdrop";
import { SnowmanSign } from "@/components/malinka/hill-pictures";
import { ask } from "@/components/shared/ask";
import { bigButton } from "@/components/shared/sheet";
import { counted } from "@/i18n/counted";
import { pl } from "@/i18n/pl";
import { OLD_ENOUGH, ageOn, daysIn, isOldEnough } from "@/lib/age";

export type Pass = "open" | "asks" | "refused";

const MOST_YEARS = 100;
/** Without a year February has all the days it can have. */
const daysOf = (year: string, month: string) => daysIn(year === "" ? 2000 : Number(year), Number(month));
const upTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

function Choice({ label, value, options, onChoose }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChoose: (value: string) => void }) {
  return (
    <label className="block min-w-0">
      <span className="block text-base text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => onChoose(event.target.value)}
        className="mt-1 w-full h-16 rounded-2xl border-2 border-line-strong bg-paper-elevated px-2 text-xl font-semibold text-ink text-center"
      >
        <option value="" disabled>
          –
        </option>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Everybody says how old they are before the lift goes. The day of birth is only looked at here: the server
 * hears nothing but yes or no, and even that only once the player has said that the age is right.
 */
export function AgeGate({ isRefused, onAnswer, onLeave }: { isRefused: boolean; onAnswer: (pass: Pass) => void; onLeave: () => void }) {
  const text = pl.malinka.age;
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [age, setAge] = useState<number | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [thisYear] = useState(() => new Date().getFullYear());
  const isComplete = day !== "" && month !== "" && year !== "";

  /** Some months are shorter, and then the day has to be chosen anew. */
  function choose(more: { day?: string; month?: string; year?: string }) {
    const next = { day, month, year, ...more };
    const isTooLong = next.month !== "" && Number(next.day) > daysOf(next.year, next.month);
    setDay(isTooLong ? "" : next.day);
    setMonth(next.month);
    setYear(next.year);
    setTrouble(null);
  }

  function next(event: React.FormEvent) {
    event.preventDefault();
    if (!isComplete) return;
    const found = ageOn({ year: Number(year), month: Number(month), day: Number(day) }, new Date());
    setAge(found);
    setTrouble(found === null ? text.impossible : null);
  }

  async function confirm() {
    if (age === null || isAsking) return;
    setIsAsking(true);
    const answer = await ask("/api/malinka", { action: "age", isOldEnough: isOldEnough(age) });
    setIsAsking(false);
    if (answer.ok) onAnswer(answer.data.pass as Pass);
    else setTrouble(pl.malinka.offline);
  }

  return (
    <main className="fixed inset-0 z-50 text-ink">
      <HillBackdrop />
      <div className="absolute inset-0 overflow-y-auto flex flex-col items-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-label={pl.malinka.leave}
          onClick={onLeave}
          className="self-start shrink-0 w-14 h-14 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center"
        >
          <ArrowLeft className="w-8 h-8" />
        </button>
        <section className="my-auto w-full max-w-sm rounded-3xl bg-paper shadow-card p-5 space-y-4 text-center">
          <h1 className="text-2xl font-bold leading-tight">{pl.malinka.title}</h1>
          {isRefused ? (
            <>
              <span className="mx-auto w-24 h-24 rounded-full bg-paper-muted text-ink-muted inline-flex items-center justify-center">
                <SnowmanSign className="w-16 h-16" />
              </span>
              <p className="text-xl font-semibold">{text.refused}</p>
              <p className="text-base text-ink-muted">{text.refusedAbout}</p>
              <button type="button" onClick={onLeave} className={`${bigButton} bg-sage text-paper text-xl`}>
                <House className="w-8 h-8" />
                {pl.malinka.leave}
              </button>
            </>
          ) : age === null ? (
            <form onSubmit={next} className="space-y-4">
              <p className="flex items-center justify-center gap-3 text-xl font-semibold">
                <span aria-label={text.from} className="shrink-0 h-12 px-3 rounded-full bg-terracotta text-paper text-xl inline-flex items-center tabular-nums">
                  {OLD_ENOUGH}+
                </span>
                {text.question}
              </p>
              <div className="grid grid-cols-[0.8fr_1.5fr_1.1fr] gap-2">
                <Choice label={text.day} value={day} options={upTo(month === "" ? 31 : daysOf(year, month)).map((one) => [String(one), String(one)])} onChoose={(value) => choose({ day: value })} />
                <Choice label={text.month} value={month} options={text.months.map((name, i) => [String(i + 1), name])} onChoose={(value) => choose({ month: value })} />
                <Choice label={text.year} value={year} options={upTo(MOST_YEARS).map((back) => [String(thisYear + 1 - back), String(thisYear + 1 - back)])} onChoose={(value) => choose({ year: value })} />
              </div>
              {trouble && (
                <p role="alert" className="rounded-2xl bg-terracotta-soft p-3 text-base text-terracotta">
                  {trouble}
                </p>
              )}
              <button type="submit" disabled={!isComplete} className={`${bigButton} bg-sage text-paper`}>
                <Play className="w-8 h-8 fill-current" />
                {text.next}
              </button>
              <p className="text-sm text-ink-muted">{text.stays}</p>
            </form>
          ) : (
            <>
              <p className="text-xl font-semibold">{text.confirm}</p>
              <p className="text-6xl font-bold tabular-nums">{counted(age, text.years)}</p>
              {trouble && (
                <p role="alert" className="rounded-2xl bg-terracotta-soft p-3 text-base text-terracotta">
                  {trouble}
                </p>
              )}
              <button type="button" disabled={isAsking} onClick={() => void confirm()} className={`${bigButton} bg-sage text-paper text-xl`}>
                {isAsking ? <LoaderCircle className="w-8 h-8 animate-spin" /> : <Check className="w-9 h-9" />}
                {text.yes}
              </button>
              <button
                type="button"
                onClick={() => setAge(null)}
                className="w-full h-14 rounded-2xl border-2 border-line-strong inline-flex items-center justify-center gap-2 text-lg"
              >
                <Pencil className="w-6 h-6" />
                {text.change}
              </button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
