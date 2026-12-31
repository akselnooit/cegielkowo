/** How the three creatures sound: one after the other, all of them small and cheerful. */
const PITCHES = [1.5, 1.2, 1.75];
/** Without a voice the lips move for about as long as somebody would need to read the sentence aloud. */
const LETTERS_A_SECOND = 15;

const isPolish = ({ lang }: SpeechSynthesisVoice) => lang.toLowerCase().replace("_", "-").startsWith("pl");

/**
 * Reads aloud what the creatures say, with the voice the device brings along, because the children cannot read yet.
 * Not every browser has one; then there are only little noises, and somebody else has to read.
 */
export class Narrator {
  private readonly speech: SpeechSynthesis | null = typeof window === "undefined" ? null : (window.speechSynthesis ?? null);
  /** Some browsers forget to tell that a sentence is over when nobody holds on to it. */
  private sentence: SpeechSynthesisUtterance | null = null;
  private said = 0;
  /** Seconds that a sentence without a voice still takes. */
  private reading = 0;

  constructor() {
    // The list of voices comes a moment later in some browsers, but only after somebody has asked for it.
    this.speech?.getVoices();
  }

  /** The Polish voice of the device; undefined while nobody knows, and null when there is none. */
  private get voice(): SpeechSynthesisVoice | null | undefined {
    const voices = this.speech?.getVoices() ?? [];
    if (voices.length === 0) return this.speech ? undefined : null;
    // One on the device itself speaks without a connection, and nothing has to be sent anywhere.
    return voices.find((voice) => isPolish(voice) && voice.localService) ?? voices.find(isPolish) ?? null;
  }

  /** Says a sentence instead of the one before. The first one has to begin with a touch, or phones stay silent. */
  say(text: string): void {
    this.hush();
    const { speech, voice } = this;
    const mumble = () => {
      this.reading = text.length / LETTERS_A_SECOND;
    };
    if (!speech || voice === null) return mumble();
    const sentence = new SpeechSynthesisUtterance(text);
    if (voice) sentence.voice = voice;
    sentence.lang = "pl-PL";
    sentence.pitch = PITCHES[this.said++ % PITCHES.length];
    sentence.rate = 1.02;
    let hasBegun = false;
    const end = () => {
      if (this.sentence !== sentence) return;
      this.sentence = null;
      // Some browsers have a list of voices and still do not speak.
      if (!hasBegun) mumble();
    };
    sentence.onstart = () => {
      hasBegun = true;
    };
    sentence.onend = end;
    sentence.onerror = end;
    this.sentence = sentence;
    speech.speak(sentence);
  }

  hush(): void {
    this.sentence = null;
    this.reading = 0;
    this.speech?.cancel();
  }

  /** Passes the time of a sentence that has no voice. */
  pass(dt: number): void {
    this.reading = Math.max(0, this.reading - dt);
  }

  get isSpeaking(): boolean {
    return this.sentence !== null || this.isMumbling;
  }

  /** Somebody speaks, but there is no voice for it. */
  get isMumbling(): boolean {
    return this.reading > 0;
  }
}
