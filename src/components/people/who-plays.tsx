"use client";

import { CarFront, Eye, Footprints, Gift, PawPrint, Pickaxe, Target, Users, Worm } from "lucide-react";
import { Face } from "@/components/people/face";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet } from "@/components/shared/sheet";
import { RealmSign } from "@/components/realm/realm-panel";
import { pl } from "@/i18n/pl";
import type { Present } from "@/lib/live";
import type { RealmId } from "@/lib/realms";

const DOING: Record<Present["doing"], Icon> = {
  walking: Footprints,
  looking: Eye,
  cave: Pickaxe,
  malinka: Target,
  pets: PawPrint,
  snakes: Worm,
  creatures: Users,
  cars: CarFront,
};

export interface Playing {
  here: Present[];
  /** Also those for whom there is no room in the list. */
  count: number;
}

interface ListParts extends Playing {
  /** The number of the village of the player. */
  own: number;
  /** The realm of the player. Whoever is there as well has a sign for it. */
  realm: RealmId;
  onShow: (person: Present) => void;
  onInvite: () => void;
}

function People({ here, own, realm, onShow }: Omit<ListParts, "count" | "onInvite">) {
  const text = pl.playing;
  // The player comes first, and then those whom one can meet on foot.
  const rank = ({ village, doing, kin }: Present) => (village === own ? 0 : (doing === "walking" ? 1 : 2) + (kin ? 0 : 2));
  return (
    <ul className="space-y-2">
      {[...here]
        .sort((a, b) => rank(a) - rank(b))
        .map((person) => {
          const { village, name, look, doing, kin } = person;
          const Doing = DOING[doing];
          return (
            <li key={village}>
              <button
                type="button"
                aria-label={`${text.show}: ${village === own ? text.you : name}, ${text.doing[doing]}`}
                onClick={() => onShow(person)}
                className={`w-full h-16 lg:h-12 pl-2 pr-3 rounded-2xl border-2 inline-flex items-center gap-2 text-left hover:border-sage transition-colors ${
                  village === own ? "bg-terracotta-soft border-terracotta" : "bg-paper-elevated border-line"
                }`}
              >
                <Face look={look} className="w-12 h-12 lg:w-9 lg:h-9 shrink-0" />
                <span className="flex-1 min-w-0 truncate text-lg lg:text-base font-semibold">{name}</span>
                {kin && <RealmSign realm={realm} className="w-6 h-6 lg:w-5 lg:h-5 shrink-0 text-brass" />}
                <Doing className={`w-7 h-7 lg:w-5 lg:h-5 shrink-0 ${doing === "walking" ? "text-sage" : "text-ink-subtle"}`} />
              </button>
            </li>
          );
        })}
    </ul>
  );
}

function InviteButton({ onInvite }: { onInvite: () => void }) {
  return (
    <button
      type="button"
      aria-label={pl.friends.invite}
      onClick={onInvite}
      className="w-full h-16 lg:h-12 rounded-2xl bg-brass text-paper inline-flex items-center justify-center gap-3 text-lg lg:text-base font-semibold hover:opacity-90 transition-opacity"
    >
      <Gift className="w-8 h-8 lg:w-6 lg:h-6" />
      {pl.friends.invite}
    </button>
  );
}

/** Who plays right now: always there beside the world on a computer. On a phone the counter opens the same as a sheet. */
export function WhoPlaysList(parts: ListParts) {
  return (
    <aside
      aria-label={`${pl.playing.title}: ${parts.count}`}
      className="hidden lg:flex absolute left-3 top-20 z-10 w-60 max-h-[calc(100%-13rem)] flex-col gap-2 rounded-2xl bg-paper/95 border border-line shadow-card p-2"
    >
      <p className="px-1 inline-flex items-center gap-2 text-base font-semibold tabular-nums">
        <Users className="w-5 h-5 text-sage" />
        {parts.count}
      </p>
      <div className="overflow-y-auto">
        <People {...parts} />
      </div>
      <InviteButton onInvite={parts.onInvite} />
    </aside>
  );
}

export function WhoPlaysButton({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${pl.playing.title}: ${count}`}
      onClick={onOpen}
      className="lg:hidden absolute left-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)] z-10 h-12 px-4 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center gap-2 text-xl font-semibold tabular-nums"
    >
      <span className={`w-3 h-3 rounded-full ${count > 1 ? "bg-sage" : "bg-line-strong"}`} />
      <Users className="w-7 h-7 text-sage" />
      {count}
    </button>
  );
}

export function WhoPlaysSheet({ onClose, ...parts }: ListParts & { onClose: () => void }) {
  return (
    <Sheet label={`${pl.playing.title}: ${parts.count}`} onClose={onClose}>
      <p className="px-4 pt-4 pb-3 inline-flex items-center gap-2 text-2xl font-semibold tabular-nums">
        <Users className="w-7 h-7 text-sage" />
        {parts.count}
      </p>
      <div className="overflow-y-auto overscroll-contain px-4 pb-3">
        <People {...parts} />
      </div>
      <div className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <InviteButton onInvite={parts.onInvite} />
      </div>
    </Sheet>
  );
}
