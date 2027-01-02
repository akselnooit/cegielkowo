"use client";

import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { RaceScene, type CameraMode } from "@/components/race/race-scene";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import { pl } from "@/i18n/pl";
import {
  MAX_AD_REFILLS,
  activateNitro,
  createRace,
  playerPlace,
  playerRacer,
  refillNitroFromAd,
  stepRace,
  type PowerKind,
  type RaceEvent,
  type RaceOptions,
} from "@/lib/race-game";
import type { RaceTrackId } from "@/lib/race-progress";
import type { RaceCarId } from "@/lib/race-upgrades";

export interface RaceHudSnapshot {
  status: "countdown" | "racing" | "finished";
  place: number;
  racers: number;
  progressPct: number;
  collected: number;
  combo: number;
  nitro: number;
  nitroOn: boolean;
  adRefillsLeft: number;
  power: PowerKind | null;
  powerLeft: number;
  speedKmh: number;
}

export interface RaceStageHandle {
  /** Attempts to trigger nitro. Returns `"empty"` only during active racing so countdown taps stay quiet. */
  triggerNitro: () => "started" | "already" | "empty" | "inactive";
  /** Grants 100% nitro after completing the Cegiełkowo mini-commercial. */
  applyAdRefill: () => void;
}

const TURN_KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const NITRO_KEYS = new Set(["Space", "ArrowUp", "KeyW"]);

export const RaceStage = forwardRef<
  RaceStageHandle,
  {
    cameraMode: CameraMode;
    previewCar: RaceCarId;
    previewTrack: RaceTrackId;
    options: RaceOptions | null;
    running: boolean;
    sounds: GameSounds;
    onHud: (hud: RaceHudSnapshot) => void;
    onEmptyNitro: () => void;
    onEnd: (place: number, collected: number) => void;
  }
>(function RaceStage(
  { cameraMode, previewCar, previewTrack, options, running, sounds, onHud, onEmptyNitro, onEnd },
  ref
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const raceRef = useRef<ReturnType<typeof createRace> | null>(null);
  const sceneRef = useRef<RaceScene | null>(null);
  const pendingEvents = useRef<RaceEvent[]>([]);
  const pointerXRef = useRef<number | null>(null);
  const pressedRef = useRef<string[]>([]);
  const live = useRef({ cameraMode, previewCar, previewTrack, running, onHud, onEmptyNitro, onEnd });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const wasRunning = live.current.running;
    live.current = { cameraMode, previewCar, previewTrack, running, onHud, onEmptyNitro, onEnd };
    sceneRef.current?.setPreviewCar(previewCar);
    if (!options) sceneRef.current?.setTrackTheme(previewTrack);
    // Drop stale steering state when pausing or entering the mini-commercial.
    if (wasRunning && !running) {
      pointerXRef.current = null;
      pressedRef.current.length = 0;
      if (raceRef.current) {
        raceRef.current.goal = null;
        raceRef.current.turn = 0;
      }
    }
  }, [cameraMode, previewCar, previewTrack, running, options, onHud, onEmptyNitro, onEnd]);

  useImperativeHandle(
    ref,
    () => ({
      triggerNitro() {
        const race = raceRef.current;
        if (!race || !live.current.running) return "inactive";
        const result = activateNitro(race);
        if (result.status === "started") {
          sounds.unlock();
          sounds.play(result.events);
          pendingEvents.current.push(...result.events);
        }
        return result.status;
      },
      applyAdRefill() {
        const race = raceRef.current;
        if (!race) return;
        const events = refillNitroFromAd(race);
        sounds.play(events);
        pendingEvents.current.push(...events);
      },
    }),
    [sounds]
  );

  // Keep a single WebGL scene alive across menu, garage and races.
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!stage || !canvas || !labels) return;

    let scene: RaceScene;
    try {
      scene = new RaceScene(canvas, labels, live.current.previewTrack, live.current.previewCar);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    sceneRef.current = scene;

    const resize = () => scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const updatePoint = (event: PointerEvent) => {
      pointerXRef.current = event.clientX - stage.getBoundingClientRect().left;
    };
    const onDown = (event: PointerEvent) => {
      if (!live.current.running || !raceRef.current) return;
      updatePoint(event);
    };
    const onMove = (event: PointerEvent) => {
      if (!live.current.running || !raceRef.current) return;
      if (event.pointerType === "mouse" || event.buttons > 0) updatePoint(event);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") pointerXRef.current = null;
    };
    const syncTurn = () => {
      const race = raceRef.current;
      if (!race) return;
      const pressed = pressedRef.current;
      race.turn = pressed.length > 0 ? TURN_KEYS[pressed[pressed.length - 1]] : 0;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!live.current.running || !raceRef.current) return;
      if (NITRO_KEYS.has(event.code)) {
        if (!event.repeat) {
          const result = activateNitro(raceRef.current);
          if (result.status === "started") {
            sounds.play(result.events);
            pendingEvents.current.push(...result.events);
          } else if (result.status === "empty") {
            live.current.onEmptyNitro();
          }
        }
        event.preventDefault();
        return;
      }
      if (event.code in TURN_KEYS) {
        pointerXRef.current = null;
        if (!pressedRef.current.includes(event.code)) pressedRef.current.push(event.code);
        syncTurn();
        event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const idx = pressedRef.current.indexOf(event.code);
      if (idx < 0) return;
      pressedRef.current.splice(idx, 1);
      syncTurn();
    };
    const onBlur = () => {
      pointerXRef.current = null;
      pressedRef.current.length = 0;
      syncTurn();
    };

    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      observer.disconnect();
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [sounds]);

  // Restart the game loop for every new race so finish timing never stays stuck after Race #1.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    raceRef.current = options ? createRace(options) : null;
    pendingEvents.current = [];
    pointerXRef.current = null;
    pressedRef.current.length = 0;
    let lastHud = "";

    return startGameLoop({
      running: () => live.current.running && raceRef.current !== null,
      animate: () => live.current.cameraMode === "showroom" || live.current.cameraMode === "garage",
      step: () => {
        const race = raceRef.current;
        if (!race) return [];
        const queued = pendingEvents.current.splice(0);
        race.goal = pointerXRef.current === null ? null : scene.roadAtScreen(race, pointerXRef.current);
        return [...queued, ...stepRace(race, STEP)];
      },
      over: () => raceRef.current?.status === "finished",
      draw: (events, dt) => {
        scene.draw(live.current.cameraMode, raceRef.current, events, dt);
      },
      afterFrame: (events) => {
        const race = raceRef.current;
        if (!race) return;
        sounds.play(events);
        const player = playerRacer(race);
        const power: PowerKind | null =
          player.starFor > 0 ? "star" : player.shieldFor > 0 ? "shield" : player.magnetFor > 0 ? "magnet" : null;
        const powerLeft =
          power === "star"
            ? player.starFor
            : power === "shield"
              ? player.shieldFor
              : power === "magnet"
                ? player.magnetFor
                : 0;
        const hud: RaceHudSnapshot = {
          status: race.status,
          place: playerPlace(race),
          racers: race.setup.racers,
          progressPct: Math.min(100, Math.max(0, Math.round((player.z / race.setup.length) * 100))),
          collected: race.collected,
          combo: race.combo,
          nitro: Math.round(player.nitro),
          nitroOn: player.nitroOn,
          adRefillsLeft: MAX_AD_REFILLS - race.adRefills,
          power,
          powerLeft: Math.ceil(powerLeft),
          speedKmh: Math.round(player.speed * 5.2),
        };
        const sig = JSON.stringify(hud);
        if (sig !== lastHud) {
          lastHud = sig;
          live.current.onHud(hud);
        }
      },
      end: () => {
        const race = raceRef.current;
        if (!race) return;
        live.current.onEnd(race.finishPlace, race.collected);
      },
    });
  }, [options, sounds]);

  return (
    <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      {failed && (
        <p className="absolute inset-x-0 top-1/3 px-6 text-center text-sm text-white">
          {pl.game.noGraphics}
        </p>
      )}
    </div>
  );
});
