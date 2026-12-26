import { TUNE_BEATS, tune, type Sound, type Voice } from "@/lib/ball-tune";
import { BEAT_SECONDS } from "@/lib/ball";

/** Notes are handed over this many seconds before they sound, so that a slow picture never disturbs the beat. */
const AHEAD = 0.35;

const VOLUMES: Record<Voice, number> = { melody: 0.085, bass: 0.11, chord: 0.022, kick: 0.2, clap: 0.05, hat: 0.018 };

/**
 * Plays the tune of the ball. The seconds of the music come from outside and are the same for everybody at
 * the ball, so all of them hear the same bar at the same time.
 */
export class BallMusic {
  private readonly sounds = tune();
  private readonly loud: GainNode;
  private readonly noise: AudioBuffer;
  /** Which sound comes next, counted through all rounds of the tune; null before the first one. */
  private next: number | null = null;

  constructor(private readonly context: AudioContext) {
    this.loud = context.createGain();
    this.loud.connect(context.destination);
    this.noise = context.createBuffer(1, Math.round(context.sampleRate * 0.25), context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  setMuted(muted: boolean): void {
    this.loud.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.03);
  }

  private timeOf(index: number): number {
    const { sounds } = this;
    return (Math.floor(index / sounds.length) * TUNE_BEATS + sounds[index % sounds.length].at) * BEAT_SECONDS;
  }

  /** Hands over everything that sounds soon. `seconds` is how long the music has been playing. */
  play(seconds: number): void {
    const { context, sounds } = this;
    if (context.state !== "running") return;
    if (this.next === null || this.timeOf(this.next) < seconds - 1) {
      // At the start, and after a break, it goes on with what comes now.
      this.next = Math.floor(seconds / (TUNE_BEATS * BEAT_SECONDS)) * sounds.length;
      while (this.timeOf(this.next) < seconds) this.next++;
    }
    while (this.timeOf(this.next) < seconds + AHEAD) {
      this.sound(sounds[this.next % sounds.length], context.currentTime + Math.max(0, this.timeOf(this.next) - seconds));
      this.next++;
    }
  }

  private sound({ voice, length, pitch }: Sound, start: number): void {
    const { context } = this;
    const lasts = length * BEAT_SECONDS;
    const gain = context.createGain();
    gain.connect(this.loud);
    const volume = VOLUMES[voice];
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    if (voice === "hat" || voice === "clap") {
      const source = context.createBufferSource();
      source.buffer = this.noise;
      const filter = context.createBiquadFilter();
      filter.type = voice === "hat" ? "highpass" : "bandpass";
      filter.frequency.value = pitch;
      source.connect(filter).connect(gain);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + lasts);
      source.start(start);
      source.stop(start + lasts);
      return;
    }
    const end = start + (voice === "melody" ? lasts + 0.35 : lasts + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    // The melody is a music box: a soft tone with a bright one an octave above it.
    for (const [type, factor, part] of voice === "melody" ? ([["triangle", 1, 1], ["sine", 2, 0.45]] as const) : ([["triangle", 1, 1]] as const)) {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(pitch * factor, start);
      if (voice === "kick") oscillator.frequency.exponentialRampToValueAtTime(42, start + 0.12);
      const share = context.createGain();
      share.gain.value = part;
      oscillator.connect(share).connect(gain);
      oscillator.start(start);
      oscillator.stop(end);
    }
  }

  dispose(): void {
    // What was handed over already falls silent with it.
    this.loud.disconnect();
  }
}
