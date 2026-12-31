import { useCallback, useEffect, useRef, useState } from "react";
import { askFor } from "@/components/shared/ask";
import { Outbox } from "@/components/shared/outbox";
import { applyMove, type GameMove, type GameState } from "@/lib/games";
import type { Reward, Wallet } from "@/lib/wallet";

/** Who plays, as the page got it from the server. */
export interface Player {
  id: number;
  games: GameState;
}

export interface Games {
  games: GameState;
  /** Plays a move at once and sends it to the server. Null when the move is not possible. */
  play: (move: GameMove) => { state: GameState; reward: Reward } | null;
  /** Makes sure the server knows every move so far. False while it cannot be reached. */
  arrive: () => Promise<boolean>;
  /** Takes over gold and bricks after a change in the village. */
  adopt: (wallet: Wallet) => void;
}

/** The state of the player on this device: ahead of the server at times, never different in the end. */
export function useGames(player: Player): Games {
  const [outbox] = useState(() => {
    askFor(player.id);
    return new Outbox(player.id);
  });
  // What was played before the page was opened may not have reached the server yet.
  const [games, setGames] = useState(() =>
    outbox.waiting.reduce((state, move) => applyMove(state, move)?.state ?? state, player.games)
  );
  const latest = useRef(games);

  const show = useCallback((next: GameState) => {
    latest.current = next;
    setGames(next);
  }, []);

  useEffect(() => {
    outbox.listen(show);
    const deliver = () => void outbox.deliver();
    deliver();
    window.addEventListener("online", deliver);
    return () => {
      window.removeEventListener("online", deliver);
      outbox.rest();
    };
  }, [outbox, show]);

  const play = useCallback(
    (move: GameMove) => {
      const done = applyMove(latest.current, move);
      if (!done) return null;
      show(done.state);
      outbox.add(move);
      return done;
    },
    [outbox, show]
  );
  const arrive = useCallback(() => outbox.deliver(), [outbox]);
  const adopt = useCallback(
    (wallet: Wallet) => {
      if (outbox.waiting.length === 0) show({ ...latest.current, wallet });
    },
    [outbox, show]
  );
  return { games, play, arrive, adopt };
}
