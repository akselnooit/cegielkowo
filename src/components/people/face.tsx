import { HAIR_COLORS, OUTFITS, SKINS } from "@/components/people/avatar-model";
import type { Look } from "@/lib/avatar";

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

/** The hats as seen from the front, in the order of `LOOK_CHOICES` and `BOUGHT_HATS`. */
const HATS: (React.ReactNode | null)[] = [
  null,
  <path key="helmet" d="M8 17a12 11 0 0 1 24 0h3v2H5v-2z" fill="#f3bb35" />,
  <path key="crown" d="M10 14V5l5 4 5-6 5 6 5-4v9z" fill="#f3bb35" />,
  <path key="wizard" d="M20-1 29 14h5v2.5H6V14h5z" fill="#4a5fb0" />,
  <path key="cap" d="M8 15a12 10 0 0 1 24 0zM6 14.500h28v2.500H6z" fill="#d9534a" />,
  <path key="bow" d="M20 8 10 3v10zM20 8l10-5v10z" fill="#ef8fa6" />,
  <path key="cat" d="M8 14 8 2l9 7zM32 14 32 2l-9 7z" fill="#2a2624" />,
  <path key="horns" d="M10 11 9 1l6 8zM30 11 31 1l-6 8z" fill="#f3e3c0" />,
  <path key="cook" d="M11 15v-5a5 5 0 0 1 4-8 6 6 0 0 1 10 0 5 5 0 0 1 4 8v5z" fill="#ffffff" stroke="#cfc7ba" />,
  <path key="pirate" d="M4 15Q8 3 20 4t16 11q-16-5-32 0z" fill="#2a2624" />,
  <g key="flowers">
    {[8, 14, 20, 26, 32].map((x, i) => (
      <circle key={x} cx={x} cy={12 - Math.sin((i / 4) * Math.PI) * 4} r="3.4" fill={["#ef8fa6", "#f3bb35", "#ffffff"][i % 3]} />
    ))}
  </g>,
  <circle key="astronaut" cx="20" cy="22" r="17" fill="#bfe3f4" fillOpacity="0.45" stroke="#ffffff" strokeWidth="3" />,
  <path key="unicorn" d="m20-2 3.500 13h-7z" fill="#f3bb35" />,
];

/** The face of a player as a small flat picture. */
export function Face({ look, className }: { look: Look; className?: string }) {
  const [skin, hair] = [css(SKINS[look.skin]), css(HAIR_COLORS[look.hairColor])];
  return (
    <svg viewBox="0 -3 40 43" className={className} aria-hidden="true">
      <path d="M6 41c0-9 6-11 14-11s14 2 14 11z" fill={css(OUTFITS[look.outfit])} />
      {look.hair === 1 && <path d="M7 20h26v12H7z" fill={hair} />}
      {look.hair === 2 && [5, 35].map((x) => <circle key={x} cx={x} cy="25" r="4.500" fill={hair} />)}
      <circle cx="20" cy="21" r="13" fill={skin} />
      {look.hair === 3
        ? [9, 14, 20, 26, 31].map((x, i) => <circle key={x} cx={x} cy={i % 4 === 0 ? 14 : 10} r="4.500" fill={hair} />)
        : <path d={look.hair === 4 ? "M7 19 9 7l5 3 6-7 6 7 5-3 2 12q-13-8-26 0z" : "M7 20a13 13 0 0 1 26 0q-6-6-13-6T7 20z"} fill={hair} />}
      <circle cx="15" cy="22" r="1.800" fill="#2a2624" />
      <circle cx="25" cy="22" r="1.800" fill="#2a2624" />
      <path d="M15.500 27q4.500 4 9 0" fill="none" stroke="#2a2624" strokeWidth="1.600" strokeLinecap="round" />
      {HATS[look.hat]}
    </svg>
  );
}
