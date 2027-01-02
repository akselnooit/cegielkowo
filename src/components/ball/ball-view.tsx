"use client";

import { useEffect, useRef, useState } from "react";
import { Footprints, Music, Volume2, VolumeX } from "lucide-react";
import { BallScene, dancersOf, type Dancer } from "@/components/ball/ball-scene";
import { DANCE_ICONS } from "@/components/ball/dance-icons";
import type { LiveLink } from "@/components/people/live-link";
import { startGameLoop } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import { TuneMusic } from "@/components/shared/tune-music";
import { pl } from "@/i18n/pl";
import type { Look } from "@/lib/avatar";
import { BEAT_SECONDS, DANCES, GOOD_BEAT, isDance, onBeat, type DanceId, type Dancers } from "@/lib/ball";
import { TUNE_BEATS, tune } from "@/lib/ball-tune";

/** A ball as the server tells about it. */
export interface BallNews {
  dancers: Dancers;
  /** When the music began, on the clock of this page. */
  since: number;
  /** One sees the whole hall before one stands on the floor. */
  isOpening: boolean;
}

/** So many hits of the beat in a row make a shower of stars. */
const STREAK = 8;

/** The ball: everybody dances for themselves to the same music. */
export function BallView({
  ball,
  link,
  name,
  look,
  sounds,
  muted,
  onMuted,
  onLeave,
}: {
  ball: BallNews;
  link: LiveLink;
  /** The village and the clothes of the player. */
  name: string;
  look: Look;
  sounds: GameSounds;
  muted: boolean;
  onMuted: () => void;
  onLeave: () => void;
}) {
  const text = pl.ball;
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const beatRef = useRef<HTMLSpanElement>(null);
  const sceneRef = useRef<BallScene | null>(null);
  const musicRef = useRef<TuneMusic | null>(null);
  const streak = useRef(0);
  const [failed, setFailed] = useState(false);
  const [isOpening] = useState(ball.isOpening);
  const live = useRef({ since: ball.since, dancers: [] as Dancer[] });

  useEffect(() => {
    const known = (who: number) => (who === link.me ? { name, look } : link.personOf(who));
    live.current = { since: ball.since, dancers: dancersOf(ball.dancers, known) };
  }, [ball, link, name, look]);

  useEffect(() => {
    musicRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const [stage, canvas, labels] = [stageRef.current, canvasRef.current, labelsRef.current];
    if (!stage || !canvas || !labels) return;
    let scene: BallScene;
    try {
      scene = new BallScene(canvas, labels, isOpening);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    sceneRef.current = scene;
    const stop = startGameLoop({
      running: () => true,
      step: () => [],
      over: () => false,
      draw: (_, dt) => {
        const seconds = Math.max(0, (performance.now() - live.current.since) / 1000);
        scene.draw(live.current.dancers, link.me, seconds, dt);
        if (!musicRef.current && sounds.audio) {
          musicRef.current = new TuneMusic(sounds.audio, { sounds: tune(), beats: TUNE_BEATS, beatSeconds: BEAT_SECONDS });
          musicRef.current.setMuted(sounds.isMuted);
        }
        musicRef.current?.play(seconds);
        // Shows the beat on the buttons too, for those who play without sound.
        if (beatRef.current) beatRef.current.style.transform = `scale(${0.7 + onBeat(seconds) * 0.5})`;
      },
      afterFrame: () => {},
      end: () => {},
    });
    const resize = () => scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    return () => {
      stop();
      observer.disconnect();
      sceneRef.current = null;
      musicRef.current?.dispose();
      musicRef.current = null;
      scene.dispose();
    };
  }, [link, sounds, isOpening]);

  useEffect(
    () => link.follow((event) => event.type === "act" && isDance(event.act) && sceneRef.current?.dance(event.who, event.act)),
    [link]
  );

  function dance(id: DanceId) {
    sounds.unlock();
    link.act(id);
    const scene = sceneRef.current;
    if (!scene) return;
    scene.dance(link.me, id);
    const hit = scene.beatNow >= GOOD_BEAT;
    streak.current = hit ? streak.current + 1 : 0;
    const own = live.current.dancers.find(({ who }) => who === link.me);
    if (hit && own) scene.cheer(own.spot, streak.current % STREAK === 0 ? 60 : 8);
  }

  const round = "w-14 h-14 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center active:scale-90 transition-transform";
  const Sound = muted ? VolumeX : Volume2;
  return (
    <section data-menu aria-label={text.title} className="absolute inset-0 z-20 bg-meadow">
      <div ref={stageRef} className="absolute inset-0 overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && <p className="absolute inset-x-0 top-1/3 px-6 text-center text-base">{pl.game.noGraphics}</p>}
      </div>
      <header className="absolute inset-x-0 top-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between">
        <button type="button" data-back aria-label={text.leave} title={text.leave} onClick={onLeave} className={round}>
          <Footprints className="w-8 h-8" />
        </button>
        <span className="h-14 w-14 inline-flex items-center justify-center" aria-hidden="true">
          <span ref={beatRef} className="w-12 h-12 rounded-full bg-brass text-paper inline-flex items-center justify-center">
            <Music className="w-7 h-7" />
          </span>
        </span>
        <button type="button" aria-label={muted ? pl.game.soundOn : pl.game.soundOff} onClick={onMuted} className={round}>
          <Sound className="w-8 h-8" />
        </button>
      </header>
      <ul className="absolute inset-x-0 bottom-0 mx-auto max-w-md px-3 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-3 gap-2">
        {DANCES.map((id, i) => {
          const Picture = DANCE_ICONS[id];
          return (
            <li key={id}>
              <button
                type="button"
                data-first={i === 0 || undefined}
                aria-label={text.dances[id]}
                title={text.dances[id]}
                onPointerDown={() => dance(id)}
                onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && !event.repeat && dance(id)}
                className="w-full h-20 rounded-3xl bg-sage text-paper shadow-card inline-flex items-center justify-center active:scale-95 transition-transform"
              >
                <Picture className="w-14 h-14" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
