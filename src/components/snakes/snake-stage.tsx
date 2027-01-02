"use client";

import { useEffect, useRef, useState } from "react";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import type { TogetherLink } from "@/components/shared/together-link";
import { SnakeScene } from "@/components/snakes/snake-scene";
import { pl } from "@/i18n/pl";
import {
  HUNT_SECONDS,
  POWERS,
  POWER_SECONDS,
  applyPower,
  canUsePower,
  createRound,
  finalPoints,
  headOf,
  playerSpeed,
  readyForBoss,
  stepSnakes,
  type PowerId,
  type RoundOptions,
  type SnakeState,
} from "@/lib/snake-game";
import type { SnakeSkin } from "@/lib/skins";
import type { SnakeSight } from "@/lib/together";

export interface PowerReport {
  held: number;
  usable: boolean;
  /** Part of its time that is left, in tenths; 0 when it is not working. */
  left: number;
}

export interface SnakeReport {
  points: number;
  lives: number;
  /** Whole seconds until the duel with the boss. */
  bossIn: number;
  /** The points of the boss. */
  bossNeeds: number;
  ready: boolean;
  /** Whether the two stand face to face already, where nothing can be done any more. */
  isDuel: boolean;
  powers: Record<PowerId, PowerReport>;
}

/** Powers the player asked for, waiting for the next step of the game. */
export class PowerQueue {
  private waiting: PowerId[] = [];

  push(power: PowerId): void {
    this.waiting.push(power);
  }

  take(): PowerId[] {
    return this.waiting.splice(0);
  }
}

export function reportOf(state: SnakeState): SnakeReport {
  const powers = {} as Record<PowerId, PowerReport>;
  for (const power of POWERS) {
    powers[power] = {
      held: state.held[power],
      usable: canUsePower(state, power),
      left: state.active[power] > 0 ? Math.ceil((state.active[power] / POWER_SECONDS[power]) * 10) : 0,
    };
  }
  return {
    points: finalPoints(state),
    lives: state.lives,
    bossIn: Math.max(0, Math.ceil(HUNT_SECONDS - state.time)),
    bossNeeds: state.bossNeeds,
    ready: readyForBoss(state),
    isDuel: state.duel !== null,
    powers,
  };
}

/** A round as the friends beside the player see it. */
function sightOf(state: SnakeState, course: number, moving: boolean): SnakeSight {
  const { x, z } = headOf(state.player);
  const { heading, points } = state.player;
  return { course, x, z, heading, speed: moving ? playerSpeed(state) : 0, points };
}

const DIRECTION_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

/** The meadow of the snake game: draws one round, reads touches and keys, and reports how it goes. */
export function SnakeStage({
  options,
  skin,
  link,
  running,
  sounds,
  powers,
  onReport,
  onEnd,
}: {
  options: RoundOptions & { course: number };
  skin: SnakeSkin;
  link: TogetherLink<"snakes">;
  running: boolean;
  sounds: GameSounds;
  powers: PowerQueue;
  onReport: (report: SnakeReport) => void;
  onEnd: (won: boolean, points: number, seconds: number) => void;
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

    const game = createRound(options);
    let scene: SnakeScene;
    try {
      scene = new SnakeScene(canvas, labels, game, skin);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    let reported = "";
    const pressed = new Set<string>();

    const stop = startGameLoop({
      running: () => live.current.running,
      step: () => {
        for (const power of powers.take()) applyPower(game, power);
        return stepSnakes(game, STEP);
      },
      over: () => game.status !== "playing",
      draw: (events, dt) => {
        scene.draw(game, events, dt, link.others);
        link.show(sightOf(game, options.course, live.current.running && game.status === "playing"));
      },
      afterFrame: (events) => {
        sounds.play(events);
        const current = reportOf(game);
        const summary = JSON.stringify(current);
        if (summary === reported) return;
        reported = summary;
        live.current.onReport(current);
      },
      end: () => live.current.onEnd(game.status === "won", finalPoints(game), game.time),
    });

    const resize = () =>
      scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const steer = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      const heading = scene.headingAtScreen(game, event.clientX - box.left, event.clientY - box.top);
      if (heading !== null) game.player.goal = heading;
    };
    const press = (event: KeyboardEvent) => {
      if (!live.current.running) return;
      const digit = /^Digit([1-5])$/.exec(event.code);
      if (digit) {
        powers.push(POWERS[Number(digit[1]) - 1]);
      } else if (event.code === "Space" || event.code === "KeyB") {
        // A controller has no button for every power, so it uses the next one there is.
        const power = POWERS.find((id) => canUsePower(game, id));
        if (power && !event.repeat) powers.push(power);
      } else if (event.code in DIRECTION_KEYS) {
        pressed.add(event.code);
        turn();
      } else {
        return;
      }
      event.preventDefault();
    };
    const release = (event: KeyboardEvent) => {
      if (pressed.delete(event.code)) turn();
    };
    const turn = () => {
      let x = 0;
      let z = 0;
      for (const code of pressed) {
        x += DIRECTION_KEYS[code][0];
        z += DIRECTION_KEYS[code][1];
      }
      if (x !== 0 || z !== 0) game.player.goal = Math.atan2(z, x);
    };
    const forget = () => pressed.clear();
    stage.addEventListener("pointerdown", steer);
    stage.addEventListener("pointermove", steer);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", forget);

    return () => {
      stop();
      observer.disconnect();
      stage.removeEventListener("pointerdown", steer);
      stage.removeEventListener("pointermove", steer);
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", forget);
      scene.dispose();
    };
  }, [options, skin, link, sounds, powers]);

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
