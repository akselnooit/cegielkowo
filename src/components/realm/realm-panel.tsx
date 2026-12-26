"use client";

import { useState } from "react";
import { Crown, House, Swords } from "lucide-react";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { ThemePicture } from "@/components/theme/theme-pictures";
import { pl } from "@/i18n/pl";
import type { OtherRealm, RealmId } from "@/lib/realms";
import { THEME_OF } from "@/lib/themes";

const SIGNS: Record<RealmId, Icon> = { home: House, arena: Swords, palace: Crown };

export function RealmSign({ realm, className }: { realm: RealmId; className?: string }) {
  const Picture = SIGNS[realm];
  return <Picture className={className} />;
}

/** Behind the gate of a realm: whether one wants to go there, or back home for somebody who is there. */
export function RealmPanel({
  realm,
  current,
  onMove,
  onClose,
}: {
  realm: OtherRealm;
  current: RealmId;
  /** False when it did not work. */
  onMove: (realm: RealmId) => Promise<boolean>;
  onClose: () => void;
}) {
  const text = pl.realms;
  const [moving, setMoving] = useState(false);
  const isThere = current === realm;
  const goal: RealmId = isThere ? "home" : realm;
  async function move() {
    setMoving(true);
    if (!(await onMove(goal))) setMoving(false);
  }
  return (
    <Sheet label={isThere ? text.leave : text.questions[realm]} onClose={onClose}>
      <ThemePicture theme={THEME_OF[goal]} className="block w-full h-36 rounded-t-2xl" />
      <div className="overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-center">
        <h2 className="text-2xl font-semibold">{isThere ? text.leave : text.questions[realm]}</h2>
        {!isThere && <p className="text-base text-ink-muted">{text.about[realm]}</p>}
        <button
          type="button"
          disabled={moving}
          aria-label={isThere ? text.leave : text.enter}
          onClick={() => void move()}
          className={`${bigButton} h-20 bg-sage text-paper`}
        >
          <RealmSign realm={goal} className="w-11 h-11" />
          {!isThere && text.enter}
        </button>
        <button type="button" onClick={onClose} className="h-12 px-6 rounded-xl border border-line bg-paper-elevated text-base text-ink-muted">
          {text.later}
        </button>
      </div>
    </Sheet>
  );
}
