"use client";

import { useEffect, useRef, useState } from "react";
import { startGameLoop, STEP } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import type { TogetherLink } from "@/components/shared/together-link";
import { PetScene, type Touch } from "@/components/pets/pet-scene";
import { pl } from "@/i18n/pl";
import {
  NEEDS,
  canHelp,
  careFor,
  chosenPet,
  choosePet,
  createYard,
  needLeft,
  nextNeed,
  passTime,
  type Need,
  type PetKind,
  type PetYard,
} from "@/lib/pet-care";
import type { PetSight } from "@/lib/together";

/** Parts of a job done by a tap, by holding for a second, and by rubbing once across the screen. */
const TAP = { food: 0.2, bath: 0.06, dry: 0.06, trim: 0 };
const HOLD = { food: 0.3, bath: 0.12, dry: 0.16, trim: 0 };
const RUB = { food: 0.05, bath: 0.07, dry: 0.08, trim: 0 };
/** How far from the finger, in units of the scene, the scissors still cut while they are being moved. */
const SNIP_REACH = 0.75;

export interface PetReport {
  kind: PetKind;
  tool: Need;
  /** Tenths of every job that are done; 10 is ready. */
  done: Record<Need, number>;
  usable: Record<Need, boolean>;
  cared: boolean;
}

/** Wishes of the buttons, waiting for the next frame of the meadow. */
export class PetRequests {
  private tool: Need | null = null;
  private leaving = false;

  pickTool(tool: Need): void {
    this.tool = tool;
  }

  leave(): void {
    this.leaving = true;
  }

  take(): { tool: Need | null; leaving: boolean } {
    const taken = { tool: this.tool, leaving: this.leaving };
    this.tool = null;
    this.leaving = false;
    return taken;
  }
}

function reportOf(yard: PetYard, tool: Need): PetReport | null {
  const pet = chosenPet(yard);
  if (!pet) return null;
  const done = {} as Record<Need, number>;
  const usable = {} as Record<Need, boolean>;
  for (const need of NEEDS) {
    // Before the bath there is nothing to dry yet, which is not the same as being dry.
    done[need] = need === "dry" && pet.dirt > 0 ? 0 : Math.floor((1 - needLeft(pet, need)) * 10);
    usable[need] = canHelp(pet, need);
  }
  return { kind: pet.kind, tool, done, usable, cared: pet.cared };
}

export function PetStage({
  link,
  sounds,
  requests,
  onReport,
  onCared,
}: {
  link: TogetherLink<"pets">;
  sounds: GameSounds;
  requests: PetRequests;
  onReport: (report: PetReport | null) => void;
  onCared: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ onReport, onCared });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    live.current = { onReport, onCared };
  }, [onReport, onCared]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!stage || !canvas || !labels) return;

    const yard = createYard(Math.floor(Math.random() * 2 ** 31));
    let scene: PetScene;
    try {
      scene = new PetScene(canvas, labels, yard);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    let tool: Need = "food";
    let touch: Touch | null = null;
    let rubbed = 0;
    let reported = "";

    const work = (amount: number, reach: number) => {
      const pet = chosenPet(yard);
      if (!pet || !touch) return;
      const point = scene.touchPoint(yard, touch);
      if (!point) return;
      let tuft = -1;
      if (tool === "trim" && canHelp(pet, "trim")) {
        tuft = scene.nearestTuft(pet, point, reach);
        if (tuft < 0) return;
      }
      const events = careFor(yard, tool, amount, tuft);
      scene.react(yard, events, point);
      sounds.play(events);
      if (events.some((event) => event.type === "cared")) live.current.onCared();
      // The next job comes to hand by itself, so a small child only has to keep touching the pet.
      if (!canHelp(pet, tool)) tool = nextNeed(pet) ?? tool;
    };

    const stop = startGameLoop({
      running: () => true,
      step: () => {
        passTime(yard, STEP);
        return [];
      },
      over: () => false,
      draw: (_, dt) => {
        const request = requests.take();
        if (request.tool) tool = request.tool;
        if (request.leaving) {
          choosePet(yard, null);
          touch = null;
        }
        if (touch && dt > 0) {
          const moved = rubbed / Math.max(1, stage.clientWidth);
          rubbed = 0;
          if (tool !== "trim") work(HOLD[tool] * dt + RUB[tool] * moved, 0);
          else if (moved > 0) work(0, SNIP_REACH);
        }
        const sight: PetSight = { pet: yard.chosen, tool: touch ? NEEDS.indexOf(tool) : null };
        const { you } = link;
        scene.draw(yard, tool, touch, dt, [...(you ? [{ ...you, who: 0, sight }] : []), ...link.others]);
        link.show(sight);
      },
      afterFrame: () => {
        const report = reportOf(yard, tool);
        const summary = JSON.stringify(report);
        if (summary === reported) return;
        reported = summary;
        live.current.onReport(report);
      },
      end: () => {},
    });

    const resize = () =>
      scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const placeOf = (event: PointerEvent): Touch => {
      const box = stage.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const press = (event: PointerEvent) => {
      sounds.unlock();
      const at = placeOf(event);
      if (yard.chosen === null) {
        const id = scene.petAt(at);
        if (id === null) return;
        const events = choosePet(yard, id);
        tool = nextNeed(yard.pets[id]) ?? "food";
        scene.react(yard, events, null);
        sounds.play(events);
        return;
      }
      touch = at;
      rubbed = 0;
      work(TAP[tool], Infinity);
    };
    const move = (event: PointerEvent) => {
      if (!touch) return;
      const at = placeOf(event);
      rubbed += Math.hypot(at.x - touch.x, at.y - touch.y);
      touch = at;
    };
    const release = () => {
      // On a phone only the end of a touch may switch the sound on.
      if (touch) sounds.unlock();
      touch = null;
    };
    stage.addEventListener("pointerdown", press);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);

    return () => {
      stop();
      observer.disconnect();
      stage.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      scene.dispose();
    };
  }, [link, sounds, requests]);

  return (
    <div
      ref={stageRef}
      data-hand="touch"
      className="absolute inset-0 touch-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      {failed && (
        <p className="absolute inset-x-0 top-1/3 px-6 text-center text-sm text-ink">{pl.game.noGraphics}</p>
      )}
    </div>
  );
}
