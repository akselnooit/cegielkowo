"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GiftPanel, InviteSheet } from "@/components/people/friends";
import { LiveLink } from "@/components/people/live-link";
import { WalkControls } from "@/components/people/walk-controls";
import type { Stick } from "@/components/people/walker";
import { Wardrobe } from "@/components/people/wardrobe";
import { watchStick } from "@/components/people/watch-stick";
import { WhoPlaysButton, WhoPlaysList, WhoPlaysSheet, type Playing } from "@/components/people/who-plays";
import { ask } from "@/components/shared/ask";
import { startGameLoop } from "@/components/shared/game-loop";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { BrickworksView } from "@/components/village/brickworks-view";
import { SkyControls } from "@/components/village/sky-controls";
import { useWorld } from "@/components/village/use-world";
import { watchGestures } from "@/components/village/village-gestures";
import { BuildingCard, BuildingPicker, HomeCard, VillageCard } from "@/components/village/village-panels";
import { STICK_RADIUS, WorldScene, type Touched } from "@/components/village/world-scene";
import { pl } from "@/i18n/pl";
import { randomLook, type Look } from "@/lib/avatar";
import type { ActId } from "@/lib/avatar-moves";
import type { Present } from "@/lib/live";
import { WORTH_COLLECTING, floorOf, freePlot, resourceOf, siteAt, type BuildingId } from "@/lib/village";
import type { Home, Neighbour } from "@/lib/world-view";

type VillageOrder =
  | { action: "build"; plot: number; building: BuildingId }
  | { action: "lay"; plot: number; bricks: number }
  | { action: "collect"; plot: number }
  | { action: "unwrap" };

/** What lies open over the world. */
type Open =
  | { what: "picker" | "card" | "brickworks"; plot: number }
  | { what: "village"; id: number }
  | { what: "home" | "players" | "invite" }
  /** `enter` is the village to walk into afterwards, or null when already on foot. */
  | { what: "wardrobe"; enter: number | null }
  | null;

/** The village of the player and the world around it: look around, build, and trade with others. */
export function VillageView({ player, home: firstHome }: { player: Player; home: Home }) {
  const text = pl.game.village;
  const { games, play, arrive, adopt } = useGames(player);
  const { wallet } = games;
  const { sounds } = useSounds();
  const [home, setHome] = useState(firstHome);
  const [neighbours, setNeighbours, findVillage] = useWorld();
  const [open, setOpen] = useState<Open>(null);
  const [online, setOnline] = useState(true);
  const [failed, setFailed] = useState(false);
  /** The village in the middle of the picture, or null on the map. */
  const [looking, setLooking] = useState<number | null>(firstHome.id);
  const [inMarket, setInMarket] = useState(0);
  const [walking, setWalking] = useState(false);
  const [visitors, setVisitors] = useState(0);
  const [playing, setPlaying] = useState<Playing>({ here: [], count: 1 });
  const [link] = useState(() => new LiveLink());
  const busy = useRef(false);
  const clockGap = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const live = useRef({ bricks: 0, asleep: false, touch: null as ((touched: Touched) => void) | null });
  useGameSurface();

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
    link.listen((here, count) => setPlaying({ here, count }));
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
        const others = link.figures(dt);
        scene.draw(live.current.bricks, dt, Date.now() + clockGap.current, others);
        if (scene.walker) link.walk(scene.walker.step);
        setVisitors(scene.visitorsAtHome(others));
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
    const stopStick = watchStick(stage, scene, STICK_RADIUS);
    // From above the fingers move the world, on foot they move the figure.
    const stopWatching = watchGestures(stage, {
      tap: (x, y) => {
        const touched = scene.walker ? null : scene.touchedAt(x, y);
        if (touched) live.current.touch?.(touched);
      },
      pan: (from, to) => {
        if (scene.walker) return;
        scene.forgetSpotted();
        scene.view.pan(from, to);
      },
      zoom: (factor, x, y) => {
        if (scene.walker) return;
        scene.forgetSpotted();
        scene.view.zoomAt(factor, x, y);
      },
    });
    return () => {
      stop();
      stopWatching();
      stopStick();
      observer.disconnect();
      sceneRef.current = null;
      scene.dispose();
    };
  }, [link]);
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

  /** Shows where somebody is: their figure if they are on foot, and otherwise their village. */
  async function showPlayer({ who, village }: Present) {
    sounds.unlock();
    setOpen(null);
    if (walking) rise();
    const scene = sceneRef.current;
    if (!scene) return;
    if (village === home.id) {
      scene.goHome();
      return;
    }
    if (who !== null && scene.spot(who, link.figures(0))) return;
    if (!neighbours.some(({ id }) => id === village)) scene.show(home, await findVillage(village));
    scene.visit(village);
  }

  async function unwrap() {
    const change = await send({ action: "unwrap" });
    if (!change || change.amount === 0) return;
    sounds.unlock();
    sounds.play([{ type: "won" }]);
  }

  function openMap() {
    setOpen(null);
    sceneRef.current?.openMap();
  }

  /** Goes down into a village. Whoever has no figure yet dresses one first. */
  function enter(id: number, look: Look | null = home.look) {
    sounds.unlock();
    if (!look) {
      setOpen({ what: "wardrobe", enter: id });
      return;
    }
    setOpen(null);
    sceneRef.current?.startWalk(id, home.name, look);
    setWalking(true);
  }

  async function dress(look: Look, id: number | null) {
    setOpen(null);
    // A hat bought a moment ago has to be there before it can be put on.
    await arrive();
    const answer = await ask("/api/village", { action: "dress", look });
    if (answer.ok) receive(answer.data.home as Home);
    else sounds.play([{ type: "caught" }]);
    // The others learn about the new clothes when the line opens again.
    link.reopen();
    const walker = sceneRef.current?.walker;
    if (walker) walker.look = look;
    if (id !== null) enter(id, look);
  }

  function rise() {
    link.leave();
    sceneRef.current?.endWalk();
    setWalking(false);
  }

  const push = useCallback((stick: Stick | null) => {
    const walker = sceneRef.current?.walker;
    if (walker) walker.stick = stick;
  }, []);
  const act = useCallback(
    (id: ActId) => {
      sceneRef.current?.walker?.start(id);
      link.act(id);
      sounds.unlock();
      sounds.play([{ type: id === "wave" || id === "dance" ? "cuddle" : "hop" }]);
    },
    [link, sounds]
  );
  const emote = useCallback(
    (index: number) => {
      sceneRef.current?.walker?.show(index);
      link.emote(index);
      sounds.play([{ type: "collected" }]);
    },
    [link, sounds]
  );

  const site = open && "plot" in open ? siteAt(home.village, open.plot) : null;
  const neighbour = open?.what === "village" ? neighbours.find(({ id }) => id === open.id) : undefined;
  const free = freePlot(home.village);
  const atHome = looking === home.id;
  const visited = neighbours.find(({ id }) => id === looking);
  const place = atHome ? home.name : (visited?.name ?? null);

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && (
          <p className="absolute inset-x-0 top-1/3 px-6 text-center text-base text-ink">{pl.game.noGraphics}</p>
        )}
      </div>

      {walking && (
        <WalkControls
          place={place}
          onStick={push}
          onAct={act}
          onEmote={emote}
          onDress={() => setOpen({ what: "wardrobe", enter: null })}
          onLeave={rise}
        />
      )}

      {!walking && (
        <>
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
          <SkyControls
            wallet={wallet}
            online={online}
            place={place}
            atHome={atHome}
            visitors={visitors}
            onPlace={() => setOpen(visited ? { what: "village", id: visited.id } : { what: "home" })}
            onMap={openMap}
            onHome={() => sceneRef.current?.goHome()}
            onEnter={() => enter(visitors > 0 ? home.id : (looking ?? home.id))}
            onZoom={(factor) => sceneRef.current?.glide(factor)}
          />
        </>
      )}

      <WhoPlaysButton count={playing.count} onOpen={() => setOpen({ what: "players" })} />
      <WhoPlaysList
        {...playing}
        own={home.id}
        onShow={(person) => void showPlayer(person)}
        onInvite={() => setOpen({ what: "invite" })}
      />

      {open?.what === "players" && (
        <WhoPlaysSheet
          {...playing}
          own={home.id}
          onShow={(person) => void showPlayer(person)}
          onInvite={() => setOpen({ what: "invite" })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.what === "invite" && <InviteSheet onClose={() => setOpen(null)} />}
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
          onEnter={() => enter(neighbour.id)}
        />
      )}
      {open?.what === "wardrobe" && (
        <Wardrobe
          look={home.look ?? randomLook(home.id)}
          closet={games.closet}
          gold={wallet.gold}
          onBuy={(hat) => {
            const done = play({ game: "closet", action: "buy", skin: hat });
            if (done) sounds.play([{ type: "freed" }]);
            return done !== null;
          }}
          onClose={() => setOpen(null)}
          onDone={(look) => void dress(look, open.enter)}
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
      {home.gifts > 0 && open?.what !== "brickworks" && <GiftPanel gifts={home.gifts} onOpen={() => void unwrap()} />}
    </div>
  );
}
