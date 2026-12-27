import type { Score, Sound, Voice } from "@/lib/ball-tune";

/** Notes are handed over this many seconds before they sound, so that a slow picture never disturbs the beat. */
const AHEAD = 0.35;

const VOLUMES: Record<Voice, number> = { melody: 0.085, bass: 0.11, chord: 0.022, kick: 0.2, clap: 0.05, hat: 0.018 };

/**
 * Plays a tune. The seconds of the music come from outside, so that everybody at a ball hears the same bar at
 * the same time, and so that the music of a film goes with the picture.
 */
export class TuneMusic {
  private readonly loud: GainNode;
  private readonly noise: AudioBuffer;
  /** Which sound comes next, counted through all rounds of the tune; null before the first one. */
  private next: number | null = null;

  constructor(
    private readonly context: AudioContext,
    private readonly score: Score,
    private readonly volume = 1
  ) {
    this.loud = context.createGain();
    this.loud.gain.value = volume;
    this.loud.connect(context.destination);
    this.noise = context.createBuffer(1, Math.round(context.sampleRate * 0.25), context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  setMuted(muted: boolean): void {
    this.loud.gain.setTargetAtTime(muted ? 0 : this.volume, this.context.currentTime, 0.03);
  }

  /** Gets quieter until nothing can be heard any more. */
  fade(seconds: number): void {
    this.loud.gain.setTargetAtTime(0, this.context.currentTime, seconds / 3);
  }

  private timeOf(index: number): number {
    const { sounds, beats, beatSeconds } = this.score;
    return (Math.floor(index / sounds.length) * beats + sounds[index % sounds.length].at) * beatSeconds;
  }

  /** Hands over everything that sounds soon. `seconds` is how long the music has been playing. */
  play(seconds: number): void {
    const { context } = this;
    const { sounds, beats, beatSeconds } = this.score;
    if (context.state !== "running") return;
    if (this.next === null || this.timeOf(this.next) < seconds - 1) {
      // At the start, and after a break, it goes on with what comes now.
      this.next = Math.floor(seconds / (beats * beatSeconds)) * sounds.length;
      while (this.timeOf(this.next) < seconds) this.next++;
    }
    while (this.timeOf(this.next) < seconds + AHEAD) {
      this.sound(sounds[this.next % sounds.length], context.currentTime + Math.max(0, this.timeOf(this.next) - seconds));
      this.next++;
    }
  }

  private sound({ voice, length, pitch }: Sound, start: number): void {
    const { context } = this;
    const lasts = length * this.score.beatSeconds;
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
