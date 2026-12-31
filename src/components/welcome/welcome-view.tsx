"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { pl } from "@/i18n/pl";
import { WELCOME_SCORE } from "@/lib/film-tunes";
import { WELCOME_NEIGHBOUR, WELCOME_SCENES, isSceneOver, welcomeHome, type WelcomeScene } from "@/lib/welcome";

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
  const [narrator] = useState(() => {
    askFor(player);
    return new Narrator();
  });
  /** Which scene is shown, or null before the first touch. */
  const [scene, setScene] = useState<WelcomeScene | null>(null);
  const [leaving, setLeaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const filmRef = useRef<WelcomeFilm | null>(null);
  const live = useRef({ scene: null as WelcomeScene | null, seconds: 0, quiet: 0, muted });
  useGameSurface();

  const begin = useCallback(
    (next: WelcomeScene) => {
      Object.assign(live.current, { scene: next, seconds: 0, quiet: 0 });
      setScene(next);
      filmRef.current?.begin(next);
      if (live.current.muted) narrator.hush();
      else narrator.say(pl.welcome.scenes[next]);
    },
    [narrator]
  );
  const goOn = useCallback(() => {
    const at = WELCOME_SCENES.indexOf(live.current.scene ?? "go");
    if (at < WELCOME_SCENES.length - 1) begin(WELCOME_SCENES[at + 1]);
  }, [begin]);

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
    filmRef.current = world?.showWelcome({ ...star, tool: null }, isCalm) ?? null;
    // Until the first touch the creatures wait in front of the castle.
    filmRef.current?.begin(live.current.scene ?? "go");

    let music: TuneMusic | null = null;
    let played = 0;
    const stop = startGameLoop({
      running: () => true,
      step: () => [],
      over: () => false,
      draw: (_, dt) => {
        const now = live.current;
        if (now.scene) {
          now.seconds += dt;
          narrator.pass(dt);
          now.quiet = narrator.isSpeaking ? 0 : now.quiet + dt;
          if (narrator.isMumbling) sounds.play([{ type: "cuddle" }]);
          if (sounds.audio?.state === "running") {
            music ??= new TuneMusic(sounds.audio, WELCOME_SCORE, MUSIC);
            music.setMuted(now.muted);
            music.play((played += dt));
          }
          if (isSceneOver(now.scene, now.seconds, now.quiet)) goOn();
        }
        world?.draw(0, dt, Date.now());
      },
      afterFrame: () => {},
      end: () => {},
    });
    // A phone that is put away must not go on talking. The scene begins anew when somebody looks again.
    const look = () => {
      if (document.visibilityState !== "visible") narrator.hush();
      else if (live.current.scene) begin(live.current.scene);
    };
    document.addEventListener("visibilitychange", look);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", look);
      observer.disconnect();
      narrator.hush();
      music?.dispose();
      world?.stopFilm();
      filmRef.current = null;
      world?.dispose();
    };
  }, [sounds, narrator, star, begin, goOn]);

  useEffect(() => {
    live.current.muted = muted;
  }, [muted]);

  function switchSound() {
    sounds.unlock();
    toggleMuted();
    if (!live.current.scene) return;
    // The sentence is heard from its beginning when the sound comes back.
    if (muted) narrator.say(text.scenes[live.current.scene]);
    else narrator.hush();
  }

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    narrator.hush();
    await ask("/api/village", { action: "welcomed" });
    leaveTo("/");
  }

  const Sound = muted ? VolumeX : Volume2;
  const isLast = scene === "go";
  return (
    <main aria-label={text.title} className="fixed inset-0 z-50 bg-meadow text-ink">
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      </div>

      <header className="absolute inset-x-0 top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-3">
        {isAgain ? (
          <button type="button" aria-label={text.skip} title={text.skip} onClick={() => void leave()} className={round}>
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
          aria-label={text.play}
          onClick={() => {
            sounds.unlock();
            begin("hello");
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
                  aria-label={text.next}
                  title={text.next}
                  onClick={() => {
                    sounds.unlock();
                    goOn();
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
                  onClick={() => begin("hello")}
                  className="shrink-0 w-16 h-16 rounded-2xl border border-line-strong bg-paper-elevated inline-flex items-center justify-center"
                >
                  <RotateCcw className="w-8 h-8" />
                </button>
                <button type="button" autoFocus disabled={leaving} onClick={() => void leave()} className={`${bigButton} bg-sage text-paper`}>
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
