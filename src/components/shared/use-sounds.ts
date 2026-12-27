import { useCallback, useEffect, useState } from "react";
import { GameSounds } from "@/components/shared/game-sounds";
import { readStored, store } from "@/lib/storage";

const MUTED = "cegielkowo_muted";

/** The sounds of a game. Whether they are on belongs to the device: one may be quiet at bedtime. */
export function useSounds(): { sounds: GameSounds; muted: boolean; toggleMuted: () => void } {
  const [sounds] = useState(() => new GameSounds());
  const [muted, setMuted] = useState(() => readStored(MUTED) === true);
  useEffect(() => {
    sounds.takeOver();
    return () => sounds.dispose();
  }, [sounds]);
  useEffect(() => {
    sounds.setMuted(muted);
    store(MUTED, muted);
  }, [sounds, muted]);
  const toggleMuted = useCallback(() => setMuted((current) => !current), []);
  return { sounds, muted, toggleMuted };
}
