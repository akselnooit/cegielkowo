"use client";

import { useEffect, useState } from "react";
import { BrickWall, CarFront, Check, Coins, House, Truck, Users, Worm } from "lucide-react";
import { Door } from "@/components/door/door";
import { luggage, receiveLuggage, unpackLuggage } from "@/components/door/luggage";
import { ask } from "@/components/shared/ask";
import { leaveTo } from "@/components/shared/leave-to";
import { bigButton } from "@/components/shared/sheet";
import { pl } from "@/i18n/pl";
import { floorOf } from "@/lib/village";

function Thing({ icon: Picture, label, value }: { icon: typeof Coins; label: string; value: number }) {
  return (
    <li
      aria-label={`${label}: ${value}`}
      className="rounded-xl bg-paper-subtle p-2 flex flex-col items-center gap-1 text-xl font-semibold tabular-nums"
    >
      <Picture className="w-7 h-7 text-terracotta" />
      {value}
    </li>
  );
}

/** Shows what comes along from the old app and moves it in. */
export function MoveInDoor({ next, canPlaceVillage }: { next: "/login" | "/start" | null; canPlaceVillage: boolean }) {
  const text = pl.moveIn;
  const [brought] = useState(() => {
    receiveLuggage();
    return luggage();
  });
  const [withVillage, setWithVillage] = useState(canPlaceVillage);
  const [problem, setProblem] = useState<"used" | "failed" | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    // First through the door; the things wait on the device and the village sends their owner back here.
    if (brought && next) leaveTo(next);
  }, [brought, next]);

  function leave() {
    unpackLuggage();
    leaveTo("/");
  }

  async function moveIn() {
    setSending(true);
    const answer = await ask("/api/move-in", { luggage: brought, withVillage });
    setSending(false);
    if (answer.ok) leave();
    else setProblem(answer.reason === "used" ? "used" : "failed");
  }

  if (brought && next) return null;
  const { wallet, creatures, snakes, cars } = brought?.games ?? {};
  const buildings = brought?.village.filter((site) => floorOf(site) > 0).length ?? 0;
  return (
    <Door>
      <h2 className="text-2xl font-semibold text-ink">{text.title}</h2>
      {!brought || problem === "used" ? (
        <>
          <p className="text-lg text-ink-muted">{problem ? text.used : text.nothing}</p>
          <button type="button" onClick={leave} className={`${bigButton} bg-sage text-paper`}>
            <House className="w-8 h-8" />
            {text.home}
          </button>
        </>
      ) : (
        <>
          <p className="text-lg text-ink-muted">{text.lead}</p>
          <ul className="grid grid-cols-3 gap-2">
            <Thing icon={BrickWall} label={pl.game.bricks} value={wallet!.bricks} />
            <Thing icon={Coins} label={pl.game.gold} value={wallet!.gold} />
            <Thing icon={Users} label={text.levels.creatures} value={creatures!.level} />
            <Thing icon={Worm} label={text.levels.snakes} value={snakes!.level} />
            <Thing icon={CarFront} label={text.levels.cars} value={cars!.best} />
            {buildings > 0 && <Thing icon={House} label={pl.world.buildings} value={buildings} />}
          </ul>
          {buildings > 0 &&
            (canPlaceVillage ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={withVillage}
                onClick={() => setWithVillage(!withVillage)}
                className={`w-full rounded-2xl border-2 p-3 flex items-center gap-3 text-left ${
                  withVillage ? "border-sage bg-sage-soft" : "border-line-strong"
                }`}
              >
                <span
                  className={`w-9 h-9 shrink-0 rounded-lg inline-flex items-center justify-center ${
                    withVillage ? "bg-sage text-paper" : "bg-paper-muted"
                  }`}
                >
                  {withVillage && <Check className="w-7 h-7" />}
                </span>
                <span>
                  <span className="block text-lg font-semibold text-ink">{text.village}</span>
                  <span className="block text-base text-ink-muted">{text.villageHint}</span>
                </span>
              </button>
            ) : (
              <p className="text-base text-ink-muted">{text.villageTaken}</p>
            ))}
          {problem && (
            <p role="alert" className="text-base text-terracotta">
              {text.failed}
            </p>
          )}
          <button
            type="button"
            disabled={sending}
            onClick={() => void moveIn()}
            className={`${bigButton} bg-sage text-paper`}
          >
            <Truck className="w-8 h-8" />
            {text.go}
          </button>
          <button type="button" onClick={leave} className="h-11 text-base text-ink-muted underline underline-offset-4">
            {text.skip}
          </button>
        </>
      )}
    </Door>
  );
}
