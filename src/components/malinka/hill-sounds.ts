import type { GameSounds } from "@/components/shared/game-sounds";
import { TuneMusic } from "@/components/shared/tune-music";
import type { Spot } from "@/lib/cave-grid";
import type { ArmId, ThrowId } from "@/lib/malinka-arms";
import { HILL_SCORE } from "@/lib/malinka-tunes";

/** A rush of air: how bright it is at the beginning and at the end, how long and how loud. */
interface Rush {
  from: number;
  to: number;
  length: number;
  volume: number;
  type?: BiquadFilterType;
  delay?: number;
}

/** A tone that slides from one pitch to another. */
interface Slide {
  from: number;
  to: number;
  length: number;
  volume: number;
  type?: OscillatorType;
  delay?: number;
}

interface Recipe {
  rushes?: readonly Rush[];
  slides?: readonly Slide[];
  /** From how far it can still be heard well, in metres. */
  carries: number;
}

/** Launchers work with air. That is why they sound like a cork and a rush of wind, and not like anything dangerous. */
const SHOTS: Record<ArmId, Recipe> = {
  shovel: { rushes: [{ from: 500, to: 1900, length: 0.17, volume: 0.3, type: "bandpass" }], carries: 5 },
  flake: { rushes: [{ from: 3200, to: 700, length: 0.1, volume: 0.5 }], slides: [{ from: 330, to: 110, length: 0.07, volume: 0.42 }], carries: 13 },
  hail: { rushes: [{ from: 2400, to: 380, length: 0.2, volume: 0.72 }], slides: [{ from: 230, to: 58, length: 0.15, volume: 0.7 }], carries: 17 },
  flurry: { rushes: [{ from: 3800, to: 1100, length: 0.07, volume: 0.42 }], slides: [{ from: 390, to: 160, length: 0.05, volume: 0.34 }], carries: 13 },
  avalanche: { rushes: [{ from: 1900, to: 220, length: 0.34, volume: 0.85 }], slides: [{ from: 170, to: 44, length: 0.22, volume: 0.8 }], carries: 18 },
  needle: { rushes: [{ from: 5200, to: 480, length: 0.26, volume: 0.62 }], slides: [{ from: 420, to: 84, length: 0.13, volume: 0.55 }], carries: 21 },
  gale: { rushes: [{ from: 2700, to: 480, length: 0.15, volume: 0.66 }], slides: [{ from: 250, to: 74, length: 0.1, volume: 0.62 }], carries: 18 },
  frost: { rushes: [{ from: 3300, to: 760, length: 0.12, volume: 0.55 }], slides: [{ from: 300, to: 96, length: 0.08, volume: 0.5 }], carries: 16 },
  icicle: {
    rushes: [{ from: 4400, to: 190, length: 0.5, volume: 0.9 }, { from: 900, to: 240, length: 0.8, volume: 0.22, delay: 0.12 }],
    slides: [{ from: 190, to: 40, length: 0.3, volume: 0.85 }, { from: 1900, to: 1500, length: 0.18, volume: 0.05, type: "sine" }],
    carries: 26,
  },
};

const BURSTS: Record<ThrowId, Recipe> = {
  burst: { rushes: [{ from: 2300, to: 160, length: 0.7, volume: 0.95 }], slides: [{ from: 140, to: 36, length: 0.4, volume: 0.85 }], carries: 22 },
  flash: { rushes: [{ from: 7000, to: 1200, length: 0.3, volume: 0.8 }], slides: [{ from: 900, to: 200, length: 0.1, volume: 0.5 }], carries: 20 },
  smoke: { rushes: [{ from: 1200, to: 3600, length: 1.4, volume: 0.4, type: "bandpass" }], carries: 13 },
};

const EVENTS = {
  snowStep: { rushes: [{ from: 2400, to: 1300, length: 0.07, volume: 0.2, type: "bandpass" }, { from: 3300, to: 1900, length: 0.05, volume: 0.13, type: "bandpass", delay: 0.05 }], carries: 5 },
  woodStep: { rushes: [{ from: 700, to: 260, length: 0.07, volume: 0.26 }], slides: [{ from: 170, to: 95, length: 0.06, volume: 0.22 }], carries: 6 },
  stoneStep: { rushes: [{ from: 1700, to: 700, length: 0.05, volume: 0.17 }], slides: [{ from: 240, to: 150, length: 0.035, volume: 0.12 }], carries: 6 },
  landing: { rushes: [{ from: 1500, to: 400, length: 0.16, volume: 0.4 }], slides: [{ from: 130, to: 58, length: 0.12, volume: 0.4 }], carries: 8 },
  reload: {
    rushes: [{ from: 1500, to: 2600, length: 0.09, volume: 0.24, type: "bandpass" }, { from: 2600, to: 1200, length: 0.42, volume: 0.15, type: "bandpass", delay: 0.5 }],
    slides: [{ from: 900, to: 500, length: 0.035, volume: 0.12, type: "square", delay: 0.02 }, { from: 620, to: 1150, length: 0.04, volume: 0.13, type: "square", delay: 1.35 }],
    carries: 6,
  },
  empty: { slides: [{ from: 1500, to: 1200, length: 0.03, volume: 0.13, type: "square" }], carries: 4 },
  take: { rushes: [{ from: 1200, to: 2600, length: 0.09, volume: 0.16, type: "bandpass" }], slides: [{ from: 700, to: 950, length: 0.03, volume: 0.06, type: "square", delay: 0.05 }], carries: 4 },
  toss: { rushes: [{ from: 500, to: 1400, length: 0.2, volume: 0.24, type: "bandpass" }], carries: 6 },
  bounce: { rushes: [{ from: 1100, to: 500, length: 0.06, volume: 0.2 }], carries: 7 },
  splash: { rushes: [{ from: 2600, to: 900, length: 0.08, volume: 0.24 }], carries: 7 },
  /** Whom one has hit, how well, and that they are a snowman now. */
  hit: { slides: [{ from: 1250, to: 1050, length: 0.05, volume: 0.22, type: "triangle" }], rushes: [{ from: 3000, to: 1500, length: 0.04, volume: 0.12 }], carries: 99 },
  headHit: { slides: [{ from: 1760, to: 1760, length: 0.16, volume: 0.2, type: "triangle" }, { from: 2637, to: 2637, length: 0.2, volume: 0.1, type: "sine" }], carries: 99 },
  outDone: { slides: [{ from: 784, to: 784, length: 0.09, volume: 0.2, type: "triangle" }, { from: 1175, to: 1175, length: 0.2, volume: 0.2, type: "triangle", delay: 0.08 }], rushes: [{ from: 1800, to: 400, length: 0.35, volume: 0.3 }], carries: 99 },
  hurt: { rushes: [{ from: 1100, to: 260, length: 0.13, volume: 0.55 }], slides: [{ from: 190, to: 80, length: 0.1, volume: 0.4 }], carries: 99 },
  snowed: { rushes: [{ from: 1500, to: 180, length: 0.7, volume: 0.6 }], slides: [{ from: 440, to: 150, length: 0.6, volume: 0.22, type: "triangle" }], carries: 12 },
  beep: { slides: [{ from: 1480, to: 1480, length: 0.07, volume: 0.3, type: "square" }], carries: 14 },
  work: { slides: [{ from: 880, to: 990, length: 0.05, volume: 0.12, type: "square" }], carries: 9 },
  boom: { rushes: [{ from: 1700, to: 70, length: 2.8, volume: 1 }, { from: 5000, to: 700, length: 1.2, volume: 0.35 }], slides: [{ from: 92, to: 28, length: 1.5, volume: 0.9 }], carries: 60 },
  horn: { slides: [{ from: 392, to: 392, length: 0.5, volume: 0.18, type: "sawtooth" }, { from: 494, to: 494, length: 0.5, volume: 0.12, type: "sawtooth" }], carries: 99 },
  gong: { slides: [{ from: 659, to: 659, length: 0.7, volume: 0.17, type: "triangle" }, { from: 523, to: 523, length: 0.9, volume: 0.17, type: "triangle", delay: 0.32 }], carries: 99 },
  won: { slides: [523, 659, 784, 1047].map((pitch, i) => ({ from: pitch, to: pitch, length: 0.28, volume: 0.2, type: "triangle" as const, delay: i * 0.1 })), carries: 99 },
  lost: { slides: [440, 392, 330].map((pitch, i) => ({ from: pitch, to: pitch, length: 0.32, volume: 0.17, type: "triangle" as const, delay: i * 0.16 })), carries: 99 },
  tick: { slides: [{ from: 980, to: 980, length: 0.05, volume: 0.13, type: "triangle" }], carries: 99 },
  signal: { slides: [{ from: 880, to: 880, length: 0.07, volume: 0.13, type: "triangle" }, { from: 1320, to: 1320, length: 0.11, volume: 0.13, type: "triangle", delay: 0.07 }], carries: 99 },
  buy: { slides: [{ from: 990, to: 990, length: 0.05, volume: 0.13, type: "triangle" }, { from: 1480, to: 1480, length: 0.12, volume: 0.13, type: "triangle", delay: 0.05 }], carries: 99 },
  no: { slides: [{ from: 220, to: 180, length: 0.14, volume: 0.16, type: "triangle" }], carries: 99 },
  target: { slides: [{ from: 1319, to: 1319, length: 0.25, volume: 0.2, type: "triangle" }, { from: 1976, to: 1976, length: 0.3, volume: 0.1, type: "sine" }], carries: 99 },
  clank: { slides: [{ from: 300, to: 130, length: 0.13, volume: 0.13, type: "square" }, { from: 92, to: 50, length: 0.26, volume: 0.32, type: "triangle" }], carries: 99 },
} satisfies Record<string, Recipe>;

export type HillSound = keyof typeof EVENTS;

/** So many sounds at once are enough; what is far away is left out first. */
const MOST_VOICES = 30;
const FARTHEST = 75;

/** A noise that goes on for as long as somebody wants it. */
class Drone {
  private readonly source: AudioBufferSourceNode;
  private readonly filter: BiquadFilterNode;
  private readonly gain: GainNode;

  constructor(
    private readonly context: AudioContext,
    noise: AudioBuffer,
    out: AudioNode,
    type: BiquadFilterType
  ) {
    this.source = context.createBufferSource();
    this.source.buffer = noise;
    this.source.loop = true;
    this.filter = context.createBiquadFilter();
    this.filter.type = type;
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    this.source.connect(this.filter).connect(this.gain).connect(out);
    this.source.start();
  }

  set(volume: number, pitch: number): void {
    const now = this.context.currentTime;
    this.filter.frequency.setTargetAtTime(pitch, now, 0.08);
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(volume, now + 0.08);
    // Without another word, because the page is not in sight any more, it falls silent by itself.
    this.gain.gain.linearRampToValueAtTime(0, now + 0.7);
  }

  stop(): void {
    this.source.stop();
    this.gain.disconnect();
  }
}

/** Everything one hears on the ski jump, made on the device. Sounds come from where something happens. */
export class HillSounds {
  private out: { gain: GainNode; muffle: BiquadFilterNode } | null = null;
  private noise: AudioBuffer | null = null;
  private context: AudioContext | null = null;
  private readonly ear = { x: 0, y: 0, z: 0, turn: 0 };
  private voices = 0;
  private wind: Drone | null = null;
  private hum: Drone | null = null;
  private crowd: Drone | null = null;
  private music: TuneMusic | null = null;
  private rode = 0;
  private ringsUntil = 0;

  constructor(private readonly sounds: GameSounds) {}

  /** The way out to the loudspeaker, or null as long as the player has not touched anything or wants it quiet. */
  private ready(): { context: AudioContext; gain: GainNode; noise: AudioBuffer } | null {
    const { audio, isMuted } = this.sounds;
    if (!audio || audio.state !== "running" || isMuted) return null;
    if (this.context !== audio || !this.out || !this.noise) {
      this.context = audio;
      const gain = audio.createGain();
      gain.gain.value = 0.55;
      const muffle = audio.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = 18_000;
      // Many sounds at once must not crackle.
      const soft = audio.createDynamicsCompressor();
      gain.connect(muffle).connect(soft).connect(audio.destination);
      this.out = { gain, muffle };
      this.noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    return { context: audio, gain: this.out.gain, noise: this.noise };
  }

  /** Where the player is and looks. */
  listen({ x, y, z }: Spot, turn: number): void {
    Object.assign(this.ear, { x, y, z, turn });
  }

  shot(arm: ArmId, at: Spot | null): void {
    this.cook(SHOTS[arm], at, 1);
  }

  burst(what: ThrowId, at: Spot): void {
    this.cook(BURSTS[what], at, 1);
  }

  /** Without a place it is right at the ear. */
  play(sound: HillSound, at: Spot | null = null, volume = 1): void {
    this.cook(EVENTS[sound], at, volume);
  }

  private cook({ rushes = [], slides = [], carries }: Recipe, at: Spot | null, volume: number): void {
    const ready = this.ready();
    if (!ready) return;
    const { context, gain, noise } = ready;
    let [loud, aside, bright] = [volume * (at ? 1 : 0.8), 0, 18_000];
    if (at) {
      const [dx, dy, dz] = [at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z];
      const far = Math.hypot(dx, dy, dz);
      if (far > FARTHEST) return;
      loud *= 1 / (1 + (far / carries) ** 1.7);
      bright = 16_000 / (1 + (far / 16) ** 1.5) + 380;
      // Whoever looks along z has the right hand on the side of -x.
      if (far > 0.5) aside = ((-dx * Math.cos(this.ear.turn) + dz * Math.sin(this.ear.turn)) / far) * Math.min(1, far / 3);
    }
    if (loud < 0.012 || (this.voices >= MOST_VOICES && loud < 0.3)) return;
    const now = context.currentTime;
    const pan = context.createStereoPanner();
    pan.pan.value = Math.max(-0.85, Math.min(0.85, aside));
    const air = context.createBiquadFilter();
    air.type = "lowpass";
    air.frequency.value = bright;
    air.connect(pan).connect(gain);
    let last = now;
    for (const { from, to, length, volume: own, type = "lowpass", delay = 0 } of rushes) {
      const [start, end] = [now + delay, now + delay + length];
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.Q.value = type === "bandpass" ? 1.4 : 0.6;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, end);
      const level = context.createGain();
      level.gain.setValueAtTime(0.0001, start);
      level.gain.linearRampToValueAtTime(own * loud, start + Math.min(0.006, length * 0.2));
      level.gain.exponentialRampToValueAtTime(0.0001, end);
      source.connect(filter).connect(level).connect(air);
      source.start(start, Math.random() * 1.4);
      source.stop(end + 0.02);
      last = Math.max(last, end);
    }
    for (const { from, to, length, volume: own, type = "sine", delay = 0 } of slides) {
      const [start, end] = [now + delay, now + delay + length];
      const tone = context.createOscillator();
      tone.type = type;
      tone.frequency.setValueAtTime(from, start);
      tone.frequency.exponentialRampToValueAtTime(to, end);
      const level = context.createGain();
      level.gain.setValueAtTime(own * loud, start);
      level.gain.exponentialRampToValueAtTime(0.0001, end);
      tone.connect(level).connect(air);
      tone.start(start);
      tone.stop(end + 0.02);
      last = Math.max(last, end);
    }
    this.voices++;
    window.setTimeout(
      () => {
        this.voices--;
        pan.disconnect();
      },
      (last - now) * 1000 + 60
    );
  }

  /** After a flash one hears hardly anything but a high tone for a while. */
  ring(seconds: number): void {
    const ready = this.ready();
    if (!ready || !this.out) return;
    const { context } = ready;
    const now = context.currentTime;
    this.ringsUntil = now + seconds;
    const { frequency } = this.out.muffle;
    frequency.cancelScheduledValues(now);
    frequency.setValueAtTime(420, now);
    frequency.setValueAtTime(420, now + seconds * 0.45);
    frequency.exponentialRampToValueAtTime(18_000, now + seconds);
    const tone = context.createOscillator();
    tone.frequency.value = 3150;
    const level = context.createGain();
    level.gain.setValueAtTime(0.035, now);
    level.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    tone.connect(level).connect(context.destination);
    tone.start(now);
    tone.stop(now + seconds);
  }

  /**
   * What goes on all the time: the wind, stronger the faster one is, the fan of the cannon and the crowd. All
   * of them from 0 to 1.
   */
  goOn({ wind, cannon, joy }: { wind: number; cannon: number; joy: number }): void {
    const ready = this.ready();
    if (!ready) return;
    const { context, gain, noise } = ready;
    this.wind ??= new Drone(context, noise, gain, "bandpass");
    this.wind.set(0.025 + wind * 0.5, 320 + wind * 900);
    this.hum ??= new Drone(context, noise, gain, "lowpass");
    this.hum.set(cannon * 0.6, 170 + cannon * 420);
    this.crowd ??= new Drone(context, noise, gain, "bandpass");
    this.crowd.set(0.008 + joy * 0.22, 620 + joy * 520 + Math.sin(context.currentTime * 7) * 60 * joy);
  }

  /** The music of the ride. Null ends it. */
  ride(dt: number | null): void {
    if (dt === null) {
      this.music?.fade(1.4);
      this.music = null;
      this.rode = 0;
      return;
    }
    const { audio, isMuted } = this.sounds;
    if (!audio || audio.state !== "running") return;
    this.rode += dt;
    this.music ??= new TuneMusic(audio, HILL_SCORE, 0.75);
    this.music.setMuted(isMuted);
    this.music.play(this.rode);
  }

  dispose(): void {
    for (const drone of [this.wind, this.hum, this.crowd]) drone?.stop();
    this.music?.dispose();
    this.out?.gain.disconnect();
  }
}
