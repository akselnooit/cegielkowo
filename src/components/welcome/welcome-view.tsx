"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BrickWall,
  CarFront,
  Castle,
  Footprints,
  Gem,
  Hand,
  Handshake,
  Heart,
  House,
  PawPrint,
  Play,
  RotateCcw,
  Search,
  Shovel,
  Smile,
  Store,
  Users,
  Volume2,
  VolumeX,
  Worm,
  X,
} from "lucide-react";
import { ask, askFor } from "@/components/shared/ask";
import { startGameLoop } from "@/components/shared/game-loop";
import type { Icon } from "@/components/shared/game-ui";
import { leaveTo } from "@/components/shared/leave-to";
import { bigButton } from "@/components/shared/sheet";
import { TuneMusic } from "@/components/shared/tune-music";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useSounds } from "@/components/shared/use-sounds";
import type { WelcomeFilm } from "@/components/village/welcome-film";
import type { Star } from "@/components/village/world-film";
import { WorldScene } from "@/components/village/world-scene";
import { Narrator } from "@/components/welcome/narrator";
import { Story } from "@/components/welcome/story";
import { pl } from "@/i18n/pl";
import { WELCOME_SCORE } from "@/lib/film-tunes";
import { WELCOME_NEIGHBOUR, WELCOME_SCENES, welcomeHome, type WelcomeScene } from "@/lib/welcome";

/** The voice has to be louder than the music. */
const MUSIC = 0.4;

/** What a scene says, for those who cannot read. The games have the same pictures as on their buttons. */
const PICTURES: Record<WelcomeScene, [Icon, string][]> = {
  hello: [[Hand, "text-brass"], [Smile, "text-terracotta"], [Heart, "text-terracotta"]],
  games: [[PawPrint, "text-sage"], [Worm, "text-sage"], [Users, "text-sage"], [CarFront, "text-sage"], [ArrowRight, "text-ink-subtle"], [BrickWall, "text-terracotta"]],
  build: [[BrickWall, "text-terracotta"], [ArrowRight, "text-ink-subtle"], [House, "text-brass"], [ArrowRight, "text-ink-subtle"], [Castle, "text-brass"]],
  trade: [[Store, "text-brass"], [Handshake, "text-sage"], [Store, "text-brass"], [ArrowRight, "text-ink-subtle"], [BrickWall, "text-terracotta"]],
  visit: [[Footprints, "text-sage"], [ArrowRight, "text-ink-subtle"], [House, "text-brass"], [Hand, "text-brass"], [Heart, "text-terracotta"]],
  secret: [[Search, "text-ink"], [Shovel, "text-brass"], [Gem, "text-sage"]],
  go: [[PawPrint, "text-sage"], [BrickWall, "text-terracotta"], [Castle, "text-brass"], [Heart, "text-terracotta"]],
};

const round = "w-14 h-14 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center active:scale-90 transition-transform";

/**
 * The creatures tell somebody new what the game is about, aloud and with pictures. It begins with a touch, because
 * phones allow neither sounds nor a voice before that.
 */
export function WelcomeView({ player, star, isAgain }: { player: number; star: Pick<Star, "name" | "look">; isAgain: boolean }) {
  const text = pl.welcome;
  const { sounds, muted, toggleMuted } = useSounds();
  const [{ narrator, story }] = useState(() => {
    askFor(player);
    const narrator = new Narrator();
    return { narrator, story: new Story(narrator, pl.welcome.scenes) };
  });
  /** Which scene is shown, or null before the first touch. */
  const [scene, setScene] = useState<WelcomeScene | null>(null);
  const [leaving, setLeaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  useGameSurface();

  useEffect(() => {
    const [stage, canvas, labels] = [stageRef.current, canvasRef.current, labelsRef.current];
    if (!stage || !canvas || !labels) return;
    let world: WorldScene | null = null;
    try {
      world = new WorldScene(canvas, labels);
      world.show(welcomeHome(Date.now()), [WELCOME_NEIGHBOUR]);
      world.onSound = (type) => sounds.play([{ type }]);
    } catch {
      // A device that cannot draw the world still hears the story and sees its pictures.
    }
    const resize = () => world?.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const film: WelcomeFilm | null = world?.showWelcome({ ...star, tool: null }, isCalm) ?? null;
    // Until the first touch the creatures wait in front of the castle.
    film?.begin(story.scene ?? "go");
    const stopListening = story.listen((next) => {
      setScene(next);
      film?.begin(next);
    });

    let music: TuneMusic | null = null;
    let played = 0;
    const stop = startGameLoop({
      running: () => true,
      step: () => [],
      over: () => false,
      draw: (_, dt) => {
        if (story.pass(dt)) {
          if (narrator.isMumbling) sounds.play([{ type: "cuddle" }]);
          if (sounds.audio?.state === "running") {
            music ??= new TuneMusic(sounds.audio, WELCOME_SCORE, MUSIC);
            music.setMuted(sounds.isMuted);
            music.play((played += dt));
          }
        }
        world?.draw(0, dt, Date.now());
      },
      afterFrame: () => {},
      end: () => {},
    });
    const look = () => story.look(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", look);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", look);
      observer.disconnect();
      narrator.hush();
      music?.dispose();
      world?.stopFilm();
      stopListening();
      world?.dispose();
    };
  }, [sounds, narrator, story, star]);

  useEffect(() => {
    story.mute(muted);
  }, [story, muted]);

  function switchSound() {
    if (leaving) return;
    sounds.unlock();
    toggleMuted();
    // Right here, because some phones begin to speak only during a touch.
    story.mute(!muted);
  }

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    // It may take a while until the village is there, and until then the player has begun to play already.
    story.leave();
    sounds.dispose();
    await ask("/api/village", { action: "welcomed" });
    leaveTo("/");
  }

  const Sound = muted ? VolumeX : Volume2;
  const isLast = scene === "go";
  return (
    <main data-menu aria-label={text.title} className="fixed inset-0 z-50 bg-meadow text-ink">
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      </div>

      <header className="absolute inset-x-0 top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-3">
        {isAgain ? (
          <button type="button" data-back aria-label={text.skip} title={text.skip} onClick={() => void leave()} className={round}>
            <X className="w-8 h-8" />
          </button>
        ) : (
          <span className="w-14" />
        )}
        {scene && (
          <span aria-hidden="true" className="flex gap-2 rounded-full bg-paper-elevated/80 px-3 py-2">
            {WELCOME_SCENES.map((id) => (
              <span key={id} className={`h-3 rounded-full transition-all ${id === scene ? "w-7 bg-terracotta" : "w-3 bg-line-strong"}`} />
            ))}
          </span>
        )}
        <button type="button" aria-label={muted ? pl.game.soundOn : pl.game.soundOff} onClick={switchSound} className={round}>
          <Sound className="w-8 h-8" />
        </button>
      </header>

      {!scene && (
        <button
          type="button"
          autoFocus
          data-first
          aria-label={text.play}
          onClick={() => {
            sounds.unlock();
            story.begin("hello");
          }}
          className="absolute inset-x-0 bottom-[14%] short:bottom-[8%] mx-auto w-36 h-36 short:w-28 short:h-28 rounded-full bg-sage text-paper shadow-card inline-flex items-center justify-center beckon"
        >
          <Play className="w-20 h-20 ml-2 fill-current" />
        </button>
      )}

      {scene && (
        <section className="absolute inset-x-0 bottom-0 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center">
          <div className="w-full max-w-xl short:max-w-3xl rounded-3xl bg-paper/95 border border-line shadow-card p-4 short:p-3 space-y-3 short:space-y-2">
            {/* The key begins the little show of the pictures anew in every scene. */}
            <ul key={scene} aria-hidden="true" className="flex justify-center items-center gap-1.5">
              {PICTURES[scene].map(([Picture, look], i) => (
                <li key={i} className="pop-in" style={{ animationDelay: `${0.25 + i * 0.3}s` }}>
                  <Picture className={`${Picture === ArrowRight ? "w-7 h-7" : "w-11 h-11 short:w-9 short:h-9"} ${look}`} />
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-3">
              <p aria-live="polite" className="flex-1 min-h-[5.25rem] short:min-h-0 flex items-center justify-center text-center text-xl short:text-lg font-semibold leading-snug">
                {text.scenes[scene]}
              </p>
              {!isLast && (
                <button
                  type="button"
                  data-first
                  aria-label={text.next}
                  title={text.next}
                  onClick={() => {
                    if (leaving) return;
                    sounds.unlock();
                    story.next();
                  }}
                  className="shrink-0 w-16 h-16 rounded-full bg-sage text-paper inline-flex items-center justify-center active:scale-90 transition-transform"
                >
                  <ArrowRight className="w-9 h-9" />
                </button>
              )}
            </div>
            {isLast && (
              <div className="flex gap-3">
                <button
                  type="button"
                  aria-label={text.again}
                  title={text.again}
                  disabled={leaving}
                  onClick={() => story.begin("hello")}
                  className="shrink-0 w-16 h-16 rounded-2xl border border-line-strong bg-paper-elevated inline-flex items-center justify-center"
                >
                  <RotateCcw className="w-8 h-8" />
                </button>
                <button type="button" autoFocus data-first disabled={leaving} onClick={() => void leave()} className={`${bigButton} bg-sage text-paper`}>
                  <Play className="w-8 h-8 fill-current" />
                  {text.start}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
