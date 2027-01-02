"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowBigDownDash, CloudLightning, Gem, Lock, Star, Sword, Tornado } from "lucide-react";
import type { Icon } from "@/components/shared/game-ui";
import { Sheet, bigButton } from "@/components/shared/sheet";
import { BuildingPicture } from "@/components/village/village-panels";
import { pl } from "@/i18n/pl";
import { ATTACKS, ATTACK_IDS, barracksFor, type AttackId } from "@/lib/duel";
import { HIGHEST_FLOOR } from "@/lib/village";

const ICONS: Record<AttackId, Icon> = { sword: Sword, spin: Tornado, bolt: Gem, leap: ArrowBigDownDash, storm: CloudLightning };

/** One attack. After a strike the button fills up again until it is ready. */
function AttackButton({ attack, isLocked, isGhost, onAttack }: { attack: AttackId; isLocked: boolean; isGhost: boolean; onAttack: () => boolean }) {
  const [strikes, setStrikes] = useState(0);
  const Picture = ICONS[attack];
  const isBig = attack === "sword";
  const name = pl.arena.attacks[attack];
  return (
    <button
      type="button"
      aria-label={isLocked ? `${name}. ${pl.arena.locked}` : name}
      title={name}
      onClick={() => onAttack() && setStrikes(strikes + 1)}
      className={`pointer-events-auto relative overflow-hidden rounded-full border shadow-card inline-flex items-center justify-center active:scale-90 transition-transform ${
        isBig ? "w-24 h-24 bg-terracotta text-paper border-terracotta" : "w-16 h-16 bg-paper-elevated/95 text-sage border-line"
      } ${isLocked ? "opacity-70" : ""} ${isGhost ? "grayscale opacity-50" : ""}`}
    >
      <Picture className={`${isBig ? "w-14 h-14" : "w-9 h-9"} ${isLocked ? "opacity-40" : ""}`} />
      {isLocked && <Lock className="absolute inset-0 m-auto w-7 h-7 text-brass" />}
      {strikes > 0 && (
        <span
          key={strikes}
          aria-hidden="true"
          className="refill absolute inset-x-0 bottom-0 bg-shade/60"
          style={{ animationDuration: `${ATTACKS[attack].pause}ms` }}
        />
      )}
    </button>
  );
}

/** All attacks of a hero. Those that take better barracks are there as well, with a lock. */
export function AttackButtons({
  barracks,
  isGhost,
  onAttack,
  onLocked,
}: {
  barracks: number;
  isGhost: boolean;
  onAttack: (attack: AttackId) => void;
  onLocked: (attack: AttackId) => void;
}) {
  const ready = useRef<Partial<Record<AttackId, number>>>({});

  /** True when the attack has really happened. */
  function use(attack: AttackId): boolean {
    if (barracks < barracksFor(attack)) {
      onLocked(attack);
      return false;
    }
    const now = performance.now();
    if (isGhost || now < (ready.current[attack] ?? 0)) return false;
    ready.current[attack] = now + ATTACKS[attack].pause;
    onAttack(attack);
    return true;
  }

  /** The mightiest attack that is ready, for a controller with one button for all of them. */
  function useBest() {
    const now = performance.now();
    const best = ATTACK_IDS.findLast((id) => id !== "sword" && barracks >= barracksFor(id) && now >= (ready.current[id] ?? 0));
    use(best ?? "sword");
  }

  const press = useRef(use);
  const pressBest = useRef(useBest);
  useEffect(() => {
    press.current = use;
    pressBest.current = useBest;
  });
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey) return;
      if (event.code === "KeyB") {
        pressBest.current();
        event.preventDefault();
        return;
      }
      const digit = /^Digit([1-5])$/.exec(event.code);
      const attack = digit ? ATTACK_IDS[Number(digit[1]) - 1] : event.code === "Space" && !(event.target instanceof HTMLButtonElement) ? "sword" : null;
      if (!attack) return;
      press.current(attack);
      event.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const button = (attack: AttackId) => (
    <AttackButton key={attack} attack={attack} isLocked={barracks < barracksFor(attack)} isGhost={isGhost} onAttack={() => use(attack)} />
  );
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">{(["leap", "storm"] as const).map(button)}</div>
      <div className="flex items-end gap-2">
        <div className="flex flex-col gap-2">{(["bolt", "spin"] as const).map(button)}</div>
        {button("sword")}
      </div>
    </div>
  );
}

/** Says with pictures what a locked attack takes. */
export function LockedAttack({
  attack,
  barracks,
  onBarracks,
  onClose,
}: {
  attack: AttackId;
  barracks: number;
  onBarracks: () => void;
  onClose: () => void;
}) {
  const text = pl.arena;
  const Picture = ICONS[attack];
  const needed = barracksFor(attack);
  return (
    <Sheet label={text.locked} onClose={onClose}>
      <div className="p-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-center">
        <div className="flex items-center justify-center gap-4">
          <BuildingPicture id="barracks" className="w-32 h-32 object-contain" />
          <span className="text-4xl font-semibold text-ink-subtle" aria-hidden="true">
            →
          </span>
          <span className="w-20 h-20 rounded-full bg-paper-elevated border border-line text-sage inline-flex items-center justify-center">
            <Picture className="w-12 h-12" />
          </span>
        </div>
        <h2 className="text-2xl font-semibold">{text.locked}</h2>
        <p className="flex justify-center gap-1" aria-label={`${text.needs}: ${needed}`}>
          {Array.from({ length: HIGHEST_FLOOR }, (_, i) => (
            <Star
              key={i}
              className={`w-9 h-9 ${i < barracks ? "fill-current text-brass" : i < needed ? "text-brass animate-pulse" : "text-line-strong opacity-40"}`}
            />
          ))}
        </p>
        <button type="button" aria-label={text.toBarracks} onClick={onBarracks} className={`${bigButton} bg-sage text-paper`}>
          {text.toBarracks}
        </button>
      </div>
    </Sheet>
  );
}
