"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsDown, ChevronsUp, Pickaxe, Target } from "lucide-react";
import { AttackButtons, LockedAttack } from "@/components/arena/attack-buttons";
import { BoardButton, BoardSheet, BoardSide, useBoard } from "@/components/arena/board";
import { BallNotice, BallSheet } from "@/components/ball/ball-notice";
import { BallView, type BallNews } from "@/components/ball/ball-view";
import { GiftPanel, InviteSheet } from "@/components/people/friends";
import { LiveLink, TOOLS, type LiveEvent } from "@/components/people/live-link";
import { TravelSheet, rememberJump } from "@/components/people/travel";
import { WalkControls } from "@/components/people/walk-controls";
import type { Stick } from "@/components/people/walker";
import { Wardrobe } from "@/components/people/wardrobe";
import { watchStick } from "@/components/people/watch-stick";
import { WhoPlaysButton, WhoPlaysList, WhoPlaysSheet, type Playing } from "@/components/people/who-plays";
import { matchStyle } from "@/components/realm/match-style";
import { RealmPanel } from "@/components/realm/realm-panel";
import { ask } from "@/components/shared/ask";
import { FilmFrame } from "@/components/shared/film-frame";
import { takeFilm } from "@/components/shared/film-log";
import { FilmMusic } from "@/components/shared/film-music";
import { startGameLoop } from "@/components/shared/game-loop";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { BrickworksView } from "@/components/village/brickworks-view";
import { SkyControls } from "@/components/village/sky-controls";
import type { DoorId } from "@/components/village/door-walk";
import { useWorld } from "@/components/village/use-world";
import { watchGestures } from "@/components/village/village-gestures";
import { BuildingCard, BuildingPicker, HomeCard, SellPanel, VillageCard } from "@/components/village/village-panels";
import { STICK_RADIUS, WorldScene, type Destination, type Touched } from "@/components/village/world-scene";
import { pl } from "@/i18n/pl";
import { randomLook, type Look } from "@/lib/avatar";
import type { ActId } from "@/lib/avatar-moves";
import type { AttackId } from "@/lib/duel";
import { filmOfBuilding, type FilmId } from "@/lib/films";
import type { Present } from "@/lib/live";
import { GATES, gateFloor, realmBehind, type OtherRealm, type RealmId } from "@/lib/realms";
import { forget, readStored, store } from "@/lib/storage";
import { WORTH_COLLECTING, floorOf, freePlot, resourceOf, siteAt, type BuildingId, type Site } from "@/lib/village";
import type { Home, Neighbour } from "@/lib/world-view";

type VillageOrder =
  | { action: "build"; plot: number; building: BuildingId }
  | { action: "lay"; plot: number; bricks: number }
  | { action: "collect"; plot: number }
  | { action: "sell"; plot: number; building: BuildingId }
  | { action: "move"; realm: RealmId }
  | { action: "unwrap" };

/** What lies open over the world. */
type Open =
  | { what: "picker" | "card" | "sell" | "brickworks"; plot: number }
  | { what: "village"; id: number }
  | { what: "home" | "players" | "invite" | "board" | "ball" }
  /** Whether the figure goes out afterwards, or is on foot already. */
  | { what: "wardrobe"; enter: boolean }
  | { what: "realm"; realm: OtherRealm }
  | { what: "locked"; attack: AttackId }
  | { what: "travel"; places: Destination[] }
  | null;

/** A finished step is worth watching before the next question comes up. */
const LAST_LOOK = 1_500;
/** Milliseconds until it is dark in the mine, or white in front of the ski jump. */
const DARK = 420;
/** The realm the player is on the way to while the page begins anew, and for how many milliseconds that is true. */
const ARRIVING = "cegielkowo_arriving";
const ON_THE_WAY = 60_000;

/** The realm the player has just come to, once. */
function takeArrival(): unknown {
  const { realm, at } = (readStored(ARRIVING) ?? {}) as { realm?: unknown; at?: unknown };
  forget(ARRIVING);
  return typeof at === "number" && Math.abs(Date.now() - at) < ON_THE_WAY ? realm : null;
}

/** Where the doors lead to. */
const BEHIND: Record<DoorId, string> = { mine: "/cave", range: "/malinka" };

/** The player as they are seen in a film of their village. */
const starOf = ({ id, name, look, realm }: Home) => ({ name, look: look ?? randomLook(id), tool: TOOLS[realm] });

/** The village of the player and the world around it: look around, build, and trade with others. */
export function VillageView({ player, home: firstHome }: { player: Player; home: Home }) {
  const text = pl.game.village;
  const router = useRouter();
  const { games, play, arrive, adopt } = useGames(player);
  const { wallet } = games;
  const { sounds, muted, toggleMuted } = useSounds();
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
  const [link] = useState(() => new LiveLink(firstHome.realm));
  /** The page is made for the realm it was opened in; for another one it is loaded anew. */
  const { realm } = firstHome;
  const [wins, setWins] = useState(0);
  const [isGhost, setIsGhost] = useState(false);
  const [ball, setBall] = useState<BallNews | null>(null);
  /** The door of a mine or a shooting range is right beside the figure. */
  const [door, setDoor] = useState<DoorId | null>(null);
  /** On the way through such a door: first on foot, and then out of sight. */
  const [leaving, setLeaving] = useState<{ through: DoorId; isInside: boolean } | null>(null);
  /** A little film is shown, and until it is over there is nothing to press. */
  const [film, setFilm] = useState<FilmId | null>(null);
  /** It gets dark before the page begins anew in another realm. */
  const [isTurning, setIsTurning] = useState(false);
  const board = useBoard(realm === "arena", wins);
  const busy = useRef(false);
  const clockGap = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const live = useRef({ bricks: 0, asleep: false, isReading: false, touch: null as ((touched: Touched) => void) | null });
  const sought = useRef(new Set<number>());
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
    if (!latest || busy.current) return;
    receive(latest);
    matchStyle(latest.realm);
  });

  useEffect(() => {
    live.current = {
      bricks: wallet.bricks,
      asleep: open?.what === "brickworks" || ball !== null,
      isReading: open !== null,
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
    scene.onSound = (type) => sounds.play([{ type }]);
    scene.wantsReplay = () => !live.current.isReading && takeFilm("replay");
    const music = new FilmMusic(sounds);
    const stop = startGameLoop({
      running: () => true,
      step: () => [],
      over: () => false,
      draw: (_, dt) => {
        // Also at a ball the figure is still out there in the world.
        if (scene.walker) link.walk(scene.walker.step);
        music.play(live.current.asleep ? null : scene.filming, dt);
        if (live.current.asleep) return;
        const others = link.figures(dt);
        const { life } = link;
        if (scene.walker) scene.walker.life = life;
        scene.draw(live.current.bricks, dt, Date.now() + clockGap.current, others);
        setIsGhost(life === 0);
        setVisitors(scene.visitorsAtHome(others));
        // React keeps the value when it is the same, so this costs nothing while nothing changes.
        setLooking(scene.lookedAt());
        setInMarket(scene.inMarket);
        setDoor(scene.doorAhead());
        setFilm(scene.filming);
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
      music.dispose();
      scene.dispose();
    };
  }, [link, sounds]);
  useEffect(() => {
    sceneRef.current?.show(home, neighbours);
  }, [home, neighbours]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (realm === "home" || takeArrival() !== realm || !takeFilm(realm)) return;
      // Some browsers allow sounds here without another touch, and the others stay silent.
      sounds.unlock();
      sceneRef.current?.showRealm(realm, starOf(firstHome), () => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [realm, firstHome, sounds]);

  useEffect(
    () =>
      link.follow((event: LiveEvent) => {
        const scene = sceneRef.current;
        if (event.type === "hello") {
          // The line was broken. Whoever still stands beside a dancer is taken back to the ball at once.
          setBall(null);
        } else if (event.type === "ball") {
          scene?.stopFilm();
          setOpen(null);
          setBall({ dancers: event.dancers, since: performance.now() - event.playing, isOpening: takeFilm("ball") });
        } else if (event.type === "won") {
          setWins((before) => before + 1);
          scene?.showPoints(event.points);
          sounds.play([{ type: "won" }]);
        } else if (event.type === "attack") {
          const { who, attack, hits } = event;
          const isOwn = who === link.me;
          scene?.showAttack(attack, isOwn ? null : who, hits, link.me, link.figures(0));
          const isNear = isOwn || hits.some((hit) => hit.who === link.me);
          if (isNear) sounds.play([...(isOwn ? [] : [{ type: attack }]), ...(hits.length > 0 ? [{ type: "struck" }] : [])]);
        }
      }),
    [link, sounds]
  );

  /** Others in the same realm. Princesses are looking for each other. */
  const kin = playing.here.filter((person) => person.kin && person.village !== home.id);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || realm !== "palace") return;
    const villages = playing.here.flatMap((person) => (person.kin && person.village !== home.id ? [person.village] : []));
    scene.seeking = villages;
    // The way to somebody far away can only be shown when their village is known; each is asked for once.
    const unknown = villages.find((village) => !sought.current.has(village) && !neighbours.some(({ id }) => id === village));
    if (unknown === undefined) return;
    sought.current.add(unknown);
    void findVillage(unknown);
  }, [playing, neighbours, home.id, realm, findVillage]);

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
    const scene = sceneRef.current;
    scene?.show(change.home, neighbours);
    // A finished step is worth watching, so the card makes way for it.
    if (finishedStep) setOpen(null);
    const behind = realmBehind(site.building);
    const goOn = () => {
      if (!finishedStep || floorOf(before) > 0) return;
      // The lift in a new mine is worth another look at its card.
      if (site.building === "mine") setOpen((now) => now ?? { what: "card", plot });
      if (behind) setOpen({ what: "realm", realm: behind });
    };
    const about = finishedStep ? filmOfBuilding(site.building, floorOf(site)) : null;
    const isShown = about && takeFilm(about, `${site.building}${floorOf(site)}`) && scene?.showBuilding(plot, starOf(change.home), goOn);
    if (!isShown) {
      scene?.celebrate(plot, finishedStep);
      window.setTimeout(goOn, LAST_LOOK);
    }
    // The server looks at the barracks of a hero when the line opens.
    if (behind === "arena" && realm === "arena") link.reopen();
  }

  /** Sells a building and asks what shall stand there instead. False when it did not work. */
  async function sell({ plot, building }: Site): Promise<boolean> {
    const change = await send({ action: "sell", plot, building });
    if (!change || change.amount === 0) return false;
    if (change.home.realm !== realm) {
      // The gate of this realm is gone, and the player is back in the usual world.
      window.location.reload();
      return true;
    }
    setOpen(null);
    sounds.unlock();
    sounds.play([{ type: "freed" }]);
    sceneRef.current?.show(change.home, neighbours);
    sceneRef.current?.collected(plot, "bricks", change.amount);
    window.setTimeout(() => {
      // Whoever has gone on to something else is not disturbed.
      if (!sceneRef.current?.walker) setOpen((now) => now ?? { what: "picker", plot });
    }, LAST_LOOK);
    if (building === "market" && home.partners.length > 0) {
      // The roads of the others lead somewhere else now.
      const answer = await ask("/api/world");
      if (answer.ok) setNeighbours(answer.data.neighbours as Neighbour[]);
    }
    return true;
  }

  /** Goes to another realm, or back home. Everything there looks different, so the page begins anew. */
  async function move(goal: RealmId): Promise<boolean> {
    if (!(await send({ action: "move", realm: goal }))) return false;
    if (goal !== "home") {
      sounds.play([{ type: "opened" }]);
      store(ARRIVING, { realm: goal, at: Date.now() });
    }
    setIsTurning(true);
    window.setTimeout(() => window.location.reload(), DARK);
    return true;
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
    sounds.play([{ type: "won" }]);
    setOpen(null);
    const scene = sceneRef.current;
    const { home: latest, neighbours: around } = answer.data as unknown as { home: Home; neighbours: Neighbour[] };
    scene?.show(latest, around);
    // One goes along with the first wagon. Whoever has seen that sees it leave from above.
    if (takeFilm("trade", id) && scene?.showTrade(id, starOf(latest), openMap)) return;
    openMap();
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

  /** Goes out on foot. Whoever has no figure yet dresses one first. */
  function enter(look: Look | null = home.look) {
    sounds.unlock();
    if (!look) {
      setOpen({ what: "wardrobe", enter: true });
      return;
    }
    setOpen(null);
    // Guests wait at home.
    sceneRef.current?.startWalk(home.name, look, TOOLS[realm], visitors > 0);
    setWalking(true);
  }

  /** Walks into the mine, where the lift goes down into the cave, or into the shooting range and up to the ski jump. */
  function goThrough(through: DoorId) {
    sounds.unlock();
    sounds.play([{ type: "opened" }]);
    setOpen(null);
    setLeaving({ through, isInside: false });
    // What is needed there can come in while the figure walks.
    void (through === "mine" ? import("@/components/cave/cave-view") : import("@/components/malinka/malinka-view"));
    sceneRef.current?.enter(through, home.name, home.look ?? randomLook(home.id), TOOLS[realm], () => {
      setLeaving({ through, isInside: true });
      window.setTimeout(() => {
        sounds.handOver();
        router.push(BEHIND[through]);
      }, DARK);
    });
  }

  function jump(village: number) {
    setOpen(null);
    sceneRef.current?.jumpTo(village);
    rememberJump();
    sounds.play([{ type: "jumped" }]);
  }

  function attack(id: AttackId) {
    sounds.unlock();
    sounds.play([{ type: id }]);
    sceneRef.current?.attack(id, link.figures(0));
    link.attack(id);
  }

  /** From above, with the card of the barracks open. */
  function openBarracks() {
    rise();
    sceneRef.current?.goHome();
    const barracks = home.village.find(({ building }) => building === GATES.arena);
    setOpen(barracks ? { what: "card", plot: barracks.plot } : null);
  }

  async function dress(look: Look, goesOut: boolean) {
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
    if (goesOut) enter(look);
  }

  function rise() {
    link.leave();
    sceneRef.current?.endWalk();
    setWalking(false);
  }

  const hurry = useCallback(
    (isHurried: boolean) => {
      sounds.unlock();
      if (sceneRef.current) sceneRef.current.isHurried = isHurried;
    },
    [sounds]
  );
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
  const waiting = site?.building === "market" ? inMarket : (site?.gathered ?? 0);
  const partners = home.partners.flatMap((id) => neighbours.find((item) => item.id === id)?.name ?? []);
  const neighbour = open?.what === "village" ? neighbours.find(({ id }) => id === open.id) : undefined;
  const free = freePlot(home.village);
  const atHome = looking === home.id;
  const visited = neighbours.find(({ id }) => id === looking);
  const place = atHome ? home.name : (visited?.name ?? null);
  const barracks = gateFloor(home.village, "arena");
  /** On the way through a door or in a film there is nothing to press. */
  const isAway = leaving !== null || film !== null;

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <div ref={stageRef} className="absolute inset-0 touch-none overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <canvas ref={labelsRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        {failed && (
          <p className="absolute inset-x-0 top-1/3 px-6 text-center text-base text-ink">{pl.game.noGraphics}</p>
        )}
      </div>

      {film && <FilmFrame film={film} onHurry={hurry} />}

      {walking && !isAway && (
        <WalkControls
          place={place}
          onStick={push}
          onAct={act}
          onEmote={emote}
          onDress={() => setOpen({ what: "wardrobe", enter: false })}
          onJump={() => setOpen({ what: "travel", places: sceneRef.current?.destinations(link.figures(0)) ?? [] })}
          onLeave={rise}
          attacks={
            realm === "arena" ? (
              <AttackButtons
                barracks={barracks}
                isGhost={isGhost}
                onAttack={attack}
                onLocked={(id) => setOpen({ what: "locked", attack: id })}
              />
            ) : undefined
          }
        />
      )}

      {door && !isAway && open === null && (
        <button
          type="button"
          aria-label={door === "mine" ? pl.cave.goDown : pl.malinka.enter}
          onClick={() => goThrough(door)}
          className="absolute inset-x-0 mx-auto bottom-[calc(max(1rem,env(safe-area-inset-bottom))+13.5rem)] short:bottom-4 z-20 w-40 h-20 rounded-3xl bg-sage text-paper shadow-card inline-flex items-center justify-center gap-2 active:scale-95 transition-transform"
        >
          {door === "mine" ? <Pickaxe className="w-11 h-11" /> : <Target className="w-11 h-11" />}
          {door === "mine" ? <ChevronsDown className="w-11 h-11 animate-bounce" /> : <ChevronsUp className="w-11 h-11 animate-bounce" />}
        </button>
      )}
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-40 transition-opacity duration-300 pointer-events-none ${leaving?.through === "range" ? "bg-white" : "bg-shade"} ${leaving?.isInside || isTurning ? "opacity-100" : "opacity-0"}`}
      />

      {!walking && !isAway && (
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
            onEnter={() => enter()}
            onZoom={(factor) => sceneRef.current?.glide(factor)}
          />
        </>
      )}

      {!isAway && <WhoPlaysButton count={playing.count} onOpen={() => setOpen({ what: "players" })} />}
      {!film && (
        <WhoPlaysList
          {...playing}
          own={home.id}
          realm={realm}
          onShow={(person) => void showPlayer(person)}
          onInvite={() => setOpen({ what: "invite" })}
        />
      )}
      {realm === "arena" && !film && <BoardButton board={board} onOpen={() => setOpen({ what: "board" })} />}
      {realm === "arena" && board && !film && <BoardSide board={board} own={home.id} />}
      {realm === "palace" && !film && <BallNotice others={kin.length} walking={walking} onOpen={() => setOpen({ what: "ball" })} />}

      {open?.what === "board" && <BoardSheet board={board} own={home.id} onClose={() => setOpen(null)} />}
      {open?.what === "ball" && (
        <BallSheet others={kin.length} onInvite={() => setOpen({ what: "invite" })} onClose={() => setOpen(null)} />
      )}
      {open?.what === "realm" && (
        <RealmPanel realm={open.realm} current={realm} onMove={move} onClose={() => setOpen(null)} />
      )}
      {open?.what === "locked" && (
        <LockedAttack attack={open.attack} barracks={barracks} onBarracks={openBarracks} onClose={() => setOpen(null)} />
      )}
      {open?.what === "travel" && (
        <TravelSheet places={open.places} own={home.id} onJump={jump} onClose={() => setOpen(null)} />
      )}
      {open?.what === "players" && (
        <WhoPlaysSheet
          {...playing}
          own={home.id}
          realm={realm}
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
          waiting={waiting}
          bricks={wallet.bricks}
          partners={partners}
          onClose={() => setOpen(null)}
          onLay={(bricks) => void lay(open.plot, bricks)}
          onCollect={() => void collect(open.plot)}
          onChange={() => setOpen({ what: "picker", plot: open.plot })}
          onEnter={() => setOpen({ what: "brickworks", plot: open.plot })}
          onDoor={goThrough}
          onFindPartner={openMap}
          onRealm={(behind) => setOpen({ what: "realm", realm: behind })}
          onSell={() => setOpen({ what: "sell", plot: open.plot })}
        />
      )}
      {open?.what === "sell" && site && (
        <SellPanel
          site={site}
          waiting={waiting}
          partners={partners}
          realm={realm}
          onSell={() => sell(site)}
          onKeep={() => setOpen({ what: "card", plot: open.plot })}
          onClose={() => setOpen(null)}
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
      {ball && (
        <BallView
          ball={ball}
          link={link}
          name={home.name}
          look={home.look ?? randomLook(home.id)}
          sounds={sounds}
          muted={muted}
          onMuted={toggleMuted}
          onLeave={() => {
            link.endBall();
            setBall(null);
          }}
        />
      )}
      {home.gifts > 0 && open?.what !== "brickworks" && !ball && !film && <GiftPanel gifts={home.gifts} onOpen={() => void unwrap()} />}
    </div>
  );
}
