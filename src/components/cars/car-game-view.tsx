"use client";

import { useCallback, useState } from "react";
import {
  ArrowDown,
  Banknote,
  CarFront,
  Flag,
  MoveHorizontal,
  Pointer,
  Trophy,
  Wrench,
} from "lucide-react";
import { CarStage, reportOf, type RideReport } from "@/components/cars/car-stage";
import { SlingshotIcon } from "@/components/shared/game-icons";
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
  grouped,
  useGameScreen,
  type Currency,
  type Icon,
  type Screen,
} from "@/components/shared/game-ui";
import { useGameSurface } from "@/components/shared/use-game-surface";
import { useGames, type Player } from "@/components/shared/use-games";
import { usePresence } from "@/components/shared/use-presence";
import { useSounds } from "@/components/shared/use-sounds";
import { pl } from "@/i18n/pl";
import { createRide, placeOfRide, ridePay, type RideOptions, type RidePay } from "@/lib/car-game";
import type { CarProgress } from "@/lib/car-progress";
import { CAR_UPGRADES, NO_CAR_UPGRADES, carUpgradePrice, moneyFactor, type CarUpgradeId } from "@/lib/car-upgrades";

const UPGRADE_ICONS: Record<CarUpgradeId, Icon> = { car: CarFront, sling: SlingshotIcon, money: Banknote };
const MONEY: Currency = { icon: Banknote, label: pl.game.cars.money, tone: "text-sage" };

function rideOptions(progress: CarProgress): RideOptions {
  return {
    place: placeOfRide(progress.rides),
    upgrades: progress.upgrades,
    best: progress.best,
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

/** The game with the cars shot from a slingshot, on the whole screen. */
export function CarGameView({ player }: { player: Player }) {
  const text = pl.game.cars;
  const { games, play } = useGames(player);
  const { cars: progress, wallet } = games;
  const [pay, setPay] = useState<RidePay>(() => ridePay(0, 0, NO_CAR_UPGRADES));
  const [options, setOptions] = useState<RideOptions>(() => rideOptions(progress));
  const [report, setReport] = useState<RideReport>(() => reportOf(createRide(options)));
  const [screen, setScreen] = useGameScreen();
  const { sounds, muted, toggleMuted } = useSounds();
  useGameSurface();
  usePresence();

  const prepare = useCallback(
    (nextScreen: Screen, from: CarProgress) => {
      const next = rideOptions(from);
      setOptions(next);
      setReport(reportOf(createRide(next)));
      setScreen(nextScreen);
    },
    [setScreen]
  );

  const start = useCallback(() => {
    sounds.unlock();
    setScreen("playing");
  }, [sounds, setScreen]);

  const finish = useCallback(
    (metres: number, collected: number) => {
      setPay(ridePay(metres, collected, progress.upgrades));
      play({ game: "cars", action: "finish", metres, collected });
      setScreen(metres > progress.best ? "won" : "lost");
    },
    [play, progress, setScreen]
  );

  function playNext() {
    sounds.unlock();
    prepare("playing", progress);
  }

  function buy(upgrade: CarUpgradeId) {
    const done = play({ game: "cars", action: "buy", upgrade });
    if (!done) return;
    sounds.unlock();
    sounds.play([{ type: "power" }]);
    // In the menu the car in the slingshot is the one to play with, so it gets the upgrade at once.
    if (screen === "menu") prepare("menu", done.state.cars);
  }

  const shop = (
    <Shop
      money={progress.money}
      currency={MONEY}
      items={CAR_UPGRADES.map((id) => ({
        id,
        icon: UPGRADE_ICONS[id],
        label: text.upgrades[id],
        owned: progress.upgrades[id],
        price: carUpgradePrice(id, progress.upgrades[id]),
        next: id === "money" ? `×${moneyFactor(progress.upgrades.money + 1)}` : undefined,
      }))}
      onBuy={buy}
    />
  );
  const record = screen === "won";

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <CarStage
        options={options}
        running={screen === "playing"}
        sounds={sounds}
        onReport={setReport}
        onEnd={finish}
      />

      <GameHeader
        progress={progress.best > 0 ? Math.min(100, Math.round((report.metres / progress.best) * 100)) : 0}
        muted={muted}
        playing={screen === "playing"}
        onMute={toggleMuted}
        onPause={() => setScreen("paused")}
      >
        <Counter icon={Flag} label={text.metres} value={report.metres} />
        <Counter icon={Banknote} label={text.notes} value={report.collected} tone="text-sage" />
        <Counter icon={Trophy} label={text.best} value={progress.best} tone="text-brass" />
      </GameHeader>

      {screen === "playing" && report.waiting && (
        <div
          role="img"
          aria-label={text.launch}
          className="absolute inset-x-0 bottom-0 z-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center pointer-events-none"
        >
          <span className="w-20 h-20 rounded-full bg-terracotta text-paper inline-flex items-center justify-center shadow-card animate-bounce">
            <Pointer className="w-11 h-11" />
          </span>
        </div>
      )}

      {screen === "menu" && (
        <Panel label={text.title}>
          <PictureHints
            hints={[
              {
                from: (
                  <span className="inline-flex items-center">
                    <Pointer className="w-7 h-7" />
                    <ArrowDown className="w-4 h-4" />
                  </span>
                ),
                to: <SlingshotIcon className="w-7 h-7 text-terracotta" />,
              },
              { from: <MoveHorizontal className="w-7 h-7" />, to: <CarFront className="w-7 h-7 text-terracotta" /> },
              { from: <Flag className="w-7 h-7" />, to: <Banknote className="w-7 h-7 text-sage" /> },
              { from: <Banknote className="w-7 h-7 text-sage" />, to: <Wrench className="w-7 h-7 text-brass" /> },
            ]}
          />
          <PlayButton label={text.ride} onClick={start} />
          {shop}
          <SideDoors bricks={wallet.bricks} />
        </Panel>
      )}

      {screen === "paused" && (
        <PausePanel bricks={wallet.bricks} onResume={start} onRestart={() => prepare("menu", progress)} />
      )}

      {(screen === "won" || screen === "lost") && (
        <Panel label={record ? text.record : text.finished}>
          <ResultPicture
            won={record}
            otherwise={Flag}
            reward={{ gold: pay.money, bricks: pay.bricks }}
            currency={MONEY}
          >
            <p className="text-4xl tabular-nums" aria-label={`${text.metres}: ${report.metres}`}>
              {grouped(report.metres)} m
            </p>
            {pay.factor > 1 && (
              <p className="text-lg text-ink-muted tabular-nums" aria-hidden="true">
                {grouped(pay.base)} × {pay.factor}
              </p>
            )}
          </ResultPicture>
          {shop}
          <PlayButton label={text.rideAgain} onClick={playNext} />
          <SideDoors bricks={wallet.bricks} />
        </Panel>
      )}
    </div>
  );
}
