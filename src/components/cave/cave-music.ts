import type { GameSounds } from "@/components/shared/game-sounds";
import { TuneMusic } from "@/components/shared/tune-music";
import { CAVE_SCORE, RIDE_SCORE } from "@/lib/cave-tunes";

/** Seconds of silence before the first quiet notes in the cave, and how loud they are beside the music of the lift. */
const SILENCE = 5;
const QUIET = 0.5;

/** The deep noise of the lift. It gets louder the more the lift shakes. */
class Rumble {
  private readonly source: AudioBufferSourceNode;
  private readonly loud: GainNode;
  private readonly low: BiquadFilterNode;

  constructor(private readonly context: AudioContext) {
    const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.source = context.createBufferSource();
    this.source.buffer = noise;
    this.source.loop = true;
    this.low = context.createBiquadFilter();
    this.low.type = "lowpass";
    this.loud = context.createGain();
    this.loud.gain.value = 0;
    this.source.connect(this.low).connect(this.loud).connect(context.destination);
    this.source.start();
  }

  set(strength: number): void {
    const now = this.context.currentTime;
    this.low.frequency.setTargetAtTime(80 + strength * 420, now, 0.05);
    const { gain } = this.loud;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(strength * 0.5, now + 0.05);
    // Without the next picture, because the page is not in sight any more, it falls silent by itself.
    gain.linearRampToValueAtTime(0, now + 0.5);
  }

  dispose(): void {
    this.source.stop();
    this.loud.disconnect();
  }
}

/** Everything that sounds in the cave for longer than a moment. */
export class CaveMusic {
  private ride: TuneMusic | null = null;
  private below: TuneMusic | null = null;
  private rumble: Rumble | null = null;
  private rode = 0;
  private stayed = -SILENCE;

  constructor(private readonly sounds: GameSounds) {}

  /** Goes on with the music for one more picture. */
  play(isRiding: boolean, shake: number, dt: number): void {
    const { audio, isMuted } = this.sounds;
    if (!audio || audio.state !== "running") return;
    if (isRiding) {
      this.rode += dt;
      this.rumble ??= new Rumble(audio);
      this.rumble.set(isMuted ? 0 : shake);
      this.ride ??= new TuneMusic(audio, RIDE_SCORE);
      this.ride.setMuted(isMuted);
      this.ride.play(this.rode);
      return;
    }
    if (this.ride) {
      this.ride.fade(1.2);
      this.ride = null;
      this.rumble?.dispose();
      this.rumble = null;
      this.rode = 0;
    }
    this.stayed += dt;
    if (this.stayed < 0) return;
    this.below ??= new TuneMusic(audio, CAVE_SCORE, QUIET);
    this.below.setMuted(isMuted);
    this.below.play(this.stayed);
  }

  dispose(): void {
    this.ride?.dispose();
    this.below?.dispose();
    this.rumble?.dispose();
  }
}
