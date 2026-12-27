"use client";

import { HardHat, Shield, Wrench } from "lucide-react";
import { launcherPictures } from "@/components/malinka/launcher-pictures";
import type { InHands } from "@/components/malinka/launcher-models";
import { TEAM_CSS } from "@/components/malinka/hill-paints";
import type { GoodId, Side } from "@/lib/malinka-arms";
import type { Team } from "@/lib/malinka-match";
import type { LauncherSkin } from "@/lib/skins";

/** The sign for a robot: a square head with an antenna. */
export function RobotSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 7V3.500" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="2.600" r="1.900" fill="currentColor" />
      <path
        fillRule="evenodd"
        fill="currentColor"
        d="M5 6.500h14a2.500 2.500 0 0 1 2.500 2.500v10a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 19V9A2.500 2.500 0 0 1 5 6.500zM8.200 10.300a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM15.800 10.300a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM8 16.500v1.700h8v-1.700z"
      />
    </svg>
  );
}

/** The sign for a person: a round head and shoulders. */
export function PersonSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="7" r="5.200" fill="currentColor" />
      <path d="M1.800 22.500a10.200 9.200 0 0 1 20.400 0z" fill="currentColor" />
    </svg>
  );
}

/** Somebody without any warmth left. */
export function SnowmanSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M8 2h8v4H8z" fill="currentColor" />
      <circle cx="12" cy="8" r="4.200" fill="currentColor" />
      <circle cx="12" cy="17" r="6.400" fill="currentColor" />
    </svg>
  );
}

/** The snow cannon from the side. */
export function CannonSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M2.500 6.500 13 4v11L2.500 12.500z" fill="currentColor" />
      <path d="M14 3h2.500v13H14zM6 14l-3 7M10 15l3 6" stroke="currentColor" strokeWidth="1.800" fill="currentColor" strokeLinecap="round" />
      <circle cx="20" cy="6" r="1.300" fill="currentColor" />
      <circle cx="22" cy="10" r="1.100" fill="currentColor" />
      <circle cx="19.500" cy="12.500" r="1.300" fill="currentColor" />
    </svg>
  );
}

/** A jacket full of down. */
export function JacketSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M8.500 2.500 4 5 1.500 12.500 5 14l1-2.500V21.500h12V11.500l1 2.500 3.500-1.500L20 5l-4.500-2.500a3.500 3.500 0 0 1-7 0z"
        fill="currentColor"
      />
      <path d="M6.500 12h11M6.500 16.500h11" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.300" />
    </svg>
  );
}

/** What a side has to do: set the snow cannon up, or keep the others from it. */
export function SideSign({ side, className }: { side: Side; className?: string }) {
  return side === "attack" ? <CannonSign className={className} /> : <Shield className={`fill-current ${className ?? ""}`} />;
}

/** Whether a place belongs to a robot or to a person, always with the same two pictures. */
export function WhoSign({ isRobot, className }: { isRobot: boolean; className?: string }) {
  return isRobot ? <RobotSign className={className} /> : <PersonSign className={className} />;
}

/** The face of a robot, where a person has their own one. */
export function RobotFace({ team, className }: { team: Team; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 9V4" stroke="#39424e" strokeWidth="2.400" />
      <circle cx="20" cy="3.500" r="2.700" fill={TEAM_CSS[team]} />
      <path d="M8 40c0-6 5-8 12-8s12 2 12 8z" fill={TEAM_CSS[team]} />
      <rect x="6" y="9" width="28" height="23" rx="5" fill="#dde4ea" stroke="#9aa8b5" strokeWidth="1.500" />
      <rect x="9.500" y="14" width="21" height="9" rx="3.500" fill="#12171f" />
      <circle cx="15" cy="18.500" r="2.600" fill={TEAM_CSS[team]} />
      <circle cx="25" cy="18.500" r="2.600" fill={TEAM_CSS[team]} />
      <path d="M14 27.500h12M17 26v3M20 26v3M23 26v3" stroke="#39424e" strokeWidth="1.400" />
    </svg>
  );
}

/** Something one can hold, as it looks in the paint of the player. */
export function LauncherPicture({ what, skin, isPlain = false, className }: { what: InHands; skin: LauncherSkin; isPlain?: boolean; className?: string }) {
  // On a dark ground only the outline is shown, in white.
  return <img src={launcherPictures(skin)[what]} alt="" draggable={false} className={`object-contain ${isPlain ? "brightness-0 invert" : ""} ${className ?? ""}`} />;
}

/** Something from the shop. */
export function GoodPicture({ good, skin, className }: { good: GoodId; skin: LauncherSkin; className?: string }) {
  if (good === "jacket") return <JacketSign className={`text-sage ${className}`} />;
  if (good === "helmet") return <HardHat className={`text-brass ${className}`} />;
  if (good === "wrench") return <Wrench className={`text-ink-muted ${className}`} />;
  return <LauncherPicture what={good} skin={skin} className={className} />;
}

/** A snowball, for the big button and for counting them. */
export function SnowballSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.500" fill="#ffffff" stroke="currentColor" strokeWidth="1.500" />
      <path d="M5 15.500a8 8 0 0 0 13.500 2" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="9" cy="8.500" r="1.200" fill="currentColor" fillOpacity="0.35" />
      <circle cx="14.500" cy="11.500" r="0.900" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

/** Where to aim. */
export function AimSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round">
      <circle cx="12" cy="12" r="6.500" />
      <path d="M12 1.500v6M12 16.500v6M1.500 12h6M16.500 12h6" />
    </svg>
  );
}

/** A snowball on its way. */
export function ThrownSnowball({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="15.500" cy="8.500" r="5.500" fill="currentColor" stroke="none" />
      <path d="M9 12.500 3 17M11.500 15.500 7 21M7.500 8.500 3.500 10.500" />
    </svg>
  );
}
