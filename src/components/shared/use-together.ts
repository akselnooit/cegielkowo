import { useEffect, useRef, useState } from "react";
import { TogetherLink } from "@/components/shared/together-link";
import type { Look } from "@/lib/avatar";
import { scoreOf, type TogetherGame } from "@/lib/together";

/** Somebody who plays beside the player, as the bar at the top shows them. */
export interface Mate {
  who: number;
  name: string;
  look: Look;
  score: number | null;
}

/** Where a group plays: the number of its meadow or road, or null for whoever came first, and the own place. */
export interface Meeting {
  course: number | null;
  place: number;
}

/**
 * Sits down with others who play the same game, for as long as somebody looks at it. `onMeet` is called
 * when the player sits down and whenever somebody comes.
 */
export function useTogether<Game extends TogetherGame>(
  game: Game,
  onMeet?: (meeting: Meeting) => void
): { link: TogetherLink<Game>; mates: Mate[] } {
  const [link] = useState(() => new TogetherLink(game));
  const [mates, setMates] = useState<Mate[]>([]);
  const meet = useRef(onMeet);
  useEffect(() => {
    meet.current = onMeet;
  }, [onMeet]);

  useEffect(() => {
    let shown = "[]";
    const stop = link.listen({
      change: () => {
        const next = link.others.map(({ who, name, look, sight }) => ({ who, name, look, score: scoreOf(game, sight) }));
        const text = JSON.stringify(next);
        if (text === shown) return;
        shown = text;
        setMates(next);
      },
      meet: () => meet.current?.({ course: link.hostCourse, place: link.you?.place ?? 0 }),
    });
    // The line is open only while somebody looks, which is kinder to the battery.
    const follow = () => (document.visibilityState === "visible" ? link.open() : link.close());
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      stop();
      link.close();
    };
  }, [link, game]);
  return { link, mates };
}
