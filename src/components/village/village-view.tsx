"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrickWall, CarFront, CloudOff, Coins, House, Map as MapIcon, PawPrint, Pencil, Users, Worm, ZoomIn, ZoomOut } from "lucide-react";
import { luggage } from "@/components/door/luggage";
import { ask } from "@/components/shared/ask";
import { startGameLoop } from "@/components/shared/game-loop";
import { leaveTo } from "@/components/shared/leave-to";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { BrickworksView } from "@/components/village/brickworks-view";
import { useWorld } from "@/components/village/use-world";
import { watchGestures } from "@/components/village/village-gestures";
import { BuildingCard, BuildingPicker, HomeCard, VillageCard } from "@/components/village/village-panels";
import { WorldScene, type Touched } from "@/components/village/world-scene";
import { pl } from "@/i18n/pl";
import { WORTH_COLLECTING, floorOf, freePlot, resourceOf, siteAt, type BuildingId } from "@/lib/village";
import type { Home, Neighbour } from "@/lib/world-view";

type VillageOrder =
  | { action: "build"; plot: number; building: BuildingId }
  | { action: "lay"; plot: number; bricks: number }
  | { action: "collect"; plot: number };

const pill = "bg-paper-elevated/95 border border-line shadow-card inline-flex items-center justify-center";
const roundButton = `${pill} w-14 h-14 rounded-full`;
const gameDoor =
  "flex-1 max-w-36 h-16 rounded-2xl bg-sage text-paper inline-flex items-center justify-center hover:opacity-90 transition-opacity";
const GAMES = [
  { href: "/games/pets", icon: PawPrint, title: pl.game.pets.title },
  { href: "/games/snakes", icon: Worm, title: pl.game.snakes.title },
  { href: "/games/creatures", icon: Users, title: pl.game.creatures.title },
  { href: "/games/cars", icon: CarFront, title: pl.game.cars.title },
];

/** What lies open over the world. */
type Open =
  | { what: "picker" | "card" | "brickworks"; plot: number }
  | { what: "village"; id: number }
  | { what: "home" }
  | null;

/** The village of the player and the world around it: look around, build, and trade with others. */
export function VillageView({ player, home: firstHome }: { player: Player; home: Home }) {
  const text = pl.game.village;
  const { games, play, arrive, adopt } = useGames(player);
  const { wallet } = games;
  const { sounds } = useSounds();
  const [home, setHome] = useState(firstHome);
  const [neighbours, setNeighbours] = useWorld();
  const [open, setOpen] = useState<Open>(null);
  const [online, setOnline] = useState(true);
  const [failed, setFailed] = useState(false);
  /** The village in the middle of the picture, or null on the map. */
  const [looking, setLooking] = useState<number | null>(firstHome.id);
  const [inMarket, setInMarket] = useState(0);
  const busy = useRef(false);
  const clockGap = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const live = useRef({ bricks: 0, asleep: false, touch: null as ((touched: Touched) => void) | null });
  useGameSurface();

  useEffect(() => {
    // Somebody has come from the old app and has just named the village: now the things can move in.
    if (luggage()) leaveTo("/move-in");
  }, []);

  const receive = useCallback(
    (next: Home) => {
      clockGap.current = next.now - Date.now();
      setHome(next);
      adopt(next.wallet);
    },
    [adopt]
  );
  usePresence((latest) => {
    setOnline(latest !== null);
    if (latest && !busy.current) receive(latest);
  });

  useEffect(() => {
    live.current = {
      bricks: wallet.bricks,
      asleep: open?.what === "brickworks",
      touch: (touched) => (touched.kind === "plot" ? void touchPlot(touched.plot) : touchVillage(touched.id)),
    };
  });

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!stage || !canvas || !labels) return;
    let scene: WorldScene;
    try {
      scene = new WorldScene(canvas, labels);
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
        if (live.current.asleep) return;
        scene.draw(live.current.bricks, dt, Date.now() + clockGap.current);
        // React keeps the value when it is the same, so this costs nothing while nothing changes.
        setLooking(scene.lookedAt());
        setInMarket(scene.inMarket);
      },
      afterFrame: () => {},
      end: () => {},
    });
    const resize = () => scene.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    const stopWatching = watchGestures(stage, {
      tap: (x, y) => {
        const touched = scene.touchedAt(x, y);
        if (touched) live.current.touch?.(touched);
      },
      pan: (from, to) => scene.view.pan(from, to),
      zoom: (factor, x, y) => scene.view.zoomAt(factor, x, y),
    });
    return () => {
      stop();
      stopWatching();
      observer.disconnect();
      sceneRef.current = null;
      scene.dispose();
    };
  }, []);
  useEffect(() => {
    sceneRef.current?.show(home, neighbours);
  }, [home, neighbours]);

  /** Sends one change at a time; null when it did not reach the server or was refused. */
  async function send(order: VillageOrder): Promise<{ home: Home; amount: number } | null> {
    if (busy.current) return null;
    busy.current = true;
    // The bricks of the last rounds have to be there before they can be laid.
    const answer = (await arrive()) ? await ask("/api/village", order) : null;
    busy.current = false;
    setOnline(answer !== null && (answer.ok || answer.status !== null));
    if (!answer?.ok) {
      sounds.play([{ type: "caught" }]);
      return null;
    }
    const change = answer.data as unknown as { home: Home; amount: number };
    receive(change.home);
    return change;
  }

  async function touchPlot(plot: number) {
    sounds.unlock();
    const site = siteAt(home.village, plot);
    const waiting = site?.building === "market" ? inMarket : (site?.gathered ?? 0);
    if (site && waiting >= WORTH_COLLECTING) await collect(plot);
    else setOpen({ what: site ? "card" : "picker", plot });
  }

  function touchVillage(id: number) {
    sounds.unlock();
    if (id === home.id) sceneRef.current?.goHome();
    else setOpen({ what: "village", id });
  }

  async function collect(plot: number) {
    const change = await send({ action: "collect", plot });
    const site = change && siteAt(change.home.village, plot);
    const resource = site && resourceOf(site.building);
    if (!resource || change.amount === 0) return;
    sounds.play([{ type: "freed" }]);
    sceneRef.current?.collected(plot, resource, change.amount);
  }

  async function lay(plot: number, bricks: number) {
    const before = siteAt(home.village, plot);
    const change = await send({ action: "lay", plot, bricks });
    const site = change && siteAt(change.home.village, plot);
    if (!before || !site || change.amount === 0) return;
    const finishedStep = floorOf(site) > floorOf(before);
    sounds.play([{ type: finishedStep ? "won" : "freed" }]);
    sceneRef.current?.show(change.home, neighbours);
    sceneRef.current?.celebrate(plot, finishedStep);
    // A finished step is worth watching, so the card makes way for it.
    if (finishedStep) setOpen(null);
  }

  async function trade(id: number, begin: boolean) {
    const answer = await ask("/api/world", { village: id, trade: begin });
    setOnline(answer.ok || answer.status !== null);
    if (!answer.ok) {
      sounds.play([{ type: "caught" }]);
      return;
    }
    receive(answer.data.home as Home);
    setNeighbours(answer.data.neighbours as Neighbour[]);
    if (!begin) return;
    // From above one sees the first wagon leave.
    sounds.play([{ type: "won" }]);
    setOpen(null);
    sceneRef.current?.openMap();
  }

  function openMap() {
    setOpen(null);
    sceneRef.current?.openMap();
  }

  const site = open && "plot" in open ? siteAt(home.village, open.plot) : null;
  const neighbour = open?.what === "village" ? neighbours.find(({ id }) => id === open.id) : undefined;
  const free = freePlot(home.village);
  const atHome = looking === home.id;
  const visited = neighbours.find(({ id }) => id === looking);

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && (
          <p className="absolute inset-x-0 top-1/3 px-6 text-center text-base text-ink">{pl.game.noGraphics}</p>
        )}
      </div>

      {/* The same by keyboard and screen reader, which cannot touch the picture. */}
      <ul className="sr-only">
        {home.village.map(({ plot, building }) => (
          <li key={plot}>
            <button type="button" onClick={() => void touchPlot(plot)}>
              {text.buildings[building]}
            </button>
          </li>
        ))}
        {free !== null && (
          <li>
            <button type="button" onClick={() => void touchPlot(free)}>
              {text.choose}
            </button>
          </li>
        )}
        {neighbours.map(({ id, name }) => (
          <li key={id}>
            <button type="button" onClick={() => touchVillage(id)}>
              {`${text.title}: ${name}`}
            </button>
          </li>
        ))}
      </ul>

      <header className="absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <span className={`${pill} h-12 px-4 rounded-full gap-3 text-2xl font-semibold tabular-nums`}>
          <span className="inline-flex items-center gap-2" aria-label={`${pl.game.bricks}: ${wallet.bricks}`}>
            <BrickWall className="w-7 h-7 text-terracotta" />
            {wallet.bricks}
          </span>
          <span className="inline-flex items-center gap-1.5 text-lg" aria-label={`${pl.game.gold}: ${wallet.gold}`}>
            <Coins className="w-5 h-5 text-brass" />
            {wallet.gold}
          </span>
        </span>
        {!online && (
          <span
            role="status"
            aria-label={text.offline}
            className="w-12 h-12 rounded-full bg-terracotta text-paper inline-flex items-center justify-center"
          >
            <CloudOff className="w-7 h-7" />
          </span>
        )}
        {atHome && (
          <button
            type="button"
            aria-label={`${pl.world.rename}: ${home.name}`}
            onClick={() => setOpen({ what: "home" })}
            className={`${pill} pointer-events-auto h-12 max-w-[60%] px-4 rounded-full gap-2 text-lg font-semibold`}
          >
            <span className="truncate">{home.name}</span>
            <Pencil className="w-5 h-5 shrink-0 text-ink-subtle" />
          </button>
        )}
        {visited && (
          <button
            type="button"
            onClick={() => setOpen({ what: "village", id: visited.id })}
            className={`${pill} pointer-events-auto h-12 max-w-[60%] px-4 rounded-full text-lg font-semibold`}
          >
            <span className="truncate">{visited.name}</span>
          </button>
        )}
      </header>

      <div className="absolute right-3 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+5.5rem)] z-10 flex flex-col gap-2">
        <button
          type="button"
          aria-label={atHome ? pl.world.map : pl.world.home}
          onClick={() => (atHome ? openMap() : sceneRef.current?.goHome())}
          className={`${roundButton} ${atHome ? "" : "bg-terracotta text-paper"}`}
        >
          {atHome ? <MapIcon className="w-8 h-8" /> : <House className="w-8 h-8" />}
        </button>
        <button
          type="button"
          aria-label={text.zoomIn}
          onClick={() => sceneRef.current?.view.glide(0.6)}
          className={roundButton}
        >
          <ZoomIn className="w-8 h-8" />
        </button>
        <button
          type="button"
          aria-label={text.zoomOut}
          onClick={() => sceneRef.current?.view.glide(1 / 0.6)}
          className={roundButton}
        >
          <ZoomOut className="w-8 h-8" />
        </button>
      </div>

      <nav className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center gap-3 pointer-events-none">
        {GAMES.map(({ href, icon: Picture, title }) => (
          <Link key={href} href={href} aria-label={title} className={`${gameDoor} pointer-events-auto`}>
            <Picture className="w-10 h-10" />
          </Link>
        ))}
      </nav>

      {open?.what === "picker" && (
        <BuildingPicker
          village={home.village}
          plot={open.plot}
          bricks={wallet.bricks}
          onClose={() => setOpen(null)}
          onChoose={async (building) => {
            if (await send({ action: "build", plot: open.plot, building })) setOpen({ what: "card", plot: open.plot });
          }}
        />
      )}
      {open?.what === "card" && site && (
        <BuildingCard
          site={site}
          waiting={site.building === "market" ? inMarket : site.gathered}
          bricks={wallet.bricks}
          partners={home.partners.flatMap((id) => neighbours.find((item) => item.id === id)?.name ?? [])}
          onClose={() => setOpen(null)}
          onLay={(bricks) => void lay(open.plot, bricks)}
          onCollect={() => void collect(open.plot)}
          onChange={() => setOpen({ what: "picker", plot: open.plot })}
          onEnter={() => setOpen({ what: "brickworks", plot: open.plot })}
          onFindPartner={openMap}
        />
      )}
      {open?.what === "brickworks" && site && (
        <BrickworksView
          floor={floorOf(site)}
          sounds={sounds}
          onPaid={(bricks) => play({ game: "brickworks", action: "finish", bricks })}
          onLeave={() => setOpen(null)}
        />
      )}
      {neighbour && (
        <VillageCard
          home={home}
          neighbour={neighbour}
          onClose={() => setOpen(null)}
          onTrade={(begin) => void trade(neighbour.id, begin)}
          onVisit={() => {
            setOpen(null);
            sceneRef.current?.visit(neighbour.id);
          }}
        />
      )}
      {open?.what === "home" && (
        <HomeCard
          name={home.name}
          onClose={() => setOpen(null)}
          onRenamed={(data) => {
            receive(data.home as Home);
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
