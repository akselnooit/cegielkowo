"use client";

import { useState } from "react";
import { Dices } from "lucide-react";
import { ask } from "@/components/shared/ask";
import { bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { LONGEST_NAME, inventName, problemWith, tidyName } from "@/lib/village-name";

type Problem = keyof typeof pl.naming.problems;

/** Where a name goes: to the first village, to one more on the same account, or to the one that is there already. */
const PATHS = { found: "/api/village", add: "/api/profiles", rename: "/api/village" } as const;

/** Gives a village its name, or a new one. The dice invents one for children who cannot write yet. */
export function NameForm({
  action,
  initial = "",
  submit,
  onNamed,
}: {
  action: keyof typeof PATHS;
  initial?: string;
  submit: React.ReactNode;
  onNamed: (data: Record<string, unknown>) => void;
}) {
  const text = pl.naming;
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const tidy = tidyName(name);
    const wrong = problemWith(tidy);
    setProblem(wrong);
    if (wrong || sending) return;
    setSending(true);
    const answer = await ask(PATHS[action], { action, name: tidy });
    setSending(false);
    if (answer.ok) onNamed(answer.data);
    else setProblem(answer.reason in text.problems ? (answer.reason as Problem) : "failed");
  }

  return (
    <form onSubmit={send} className="space-y-3">
      <div className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label={text.label}
          aria-invalid={problem !== null}
          maxLength={LONGEST_NAME}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          className="min-w-0 flex-1 h-16 rounded-2xl border-2 border-line-strong bg-paper-elevated px-4 text-2xl text-ink select-text focus:outline-none focus:border-terracotta"
        />
        <button
          type="button"
          aria-label={text.invent}
          title={text.invent}
          onClick={() => {
            setName(inventName(text.first, text.second, Math.random));
            setProblem(null);
          }}
          className="w-16 h-16 shrink-0 rounded-2xl bg-brass text-paper inline-flex items-center justify-center hover:opacity-90 transition-opacity"
        >
          <Dices className="w-9 h-9" />
        </button>
      </div>
      {problem && (
        <p role="alert" className="text-base text-terracotta">
          {text.problems[problem]}
        </p>
      )}
      <button type="submit" disabled={sending || tidyName(name) === ""} className={`${bigButton} bg-sage text-paper`}>
        {submit}
      </button>
    </form>
  );
}
