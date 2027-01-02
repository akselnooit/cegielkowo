interface Tone {
  from: number;
  to: number;
  length: number;
  volume: number;
  type?: OscillatorType;
  delay?: number;
}

const TUNE = (notes: number[], step: number, volume: number): Tone[] =>
  notes.map((note, i) => ({ from: note, to: note, length: step * 1.6, volume, type: "triangle", delay: i * step }));

const SOUNDS = {
  shot: { tones: [{ from: 620, to: 260, length: 0.07, volume: 0.025 }], gap: 0.12 },
  tamed: { tones: [{ from: 420, to: 880, length: 0.12, volume: 0.07 }], gap: 0.05 },
  pressed: { tones: [{ from: 210, to: 110, length: 0.09, volume: 0.12, type: "triangle" }], gap: 0 },
  shaped: { tones: TUNE([523, 784], 0.06, 0.11), gap: 0 },
  jammed: { tones: [{ from: 160, to: 90, length: 0.28, volume: 0.1, type: "sawtooth" }], gap: 0 },
  collected: { tones: TUNE([660, 990], 0.06, 0.09), gap: 0.05 },
  opened: { tones: [{ from: 180, to: 720, length: 0.4, volume: 0.09, type: "triangle" }], gap: 0 },
  freed: { tones: TUNE([523, 659, 784, 1047], 0.07, 0.1), gap: 0 },
  caught: { tones: [{ from: 300, to: 150, length: 0.22, volume: 0.09, type: "triangle" }], gap: 0.1 },
  bark: {
    tones: [
      { from: 420, to: 190, length: 0.1, volume: 0.1, type: "sawtooth" },
      { from: 460, to: 200, length: 0.12, volume: 0.1, type: "sawtooth", delay: 0.17 },
    ],
    gap: 0,
  },
  meow: {
    tones: [
      { from: 480, to: 820, length: 0.16, volume: 0.08, type: "triangle" },
      { from: 820, to: 430, length: 0.34, volume: 0.08, type: "triangle", delay: 0.13 },
    ],
    gap: 0,
  },
  munch: { tones: [{ from: 260, to: 140, length: 0.07, volume: 0.09, type: "triangle" }], gap: 0.16 },
  scrub: { tones: [{ from: 700, to: 1250, length: 0.08, volume: 0.04 }], gap: 0.13 },
  blow: { tones: [{ from: 150, to: 170, length: 0.2, volume: 0.05, type: "triangle" }], gap: 0.13 },
  snip: { tones: TUNE([1500, 1100], 0.05, 0.06), gap: 0 },
  cuddle: { tones: [{ from: 520, to: 700, length: 0.14, volume: 0.05 }], gap: 0.3 },
  hop: { tones: [{ from: 280, to: 720, length: 0.18, volume: 0.09, type: "triangle" }], gap: 0 },
  cared: { tones: TUNE([523, 659, 784, 1047, 1319], 0.1, 0.11), gap: 0 },
  won: { tones: TUNE([523, 659, 784, 1047, 784, 1047], 0.13, 0.12), gap: 0 },
  lost: { tones: TUNE([440, 392, 330], 0.2, 0.09), gap: 0 },
  ate: { tones: [{ from: 520, to: 780, length: 0.08, volume: 0.06 }], gap: 0.05 },
  swallowed: { tones: TUNE([392, 587, 784], 0.06, 0.1), gap: 0 },
  power: { tones: TUNE([784, 988, 1319], 0.07, 0.1), gap: 0 },
  used: { tones: [{ from: 240, to: 960, length: 0.35, volume: 0.1, type: "triangle" }], gap: 0 },
  cut: { tones: [{ from: 900, to: 300, length: 0.15, volume: 0.08, type: "triangle" }], gap: 0.1 },
  hatched: { tones: [{ from: 300, to: 150, length: 0.3, volume: 0.1, type: "triangle" }], gap: 0 },
  bossCame: { tones: TUNE([196, 185, 196, 247], 0.18, 0.12), gap: 0 },
  clashed: {
    tones: [
      { from: 190, to: 60, length: 0.35, volume: 0.18, type: "triangle" },
      { from: 900, to: 300, length: 0.15, volume: 0.08, type: "triangle" },
    ],
    gap: 0,
  },
  popped: { tones: [{ from: 280, to: 900, length: 0.18, volume: 0.1, type: "triangle" }], gap: 0 },
  stretched: { tones: [{ from: 110, to: 330, length: 1.2, volume: 0.07, type: "triangle" }], gap: 0 },
  launched: {
    tones: [
      { from: 190, to: 90, length: 0.12, volume: 0.13, type: "triangle" },
      { from: 260, to: 1300, length: 0.5, volume: 0.08, type: "triangle", delay: 0.05 },
    ],
    gap: 0,
  },
  rumbled: { tones: [{ from: 120, to: 80, length: 0.06, volume: 0.06, type: "sawtooth" }], gap: 0.09 },
  flew: { tones: [{ from: 420, to: 1250, length: 0.5, volume: 0.07 }], gap: 0 },
  landed: { tones: [{ from: 170, to: 60, length: 0.16, volume: 0.14, type: "triangle" }], gap: 0 },
  leftRoad: { tones: [{ from: 480, to: 120, length: 0.5, volume: 0.09, type: "triangle" }], gap: 0 },
  sword: { tones: [{ from: 1400, to: 420, length: 0.14, volume: 0.06, type: "triangle" }], gap: 0.1 },
  spin: { tones: [{ from: 420, to: 1100, length: 0.4, volume: 0.07, type: "triangle" }], gap: 0 },
  bolt: { tones: [{ from: 1500, to: 300, length: 0.28, volume: 0.07 }], gap: 0 },
  leap: {
    tones: [
      { from: 260, to: 700, length: 0.3, volume: 0.07, type: "triangle" },
      { from: 150, to: 50, length: 0.35, volume: 0.16, type: "triangle", delay: 0.5 },
    ],
    gap: 0,
  },
  storm: { tones: [...TUNE([1319, 988, 1175, 784, 988, 587], 0.11, 0.06), { from: 90, to: 60, length: 0.9, volume: 0.09, type: "sawtooth" }], gap: 0 },
  struck: { tones: [{ from: 240, to: 120, length: 0.1, volume: 0.11, type: "triangle" }], gap: 0.08 },
  jumped: { tones: [{ from: 330, to: 1500, length: 0.45, volume: 0.08 }, { from: 500, to: 2000, length: 0.45, volume: 0.04, delay: 0.08 }], gap: 0 },
  dugSoft: { tones: [{ from: 190, to: 95, length: 0.09, volume: 0.13, type: "triangle" }], gap: 0.05 },
  dugHard: {
    tones: [
      { from: 720, to: 260, length: 0.05, volume: 0.06, type: "square" },
      { from: 240, to: 110, length: 0.1, volume: 0.12, type: "triangle" },
    ],
    gap: 0.05,
  },
  dugFine: { tones: TUNE([1319, 1760, 2093], 0.045, 0.06), gap: 0.05 },
  placed: { tones: [{ from: 330, to: 210, length: 0.07, volume: 0.14, type: "triangle" }], gap: 0.03 },
  clinked: { tones: [{ from: 1250, to: 980, length: 0.09, volume: 0.05 }], gap: 0.25 },
  bounced: { tones: [{ from: 180, to: 760, length: 0.3, volume: 0.12, type: "triangle" }], gap: 0.1 },
  splashed: { tones: [{ from: 900, to: 220, length: 0.22, volume: 0.07 }, { from: 500, to: 1100, length: 0.14, volume: 0.04, delay: 0.12 }], gap: 0.3 },
  clanked: {
    tones: [
      { from: 340, to: 150, length: 0.16, volume: 0.09, type: "square" },
      { from: 95, to: 45, length: 0.4, volume: 0.2, type: "triangle" },
    ],
    gap: 0.2,
  },
  arrived: { tones: [...TUNE([1047, 784], 0.28, 0.11), { from: 80, to: 38, length: 0.5, volume: 0.22, type: "triangle" }], gap: 0 },
  record: { tones: TUNE([784, 988, 1175, 1568], 0.08, 0.11), gap: 0 },
  finished: { tones: TUNE([523, 659, 784, 1047], 0.12, 0.11), gap: 0 },
  countdown: { tones: [{ from: 440, to: 420, length: 0.12, volume: 0.09, type: "triangle" }], gap: 0.1 },
  go: { tones: TUNE([587, 880, 1175], 0.07, 0.12), gap: 0 },
  coin: { tones: TUNE([880, 1319], 0.04, 0.08), gap: 0.04 },
  boost: { tones: [{ from: 320, to: 1120, length: 0.28, volume: 0.1, type: "sawtooth" }], gap: 0.08 },
  jump: { tones: [{ from: 240, to: 820, length: 0.22, volume: 0.09, type: "triangle" }], gap: 0.08 },
  nitroPick: { tones: TUNE([659, 988, 1319], 0.05, 0.09), gap: 0.05 },
  nitroStart: {
    tones: [
      { from: 180, to: 920, length: 0.42, volume: 0.11, type: "sawtooth" },
      { from: 420, to: 1240, length: 0.35, volume: 0.06, type: "triangle", delay: 0.04 },
    ],
    gap: 0.12,
  },
  adRefill: { tones: TUNE([523, 659, 784, 1047, 1319], 0.06, 0.11), gap: 0 },
  mystery: { tones: TUNE([587, 740, 880, 1175], 0.05, 0.1), gap: 0.08 },
  overtake: { tones: TUNE([698, 1047], 0.05, 0.08), gap: 0.12 },
  bump: { tones: [{ from: 170, to: 75, length: 0.16, volume: 0.11, type: "triangle" }], gap: 0.15 },
  oilSpin: { tones: [{ from: 540, to: 220, length: 0.32, volume: 0.08, type: "sine" }], gap: 0.2 },
  shieldSmash: { tones: TUNE([320, 640, 960], 0.04, 0.1), gap: 0.1 },
  trophy: { tones: TUNE([523, 659, 784, 1047, 784, 1047, 1319], 0.09, 0.12), gap: 0 },
  rev: { tones: [{ from: 120, to: 340, length: 0.22, volume: 0.09, type: "sawtooth" }], gap: 0.15 },
} satisfies Record<string, { tones: Tone[]; gap: number }>;

type SoundId = keyof typeof SOUNDS;

/** A phone allows sounds only after a touch. A page that opens without one gets the open context of the page before. */
let handed: AudioContext | null = null;

/** Short synthesised sounds, so the game ships no audio files. */
export class GameSounds {
  private muted = false;
  private context: AudioContext | null = null;
  private readonly lastPlayed = new Map<SoundId, number>();

  /** Browsers allow sound only after a tap, so this has to be called from one. */
  unlock(): void {
    try {
      this.context ??= new AudioContext();
      if (this.context.state !== "running") void this.context.resume().catch(() => {});
    } catch {
      this.context = null;
    }
  }

  /** Nobody looks at the page any more, so nothing of it may be heard, not even what sounds already. */
  rest(): void {
    if (this.context?.state === "running") void this.context.suspend().catch(() => {});
  }

  /** Somebody looks again. */
  wake(): void {
    if (this.context?.state === "suspended") void this.context.resume().catch(() => {});
  }

  /** Leaves the sound switched on for the page that comes next. */
  handOver(): void {
    handed = this.context;
    this.context = null;
  }

  /** Takes over what the page before has left, if it has left anything. */
  takeOver(): void {
    this.context ??= handed;
    handed = null;
  }

  /** For music, which is played by the one who has it. Null as long as nobody has touched anything. */
  get audio(): AudioContext | null {
    return this.context;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Plays the events of either game; those without a sound of their own stay silent. */
  play(events: readonly { type: string }[]): void {
    const context = this.context;
    if (this.muted || !context || context.state !== "running") return;
    for (const type of new Set(events.map((event) => event.type as SoundId))) {
      const sound = SOUNDS[type] as (typeof SOUNDS)[SoundId] | undefined;
      if (!sound || context.currentTime - (this.lastPlayed.get(type) ?? -1) < sound.gap) continue;
      this.lastPlayed.set(type, context.currentTime);
      for (const tone of sound.tones) this.sing(context, tone);
    }
  }

  private sing(context: AudioContext, tone: Tone): void {
    const start = context.currentTime + (tone.delay ?? 0);
    const end = start + tone.length;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = tone.type ?? "sine";
    oscillator.frequency.setValueAtTime(tone.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(tone.to, end);
    gain.gain.setValueAtTime(tone.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }

  dispose(): void {
    void this.context?.close().catch(() => {});
    this.context = null;
  }
}
