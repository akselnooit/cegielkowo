"use client";

import { useCallback, useState } from "react";
import {
  Apple,
  ArrowLeftRight,
  ChevronsRight,
  Crown,
  Eye,
  Heart,
  HeartCrack,
  Magnet,
  Mountain,
  Rabbit,
  Sparkles,
  Utensils,
  Worm,
  Zap,
} from "lucide-react";
import {
  Counter,
  GameHeader,
  Panel,
  PausePanel,
  PictureHints,
  PlayButton,
  ResultPicture,
  Shop,
  SideDoors,
  SkinDoor,
  useGameScreen,
  type Icon,
  type Screen,
} from "@/components/shared/game-ui";
import { Mates } from "@/components/shared/mates";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { useTogether } from "@/components/shared/use-together";
import { SkinShop } from "@/components/skins/skin-shop";
import { PowerQueue, SnakeStage, reportOf, type SnakeReport } from "@/components/snakes/snake-stage";
import { pl } from "@/i18n/pl";
import {
  HUNT_SECONDS,
  LIVES,
  POWERS,
  createRound,
  type PowerId,
  type RoundOptions,
} from "@/lib/snake-game";
import type { SnakeProgress } from "@/lib/snake-progress";
import { SNAKE_UPGRADES, type SnakeUpgradeId } from "@/lib/snake-upgrades";
import { nextCourse } from "@/lib/together";
import { EMPTY_WALLET, upgradePrice, type Reward } from "@/lib/wallet";

const POWER_ICONS: Record<PowerId, Icon> = {
  pierce: ChevronsRight,
  swap: ArrowLeftRight,
  hypnosis: Eye,
  magnet: Magnet,
  speed: Zap,
};
const UPGRADE_ICONS: Record<SnakeUpgradeId, Icon> = { speed: Rabbit, start: Worm, reach: Magnet };

type Hunt = RoundOptions & { course: number; place: number };

function anyNumber(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function roundOptions(progress: SnakeProgress, course: number, place = 0): Hunt {
  return { level: progress.level, upgrades: progress.upgrades, seed: anyNumber(), course, place };
}

function PowerBar({ report, onUse }: { report: SnakeReport; onUse: (power: PowerId) => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center gap-2 pointer-events-none">
      {POWERS.map((power) => {
        const Picture = POWER_ICONS[power];
        const { held, usable, left } = report.powers[power];
        return (
          <button
            key={power}
            type="button"
            disabled={!usable}
            aria-label={`${pl.game.snakes.powers[power]}: ${held}`}
            onClick={() => onUse(power)}
            className={`pointer-events-auto relative flex-1 max-w-20 h-16 rounded-xl border flex items-center justify-center overflow-hidden transition-colors ${
              left > 0
                ? "bg-sage-soft border-sage text-ink"
                : usable
                  ? "bg-terracotta border-terracotta text-paper"
                  : "bg-paper-elevated/70 border-line text-ink-subtle"
            }`}
          >
            <Picture className="w-9 h-9" />
            {held > 1 && (
              <span className="absolute top-0.5 right-1.5 text-sm font-semibold tabular-nums">{held}</span>
            )}
            {left > 0 && (
              <span className="absolute bottom-0 left-0 h-1.5 bg-sage" style={{ width: `${left * 10}%` }} />
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The game with the hungry snakes, on the whole screen. */
export function SnakeGameView({ player }: { player: Player }) {
  const text = pl.game.snakes;
  const state = useGames(player);
  const { games, play } = state;
  const { snakes: progress, wallet, closet } = games;
  const [reward, setReward] = useState<Reward>(EMPTY_WALLET);
  const [options, setOptions] = useState<Hunt>(() => roundOptions(progress, anyNumber()));
  const [report, setReport] = useState<SnakeReport>(() => reportOf(createRound(options)));
  const [screen, setScreen] = useGameScreen();
  const { sounds, muted, toggleMuted } = useSounds();
  const [powers] = useState(() => new PowerQueue());
  const [dressing, setDressing] = useState(false);
  useGameSurface();
  usePresence();

  const prepare = useCallback(
    (nextScreen: Screen, from: SnakeProgress, course: number, place: number) => {
      const next = roundOptions(from, course, place);
      setOptions(next);
      setReport(reportOf(createRound(next)));
      setScreen(nextScreen);
    },
    [setScreen]
  );
  const { link, mates } = useTogether("snakes", ({ course, place }) => {
    // Whoever has not begun yet moves to the meadow of the others, to a place beside them.
    const theirs = course ?? options.course;
    if (screen !== "menu" || (theirs === options.course && place === options.place)) return;
    prepare("menu", progress, theirs, place);
  });

  function prepareNext(nextScreen: Screen) {
    prepare(nextScreen, progress, nextCourse(options.course, link.courses), link.you?.place ?? 0);
  }

  const start = useCallback(() => {
    sounds.unlock();
    setScreen("playing");
  }, [sounds, setScreen]);

  const finish = useCallback(
    (won: boolean, points: number, seconds: number) => {
      const done = play({ game: "snakes", action: "finish", level: options.level, won, points, seconds });
      if (done) setReward(done.reward);
      setScreen(won ? "won" : "lost");
    },
    [play, options.level, setScreen]
  );

  function playNext() {
    sounds.unlock();
    prepareNext("playing");
  }

  function buy(upgrade: SnakeUpgradeId) {
    const done = play({ game: "snakes", action: "buy", upgrade });
    if (!done) return;
    sounds.unlock();
    sounds.play([{ type: "power" }]);
    // In the menu the snake on the meadow is the one to play with, so it gets the upgrade at once.
    if (screen === "menu") prepare("menu", done.state.snakes, options.course, options.place);
  }

  const shop = (
    <Shop
      money={wallet.gold}
      items={SNAKE_UPGRADES.map((id) => ({
        id,
        icon: UPGRADE_ICONS[id],
        label: text.upgrades[id],
        owned: progress.upgrades[id],
        price: upgradePrice(progress.upgrades[id]),
      }))}
      onBuy={buy}
    />
  );
  const door = <SkinDoor skin={closet.worn.snake} label={pl.skins.titles.snake} onOpen={() => setDressing(true)} />;
  const timeGone = Math.round(((HUNT_SECONDS - report.bossIn) / HUNT_SECONDS) * 100);
  const bossTone = report.ready ? "text-sage" : "text-terracotta";
  const number = "px-2 rounded-full text-paper text-base font-semibold leading-7";

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <SnakeStage
        options={options}
        skin={closet.worn.snake}
        link={link}
        running={screen === "playing"}
        sounds={sounds}
        powers={powers}
        onReport={setReport}
        onEnd={finish}
      />

      <GameHeader
        progress={timeGone}
        muted={muted}
        playing={screen === "playing"}
        onMute={toggleMuted}
        onPause={() => setScreen("paused")}
      >
        <span className="inline-flex items-center gap-0.5" aria-label={`${text.lives}: ${report.lives}`}>
          {Array.from({ length: LIVES }, (_, i) => (
            <Heart
              key={i}
              className={`w-5 h-5 ${i < report.lives ? "fill-current text-terracotta" : "text-line-strong"}`}
            />
          ))}
        </span>
        <Counter icon={Worm} label={text.points} value={report.points} tone="text-terracotta" />
        <span
          className={`inline-flex items-center gap-1 ${bossTone}`}
          aria-label={`${text.boss}: ${report.bossNeeds}. ${report.ready ? text.bossReady : text.bossTooBig}`}
        >
          <Crown className="w-5 h-5" />
          {report.bossNeeds}
        </span>
      </GameHeader>

      <Mates mates={mates} icon={Worm} label={text.points} />

      {screen === "playing" && !report.isDuel && <PowerBar report={report} onUse={(power) => powers.push(power)} />}

      {screen === "menu" && (
        <Panel label={text.title}>
          <PictureHints
            hints={[
              { from: <Apple className="w-7 h-7 text-terracotta" />, to: <Worm className="w-7 h-7" /> },
              {
                from: <span className={`${number} bg-sage`}>3</span>,
                to: <Utensils className="w-7 h-7 text-sage" />,
              },
              {
                from: <span className={`${number} bg-terracotta`}>9</span>,
                to: <HeartCrack className="w-7 h-7 text-terracotta" />,
              },
              {
                from: <span className={`${number} bg-sage`}>{report.bossNeeds}</span>,
                to: <Crown className="w-7 h-7 text-sage" />,
              },
              { from: <Mountain className="w-7 h-7" />, to: <Sparkles className="w-7 h-7 text-brass" /> },
            ]}
          />
          <PlayButton label={pl.game.playLevel} level={progress.level} onClick={start} />
          {door}
          {shop}
          <SideDoors bricks={wallet.bricks} />
        </Panel>
      )}

      {screen === "paused" && (
        <PausePanel bricks={wallet.bricks} onResume={start} onRestart={() => prepareNext("menu")} />
      )}

      {(screen === "won" || screen === "lost") && (
        <Panel label={screen === "won" ? pl.game.won : pl.game.lost}>
          <ResultPicture won={screen === "won"} reward={reward}>
            <div className="flex items-center justify-center gap-3 text-3xl font-semibold tabular-nums text-ink">
              <span className="inline-flex items-center gap-1.5" aria-label={`${text.points}: ${report.points}`}>
                <Worm className="w-8 h-8 text-terracotta" />
                {report.points}
              </span>
              <span className="text-ink-subtle" aria-hidden="true">
                {report.points > report.bossNeeds ? ">" : report.ready ? "=" : "<"}
              </span>
              <span className={`inline-flex items-center gap-1.5 ${bossTone}`} aria-label={`${text.boss}: ${report.bossNeeds}`}>
                <Crown className="w-8 h-8" />
                {report.bossNeeds}
              </span>
            </div>
          </ResultPicture>
          {door}
          {shop}
          <PlayButton
            label={screen === "won" ? pl.game.playLevel : pl.game.tryAgain}
            level={progress.level}
            again={screen === "lost"}
            onClick={playNext}
          />
          <SideDoors bricks={wallet.bricks} />
        </Panel>
      )}

      {dressing && (
        <SkinShop
          kind="snake"
          games={state}
          sounds={sounds}
          onChanged={() => link.reopen()}
          onClose={() => setDressing(false)}
        />
      )}
    </div>
  );
}
