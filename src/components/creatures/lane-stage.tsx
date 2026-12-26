"use client";

import { useEffect, useRef, useState } from "react";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import { LaneScene } from "@/components/creatures/lane-scene";
import type { GameSounds } from "@/components/shared/game-sounds";
import type { TogetherLink } from "@/components/shared/together-link";
import { pl } from "@/i18n/pl";
import {
  createGame,
  laneAt,
  levelProgress,
  stayingSoldiers,
  stepGame,
  type GameState,
  type Lane,
  type LevelOptions,
} from "@/lib/lane-game";
import type { SquadSkin } from "@/lib/skins";
import type { LaneSight } from "@/lib/together";

export interface StageReport {
  squad: number;
  tamed: number;
  /** Whole percent of the level. */
  progress: number;
}

export interface StageResult extends StageReport {
  won: boolean;
  /** Soldiers who go on to the next level. */
  staying: number;
}

/** A level as the friends beside the player see it. */
function sightOf(game: GameState, { level, weapon, seed, squad: first }: LevelOptions, moving: boolean): LaneSight {
  return {
    level,
    weapon,
    seed,
    first,
    squad: Math.max(0, game.squad),
    power: game.upgrades.power,
    time: game.time,
    lane: game.targetLane,
    state: game.status === "playing" ? (moving ? "playing" : "resting") : game.status,
  };
}

const LANE_KEYS: Record<string, Lane> = { Digit1: 0, Digit2: 1, Digit3: 2 };

/** The playing field: draws one level, reads touches and keys, and reports the state of the squad. */
export function LaneStage({
  options,
  skin,
  link,
  running,
  sounds,
  onReport,
  onEnd,
}: {
  options: LevelOptions;
  skin: SquadSkin;
  link: TogetherLink<"creatures">;
  running: boolean;
  sounds: GameSounds;
  onReport: (report: StageReport) => void;
  onEnd: (result: StageResult) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ running, onReport, onEnd });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    live.current = { running, onReport, onEnd };
  }, [running, onReport, onEnd]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!stage || !canvas || !labels) return;

    let scene: LaneScene;
    try {
      scene = new LaneScene(canvas, labels, options.weapon, skin);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    const game = createGame(options);
    let reported = "";

    const report = (): StageReport => ({
      squad: game.squad,
      tamed: game.tamed,
      progress: Math.round(levelProgress(game) * 100),
    });

    const stop = startGameLoop({
      running: () => live.current.running,
      step: () => stepGame(game, STEP),
      over: () => game.status !== "playing",
      draw: (events, dt) => {
        scene.draw(game, events, dt, link.others);
        link.show(sightOf(game, options, live.current.running));
      },
      afterFrame: (events) => {
        sounds.play(events);
        const current = report();
        const summary = `${current.squad}/${current.tamed}/${current.progress}`;
        if (summary === reported) return;
        reported = summary;
        live.current.onReport(current);
      },
      end: () => live.current.onEnd({ ...report(), won: game.status === "won", staying: stayingSoldiers(game) }),
    });

    const resize = () =>
      scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const steer = (event: PointerEvent) => {
      if (event.type === "pointermove" && event.buttons === 0) return;
      game.targetLane = scene.laneAtScreen(event.clientX - stage.getBoundingClientRect().left);
    };
    const press = (event: KeyboardEvent) => {
      if (!live.current.running) return;
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        game.targetLane = laneAt(game.targetLane - 1);
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        game.targetLane = laneAt(game.targetLane + 1);
      } else if (event.code in LANE_KEYS) {
        game.targetLane = LANE_KEYS[event.code];
      } else {
        return;
      }
      event.preventDefault();
    };
    stage.addEventListener("pointerdown", steer);
    stage.addEventListener("pointermove", steer);
    window.addEventListener("keydown", press);

    return () => {
      stop();
      observer.disconnect();
      stage.removeEventListener("pointerdown", steer);
      stage.removeEventListener("pointermove", steer);
      window.removeEventListener("keydown", press);
      scene.dispose();
    };
  }, [options, skin, link, sounds]);

  return (
    <div
      ref={stageRef}
      className="absolute inset-0 touch-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      {failed && (
        <p className="absolute inset-x-0 top-1/3 px-6 text-center text-sm text-ink">
          {pl.game.noGraphics}
        </p>
      )}
    </div>
  );
}
