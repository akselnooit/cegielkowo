"use client";

import { useEffect, useRef, useState } from "react";
import { CarScene } from "@/components/cars/car-scene";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import type { TogetherLink } from "@/components/shared/together-link";
import { pl } from "@/i18n/pl";
import {
  createRide,
  holdSling,
  isRideOver,
  metresOf,
  stepRide,
  type CarRide,
  type RideOptions,
} from "@/lib/car-game";
import type { CarSkin } from "@/lib/skins";
import type { CarSight } from "@/lib/together";

export interface RideReport {
  /** The car is still in the slingshot and nobody is pulling it. */
  waiting: boolean;
  metres: number;
  collected: number;
}

export function reportOf(ride: CarRide): RideReport {
  return {
    waiting: ride.status === "waiting" && !ride.holding,
    metres: metresOf(ride),
    collected: ride.collected,
  };
}

/** A ride as the friends on the same road see it. */
function sightOf(ride: CarRide, course: number, moving: boolean): CarSight {
  const { distance: at, x, slide, pull } = ride;
  const [isWaiting, isOver] = [ride.status === "waiting", isRideOver(ride)];
  return {
    course,
    at,
    x: Math.min(20, Math.max(-20, x)),
    speed: moving && !isWaiting && !isOver ? ride.speed : 0,
    slide: isOver ? 0 : slide,
    pull: isWaiting ? pull : 0,
    state: isOver ? "over" : isWaiting ? "waiting" : "rolling",
    car: ride.upgrades.car,
  };
}

const TURN_KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const SLING_KEYS = new Set(["Space", "ArrowDown", "KeyS"]);

/** The road of the car game: draws one ride, reads touches and keys, and reports how far the car got. */
export function CarStage({
  options,
  course,
  skin,
  link,
  running,
  sounds,
  onReport,
  onEnd,
}: {
  options: RideOptions;
  /** The number of the ride, the same for friends who drive through the same place. */
  course: number;
  skin: CarSkin;
  link: TogetherLink<"cars">;
  running: boolean;
  sounds: GameSounds;
  onReport: (report: RideReport) => void;
  onEnd: (metres: number, collected: number) => void;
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

    const ride = createRide(options);
    let scene: CarScene;
    try {
      scene = new CarScene(canvas, labels, ride, skin);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    let reported = "";
    /** Where the finger or the mouse is, in pixels from the left edge of the stage. */
    let pointer: number | null = null;
    const pressed: string[] = [];

    const stop = startGameLoop({
      running: () => live.current.running,
      step: () => {
        ride.goal = pointer === null ? null : scene.roadAtScreen(ride, pointer);
        return stepRide(ride, STEP);
      },
      over: () => isRideOver(ride),
      draw: (events, dt) => {
        scene.draw(ride, events, dt, link.others);
        link.show(sightOf(ride, course, live.current.running));
      },
      afterFrame: (events) => {
        sounds.play(events);
        const current = reportOf(ride);
        const summary = JSON.stringify(current);
        if (summary === reported) return;
        reported = summary;
        live.current.onReport(current);
      },
      end: () => live.current.onEnd(metresOf(ride), ride.collected),
    });

    const resize = () =>
      scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const point = (event: PointerEvent) => {
      pointer = event.clientX - stage.getBoundingClientRect().left;
    };
    const touch = (event: PointerEvent) => {
      if (!live.current.running) return;
      point(event);
      if (ride.status === "waiting") sounds.play([{ type: "stretched" }]);
      holdSling(ride, true);
    };
    const move = (event: PointerEvent) => {
      // A mouse steers without a button; a finger only while it touches the screen.
      if (live.current.running && (event.pointerType === "mouse" || event.buttons > 0)) point(event);
    };
    const lift = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") pointer = null;
      holdSling(ride, false);
    };
    const turn = () => {
      ride.turn = pressed.length > 0 ? TURN_KEYS[pressed[pressed.length - 1]] : 0;
    };
    const press = (event: KeyboardEvent) => {
      if (!live.current.running) return;
      if (SLING_KEYS.has(event.code)) {
        if (!event.repeat) {
          if (ride.status === "waiting") sounds.play([{ type: "stretched" }]);
          holdSling(ride, true);
        }
      } else if (event.code in TURN_KEYS) {
        // Whoever takes the keys should not be held back by a mouse left somewhere on the page.
        pointer = null;
        if (!pressed.includes(event.code)) pressed.push(event.code);
        turn();
      } else {
        return;
      }
      event.preventDefault();
    };
    const release = (event: KeyboardEvent) => {
      if (SLING_KEYS.has(event.code)) holdSling(ride, false);
      const at = pressed.indexOf(event.code);
      if (at < 0) return;
      pressed.splice(at, 1);
      turn();
    };
    const forget = () => {
      pointer = null;
      pressed.length = 0;
      turn();
      holdSling(ride, false);
    };
    stage.addEventListener("pointerdown", touch);
    stage.addEventListener("pointermove", move);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", forget);

    return () => {
      stop();
      observer.disconnect();
      stage.removeEventListener("pointerdown", touch);
      stage.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", forget);
      scene.dispose();
    };
  }, [options, course, skin, link, sounds]);

  return (
    <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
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
