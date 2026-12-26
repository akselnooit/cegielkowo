import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@/components/shared/ask";
import type { Neighbour } from "@/lib/world-view";

/** New villages and new buildings of others do not have to appear at once. */
const REFRESH = 60_000;

/**
 * The villages around, looked at again now and then. The last function looks at once for a village that is
 * not among them, because it is new or far away, and returns what it has found.
 */
export function useWorld(): [Neighbour[], (neighbours: Neighbour[]) => void, (village: number) => Promise<Neighbour[]>] {
  const [neighbours, setNeighbours] = useState<Neighbour[]>([]);
  const wanted = useRef<number | null>(null);
  const fetchAll = useCallback(async () => {
    const answer = await ask(wanted.current === null ? "/api/world" : `/api/world?village=${wanted.current}`);
    if (!answer.ok) return [];
    const found = answer.data.neighbours as Neighbour[];
    setNeighbours(found);
    return found;
  }, []);
  const find = useCallback(
    (village: number) => {
      wanted.current = village;
      return fetchAll();
    },
    [fetchAll]
  );
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void fetchAll();
    };
    const first = window.setTimeout(look, 0);
    const timer = window.setInterval(look, REFRESH);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [fetchAll]);
  return [neighbours, setNeighbours, find];
}
