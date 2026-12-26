"use client";

import { useCallback, useState } from "react";
import { Flag, Hand, MoveHorizontal, Shield, Smile, Sparkles, UserPlus, Users } from "lucide-react";
import { BlasterIcon, BowIcon } from "@/components/shared/game-icons";
import { LaneStage, type StageReport, type StageResult } from "@/components/creatures/lane-stage";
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
  StartOver,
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
import { pl } from "@/i18n/pl";
import type { LevelOptions, WeaponId } from "@/lib/lane-game";
import type { LaneProgress } from "@/lib/lane-progress";
import { ARMY_UPGRADES, extraSoldiers, type ArmyUpgradeId } from "@/lib/lane-upgrades";
import { EMPTY_WALLET, upgradePrice, type Reward } from "@/lib/wallet";

const WEAPON_ICONS: Record<WeaponId, Icon> = { bow: BowIcon, blaster: BlasterIcon };
const UPGRADE_ICONS: Record<ArmyUpgradeId, Icon> = {
  power: Sparkles,
  soldiers: UserPlus,
  shield: Shield,
};

function levelOptions(progress: LaneProgress): LevelOptions {
  return {
    level: progress.level,
    squad: progress.squad,
    weapon: progress.weapon,
    upgrades: progress.upgrades,
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

function firstReport(progress: LaneProgress): StageReport {
  return {
    squad: progress.squad + extraSoldiers(progress.upgrades.soldiers, progress.squad),
    tamed: 0,
    progress: 0,
  };
}

/** The game with the creatures on three lanes, on the whole screen. */
export function LaneGameView({ player }: { player: Player }) {
  const text = pl.game.creatures;
  const state = useGames(player);
  const { games, play } = state;
  const { creatures: progress, wallet, closet } = games;
  const [reward, setReward] = useState<Reward>(EMPTY_WALLET);
  const [options, setOptions] = useState<LevelOptions>(() => levelOptions(progress));
  const [screen, setScreen] = useGameScreen();
  const [report, setReport] = useState<StageReport>(() => firstReport(progress));
  const { sounds, muted, toggleMuted } = useSounds();
  const { link, mates } = useTogether("creatures");
  const [dressing, setDressing] = useState(false);
  useGameSurface();
  usePresence();

  /** Puts a level on the stage; the screen decides whether it is already moving. */
  const prepare = useCallback(
    (next: LaneProgress, nextScreen: Screen) => {
      setOptions(levelOptions(next));
      setReport(firstReport(next));
      setScreen(nextScreen);
    },
    [setScreen]
  );

  const start = useCallback(() => {
    sounds.unlock();
    setScreen("playing");
  }, [sounds, setScreen]);

  const finish = useCallback(
    ({ won, progress: reached, tamed, staying, squad }: StageResult) => {
      const done = play({
        game: "creatures",
        action: "finish",
        level: options.level,
        won,
        reached: reached / 100,
        tamed,
        staying,
      });
      if (done) setReward(done.reward);
      setReport({ squad, tamed, progress: reached });
      setScreen(won ? "won" : "lost");
    },
    [play, options.level, setScreen]
  );

  function playNext() {
    sounds.unlock();
    prepare(progress, "playing");
  }

  function buy(upgrade: ArmyUpgradeId) {
    const done = play({ game: "creatures", action: "buy", upgrade });
    if (!done) return;
    sounds.unlock();
    sounds.play([{ type: "power" }]);
    // In the menu the squad on the field is the one to play with, so it gets the upgrade at once.
    if (screen === "menu") prepare(done.state.creatures, "menu");
  }

  function choose(weapon: WeaponId) {
    const done = play({ game: "creatures", action: "weapon", weapon });
    if (done) prepare(done.state.creatures, "menu");
  }

  function beginAgain() {
    const done = play({ game: "creatures", action: "restart" });
    if (done) prepare(done.state.creatures, "menu");
  }

  const shop = (
    <Shop
      money={wallet.gold}
      items={ARMY_UPGRADES.map((id) => ({
        id,
        icon: UPGRADE_ICONS[id],
        label: text.upgrades[id],
        owned: progress.upgrades[id],
        price: upgradePrice(progress.upgrades[id]),
      }))}
      onBuy={buy}
    />
  );
  const door = <SkinDoor skin={closet.worn.squad} label={pl.skins.titles.squad} onOpen={() => setDressing(true)} />;
  const tile = "px-1.5 rounded bg-sage text-paper text-base font-semibold leading-7";

  return (
    <div className="fixed inset-0 z-50 bg-paper text-ink">
      <LaneStage
        options={options}
        skin={closet.worn.squad}
        link={link}
        running={screen === "playing"}
        sounds={sounds}
        onReport={setReport}
        onEnd={finish}
      />

      <GameHeader
        progress={report.progress}
        muted={muted}
        playing={screen === "playing"}
        onMute={toggleMuted}
        onPause={() => setScreen("paused")}
      >
        <Counter icon={Flag} label={pl.game.level} value={options.level} />
        <Counter icon={Users} label={text.squad} value={report.squad} tone="text-terracotta" />
        <Counter icon={Smile} label={text.tamed} value={report.tamed} tone="text-sage" />
      </GameHeader>

      <Mates mates={mates} icon={Users} label={text.squad} />

      {screen === "menu" && (
        <Panel label={text.title}>
          <PictureHints
            hints={[
              { from: <Hand className="w-7 h-7" />, to: <MoveHorizontal className="w-7 h-7" /> },
              { from: <span className={tile}>+1</span>, to: <UserPlus className="w-7 h-7 text-terracotta" /> },
              {
                from: <Users className="w-7 h-7 text-brass" />,
                to: <Users className="w-7 h-7 text-terracotta" />,
              },
              {
                from: <Sparkles className="w-7 h-7 text-brass" />,
                to: <Smile className="w-7 h-7 text-sage" />,
              },
            ]}
          />
          <div role="radiogroup" aria-label={text.chooseWeapon} className="grid grid-cols-2 gap-2">
            {(["bow", "blaster"] as const).map((weapon) => {
              const chosen = progress.weapon === weapon;
              const Picture = WEAPON_ICONS[weapon];
              return (
                <button
                  key={weapon}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={text.weapons[weapon]}
                  onClick={() => choose(weapon)}
                  className={`h-20 rounded-xl border-2 inline-flex items-center justify-center transition-colors ${
                    chosen
                      ? "bg-terracotta-soft border-terracotta text-terracotta"
                      : "bg-paper-elevated border-line text-ink-subtle"
                  }`}
                >
                  <Picture className="w-12 h-12" />
                </button>
              );
            })}
          </div>
          <PlayButton label={pl.game.playLevel} level={progress.level} onClick={start} />
          {door}
          {shop}
          <SideDoors bricks={wallet.bricks} />
          {progress.level > 1 && <StartOver onConfirm={beginAgain} />}
        </Panel>
      )}

      {screen === "paused" && (
        <PausePanel bricks={wallet.bricks} onResume={start} onRestart={() => prepare(progress, "menu")} />
      )}

      {(screen === "won" || screen === "lost") && (
        <Panel label={screen === "won" ? pl.game.won : pl.game.lost}>
          <ResultPicture won={screen === "won"} reward={reward} />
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
          kind="squad"
          games={state}
          sounds={sounds}
          onChanged={() => link.reopen()}
          onClose={() => setDressing(false)}
        />
      )}
    </div>
  );
}
