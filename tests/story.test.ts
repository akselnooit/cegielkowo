import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameSounds } from "@/components/shared/game-sounds";
import { Story } from "@/components/welcome/story";
import { pl } from "@/i18n/pl";
import { WELCOME_SCENES, type WelcomeScene } from "@/lib/welcome";

const DT = 1 / 30;

/** A voice that needs `long` seconds for every sentence. */
function told(long = 2) {
  const said: string[] = [];
  let left = 0;
  const narrator = {
    say: (text: string) => void (said.push(text), (left = long)),
    hush: () => void (left = 0),
    pass: (dt: number) => void (left = Math.max(0, left - dt)),
    get isSpeaking() {
      return left > 0;
    },
  };
  const story = new Story(narrator, pl.welcome.scenes);
  const scenes: WelcomeScene[] = [];
  story.listen((scene) => void scenes.push(scene));
  /** Whether anything may have been heard in so many seconds. */
  const wait = (seconds: number) => {
    let isHeard = false;
    for (let at = 0; at < seconds; at += DT) isHeard = story.pass(DT) || isHeard;
    return isHeard;
  };
  return { story, narrator, said, scenes, wait };
}

describe("the story", () => {
  it("is silent until the first touch, and then goes on by itself to the last scene", () => {
    const { story, said, scenes, wait } = told();
    expect(wait(20)).toBe(false);
    story.begin("hello");
    expect(wait(60)).toBe(true);
    expect(scenes).toEqual([...WELCOME_SCENES]);
    expect(said).toEqual(WELCOME_SCENES.map((scene) => pl.welcome.scenes[scene]));
  });

  it("is silent from the moment the player leaves, however long the village takes to come", () => {
    for (const from of WELCOME_SCENES) {
      const { story, narrator, said, scenes, wait } = told();
      story.begin(from);
      wait(1);
      story.leave();
      expect(narrator.isSpeaking, from).toBe(false);
      expect(wait(30), from).toBe(false);
      // Neither a last tap, nor the sound button, nor another look at the phone brings anybody back.
      story.next();
      story.begin("hello");
      story.mute(true);
      story.mute(false);
      story.look(false);
      story.look(true);
      expect(wait(5), from).toBe(false);
      expect([said.length, scenes.length], from).toEqual([1, 1]);
    }
  });

  it("stops talking when the phone is put away, and begins the scene anew afterwards", () => {
    const { story, narrator, said, wait } = told();
    story.begin("build");
    wait(1);
    story.look(false);
    expect(narrator.isSpeaking).toBe(false);
    story.look(true);
    expect(said).toEqual([pl.welcome.scenes.build, pl.welcome.scenes.build]);
  });

  it("goes on without a voice while the sound is off, and speaks again when it comes back", () => {
    const { story, narrator, said, wait } = told();
    story.mute(true);
    story.begin("hello");
    expect(said).toEqual([]);
    wait(6);
    expect(story.scene).toBe("games");
    story.mute(false);
    expect(said).toEqual([pl.welcome.scenes.games]);
    story.mute(true);
    expect(narrator.isSpeaking).toBe(false);
  });
});

describe("the sounds of a page", () => {
  class Context {
    state = "running";
    suspend = async () => void (this.state = "suspended");
    resume = async () => void (this.state = "running");
    close = async () => void (this.state = "closed");
  }
  beforeEach(() => void vi.stubGlobal("AudioContext", Context));
  afterEach(() => void vi.unstubAllGlobals());

  it("rest while nobody looks at it, and are gone when it is left", () => {
    const sounds = new GameSounds();
    sounds.rest();
    expect(sounds.audio).toBeNull();
    sounds.unlock();
    const context = sounds.audio!;
    sounds.rest();
    expect(context.state).toBe("suspended");
    sounds.wake();
    expect(context.state).toBe("running");
    sounds.dispose();
    expect([context.state, sounds.audio]).toEqual(["closed", null]);
    // Nobody wakes what is gone; only another touch brings new sounds.
    sounds.wake();
    expect(sounds.audio).toBeNull();
  });
});
