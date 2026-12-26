"use client";

import { Check, Coins } from "lucide-react";
import { SkinPicture } from "@/components/skins/skin-pictures";
import { grouped } from "@/components/shared/game-ui";
import type { GameSounds } from "@/components/shared/game-sounds";
import { Sheet } from "@/components/shared/sheet";
import type { Games } from "@/components/shared/use-games";
import { pl } from "@/i18n/pl";
import { ownsSkin, skinPrice, skinsOf, type WearableKind } from "@/lib/skins";

/** Everything a snake, a car or a squad can look like. A touch buys what is not there yet and puts it on. */
export function SkinShop({
  kind,
  games: { games, play, arrive },
  sounds,
  onChanged,
  onClose,
}: {
  kind: WearableKind;
  games: Games;
  sounds: GameSounds;
  /** Called once the server knows about it, so that the others can see it too. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const { closet, wallet } = games;
  const text = pl.skins;

  function pick(skin: ReturnType<typeof skinsOf<WearableKind>>[number]) {
    if (closet.worn[kind] === skin) return;
    const owned = ownsSkin(closet, skin);
    if (!play({ game: "closet", action: owned ? "wear" : "buy", skin })) return;
    sounds.unlock();
    sounds.play([{ type: owned ? "collected" : "freed" }]);
    void arrive().then((arrived) => arrived && onChanged());
  }

  return (
    <Sheet label={text.titles[kind]} onClose={onClose}>
      <p
        className="px-4 pt-4 pb-3 inline-flex items-center gap-2 text-2xl font-semibold tabular-nums"
        aria-label={`${pl.game.gold}: ${wallet.gold}`}
      >
        <Coins className="w-7 h-7 text-brass" />
        {grouped(wallet.gold)}
      </p>
      <ul className="grid grid-cols-2 gap-3 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
        {skinsOf(kind).map((skin) => {
          const [price, owned, worn] = [skinPrice(skin), ownsSkin(closet, skin), closet.worn[kind] === skin];
          const affordable = owned || wallet.gold >= price;
          return (
            <li key={skin}>
              <button
                type="button"
                aria-pressed={worn}
                disabled={!affordable}
                aria-label={`${text.names[skin]}${owned ? "" : `, ${pl.game.gold}: ${price}`}`}
                onClick={() => pick(skin)}
                className={`relative w-full rounded-2xl border-4 px-2 pt-3 pb-2 flex flex-col items-center gap-1 transition-colors ${
                  worn ? "bg-sage-soft border-sage" : affordable ? "bg-paper-elevated border-line-strong" : "bg-paper border-line"
                }`}
              >
                <SkinPicture skin={skin} className={`w-full h-16 ${affordable ? "" : "opacity-45"}`} />
                <span className="h-7 inline-flex items-center gap-1 text-lg font-semibold tabular-nums">
                  {worn ? (
                    <Check className="w-7 h-7 text-sage" />
                  ) : (
                    <>
                      {owned ? (
                        <span className="w-6 h-6 rounded-full border-2 border-line-strong" />
                      ) : (
                        <>
                          <Coins className={`w-5 h-5 ${affordable ? "text-brass" : "text-ink-subtle"}`} />
                          <span className={affordable ? "" : "text-ink-subtle"}>{grouped(price)}</span>
                        </>
                      )}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
