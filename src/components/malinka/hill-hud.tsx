"use client";

import { ArrowBigDown, ArrowBigUp, ArrowLeftRight, ChevronLeft, ChevronRight, ChevronsDown, CloudOff, Flame, Hand, HardHat, Megaphone, RotateCw, Settings, ShieldAlert, ShoppingCart, Sparkles, Star, Wrench, X, ZoomIn } from "lucide-react";
import type { Crew, Mate } from "@/components/malinka/hill-crew";
import type { HillReport } from "@/components/malinka/hill-game";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import { AimSign, CannonSign, JacketSign, LauncherPicture, SideSign, SnowballSign, SnowmanSign, ThrownSnowball, WhoSign } from "@/components/malinka/hill-pictures";
import type { Icon } from "@/components/shared/game-ui";
import { pl } from "@/i18n/pl";
import { ARMS, isArm, isThrow, type ArmId, type Held } from "@/lib/malinka-arms";
import { SIGNALS, sideTeam, type SignalId, type Team } from "@/lib/malinka-match";
import type { LauncherSkin } from "@/lib/skins";

const text = pl.malinka;
/** Dark and a little transparent, so that white letters can be read on snow. */
const dark = "bg-shade/60 text-white";
const round = `pointer-events-auto shrink-0 rounded-full inline-flex items-center justify-center active:scale-90 transition-transform ${dark}`;

export const clockOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Five signs for a team: a robot or a person, and a snowman for everybody who is out. */
function Five({ mates, team, warm }: { mates: readonly Mate[]; team: Team; warm: readonly boolean[] }) {
  return (
    <span className={`flex gap-[3px] ${team === 0 ? "" : "flex-row-reverse"}`}>
      {mates
        .filter((mate) => mate.team === team)
        .map(({ who, person, isYou }) => (
          <span
            key={who}
            className={`w-[0.95rem] sm:w-[1.05rem] h-6 short:h-5 rounded-[5px] inline-flex items-center justify-center text-white ${isYou ? "ring-2 ring-white" : ""} ${warm[who] ? "" : "opacity-45"}`}
            style={{ background: warm[who] ? TEAM_CSS[team] : "#5b6675" }}
          >
            {warm[who] ? <WhoSign isRobot={person === null} className="w-3 h-3" /> : <SnowmanSign className="w-3 h-3" />}
          </span>
        ))}
    </span>
  );
}

/** The rounds of both teams, the time, and who is still in the game. A touch opens the table. */
export function ScoreBar({ report, crew, onOpen }: { report: HillReport; crew: Crew; onOpen: () => void }) {
  const { wins, seconds, phase, attackers, warm, round: number } = report;
  const isHurry = phase === "planted" || (phase === "playing" && seconds <= 10);
  const standing = (team: Team) => crew.mates.filter((mate) => mate.team === team && warm[mate.who]).length;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${text.table.title}. ${text.teams[0]}: ${wins[0]}, ${text.teams[1]}: ${wins[1]}. ${text.banners.round} ${number}. ${text.hud.time}: ${clockOf(seconds)}. ${text.hud.standing}: ${standing(0)} : ${standing(1)}`}
      className={`pointer-events-auto rounded-2xl px-1.5 sm:px-2 py-1.5 short:py-1 inline-flex items-center gap-1.5 sm:gap-2 ${dark}`}
    >
      <Five mates={crew.mates} team={0} warm={warm} />
      <span className="flex flex-col items-center leading-none">
        <span className="flex items-center gap-1.5 text-xl short:text-lg font-bold tabular-nums">
          <span style={{ color: "#9cc9ff" }}>{wins[0]}</span>
          <span className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-lg short:text-base ${isHurry ? "bg-[#d9341f] text-white" : "bg-white/15"}`}>
            {phase === "planted" && <CannonSign className="w-4 h-4" />}
            {clockOf(seconds)}
          </span>
          <span style={{ color: "#ffbe85" }}>{wins[1]}</span>
        </span>
        <span className="mt-1 flex items-center justify-between w-full px-0.5 text-white/85">
          <SideSign side={sideTeam(attackers, 0)} className="w-3.5 h-3.5" />
          <span className="text-[0.6875rem] font-semibold tabular-nums">{number > 0 ? `${number}` : ""}</span>
          <SideSign side={sideTeam(attackers, 1)} className="w-3.5 h-3.5" />
        </span>
      </span>
      <Five mates={crew.mates} team={1} warm={warm} />
    </button>
  );
}

/** The warmth that is left, and what one wears against the cold. */
export function Vitals({ report }: { report: HillReport }) {
  const { warmth, jacket, helmet, wrench } = report;
  const isCold = warmth <= 30;
  return (
    <div
      className={`shrink-0 h-10 px-3 short:px-2.5 rounded-2xl inline-flex items-center gap-2 short:gap-1.5 text-xl font-bold tabular-nums ${dark}`}
      role="group"
      aria-label={`${text.hud.warmth}: ${warmth}. ${text.hud.jacket}: ${jacket}${helmet ? `. ${text.goods.helmet}` : ""}${wrench ? `. ${text.goods.wrench}` : ""}`}
    >
      <Flame className={`w-6 h-6 ${isCold ? "text-[#8fd4ff] animate-pulse" : "text-[#ff9b3d] fill-current"}`} />
      <span className={isCold ? "text-[#8fd4ff]" : ""}>{warmth}</span>
      <span className="hidden sm:block short:hidden w-14 h-2 rounded-full bg-white/25 overflow-hidden" aria-hidden="true">
        <span className="block h-full rounded-full transition-[width]" style={{ width: `${warmth}%`, background: isCold ? "#8fd4ff" : "#ff9b3d" }} />
      </span>
      {jacket > 0 && (
        <>
          <JacketSign className="w-5 h-5 text-[#a9dcb4]" />
          <span className="text-lg">{jacket}</span>
        </>
      )}
      {helmet && <HardHat className="w-5 h-5 text-[#ffd98a]" />}
      {wrench && <Wrench className="w-5 h-5" />}
    </div>
  );
}

/** Snowballs in the launcher and in the bag. A touch fills it up. */
export function Ammo({ report, onReload }: { report: HillReport; onReload: () => void }) {
  const { held, long, short, reloading } = report;
  const launcher = held === "long" ? long : held === "short" ? short : null;
  if (!launcher || !isArm(launcher.id)) return <span className="h-10" />;
  const isLow = launcher.loaded <= ARMS[launcher.id].holds * 0.25;
  return (
    <button
      type="button"
      onClick={onReload}
      aria-label={`${text.hud.reload}. ${text.hud.ammo}: ${launcher.loaded}, ${text.hud.spare}: ${launcher.spare}`}
      className={`pointer-events-auto shrink-0 h-10 px-3 short:px-2.5 rounded-2xl inline-flex items-center gap-2 short:gap-1.5 text-xl font-bold tabular-nums ${dark}`}
    >
      {reloading ? <RotateCw className="w-5 h-5 animate-spin" /> : <SnowballSign className="w-5 h-5 text-[#4b6078]" />}
      <span className={isLow ? "text-[#ff8f7d]" : ""}>{launcher.loaded}</span>
      <span className="text-base font-semibold text-white/75">{launcher.spare}</span>
    </button>
  );
}

function Slot({ label, isChosen, onChoose, children, className = "" }: { label: string; isChosen: boolean; onChoose: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isChosen}
      onClick={onChoose}
      className={`pointer-events-auto relative h-12 short:h-11 rounded-xl border-2 inline-flex items-center justify-center transition-colors ${
        isChosen ? "bg-white/90 border-white text-ink" : "bg-shade/45 border-transparent text-white"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** Everything one carries. What is in the hands is bright. */
export function Slots({ report, skin, onTake, onThrow, onLay }: { report: HillReport; skin: LauncherSkin; onTake: (held: Held) => void; onThrow: () => void; onLay: () => void }) {
  const { held, long, short, throws, hasCannon, zone, chance } = report;
  const inHand = isThrow(held) ? held : throws[0];
  return (
    <div role="group" aria-label={text.hud.hands} className="flex gap-1.5 short:gap-1">
      {long && (
        <Slot label={text.goods[long.id as ArmId]} isChosen={held === "long"} onChoose={() => onTake("long")} className="w-[5.25rem] short:w-[4.75rem]">
          <LauncherPicture what={long.id as ArmId} skin={skin} isPlain={held !== "long"} className="w-[4.75rem] short:w-[4.25rem] h-9" />
        </Slot>
      )}
      <Slot label={text.goods[short.id as ArmId]} isChosen={held === "short"} onChoose={() => onTake("short")} className="w-[4.25rem] short:w-14">
        <LauncherPicture what={short.id as ArmId} skin={skin} isPlain={held !== "short"} className="w-16 short:w-[3.25rem] h-8" />
      </Slot>
      <Slot label={text.goods.shovel} isChosen={held === "shovel"} onChoose={() => onTake("shovel")} className="w-14 short:w-12">
        <LauncherPicture what="shovel" skin={skin} isPlain={held !== "shovel"} className="w-12 short:w-10 h-8 -rotate-12" />
      </Slot>
      {inHand && (
        <Slot label={throws.map((what) => text.goods[what]).join(", ")} isChosen={isThrow(held)} onChoose={onThrow} className="w-14 short:w-12">
          <LauncherPicture what={inHand} skin={skin} className="w-12 short:w-10 h-9" />
          {throws.length > 1 && <span className="absolute -right-1 -top-1.5 min-w-5 h-5 rounded-full bg-white text-[0.75rem] font-bold text-[#1c2430] tabular-nums inline-flex items-center justify-center">{throws.length}</span>}
        </Slot>
      )}
      {hasCannon && (
        <Slot label={`${text.goods.cannon}. ${text.hud.lay}`} isChosen={false} onChoose={onLay} className={`w-12 !bg-[#e0700f] ${chance === "plant" || zone === null ? "animate-pulse" : ""}`}>
          <CannonSign className="w-7 h-7" />
        </Slot>
      )}
    </div>
  );
}

function Touch({ label, isOn = false, onPress, onRelease, className, children }: { label: string; isOn?: boolean; onPress: (event: React.PointerEvent) => void; onRelease?: () => void; className: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isOn}
      title={label}
      onPointerDown={onPress}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      // A click without a finger comes from a screen reader or a key.
      onClick={(event) => {
        if (event.detail > 0) return;
        onPress(event as unknown as React.PointerEvent);
        window.setTimeout(() => onRelease?.(), 120);
      }}
      className={`absolute ${round} ${isOn ? "!bg-white/90 !text-[#1c2430]" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

/** The buttons for the right thumb, around the big one. Holding that one also moves the view. */
export function FireButtons({
  report,
  isCrouched,
  onShoot,
  onDrag,
  onJump,
  onCrouch,
  onScope,
}: {
  report: HillReport;
  isCrouched: boolean;
  onShoot: (isPressed: boolean) => void;
  onDrag: (event: PointerEvent) => void;
  onJump: (isPressed: boolean) => void;
  onCrouch: () => void;
  onScope: () => void;
}) {
  const { held, long, scoped } = report;
  const hasScope = held === "long" && long !== null && isArm(long.id) && ARMS[long.id].scope !== undefined;
  const Picture = isThrow(held) ? ThrownSnowball : held === "shovel" ? ChevronsDown : AimSign;
  return (
    <div className="absolute right-[calc(env(safe-area-inset-right)+0.5rem)] bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6.25rem)] short:bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+0.25rem)] w-[11.5rem] h-[10.75rem] pointer-events-none">
      <Touch
        label={text.hud.shoot}
        onPress={(event) => {
          onShoot(true);
          if (event.type === "pointerdown") onDrag(event.nativeEvent);
        }}
        onRelease={() => onShoot(false)}
        className="right-0 bottom-[1.75rem] w-[6rem] h-[6rem] !bg-white/80 !text-[#1c2430] border-4 border-white"
      >
        <Picture className="w-14 h-14" />
      </Touch>
      <Touch label={text.hud.jump} onPress={() => onJump(true)} onRelease={() => onJump(false)} className="right-[6.1rem] bottom-[4.6rem] w-14 h-14">
        <ArrowBigUp className="w-9 h-9" />
      </Touch>
      <Touch label={text.hud.crouch} isOn={isCrouched} onPress={onCrouch} className="right-[5.6rem] bottom-0 w-14 h-14">
        <ArrowBigDown className="w-9 h-9" />
      </Touch>
      {hasScope && (
        <Touch label={text.hud.scope} isOn={scoped} onPress={onScope} className="right-[1.25rem] top-[-0.75rem] w-14 h-14">
          <ZoomIn className="w-8 h-8" />
        </Touch>
      )}
    </div>
  );
}

/** What the hands could do right here, and how far they have got with it. */
export function UseButton({ report, isTouch, onUse }: { report: HillReport; isTouch: boolean; onUse: (isPressed: boolean) => void }) {
  const { chance, work } = report;
  const what = work?.what ?? chance;
  if (!what) return null;
  const Picture = what === "plant" ? CannonSign : what === "disarm" ? Wrench : ArrowLeftRight;
  return (
    <button
      type="button"
      aria-label={text.hud[what]}
      onPointerDown={() => onUse(true)}
      onPointerUp={() => onUse(false)}
      onPointerCancel={() => onUse(false)}
      onClick={(event) => event.detail === 0 && onUse(true)}
      className={`pointer-events-auto relative overflow-hidden h-16 short:h-14 px-5 rounded-2xl inline-flex items-center gap-3 text-xl short:text-lg font-bold text-white shadow-card active:scale-95 transition-transform ${
        what === "swap" ? "bg-shade/75" : "bg-[#d96a0c]"
      }`}
    >
      {work && <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-white/35 transition-[width] duration-150" style={{ width: `${work.share * 100}%` }} />}
      <Picture className={`relative w-9 h-9 short:w-7 short:h-7 ${work ? "" : "animate-bounce"}`} />
      <span className="relative">{text.hud[what]}</span>
      {!isTouch && <Key>E</Key>}
    </button>
  );
}

export function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="relative rounded-md border border-current px-1.5 py-0.5 text-sm font-semibold leading-none opacity-80">{children}</kbd>;
}

/** The way into the shop while everybody is shopping. */
export function ShopDoor({ report, isTouch, onOpen, onSmart }: { report: HillReport; isTouch: boolean; onOpen: () => void; onSmart: () => void }) {
  const big = "pointer-events-auto h-16 short:h-14 px-4 rounded-2xl shadow-card inline-flex items-center gap-2.5 text-lg font-bold active:scale-95 transition-transform";
  return (
    <div className="flex gap-2">
      <button type="button" onClick={onSmart} aria-label={`${text.shop.smart}. ${text.shop.money}: ${report.money}`} className={`${big} bg-sage text-paper`}>
        <Sparkles className="w-7 h-7" />
        {text.shop.smart}
        {!isTouch && <Key>V</Key>}
      </button>
      <button type="button" onClick={onOpen} aria-label={`${text.hud.shop}. ${text.shop.money}: ${report.money}`} className={`${big} bg-paper-elevated text-ink`}>
        <ShoppingCart className="w-7 h-7" />
        <span className="tabular-nums">${report.money}</span>
        {!isTouch && <Key>B</Key>}
      </button>
    </div>
  );
}

const SIGNAL_SIGNS: Record<SignalId, Icon | string> = { a: "A", b: "B", help: ShieldAlert, enemy: AimSign, wait: Hand, thanks: Star };

/** Pictures for the own team; the robots understand them as well. */
export function SignalWheel({ isOpen, onOpen, onSignal }: { isOpen: boolean; onOpen: (isOpen: boolean) => void; onSignal: (what: SignalId) => void }) {
  return (
    <div className="flex items-start gap-1.5">
      <button type="button" aria-label={text.hud.signals} aria-expanded={isOpen} title={text.hud.signals} onClick={() => onOpen(!isOpen)} className={`${round} w-12 h-12`}>
        {isOpen ? <X className="w-7 h-7" /> : <Megaphone className="w-6 h-6" />}
      </button>
      {isOpen && (
        <ul className={`pointer-events-auto grid grid-cols-2 gap-1.5 rounded-2xl p-2 ${dark} !bg-shade/80`}>
          {SIGNALS.map((what) => {
            const Sign = SIGNAL_SIGNS[what];
            return (
              <li key={what}>
                <button type="button" onClick={() => onSignal(what)} className="w-full h-12 pl-2 pr-3 rounded-xl bg-white/10 inline-flex items-center gap-2 text-sm font-semibold text-left active:scale-95 transition-transform">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-white/15 inline-flex items-center justify-center text-lg font-bold">{typeof Sign === "string" ? Sign : <Sign className="w-5 h-5" />}</span>
                  {text.signals[what]}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Whom a snowman looks at, and the way back into the round. */
export function WatchBar({ report, crew, isTouch, onNext, onSteer }: { report: HillReport; crew: Crew; isTouch: boolean; onNext: (by: 1 | -1) => void; onSteer: () => void }) {
  const mate = report.watched && crew.mates[report.watched.who];
  if (!mate || !report.watched) return null;
  const isRobot = mate.person === null;
  return (
    <div className="flex flex-col items-center gap-2">
      {report.watched.canSteer && (
        <button type="button" onClick={onSteer} className="pointer-events-auto h-16 short:h-14 px-5 rounded-2xl bg-sage text-paper shadow-card inline-flex items-center gap-3 text-xl font-bold active:scale-95 transition-transform">
          <WhoSign isRobot className="w-8 h-8" />
          {text.hud.steer}
          {!isTouch && <Key>E</Key>}
        </button>
      )}
      <div className={`h-14 rounded-full pl-1 pr-1 inline-flex items-center gap-1 ${dark}`}>
        <button type="button" aria-label={text.hud.watchNext} onClick={() => onNext(-1)} className="pointer-events-auto w-12 h-12 rounded-full inline-flex items-center justify-center">
          <ChevronLeft className="w-8 h-8" />
        </button>
        <span className="min-w-[9rem] max-w-[13rem] inline-flex items-center justify-center gap-2 text-lg font-semibold" aria-label={`${text.hud.watching}: ${mate.name}, ${isRobot ? text.robot : text.person}`}>
          <span className="w-8 h-8 shrink-0 rounded-lg inline-flex items-center justify-center text-white" style={{ background: TEAM_CSS[mate.team] }}>
            <WhoSign isRobot={isRobot} className="w-5 h-5" />
          </span>
          <span className="truncate">{mate.name}</span>
        </span>
        <button type="button" aria-label={text.hud.watchNext} onClick={() => onNext(1)} className="pointer-events-auto w-12 h-12 rounded-full inline-flex items-center justify-center">
          <ChevronRight className="w-8 h-8" />
        </button>
      </div>
    </div>
  );
}

export function RoundButton({ label, onClick, isNews = false, children }: { label: string; onClick: () => void; isNews?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`${round} w-12 h-12 ${isNews ? "ring-2 ring-white" : ""}`}>
      {children}
    </button>
  );
}

/** For whoever is late: as long as somebody is still at the start, the shop is open for a moment longer. */
export function LateShopButton({ onOpen }: { onOpen: () => void }) {
  return (
    <RoundButton label={text.hud.shop} onClick={onOpen}>
      <ShoppingCart className="w-6 h-6" />
    </RoundButton>
  );
}

export function SettingsButton({ onOpen }: { onOpen: () => void }) {
  return (
    <RoundButton label={text.hud.settings} onClick={onOpen}>
      <Settings className="w-7 h-7" />
    </RoundButton>
  );
}

export function OfflineSign() {
  return (
    <span role="status" aria-label={text.offline} title={text.offline} className="w-12 h-12 rounded-full bg-terracotta text-paper inline-flex items-center justify-center animate-pulse">
      <CloudOff className="w-6 h-6" />
    </span>
  );
}
