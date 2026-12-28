import type { GameSounds } from "@/components/shared/game-sounds";
import { TuneMusic } from "@/components/shared/tune-music";
import { FILM_SCORES } from "@/lib/film-tunes";
import type { FilmId } from "@/lib/films";

/** Seconds until the music of a film that is over cannot be heard any more. */
const FADING = 0.9;

/** The music of the little films. It begins with a film and fades at its end. */
export class FilmMusic {
  private playing: { id: FilmId; tune: TuneMusic; seconds: number } | null = null;

  constructor(private readonly sounds: GameSounds) {}

  /** Goes on with the music for one more picture. `id` is the film that is shown right now. */
  play(id: FilmId | null, dt: number): void {
    if (this.playing && this.playing.id !== id) {
      this.playing.tune.fade(FADING);
      this.playing = null;
    }
    const score = id && FILM_SCORES[id];
    const { audio, isMuted } = this.sounds;
    if (!score || !audio || audio.state !== "running") return;
    this.playing ??= { id, tune: new TuneMusic(audio, score), seconds: 0 };
    this.playing.seconds += dt;
    this.playing.tune.setMuted(isMuted);
    this.playing.tune.play(this.playing.seconds);
  }

  dispose(): void {
    this.playing?.tune.dispose();
    this.playing = null;
  }
}
