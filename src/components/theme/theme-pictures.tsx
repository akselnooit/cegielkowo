import type { ThemeId } from "@/lib/themes";

/** Two round eyes and a smile, the same in every style. */
function Smile({ x, y, eye = "#1c1b19", white = "#ffffff" }: { x: number; y: number; eye?: string; white?: string }) {
  return (
    <>
      {[-6, 6].map((side) => (
        <g key={side}>
          <circle cx={x + side} cy={y} r="4.500" fill={white} />
          <circle cx={x + side} cy={y} r="2.200" fill={eye} />
        </g>
      ))}
      <path d={`M${x - 5} ${y + 8}q5 4 10 0`} fill="none" stroke={eye} strokeWidth="1.800" strokeLinecap="round" />
    </>
  );
}

const HEART = "M0 6C-9-1-7-9-3-9-1-9 0-7 0-6 0-7 1-9 3-9 7-9 9-1 0 6Z";

function Classic() {
  return (
    <>
      <rect width="320" height="120" fill="#bfe3f4" />
      <path d="M0 84q80-26 160-8t160-6v50H0z" fill="#a9c88b" />
      {[34, 278].map((x) => (
        <path key={x} d={`M${x} 36l18 48h-36z`} fill="#5f8f5b" />
      ))}
      <rect x="128" y="56" width="58" height="40" fill="#f3e6cd" />
      <path d="M118 58l39-30 39 30z" fill="#c8643c" />
      <rect x="149" y="72" width="16" height="24" fill="#5a3f2a" />
      <path d="M223 62l-4-14 10 8zM247 62l4-14-10 8z" fill="#f3e3c0" />
      <circle cx="235" cy="80" r="22" fill="#6fbf73" />
      <Smile x={235} y={77} />
    </>
  );
}

function Doll() {
  return (
    <>
      <rect width="320" height="120" fill="#ffdcee" />
      <path d="M0 84q80-26 160-8t160-6v50H0z" fill="#ffb3d4" />
      {[34, 282].map((x, i) => (
        <g key={x}>
          <rect x={x - 3} y="60" width="6" height="30" fill="#d9a0b4" />
          {[[-11, 56], [11, 56], [0, 44]].map(([dx, y]) => (
            <circle key={dx} cx={x + dx} cy={y} r="14" fill={i ? "#d9a2f2" : "#ff94c4"} />
          ))}
        </g>
      ))}
      <rect x="126" y="52" width="62" height="44" rx="4" fill="#ffffff" />
      {[118, 188].map((x) => (
        <g key={x}>
          <rect x={x} y="42" width="16" height="54" rx="3" fill="#fff0f7" />
          <path d={`M${x - 4} 44q12-4 12-24 0 20 12 24z`} fill="#ff3f9b" />
        </g>
      ))}
      <path d="M132 54q24-4 25-32 1 28 25 32z" fill="#ff3f9b" />
      <path d="M149 96V80a8 8 0 0 1 16 0v16z" fill="#c2377f" />
      <path d={HEART} transform="translate(157 20) scale(1.200)" fill="#ffcf4a" />
      <path d="M212 96q24-14 48 0l4 10h-56z" fill="#ff5fae" />
      <circle cx="236" cy="78" r="21" fill="#d6b5ff" />
      <path d="M236 56l-14-9v16zM236 56l14-9v16z" fill="#ff3f9b" />
      <circle cx="236" cy="56" r="4" fill="#ffcf4a" />
      <Smile x={236} y={76} eye="#5b1a3f" />
      {[222, 250].map((x) => (
        <circle key={x} cx={x} cy="86" r="4" fill="#ff8fc0" />
      ))}
      {[[78, 26], [214, 22], [300, 18]].map(([x, y]) => (
        <path key={x} d={HEART} transform={`translate(${x} ${y})`} fill="#ff86bd" />
      ))}
    </>
  );
}

function Heroes() {
  return (
    <>
      <rect width="320" height="120" fill="#17324c" />
      <circle cx="78" cy="28" r="13" fill="#e9f6ff" />
      <path d="M0 78l50-34 44 30 50-40 66 44 56-34 54 30v46H0z" fill="#22455c" />
      <path d="M0 88q80-20 160-6t160-6v44H0z" fill="#2f5c50" />
      {[30, 286].map((x) => (
        <path key={x} d={`M${x} 26l12 24h-6l10 22h-6l8 18h-36l8-18h-6l10-22h-6z`} fill="#1f5a56" />
      ))}
      <path d="M132 98l6-54h38l6 54z" fill="#6f7f90" />
      <path d="M130 46h54l-6-9h-42z" fill="#c8aa6e" />
      <path d="M157 2l11 17-11 18-11-18z" fill="#2fe3d3" />
      <path d="M157 2l11 17-11 18z" fill="#8ff5ea" />
      <path d="M150 98V80l7-8 7 8v18z" fill="#22303f" />
      <path d="M157 48l5 8-5 9-5-9z" fill="#2fe3d3" />
      <path d="M212 104q-4-40 24-44 28 4 24 44z" fill="#2d6fb0" />
      <circle cx="236" cy="82" r="18" fill="#1b2a3c" />
      <Smile x={236} y={81} eye="#12304a" white="#7df3ea" />
      <path d="M214 74l-9-16 17 6zM258 74l9-16-17 6z" fill="#c8aa6e" />
      <path d="M208 104h56" stroke="#c8aa6e" strokeWidth="4" />
    </>
  );
}

/** A small picture of how the world looks in a style. */
export function ThemePicture({ theme, className }: { theme: ThemeId; className?: string }) {
  const Picture = { classic: Classic, doll: Doll, heroes: Heroes }[theme];
  return (
    <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <Picture />
    </svg>
  );
}
