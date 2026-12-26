import { useCallback, useEffect, useState } from "react";
import { ask } from "@/components/shared/ask";
import type { Neighbour } from "@/lib/world-view";

/** New villages and new buildings of others do not have to appear at once. */
const REFRESH = 60_000;

/** The villages around, looked at again now and then. */
export function useWorld(): [Neighbour[], (neighbours: Neighbour[]) => void] {
  const [neighbours, setNeighbours] = useState<Neighbour[]>([]);
  const look = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const answer = await ask("/api/world");
    if (answer.ok) setNeighbours(answer.data.neighbours as Neighbour[]);
  }, []);
  useEffect(() => {
    const first = window.setTimeout(look, 0);
    const timer = window.setInterval(look, REFRESH);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [look]);
  return [neighbours, setNeighbours];
}
