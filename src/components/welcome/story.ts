import type { Narrator } from "@/components/welcome/narrator";
import { WELCOME_SCENES, isSceneOver, type WelcomeScene } from "@/lib/welcome";

/**
 * What of the story is told right now. The page of the story is still there for some seconds after the player has
 * left it, until the village has come over a slow line. From that moment on nobody may say or play anything.
 */
export class Story {
  /** The scene that is told, or null before the first touch and after the player has left. */
  scene: WelcomeScene | null = null;
  private onScene: ((scene: WelcomeScene) => void) | null = null;
  private seconds = 0;
  /** For how long nobody has been speaking. */
  private quiet = 0;
  private hasLeft = false;
  private isMuted = false;

  constructor(private readonly narrator: Pick<Narrator, "say" | "hush" | "pass" | "isSpeaking">, private readonly texts: Record<WelcomeScene, string>) {}

  /** Tells of every scene that begins, until the function that comes back is called. */
  listen(onScene: (scene: WelcomeScene) => void): () => void {
    this.onScene = onScene;
    return () => {
      this.onScene = null;
    };
  }

  begin(scene: WelcomeScene): void {
    if (this.hasLeft) return;
    Object.assign(this, { scene, seconds: 0, quiet: 0 });
    this.onScene?.(scene);
    this.speak();
  }

  private speak(): void {
    if (!this.scene || this.isMuted) this.narrator.hush();
    else this.narrator.say(this.texts[this.scene]);
  }

  /** Goes on with the next scene. After the last one there is none. */
  next(): void {
    if (!this.scene) return;
    const at = WELCOME_SCENES.indexOf(this.scene);
    if (at < WELCOME_SCENES.length - 1) this.begin(WELCOME_SCENES[at + 1]);
  }

  /** Lets some time pass. False while nothing is told, and nothing may be heard. */
  pass(dt: number): boolean {
    if (!this.scene) return false;
    this.seconds += dt;
    this.narrator.pass(dt);
    this.quiet = this.narrator.isSpeaking ? 0 : this.quiet + dt;
    if (isSceneOver(this.scene, this.seconds, this.quiet)) this.next();
    return true;
  }

  /** The sentence is heard from its beginning when the sound comes back. */
  mute(isMuted: boolean): void {
    if (isMuted === this.isMuted) return;
    this.isMuted = isMuted;
    this.speak();
  }

  /** A phone that is put away must not go on talking. The scene begins anew when somebody looks again. */
  look(isSeen: boolean): void {
    if (!isSeen) this.narrator.hush();
    else if (this.scene) this.begin(this.scene);
  }

  /** The player goes to the village, and it is silent from now on. */
  leave(): void {
    this.hasLeft = true;
    this.scene = null;
    this.narrator.hush();
  }
}
