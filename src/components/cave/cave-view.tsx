"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsDown, ChevronsUp, CloudOff } from "lucide-react";
import * as THREE from "three";
import { AttackButtons, LockedAttack } from "@/components/arena/attack-buttons";
import { BagSheet } from "@/components/cave/bag-sheet";
import { CaveControls } from "@/components/cave/cave-controls";
import { CaveGame, STICK_RADIUS, type CaveReport } from "@/components/cave/cave-game";
import { CaveMusic } from "@/components/cave/cave-music";
import { PlacesSheet } from "@/components/cave/places-sheet";
import { watchFingers } from "@/components/cave/watch-fingers";
import { LiveLink } from "@/components/people/live-link";
import type { Figure } from "@/components/people/people";
import { rememberJump, secondsToJump } from "@/components/people/travel";
import { FilmFrame } from "@/components/shared/film-frame";
import { takeFilm } from "@/components/shared/film-log";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { pl } from "@/i18n/pl";
import { randomLook } from "@/lib/avatar";
import type { Material } from "@/lib/cave-blocks";
import { chooseSlots, countIn, type Kit } from "@/lib/cave-kit";
import { CAVE_JUMP_PAUSE, type Landing } from "@/lib/cave-travel";
import type { AttackId } from "@/lib/duel";
import { gateFloor } from "@/lib/realms";
import { readStored, store } from "@/lib/storage";
import type { Home } from "@/lib/world-view";

type Open = "bag" | "places" | { locked: AttackId } | null;

const FIRST_REPORT: CaveReport = { others: 0, isGhost: false, isReplaying: false, riding: "down", hasWalked: false, hasDug: false, hasBuilt: false };
/** Whoever has built something on this device once needs no hints any more. */
const LEARNT = "cegielkowo_cave_learnt";

/** Down in the cave that all villages share: walk around, dig, build, and meet others. */
export function CaveView({ player, home, kit: firstKit }: { player: Player; home: Home; kit: Kit }) {
  const text = pl.cave;
  const router = useRouter();
  const { games, arrive, adopt } = useGames(player);
  const { wallet } = games;
  const { sounds, muted, toggleMuted } = useSounds();
  const [link] = useState(() => new LiveLink(home.realm, "/api/cave/live"));
  const [kit, setKit] = useState(firstKit);
  const [slots, setSlots] = useState(() => chooseSlots([], firstKit.bag));
  const [hand, setHand] = useState<Material | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [others, setOthers] = useState<Figure[]>([]);
  const [report, setReport] = useState<CaveReport>(FIRST_REPORT);
  const [isLearnt] = useState(() => readStored(LEARNT) === true);
  const [online, setOnline] = useState(true);
  const [isBuying, setIsBuying] = useState(false);
  const [failed, setFailed] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<CaveGame | null>(null);
  const isReading = useRef(false);
  const barracks = gateFloor(home.village, "arena");
  const { riding, hasWalked, hasDug, hasBuilt } = report;
  const lesson = !hasWalked ? "walk" : isLearnt || hasBuilt ? null : !hasDug ? "dig" : hand === null ? "take" : "build";
  const [start] = useState({ name: home.name, look: home.look ?? randomLook(home.id), kit: firstKit });
  useGameSurface();
  usePresence((latest) => latest && adopt(latest.wallet));

  useEffect(() => {
    // The line is open only while somebody looks, which is kinder to the battery.
    const follow = () => (document.visibilityState === "visible" ? link.open() : link.close());
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      link.close();
    };
  }, [link]);

  useEffect(() => {
    const [stage, canvas, labels] = [stageRef.current, canvasRef.current, labelsRef.current];
    if (!stage || !canvas || !labels) return;
    let game: CaveGame;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      game = new CaveGame(renderer, labels, link, start, {
        kit: (next) => {
          setKit(next);
          setSlots((known) => chooseSlots(known, next.bag));
        },
        online: setOnline,
        report: setReport,
        sound: (...types) => sounds.play(types.map((type) => ({ type }))),
        empty: () => setOpen("bag"),
        won: () => sounds.play([{ type: "won" }]),
        replays: () => !isReading.current && takeFilm("replay"),
        gone: () => {
          sounds.handOver();
          router.push("/");
        },
      });
    } catch {
      const notice = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(notice);
    }
    gameRef.current = game;
    const music = new CaveMusic(sounds);
    const stop = startGameLoop({
      running: () => true,
      step: () => {
        game.step(STEP);
        return [];
      },
      over: () => false,
      draw: (_, dt) => {
        game.draw(dt);
        music.play(game.lift.part !== "over", game.lift.rumble, dt);
      },
      afterFrame: () => {},
      end: () => {},
    });
    const resize = () => game.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    const stopWatching = watchFingers(stage, STICK_RADIUS, {
      stick: (push, at) => game.push(push, at),
      look: (right, down) => game.look(right, down),
      zoom: (factor) => game.zoom(factor),
      tap: (at) => {
        sounds.unlock();
        game.tap(at);
      },
      hold: (at, isFirst) => game.work(at, isFirst),
      done: () => game.rest(),
      aim: (at) => game.point(at),
    });
    return () => {
      stop();
      stopWatching();
      observer.disconnect();
      gameRef.current = null;
      music.dispose();
      game.dispose();
      renderer.dispose();
    };
  }, [link, router, sounds, start]);

  useEffect(() => {
    isReading.current = open !== null;
  }, [open]);
  useEffect(() => {
    gameRef.current?.hold(hand);
  }, [hand]);
  useEffect(() => {
    if (hasBuilt) store(LEARNT, true);
  }, [hasBuilt]);

  function hurry(isHurried: boolean) {
    sounds.unlock();
    if (gameRef.current) gameRef.current.lift.isHurried = isHurried;
  }

  function goUp() {
    sounds.unlock();
    setOpen(null);
    if (gameRef.current) gameRef.current.goUp();
    else router.push("/");
  }

  function take(material: Material | null) {
    sounds.unlock();
    if (material !== null && countIn(kit.bag, material) === 0) {
      setOpen("bag");
      return;
    }
    if (material !== null) setSlots((known) => chooseSlots(known, kit.bag, material));
    setHand(material);
    setOpen(null);
  }

  async function buy(material: Material) {
    sounds.unlock();
    if (isBuying) return;
    setIsBuying(true);
    // The bricks of the last rounds have to be there before they can be spent.
    const left = (await arrive()) ? await gameRef.current?.buy(material) : null;
    setIsBuying(false);
    if (!left) {
      sounds.play([{ type: "caught" }]);
      return;
    }
    adopt(left);
    sounds.play([{ type: "freed" }]);
  }

  function openPlaces() {
    sounds.unlock();
    setOthers(link.figures(0));
    setOpen("places");
  }

  function jump(landing: Landing) {
    setOpen(null);
    if (secondsToJump(CAVE_JUMP_PAUSE) > 0) return;
    gameRef.current?.jumpTo(landing);
    rememberJump();
    sounds.play([{ type: "jumped" }]);
  }

  async function plant() {
    const done = await gameRef.current?.plantFlag();
    sounds.play([{ type: done ? "cared" : "caught" }]);
    if (done) setOpen(null);
  }

  const Ahead = riding === "up" ? ChevronsUp : ChevronsDown;
  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <h1 className="sr-only">{text.title}</h1>
      <div ref={stageRef} data-hand={riding || report.isReplaying ? undefined : "walk"} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && <p className="absolute inset-x-0 top-1/3 px-6 text-center text-base">{pl.game.noGraphics}</p>}
      </div>
      {riding && (
        <div data-menu className="absolute inset-0 z-10" onPointerDown={() => hurry(true)} onPointerUp={() => hurry(false)} onPointerCancel={() => hurry(false)}>
          <header className="absolute left-[calc(env(safe-area-inset-left)+0.75rem)] top-[max(0.75rem,env(safe-area-inset-top))] flex gap-2">
            <button
              type="button"
              aria-label={text.goUp}
              onClick={goUp}
              className="w-14 h-14 rounded-full bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center"
            >
              <ChevronsUp className="w-9 h-9" />
            </button>
            {/* Without a connection the lift goes on and on, and one should know why. */}
            {!online && (
              <span role="status" aria-label={pl.game.village.offline} className="w-14 h-14 rounded-full bg-terracotta text-paper inline-flex items-center justify-center">
                <CloudOff className="w-7 h-7" />
              </span>
            )}
          </header>
          {!failed && (
            <button
              type="button"
              data-first
              aria-label={text.faster}
              onKeyDown={(event) => event.key === "Enter" && hurry(true)}
              onKeyUp={() => hurry(false)}
              className="absolute inset-x-0 mx-auto short:left-auto short:right-20 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+0.5rem)] w-24 h-24 short:w-20 short:h-20 rounded-full bg-sage text-paper shadow-card inline-flex items-center justify-center active:scale-90 transition-transform"
            >
              <Ahead className="w-16 h-16 animate-pulse" />
            </button>
          )}
        </div>
      )}
      {report.isReplaying && (
        <FilmFrame
          film="replay"
          onHurry={(isHurried) => {
            sounds.unlock();
            if (gameRef.current) gameRef.current.isHurried = isHurried;
          }}
        />
      )}
      {!riding && !report.isReplaying && (
        <CaveControls
          bag={kit.bag}
          bricks={wallet.bricks}
          slots={slots}
          hand={hand}
          lesson={lesson}
          others={report.others}
          online={online}
          muted={muted}
          attacks={
            home.realm === "arena" ? (
              <AttackButtons
                barracks={barracks}
                isGhost={report.isGhost}
                onAttack={(id) => {
                  sounds.unlock();
                  sounds.play([{ type: id }]);
                  gameRef.current?.attack(id);
                }}
                onLocked={(id) => setOpen({ locked: id })}
              />
            ) : undefined
          }
          onHand={take}
          onBag={() => setOpen("bag")}
          onUp={goUp}
          onPlaces={openPlaces}
          onMuted={() => {
            sounds.unlock();
            toggleMuted();
          }}
          onStick={(stick) => gameRef.current?.steer(stick)}
          onJump={(isPressed) => {
            sounds.unlock();
            gameRef.current?.jump(isPressed);
          }}
          onAct={(id) => {
            gameRef.current?.act(id);
            sounds.play([{ type: id === "wave" || id === "dance" ? "cuddle" : "hop" }]);
          }}
          onEmote={(index) => {
            gameRef.current?.emote(index);
            sounds.play([{ type: "collected" }]);
          }}
        />
      )}
      {open === "bag" && (
        <BagSheet
          bag={kit.bag}
          wallet={wallet}
          hand={hand}
          onTake={take}
          onBuy={(material) => void buy(material)}
          onClose={() => setOpen(null)}
        />
      )}
      {open !== null && typeof open === "object" && (
        <LockedAttack attack={open.locked} barracks={barracks} onBarracks={goUp} onClose={() => setOpen(null)} />
      )}
      {open === "places" && (
        <PlacesSheet flag={kit.flag} others={others} onJump={jump} onPlant={() => void plant()} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
