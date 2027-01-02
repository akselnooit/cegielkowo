"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrickWall, X } from "lucide-react";
import { BrickworksScene } from "@/components/village/brickworks-scene";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import type { GameSounds } from "@/components/shared/game-sounds";
import { Panel, PlayButton } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import { ROUND_SECONDS, createBrickworks, isOver, press, stepBrickworks } from "@/lib/brickworks";

/** The game inside the brickworks of the village: two taps turn clay into a brick for the village. */
export function BrickworksView({
  floor,
  sounds,
  onPaid,
  onLeave,
}: {
  floor: number;
  sounds: GameSounds;
  onPaid: (bricks: number) => void;
  onLeave: () => void;
}) {
  const text = pl.game.brickworks;
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const [round, setRound] = useState(0);
  const [report, setReport] = useState({ bricks: 0, left: 100 });
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const live = useRef({ onPaid, bricks: 0 });

  useEffect(() => {
    live.current.onPaid = onPaid;
  }, [onPaid]);

  /** Whoever leaves early still gets the bricks made so far; every round pays only once. */
  const pay = useCallback(() => {
    const { bricks } = live.current;
    live.current.bricks = 0;
    if (bricks > 0) live.current.onPaid(bricks);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!stage || !canvas || !labels) return;
    let scene: BrickworksScene;
    try {
      scene = new BrickworksScene(canvas, labels);
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    const game = createBrickworks(floor, Math.floor(Math.random() * 2 ** 31));
    let reported = "";
    const stop = startGameLoop({
      running: () => document.visibilityState === "visible",
      step: () => {
        stepBrickworks(game, STEP);
        return [];
      },
      over: () => isOver(game),
      draw: (_, dt) => scene.draw(game, dt),
      afterFrame: () => {
        const next = { bricks: game.bricks, left: Math.ceil((1 - game.time / ROUND_SECONDS) * 100) };
        const summary = `${next.bricks}/${next.left}`;
        if (summary === reported) return;
        reported = summary;
        setReport(next);
      },
      end: () => {
        sounds.play([{ type: "cared" }]);
        setEnded(true);
        pay();
      },
    });
    const resize = () => scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    const tap = (event: PointerEvent) => {
      sounds.unlock();
      const box = stage.getBoundingClientRect();
      const place = scene.beltAt(event.clientX - box.left, event.clientY - box.top);
      if (!place) return;
      const events = press(game, place.belt, place.x);
      // Only new bricks count: taps after the end of a round must not pay it once more.
      for (const item of events) if (item.type === "shaped") live.current.bricks += item.bricks;
      scene.react(events);
      sounds.play(events);
    };
    stage.addEventListener("pointerdown", tap);
    return () => {
      stop();
      observer.disconnect();
      stage.removeEventListener("pointerdown", tap);
      scene.dispose();
    };
  }, [floor, sounds, round, pay]);

  function leave() {
    pay();
    onLeave();
  }

  function again() {
    setEnded(false);
    setReport({ bricks: 0, left: 100 });
    setRound(round + 1);
  }

  return (
    <div role="dialog" aria-label={text.title} className="absolute inset-0 z-40 bg-paper">
      <div ref={stageRef} data-hand={ended ? undefined : "touch"} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && (
          <p className="absolute inset-x-0 top-1/3 px-6 text-center text-sm text-ink">{pl.game.noGraphics}</p>
        )}
      </div>
      <header className="absolute inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between gap-3 pointer-events-none">
        <div className="flex-1 max-w-xs rounded-xl bg-paper-elevated/95 border border-line shadow-card px-4 py-2">
          <span
            className="inline-flex items-center gap-2 text-2xl font-semibold tabular-nums"
            aria-label={`${pl.game.bricks}: ${report.bricks}`}
          >
            <BrickWall className="w-7 h-7 text-terracotta" />
            {report.bricks}
          </span>
          <div className="mt-1 h-2 rounded-full bg-paper-muted overflow-hidden" aria-hidden="true">
            <div className="h-full rounded-full bg-sage" style={{ width: `${report.left}%` }} />
          </div>
        </div>
        <button
          type="button"
          data-back
          aria-label={text.leave}
          onClick={leave}
          className="pointer-events-auto w-12 h-12 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center"
        >
          <X className="w-6 h-6" />
        </button>
      </header>
      {ended && (
        <Panel label={text.title}>
          <p
            className="py-2 inline-flex items-center gap-3 text-5xl tabular-nums text-ink"
            aria-label={`${pl.game.bricks}: +${report.bricks}`}
          >
            <BrickWall className="w-14 h-14 text-terracotta" />+{report.bricks}
          </p>
          <PlayButton label={text.again} again onClick={again} />
          <button
            type="button"
            data-back
            aria-label={text.leave}
            onClick={leave}
            className="w-full h-14 rounded-xl bg-paper-elevated border border-line inline-flex items-center justify-center"
          >
            <X className="w-8 h-8 text-ink-muted" />
          </button>
        </Panel>
      )}
    </div>
  );
}
