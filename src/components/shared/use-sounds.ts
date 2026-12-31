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
    // Some phones go on with the sounds of a page that is put away, or that has just been left.
    const look = () => (document.visibilityState === "visible" ? sounds.wake() : sounds.rest());
    const leave = () => sounds.dispose();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pagehide", leave);
      sounds.dispose();
    };
  }, [sounds]);
  useEffect(() => {
    sounds.setMuted(muted);
    store(MUTED, muted);
  }, [sounds, muted]);
  const toggleMuted = useCallback(() => setMuted((current) => !current), []);
  return { sounds, muted, toggleMuted };
}
