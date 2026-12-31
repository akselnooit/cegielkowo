import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Narrator } from "@/components/welcome/narrator";

class Utterance {
  voice: { name: string } | null = null;
  lang = "";
  pitch = 1;
  rate = 1;
  onstart = () => {};
  onend = () => {};
  onerror = () => {};
  constructor(readonly text: string) {}
}

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService });
let voices: ReturnType<typeof voice>[] = [];
let spoken: Utterance[] = [];
const speech = { getVoices: () => voices, speak: (sentence: Utterance) => void spoken.push(sentence), cancel: vi.fn() };

beforeEach(() => {
  [voices, spoken] = [[voice("Anna", "de-DE"), voice("Far", "pl-PL", false), voice("Zosia", "pl_PL")], []];
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("window", { speechSynthesis: speech });
});
afterEach(() => vi.unstubAllGlobals());

describe("the voice of the creatures", () => {
  it("is a Polish one, from the device itself when it has one, and changes from one creature to the next", () => {
    const narrator = new Narrator();
    narrator.say("Cześć!");
    narrator.say("Gramy?");
    expect(spoken.map((sentence) => [sentence.text, sentence.voice?.name, sentence.lang])).toEqual([["Cześć!", "Zosia", "pl-PL"], ["Gramy?", "Zosia", "pl-PL"]]);
    expect(spoken[0].pitch).not.toBe(spoken[1].pitch);
    voices = [voice("Far", "pl-PL", false)];
    narrator.say("Hej!");
    expect(spoken[2].voice?.name).toBe("Far");
  });

  it("speaks until the sentence is over, and an old sentence does not end the new one", () => {
    const narrator = new Narrator();
    narrator.say("Cześć!");
    spoken[0].onstart();
    narrator.say("Gramy?");
    spoken[1].onstart();
    spoken[0].onerror();
    expect([narrator.isSpeaking, narrator.isMumbling]).toEqual([true, false]);
    spoken[1].onend();
    expect(narrator.isSpeaking).toBe(false);
  });

  it("tries with the language alone while the phone does not know its voices yet", () => {
    voices = [];
    new Narrator().say("Cześć!");
    expect(spoken[0]).toMatchObject({ voice: null, lang: "pl-PL" });
  });

  it("mumbles for as long as one needs to read, rather than read Polish with a foreign voice", () => {
    voices = [voice("Anna", "de-DE")];
    const narrator = new Narrator();
    narrator.say("To jest całkiem długie zdanie o cegłach.");
    expect(spoken).toEqual([]);
    expect(narrator.isMumbling).toBe(true);
    narrator.pass(1);
    expect(narrator.isSpeaking).toBe(true);
    narrator.pass(3);
    expect(narrator.isSpeaking).toBe(false);
  });

  it("mumbles as well where the browser refuses to speak or cannot do it at all", () => {
    const narrator = new Narrator();
    narrator.say("Cześć!");
    spoken[0].onend();
    expect(narrator.isMumbling).toBe(true);
    narrator.hush();
    expect(narrator.isSpeaking).toBe(false);
    vi.stubGlobal("window", {});
    const silent = new Narrator();
    silent.say("Cześć!");
    expect(silent.isMumbling).toBe(true);
  });
});
