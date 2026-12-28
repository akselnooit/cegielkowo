"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, House, LoaderCircle, MousePointerClick, Play, RotateCcw, Snowflake, Star, Trophy } from "lucide-react";
import * as THREE from "three";
import { AgeGate, type Pass } from "@/components/malinka/age-gate";
import { HillBackdrop } from "@/components/malinka/hill-backdrop";
import { crewOf, namedOf, type Crew } from "@/components/malinka/hill-crew";
import { HillEnd, type Ending } from "@/components/malinka/hill-end";
import { HillGame, STICK_RADIUS, type HillReport, type News } from "@/components/malinka/hill-game";
import { Ammo, FireButtons, LateShopButton, OfflineSign, ScoreBar, SettingsButton, ShopDoor, SignalWheel, Slots, UseButton, Vitals, WatchBar } from "@/components/malinka/hill-hud";
import { HillLink } from "@/components/malinka/hill-link";
import { BannerCard, NewsList, type Banner, type Line } from "@/components/malinka/hill-news";
import { CannonSign, SideSign, SnowmanSign } from "@/components/malinka/hill-pictures";
import { HillRide } from "@/components/malinka/hill-ride";
import { HillSettings, storeSettings, storedSettings } from "@/components/malinka/hill-settings";
import { HillShop } from "@/components/malinka/hill-shop";
import { HillSounds } from "@/components/malinka/hill-sounds";
import { HillTable } from "@/components/malinka/hill-table";
import { watchHands, type Hands } from "@/components/malinka/watch-hands";
import { ask } from "@/components/shared/ask";
import { FilmFrame } from "@/components/shared/film-frame";
import { STEP, startGameLoop } from "@/components/shared/game-loop";
import { bigButton } from "@/components/shared/sheet";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { useWakeLock } from "@/components/shared/use-wake-lock";
import { SkinShop } from "@/components/skins/skin-shop";
import { pl } from "@/i18n/pl";
import { HALF_ROUNDS, ROUNDS_TO_WIN, sideTeam, teamOf, type Happening } from "@/lib/malinka-match";
import type { Reward } from "@/lib/wallet";
import type { Home } from "@/lib/world-view";

type Open = "shop" | "table" | "settings" | "paint" | "end" | null;
/** Why there is no match to be seen. */
type Trouble = "graphics" | "full" | "asleep" | null;

const LINE_SECONDS = 6;
const MOST_LINES = 5;
/** Milliseconds until the line is opened anew after the server has said no. */
const RETRY = 2_500;

/** What the buttons on the picture of the sides look like in a banner. */
const PICTURES = {
  attack: CannonSign,
  defence: ({ className }: { className?: string }) => <SideSign side="defence" className={className} />,
  set: CannonSign,
  star: Star,
  snowed: SnowmanSign,
  won: Trophy,
  lost: Snowflake,
  swap: RotateCcw,
} as const;

/** The ski jump behind the shooting range. Everybody says first how old they are. */
export function MalinkaView({ player, home, pass: firstPass }: { player: Player; home: Home; pass: Pass }) {
  const router = useRouter();
  const [pass, setPass] = useState(firstPass);
  const goodbye = useRef(0);

  useEffect(() => {
    // The next one who holds the phone may be a small child, so whoever leaves gives the pass back.
    window.clearTimeout(goodbye.current);
    return () => {
      goodbye.current = window.setTimeout(() => void ask("/api/malinka", { action: "leave" }), 0);
    };
  }, []);

  const leave = useCallback(() => router.push("/"), [router]);
  if (pass !== "open") return <AgeGate isRefused={pass === "refused"} onAnswer={setPass} onLeave={leave} />;
  return <HillView player={player} home={home} onPass={setPass} onLeave={leave} />;
}

function HillView({ player, home, onPass, onLeave }: { player: Player; home: Home; onPass: (pass: Pass) => void; onLeave: () => void }) {
  const text = pl.malinka;
  const games = useGames(player);
  const { adopt } = games;
  const { wallet, closet } = games.games;
  const { sounds, muted, toggleMuted } = useSounds();
  const [isTouch, setIsTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [settings, setSettings] = useState(() => storedSettings(isTouch));
  const [link] = useState(() => new HillLink());
  const [report, setReport] = useState<HillReport | null>(null);
  const [crew, setCrew] = useState<Crew>(() => crewOf(link));
  const [lines, setLines] = useState<Line[]>([]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [open, setOpen] = useState<Open>(null);
  /** The table is shown for as long as somebody holds the key, and the mouse stays with the game. */
  const [isGlancing, setIsGlancing] = useState(false);
  const [isSignalling, setIsSignalling] = useState(false);
  const [isCrouched, setIsCrouched] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [online, setOnline] = useState(true);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [isReady, setIsReady] = useState(false);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [earned, setEarned] = useState<Reward>({ gold: 0, bricks: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const radarRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<HillGame | null>(null);
  const handsRef = useRef<Hands | null>(null);
  /** Whether the mouse belongs to the game again as soon as nobody needs it for a button any more. */
  const isMouseLent = useRef(false);
  const skin = closet.worn.launcher;
  /** The latest of everything the game asks for from outside of React. */
  const live = useRef({ settings, wallet, report, skin });
  const lastId = useRef(0);
  useGameSurface();
  usePresence((latest) => latest && adopt(latest.wallet));
  useWakeLock(trouble === null);
  useEffect(() => {
    live.current = { settings, wallet, report, skin };
  });

  const lendMouse = useCallback(() => {
    if (!document.pointerLockElement) return;
    isMouseLent.current = true;
    document.exitPointerLock();
  }, []);

  const show = useCallback((news: Omit<Banner, "id">) => setBanner({ ...news, id: ++lastId.current }), []);
  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner((now) => (now === banner ? null : now)), banner.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [banner]);
  useEffect(() => {
    if (lines.length === 0) return;
    const timer = window.setTimeout(() => setLines((all) => all.filter(({ until }) => until > performance.now())), Math.max(50, lines[0].until - performance.now()));
    return () => window.clearTimeout(timer);
  }, [lines]);

  /** Says in big letters what has just begun or ended. */
  const announce = useCallback(
    (happening: Extract<Happening, { type: "phase" | "ended" | "set" }>) => {
      const { banners } = text;
      setCrew(crewOf(link));
      if (happening.type === "set") {
        show({ title: `${banners.set} ${happening.site.toUpperCase()}`, detail: link.team === link.attackers ? "" : text.hud.disarm, team: link.attackers, seconds: 3, picture: "set" });
        return;
      }
      if (happening.type === "ended") {
        const { winner, ending: how, star } = happening;
        const best = namedOf(link, star);
        show({
          title: `${text.teams[winner]} ${banners.wins}`,
          detail: `${banners[how]}. ${banners.star}: ${best.isYou ? text.you : best.name}`,
          team: winner,
          seconds: 5,
          picture: winner === link.team ? "won" : "lost",
        });
        return;
      }
      if (happening.phase === "finished") {
        setOpen("end");
        setBanner(null);
        return;
      }
      if (happening.phase !== "buying") return;
      const { round, wins, attackers } = happening;
      const side = sideTeam(attackers, link.team);
      const isLast = Math.max(...wins) === ROUNDS_TO_WIN - 1;
      setOpen((now) => (now === "end" ? null : now));
      setIsCrouched(false);
      if (round === 1) {
        setEarned({ gold: 0, bricks: 0 });
        setEnding(null);
      }
      show({
        title: round === HALF_ROUNDS + 1 ? banners.swap : isLast ? banners.lastRound : `${banners.round} ${round}`,
        detail: banners[side],
        team: link.team,
        seconds: 3.6,
        picture: round === HALF_ROUNDS + 1 ? "swap" : side,
      });
    },
    [link, show, text]
  );

  const tellNews = useCallback(
    (news: News) => {
      const more = { id: ++lastId.current, until: performance.now() + LINE_SECONDS * 1000 };
      const named = (who: number) => namedOf(link, who);
      const line: Line =
        news.type === "out"
          ? { ...more, type: "out", victim: named(news.who), by: news.by === null ? null : named(news.by), helper: news.helper === null ? null : named(news.helper), with: news.with as Extract<Line, { type: "out" }>["with"], head: news.head }
          : news.type === "signal"
            ? { ...more, type: "signal", by: named(news.who), what: news.what }
            : { ...more, type: "jump", by: named(news.who), metres: news.metres, isRecord: news.isRecord };
      setLines((all) => [...all.slice(1 - MOST_LINES), line]);
      if (line.type === "out" && line.victim.isYou) {
        const { by } = line;
        show({ title: text.banners.snowed, detail: by ? `${text.hud.hurt}: ${by.name} (${by.isRobot ? text.robot : text.person})` : text.banners.burst, team: by?.team ?? null, seconds: 3.4, picture: "snowed" });
      }
      if (line.type === "jump" && line.by.isYou && line.isRecord) show({ title: text.jump.new, detail: `${line.metres.toLocaleString("pl-PL")} ${text.jump.metres}`, team: null, seconds: 3.5, picture: "star" });
    },
    [link, show, text]
  );

  useEffect(() => {
    const [stage, canvas, labels, radar] = [stageRef.current, canvasRef.current, labelsRef.current, radarRef.current];
    if (!stage || !canvas || !labels || !radar) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: live.current.settings.quality > 0, powerPreference: "high-performance" });
    } catch {
      const notice = requestAnimationFrame(() => setTrouble("graphics"));
      return () => cancelAnimationFrame(notice);
    }
    let game: HillGame | null = null;
    let retry = 0;
    let isGone = false;
    const hillSounds = new HillSounds(sounds);
    const resize = () => game?.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    /** The line has broken. When the server does not let the player in again, it tells why. */
    const broke = async (isOver: boolean) => {
      setOnline(false);
      if (!isOver) return;
      link.close();
      const answer = await ask("/api/malinka");
      if (isGone) return;
      if (answer.ok && answer.data.pass !== "open") onPass(answer.data.pass as Pass);
      else if (answer.ok && answer.data.isFull) setTrouble("full");
      // The server is away for a moment, as after every release.
      else retry = window.setTimeout(() => (answer.ok ? link.open() : void broke(true)), RETRY);
    };
    const enter = () => {
      game = new HillGame(renderer, labels, radar, link, hillSounds, live.current.settings, {
        report: (next) => {
          setReport(next);
          if (!next.canShop) setOpen((now) => (now === "shop" ? null : now));
        },
        news: tellNews,
        turn: announce,
        people: () => {
          setOnline(true);
          setCrew(crewOf(link));
        },
        scores: () => setCrew(crewOf(link)),
        paid: (reward) => {
          const { gold, bricks } = live.current.wallet;
          adopt({ gold: gold + reward.gold, bricks: bricks + reward.bricks });
          setEarned((before) => ({ gold: before.gold + reward.gold, bricks: before.bricks + reward.bricks }));
        },
        record: ({ won, before, record }) => {
          setEnding({ won, before, record });
          setCrew(crewOf(link));
        },
        asleep: () => setTrouble("asleep"),
        broke: (isOver) => void broke(isOver),
        ready: () => setIsReady(true),
        quality: (quality) => setSettings((now) => ({ ...now, quality })),
      });
      gameRef.current = game;
      setCrew(crewOf(link));
      resize();
    };
    // The hill is built once it is known what the weather is like.
    link.listen({
      hello: enter,
      happening: () => {},
      own: () => {},
      people: () => {},
      scores: () => {},
      paid: () => {},
      record: () => {},
      asleep: () => setTrouble("asleep"),
      broke: (isOver) => void broke(isOver),
    });
    link.open();

    const stop = startGameLoop({
      running: () => game !== null,
      step: () => {
        game?.step(STEP);
        return [];
      },
      over: () => false,
      draw: (_, dt) => game?.draw(dt),
      afterFrame: () => {},
      end: () => {},
    });
    const hands = watchHands(stage, STICK_RADIUS, () => live.current.settings.oneHand, {
      stick: (push, at) => game?.steer(push, at),
      look: (right, down, touches) => game?.look(right, down, touches),
      shoot: (isPressed) => {
        sounds.unlock();
        game?.shoot(isPressed);
      },
      tap: () => {
        sounds.unlock();
        game?.tap();
      },
      scope: () => game?.scope(),
      jump: (isPressed) => game?.jump(isPressed),
      crouch: (isPressed) => game?.crouch(isPressed),
      quiet: (isPressed) => game?.quiet(isPressed),
      reload: () => game?.reload(),
      use: (isPressed) => {
        if (isPressed && live.current.report?.watched?.canSteer) game?.takeOver();
        else game?.use(isPressed);
      },
      take: (held) => (held === "throws" ? game?.takeThrow() : game?.take(held)),
      roll: (by) => game?.roll(by),
      lay: () => game?.lay(),
      open: (what) => {
        if (what === "smart") {
          game?.buySmart();
          return;
        }
        lendMouse();
        if (what === "signals") setIsSignalling((now) => !now);
        else if (live.current.report?.canShop) setOpen((now) => (now === "shop" ? null : "shop"));
      },
      table: setIsGlancing,
      lock: (isMine) => {
        sounds.unlock();
        setIsLocked(isMine);
      },
    });
    handsRef.current = hands;
    const notice = ({ pointerType }: PointerEvent) => setIsTouch(pointerType !== "mouse");
    window.addEventListener("pointerdown", notice, { passive: true });
    return () => {
      isGone = true;
      window.clearTimeout(retry);
      stop();
      hands.stop();
      window.removeEventListener("pointerdown", notice);
      observer.disconnect();
      link.close();
      gameRef.current = null;
      handsRef.current = null;
      game?.dispose();
      hillSounds.dispose();
      renderer.dispose();
      setIsReady(false);
    };
  }, [adopt, announce, lendMouse, link, onPass, sounds, tellNews]);

  useEffect(() => {
    gameRef.current?.set(settings);
    storeSettings(settings);
  }, [settings]);

  const isSheetOpen = open !== null;
  useEffect(() => {
    // Whoever reads a sheet does not shoot, and a mouse has to be free for its buttons.
    if (!isSheetOpen) return;
    gameRef.current?.shoot(false);
    lendMouse();
  }, [isSheetOpen, lendMouse]);

  function leave() {
    sounds.unlock();
    sounds.handOver();
    onLeave();
  }

  function again() {
    sounds.unlock();
    setTrouble(null);
    setOnline(true);
    link.open();
  }

  function openSheet(what: Open) {
    sounds.unlock();
    setOpen(what);
  }
  /** Back to the match without another click on the picture. */
  function claimMouse() {
    if (!isMouseLent.current) return;
    isMouseLent.current = false;
    void Promise.resolve(stageRef.current?.requestPointerLock?.()).catch(() => {});
  }

  function closeSheet() {
    openSheet(null);
    claimMouse();
  }

  function buySmart() {
    sounds.unlock();
    gameRef.current?.buySmart();
  }

  function skipRide() {
    sounds.unlock();
    gameRef.current?.skipRide();
  }

  function swapTeam() {
    sounds.unlock();
    gameRef.current?.swapTeam();
  }

  const isPlaying = report !== null && report.mode === "play";
  const isWatching = report !== null && report.mode === "watch";
  const film = isReady && trouble === null ? (report?.film ?? null) : null;
  const inMatch = isReady && report !== null && report.mode !== "ride" && !film;
  const side = report ? sideTeam(report.attackers, teamOf(report.you)) : "attack";
  const Picture = banner?.picture ? PICTURES[banner.picture] : null;
  const isShopping = isPlaying && report.canShop && !isSheetOpen;

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <h1 className="sr-only">{`${text.title}. ${home.name}`}</h1>
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      </div>

      {/* The small map is always there, because the game draws on it; on the lift nobody needs it. */}
      <div
        className={`absolute z-10 pointer-events-none left-[calc(env(safe-area-inset-left)+0.75rem)] top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] sm:top-3 short:top-2 flex flex-col items-start gap-1.5 ${inMatch ? "" : "invisible"}`}
      >
        <div className="flex flex-col items-center gap-1">
          <canvas ref={radarRef} role="img" aria-label={text.hud.map} className="w-28 h-28 short:w-24 short:h-24 rounded-full border-2 border-white/85 shadow-card" />
          {report?.zone && <span className="rounded-full bg-shade/60 px-2 py-0.5 text-xs font-semibold text-white">{text.zones[report.zone]}</span>}
        </div>
        {inMatch && (
          <SignalWheel
            isOpen={isSignalling}
            onOpen={setIsSignalling}
            onSignal={(what) => {
              sounds.unlock();
              gameRef.current?.signal(what);
              setIsSignalling(false);
              claimMouse();
            }}
          />
        )}
        {inMatch && isShopping && report.phase !== "buying" && <LateShopButton onOpen={() => openSheet("shop")} />}
      </div>

      {inMatch && (
        <div className="absolute inset-0 z-10 pointer-events-none">
          <header className="absolute left-[calc(env(safe-area-inset-left)+0.5rem)] right-[3.75rem] sm:inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] short:top-1.5 flex justify-start sm:justify-center">
            <ScoreBar report={report} crew={crew} onOpen={() => openSheet("table")} />
          </header>
          <div className="absolute right-[calc(env(safe-area-inset-right)+0.5rem)] top-[max(0.75rem,env(safe-area-inset-top))] short:top-1.5 flex flex-col items-end gap-2 max-w-[calc(100vw-8.75rem)] sm:max-w-[40%]">
            <SettingsButton onOpen={() => openSheet("settings")} />
            {!online && <OfflineSign />}
            <NewsList lines={lines} />
          </div>

          {banner && !isSheetOpen && (
            <div className="absolute inset-x-0 top-[33%] short:top-[21%] flex justify-center">
              <BannerCard key={banner.id} banner={banner} picture={Picture} />
            </div>
          )}

          <div className="absolute inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+19rem)] short:bottom-[4.25rem] sm:bottom-24 flex flex-col items-center gap-2">
            {isShopping && report.phase === "buying" && <ShopDoor report={report} isTouch={isTouch} onOpen={() => openSheet("shop")} onSmart={buySmart} />}
            {isPlaying && !isSheetOpen && <UseButton report={report} isTouch={isTouch} onUse={(isPressed) => gameRef.current?.use(isPressed)} />}
          </div>

          {isPlaying && (
            <>
              {/* Held sideways everything is in one row, and it leaves the corner of the right thumb free. */}
              <div
                className={`absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] short:bottom-[max(0.4rem,env(safe-area-inset-bottom))] px-3 flex flex-wrap md:flex-nowrap items-end justify-between sm:justify-center gap-x-3 sm:gap-x-1.5 gap-y-2 short:gap-y-1 ${isTouch ? "sm:pr-[12.25rem]" : ""}`}
              >
                <Vitals report={report} />
                <div className="order-3 md:order-none w-full md:w-auto flex justify-center">
                  <Slots
                    report={report}
                    skin={skin}
                    onTake={(held) => gameRef.current?.take(held)}
                    onThrow={() => gameRef.current?.takeThrow()}
                    onLay={() => gameRef.current?.lay()}
                  />
                </div>
                <Ammo report={report} onReload={() => gameRef.current?.reload()} />
              </div>
              {isTouch && (
                <FireButtons
                  report={report}
                  isCrouched={isCrouched}
                  onShoot={(isPressed) => {
                    sounds.unlock();
                    gameRef.current?.shoot(isPressed);
                  }}
                  onDrag={(event) => handsRef.current?.drag(event)}
                  onJump={(isPressed) => gameRef.current?.jump(isPressed)}
                  onCrouch={() => {
                    setIsCrouched(!isCrouched);
                    gameRef.current?.crouch(!isCrouched);
                  }}
                  onScope={() => gameRef.current?.scope()}
                />
              )}
              {!isTouch && !isLocked && !isSheetOpen && (
                <p className="absolute inset-x-0 top-[58%] mx-auto w-max max-w-[90vw] rounded-2xl bg-shade/75 text-white px-4 py-2.5 inline-flex items-center gap-2.5 text-lg font-semibold">
                  <MousePointerClick className="w-6 h-6" />
                  {text.click}
                </p>
              )}
            </>
          )}
          {isWatching && report.phase !== "finished" && (
            <div className="absolute inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+1rem)] short:bottom-2 flex justify-center">
              <WatchBar
                report={report}
                crew={crew}
                isTouch={isTouch}
                onNext={(by) => gameRef.current?.watchNext(by)}
                onSteer={() => {
                  sounds.unlock();
                  gameRef.current?.takeOver();
                }}
              />
            </div>
          )}
        </div>
      )}

      {film && (
        <FilmFrame
          film={film}
          onHurry={(isHurried) => {
            sounds.unlock();
            if (gameRef.current) gameRef.current.isHurried = isHurried;
          }}
        />
      )}

      {isReady && report?.mode === "ride" && !film && (
        <HillRide
          report={report}
          crew={crew}
          isTouch={isTouch}
          isOneHand={settings.oneHand}
          online={online}
          onSkip={skipRide}
          onSwap={swapTeam}
          onPaint={() => openSheet("paint")}
          onSettings={() => openSheet("settings")}
          onLeave={leave}
        />
      )}

      {report && open === "shop" && report.canShop && (
        <HillShop
          report={report}
          side={side}
          skin={skin}
          isTouch={isTouch}
          onBuy={(good) => gameRef.current?.buy(good)}
          onSmart={buySmart}
          onPaint={() => openSheet("paint")}
          onClose={closeSheet}
        />
      )}
      {report && (open === "table" || (isGlancing && open === null)) && <HillTable report={report} crew={crew} onSwap={swapTeam} onClose={closeSheet} />}
      {open === "settings" && (
        <HillSettings
          settings={settings}
          isTouch={isTouch}
          muted={muted}
          onChange={setSettings}
          onMuted={() => {
            sounds.unlock();
            toggleMuted();
          }}
          onPaint={() => openSheet("paint")}
          onLeave={leave}
          onClose={closeSheet}
        />
      )}
      {open === "paint" && (
        <SkinShop kind="launcher" games={games} sounds={sounds} onChanged={() => gameRef.current?.repaint(live.current.skin)} onClose={closeSheet} />
      )}
      {report && open === "end" && report.phase === "finished" && (
        <HillEnd report={report} crew={crew} ending={ending} earned={earned} onSwap={swapTeam} onLeave={leave} onClose={closeSheet} />
      )}

      {(!isReady || trouble) && (
        <div className="absolute inset-0 z-30">
          <HillBackdrop />
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-4 px-4 pb-[max(3rem,env(safe-area-inset-bottom))] text-center">
            {trouble === null ? (
              <p role="status" className="rounded-2xl bg-paper/95 shadow-card px-6 py-4 inline-flex items-center gap-3 text-xl font-semibold">
                {online ? <LoaderCircle className="w-7 h-7 animate-spin text-sage" /> : <CloudOff className="w-7 h-7 text-terracotta" />}
                {online ? text.loading : text.offline}
              </p>
            ) : (
              <p role="alert" className="max-w-sm rounded-2xl bg-paper/95 shadow-card px-6 py-4 text-xl font-semibold">
                {trouble === "graphics" ? pl.game.noGraphics : text[trouble]}
              </p>
            )}
            {(trouble === "asleep" || trouble === "full") && (
              <button type="button" onClick={again} className={`${bigButton} max-w-sm bg-sage text-paper !text-xl`}>
                <Play className="w-8 h-8 fill-current" />
                {text.back}
              </button>
            )}
            <button type="button" onClick={leave} className={`${bigButton} max-w-sm bg-paper-elevated text-ink !text-xl`}>
              <House className="w-8 h-8" />
              {text.leave}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
