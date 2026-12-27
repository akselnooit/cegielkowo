import { CAR_PAINTS, LAUNCHER_PAINTS, SNAKE_PAINTS, SQUAD_PAINTS } from "@/components/skins/skin-paints";
import { PAINTS, type Hue } from "@/components/village/building-parts";
import type { CarSkin, LauncherSkin, SkinId, SnakeSkin, SquadSkin } from "@/lib/skins";

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;
const hueOf = (hue: Hue) => `#${PAINTS[hue].getHexString()}`;
const DARK = "#2a2624";
/** A thin line around everything, so that white can be seen on white. */
const EDGE = { stroke: DARK, strokeOpacity: 0.22, strokeWidth: 1 };

function Eyes({ x, y, gap, size }: { x: number; y: number; gap: number; size: number }) {
  return [-gap, gap].map((side) => (
    <g key={side}>
      <circle cx={x + side} cy={y} r={size} fill="#ffffff" />
      <circle cx={x + side} cy={y - size * 0.3} r={size * 0.55} fill={DARK} />
    </g>
  ));
}

function SnakePicture({ skin }: { skin: SnakeSkin }) {
  const { colors, spikes, glitter } = SNAKE_PAINTS[skin];
  const links = Array.from({ length: 12 }, (_, i) => ({
    x: 66 - i * 4.6,
    y: 20 + Math.sin(i * 0.75) * 8,
    size: i === 0 ? 10 : 8.500 - i * 0.35,
  }));
  return [...links].reverse().map(({ x, y, size }, back) => {
    const i = links.length - 1 - back;
    return (
      <g key={i}>
        {spikes !== undefined && i % 2 === 1 && (
          <path d={`M${x - 3} ${y - size + 2}h6l-3-8z`} fill={css(spikes)} />
        )}
        <circle cx={x} cy={y} r={size} fill={css(colors[Math.floor(i / 2) % colors.length])} {...EDGE} />
        {glitter !== undefined && i % 3 === 1 && <circle cx={x + 1} cy={y - 2} r="1.600" fill={css(glitter)} />}
        {i === 0 && <Eyes x={x + 1} y={y - 4} gap={4.500} size={3.600} />}
      </g>
    );
  });
}

function CarPicture({ skin }: { skin: CarSkin }) {
  const { body, second, extra } = CAR_PAINTS[skin];
  const [first, other] = [hueOf(body ?? "terracotta"), hueOf(second)];
  return (
    <>
      {extra === "fins" && <path d="M12 22 3 10v14zM74 24l6-4-6-4z" fill={other} />}
      <path d="M27 18 34 8h16l9 10z" fill="#a9dcee" stroke={DARK} strokeWidth="1.200" />
      <rect x="9" y="17" width="64" height="14" rx="7" fill={first} {...EDGE} />
      {extra === "dots" && [20, 36, 52, 64].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 21 : 26} r="2.800" fill={other} />)}
      {extra === "taxi" && (
        <>
          {[14, 26, 38, 50, 62].map((x) => <rect key={x} x={x} y="22" width="6" height="4" fill={other} />)}
          <rect x="37" y="3" width="11" height="5" rx="1.500" fill="#ffffff" stroke={DARK} strokeWidth="1" />
        </>
      )}
      {extra === "police" && (
        <>
          <rect x="28" y="18" width="26" height="12" fill={other} />
          <rect x="37" y="4" width="5" height="4" fill="#b8443f" />
          <rect x="42" y="4" width="5" height="4" fill="#4f86b8" />
        </>
      )}
      {extra === "ladder" && <path d="M12 12h40M12 16h40M16 12v4M24 12v4M32 12v4M40 12v4M48 12v4" stroke={DARK} strokeWidth="1.600" />}
      {extra === "horn" && <path d="m72 20 9-11-4 14z" fill="#f0b32e" />}
      {extra === "crown" && <path d="M34 8V1l4 3 4-4 4 4 4-3v7z" fill="#f0b32e" stroke={DARK} strokeWidth="0.800" />}
      {[24, 59].map((x) => (
        <g key={x}>
          <circle cx={x} cy="31" r="6.500" fill={DARK} />
          <circle cx={x} cy="31" r="2.600" fill="#ffffff" />
        </g>
      ))}
    </>
  );
}

function SquadPicture({ skin }: { skin: SquadSkin }) {
  const paints = SQUAD_PAINTS[skin];
  return [0, 1, 2].map((i) => {
    const { helmet, tunic, boots } = paints[i % paints.length];
    const x = 21 + i * 19;
    return (
      <g key={i}>
        <path d={`M${x - 6} 33h5v5h-6zM${x + 1} 33h5l1 5h-6z`} fill={css(boots)} />
        <rect x={x - 7} y="19" width="14" height="16" rx="6" fill={css(tunic)} {...EDGE} />
        <circle cx={x} cy="13" r="7" fill="#f1c9a5" />
        <path d={`M${x - 8} 12a8 9 0 0 1 16 0z`} fill={css(helmet)} stroke={DARK} strokeOpacity="0.25" />
        <circle cx={x - 2.500} cy="15" r="1.100" fill={DARK} />
        <circle cx={x + 2.500} cy="15" r="1.100" fill={DARK} />
      </g>
    );
  });
}

function LauncherPicture({ skin }: { skin: LauncherSkin }) {
  const { colors, trim, isStriped } = LAUNCHER_PAINTS[skin];
  const parts = isStriped ? 9 : 3;
  const wide = 42 / parts;
  return (
    <>
      <path d="M4 15h16v7l-12 9H4z" fill={css(colors[0])} {...EDGE} />
      <path d="M27 26h8l-3 11h-8z" fill={DARK} />
      <circle cx="37" cy="9" r="8" fill="#ffffff" {...EDGE} />
      <circle cx="35" cy="8" r="3" fill="#dcebf7" />
      {Array.from({ length: parts }, (_, i) => (
        <rect key={i} x={18 + i * wide} y="14" width={wide + 0.3} height="12" fill={css(colors[i % colors.length])} />
      ))}
      <rect x="18" y="14" width="42" height="12" rx="2" fill="none" {...EDGE} />
      <rect x="60" y="16.500" width="17" height="7" rx="1.500" fill={css(colors[1 % colors.length])} {...EDGE} />
      <rect x="74" y="14.500" width="6" height="11" rx="1.500" fill={css(trim)} {...EDGE} />
      <rect x="47" y="25" width="6" height="10" rx="1.500" fill={css(trim)} />
      <circle cx="82" cy="20" r="2" fill="#ffffff" {...EDGE} />
    </>
  );
}

/** A small picture of something that can be bought. */
export function SkinPicture({ skin, className }: { skin: SkinId; className?: string }) {
  return (
    <svg viewBox="0 -3 84 45" className={className} aria-hidden="true">
      {skin.startsWith("snake-") && <SnakePicture skin={skin as SnakeSkin} />}
      {skin.startsWith("car-") && <CarPicture skin={skin as CarSkin} />}
      {skin.startsWith("squad-") && <SquadPicture skin={skin as SquadSkin} />}
      {skin.startsWith("launcher-") && <LauncherPicture skin={skin as LauncherSkin} />}
    </svg>
  );
}
