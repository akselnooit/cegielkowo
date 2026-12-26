"use client";

import { Hammer } from "lucide-react";
import { Door } from "@/components/door/door";
import { NameForm } from "@/components/door/name-form";
import { leaveTo } from "@/components/shared/leave-to";
import { pl } from "@/i18n/pl";

/** Asks a new player for the name of the village before anything else. */
export function Naming() {
  return (
    <Door>
      <h2 className="text-2xl font-semibold text-ink">{pl.naming.question}</h2>
      <NameForm
        action="found"
        submit={
          <>
            <Hammer className="w-8 h-8" />
            {pl.naming.found}
          </>
        }
        onNamed={() => leaveTo("/")}
      />
    </Door>
  );
}
