/**
 * The styles of the game. A style is only another way to draw the same things: everybody sees the whole
 * world, others too, in the style of the realm they are in themselves.
 */

import type { RealmId } from "@/lib/realms";

export type ThemeId = "classic" | "doll" | "heroes";
export const THEMES: readonly ThemeId[] = ["classic", "doll", "heroes"];
/** How each realm looks to those who are in it. */
export const THEME_OF: Record<RealmId, ThemeId> = { home: "classic", arena: "heroes", palace: "doll" };

/** The style a page came with, or the usual one when there is none. */
export function parseTheme(value: unknown): ThemeId {
  return THEMES.find((theme) => theme === value) ?? "classic";
}

interface Tone {
  /** From 0 to 360. */
  hue: number;
  /** From 0 to 1. */
  strength: number;
  light: number;
}

function toneOf(hex: number): Tone {
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((part) => part / 255);
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const light = (high + low) / 2;
  const span = high - low;
  if (span === 0) return { hue: 0, strength: 0, light };
  const strength = span / (1 - Math.abs(2 * light - 1));
  const sector = high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return { hue: sector * 60, strength, light };
}

function hexOf({ hue, strength, light }: Tone): number {
  const reach = strength * Math.min(light, 1 - light);
  const part = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return Math.round(Math.min(1, Math.max(0, light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) * 255);
  };
  return (part(0) << 16) | (part(8) << 8) | part(4);
}

/** What a colour of the usual style is used for, told from the colour itself. */
type Family = "plain" | "sky" | "stone" | "grass" | "earth" | "red" | "orange" | "gold" | "water" | "blue" | "violet";

function familyOf({ hue, strength, light }: Tone): Family {
  if (light > 0.97 || light < 0.14) return "plain";
  if (light > 0.81 && hue > 160 && hue < 262) return "sky";
  if (strength < 0.15) return "stone";
  if (hue < 22 || hue > 335) return strength > 0.4 ? "red" : "earth";
  if (hue < 35) return strength > 0.7 ? "orange" : "earth";
  if (hue < 62) return strength > 0.6 && light > 0.4 ? "gold" : "earth";
  if (hue < 168) return "grass";
  if (hue < 205) return "water";
  return hue < 245 ? "blue" : "violet";
}

type Palette = Record<Exclude<Family, "plain">, (tone: Tone) => Tone>;

/** Pink meadows, trees of candy floss, houses in white and rose. */
const DOLL: Palette = {
  sky: ({ light }) => ({ hue: 326, strength: 0.85, light: 0.55 + light * 0.42 }),
  stone: ({ light }) => ({ hue: 325, strength: 0.42, light: 0.3 + light * 0.68 }),
  grass: ({ hue, light }) => ({ hue: 330 - (hue - 100) * 0.55, strength: 0.72, light: 0.46 + light * 0.54 }),
  earth: ({ light }) => ({ hue: 342, strength: 0.5, light: 0.36 + light * 0.67 }),
  red: ({ hue, light }) => ({ hue: hue > 10 && hue < 30 ? 336 : 328, strength: 0.92, light: 0.42 + light * 0.4 }),
  orange: ({ light }) => ({ hue: 352, strength: 0.95, light: 0.42 + light * 0.6 }),
  gold: ({ light }) => ({ hue: 44, strength: 1, light: 0.34 + light * 0.62 }),
  water: ({ light }) => ({ hue: 187, strength: 0.75, light: 0.32 + light * 0.62 }),
  blue: ({ light }) => ({ hue: 268, strength: 0.72, light: 0.4 + light * 0.6 }),
  violet: ({ light }) => ({ hue: 300, strength: 0.66, light: 0.36 + light * 0.58 }),
};

/** A valley at dusk: dark grass, grey stone with gold, and light that comes from crystals. */
const HEROES: Palette = {
  sky: ({ light }) => ({ hue: 206, strength: 0.42, light: light * 0.42 }),
  stone: ({ light }) => ({ hue: 214, strength: 0.2, light: 0.06 + light * 0.6 }),
  grass: ({ hue, light }) => ({ hue: 158 + (hue - 100) * 0.3, strength: 0.34, light: 0.03 + light * 0.54 }),
  earth: ({ light }) => ({ hue: 36, strength: 0.2, light: 0.06 + light * 0.52 }),
  red: ({ hue, light }) => ({ hue: hue > 10 && hue < 30 ? 14 : 350, strength: 0.52, light: 0.04 + light * 0.72 }),
  orange: ({ light }) => ({ hue: 24, strength: 0.6, light: light * 0.78 }),
  gold: ({ light }) => ({ hue: 41, strength: 0.6, light: 0.12 + light * 0.76 }),
  water: ({ light }) => ({ hue: 178, strength: 0.86, light: 0.08 + light * 0.62 }),
  blue: ({ light }) => ({ hue: 210, strength: 0.66, light: 0.03 + light * 0.76 }),
  violet: ({ light }) => ({ hue: 268, strength: 0.52, light: 0.05 + light * 0.74 }),
};

/** The light of the sun, and what the ground throws back. */
const LIGHTS: Record<Exclude<ThemeId, "classic">, Record<number, number>> = {
  doll: { 0xfff1d6: 0xfff0f4, 0xb9c79a: 0xffc9e0, 0xc3d3a4: 0xffcfe4, 0xfff6cf: 0xfff0f8, 0xffefab: 0xffd7ea, 0xffd84f: 0xff9ccb },
  heroes: { 0xfff1d6: 0xffe3b8, 0xb9c79a: 0x5f7fa8, 0xc3d3a4: 0x6a86a8, 0xfff6cf: 0x9fd8ff, 0xffefab: 0x7fc4f2, 0xffd84f: 0xe9f6ff },
};

/** A colour of the usual style as the world has it in another one. White and black stay what they are. */
export function repainted(theme: ThemeId, hex: number): number {
  if (theme === "classic") return hex;
  const light = LIGHTS[theme][hex];
  if (light !== undefined) return light;
  const tone = toneOf(hex);
  const family = familyOf(tone);
  return family === "plain" ? hex : hexOf((theme === "doll" ? DOLL : HEROES)[family](tone));
}

/**
 * A colour that tells one thing from another: a creature, a dress, a snake from the shop. Red stays red and
 * blue stays blue, only softer in one style and deeper in the other.
 */
export function dyed(theme: ThemeId, hex: number): number {
  if (theme === "classic") return hex;
  const tone = toneOf(hex);
  if (familyOf(tone) === "plain") return hex;
  const { hue, strength, light } = tone;
  if (theme === "doll") {
    return hexOf({ hue, strength: Math.min(1, strength * 0.9 + 0.2), light: Math.min(0.92, 0.3 + light * 0.72) });
  }
  return hexOf({ hue, strength: Math.min(1, strength * 0.82 + 0.04), light: 0.02 + light * 0.84 });
}
