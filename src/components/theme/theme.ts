import * as THREE from "three";
import { dyed, parseTheme, repainted, type ThemeId } from "@/lib/themes";

/**
 * The style of this page; the server writes it on the page. It is read once: everything that is drawn is
 * made for one style, so the page loads anew when the player moves to another realm.
 */
export const THEME: ThemeId = parseTheme(typeof document === "undefined" ? null : document.documentElement.dataset.theme);

/** One of three things, the one for the style of this device. */
export function themed<T>(classic: T, doll: T, heroes: T): T {
  return { classic, doll, heroes }[THEME];
}

/** A colour of the world. */
export const hue = (hex: number): number => repainted(THEME, hex);
export const color = (hex: number): THREE.Color => new THREE.Color(hue(hex));
/** A colour that tells one thing from another, see `dyed`. */
export const dye = (hex: number): number => dyed(THEME, hex);
export const dyedColor = (hex: number): THREE.Color => new THREE.Color(dye(hex));
