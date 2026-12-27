import { dye, themed } from "@/components/theme/theme";
import type { Hue } from "@/components/village/building-parts";
import type { CarSkin, LauncherSkin, SnakeSkin, SquadSkin } from "@/lib/skins";

/**
 * The colours of everything that can be bought, for the games and for the pictures in the shop. What
 * belongs to everybody has colours of its own in every style.
 */

export interface SnakePaint {
  /** They take turns along the body, two links each. */
  colors: readonly number[];
  /** Spikes along the back. */
  spikes?: number;
  /** Single links that light up now and then. */
  glitter?: number;
}

export const SNAKE_PAINTS: Record<SnakeSkin, SnakePaint> = {
  "snake-classic": { colors: themed([0xc8643c, 0xf3dcc0], [0xff4fa3, 0xffc4e0], [0x1f8f96, 0xd3ae62]) },
  "snake-candy": { colors: [0xf28bb0, 0xffffff].map(dye) },
  "snake-ocean": { colors: [0x2c7fc0, 0x8fd6ef].map(dye) },
  "snake-bee": { colors: [0xf5bd2e, 0x322b26].map(dye) },
  "snake-dragon": { colors: [0x3f9d4f, 0x8bcf5f].map(dye), spikes: dye(0xf08a2c) },
  "snake-rainbow": { colors: [0xe0533d, 0xf28c3a, 0xf5cf3a, 0x4fae6b, 0x3b7fc4, 0x9b59c9].map(dye) },
  "snake-galaxy": { colors: [0x33286b, 0x4a3a9c].map(dye), glitter: dye(0xffe9a8) },
  "snake-gold": { colors: [0xf0b32e, 0xffe08a].map(dye), spikes: dye(0xfff3c4), glitter: dye(0xffffff) },
};

/** What a car is made of besides the usual parts. */
export type CarExtra = "dots" | "taxi" | "police" | "ladder" | "horn" | "fins" | "crown";

export interface CarPaint {
  /** Null for the car of the game, which gets a new colour as it becomes better. */
  body: Hue | null;
  second: Hue;
  extra?: CarExtra;
}

export const CAR_PAINTS: Record<CarSkin, CarPaint> = {
  "car-classic": { body: null, second: "white" },
  "car-ladybird": { body: "red", second: "coal", extra: "dots" },
  "car-taxi": { body: "gold", second: "coal", extra: "taxi" },
  "car-police": { body: "blue", second: "white", extra: "police" },
  "car-fire": { body: "red", second: "white", extra: "ladder" },
  "car-unicorn": { body: "pink", second: "white", extra: "horn" },
  "car-rocket": { body: "white", second: "red", extra: "fins" },
  "car-gold": { body: "gold", second: "white", extra: "crown" },
};

export interface SquadPaint {
  helmet: number;
  tunic: number;
  boots: number;
}

/** One soldier after the other wears the next uniform of the list. */
export const SQUAD_PAINTS: Record<SquadSkin, readonly SquadPaint[]> = {
  "squad-classic": [
    themed(
      { helmet: 0x8d9aa3, tunic: 0xb86443, boots: 0x4a3a2e },
      { helmet: 0xf6cf6a, tunic: 0xff4fa3, boots: 0xd6187f },
      { helmet: 0x74879c, tunic: 0x2b6fae, boots: 0x33404f }
    ),
  ],
  "squad-forest": [{ helmet: dye(0x4f8f55), tunic: dye(0x7fb06a), boots: dye(0x5a3f2a) }],
  "squad-ocean": [{ helmet: dye(0xffffff), tunic: dye(0x2c7fc0), boots: dye(0x1f3f66) }],
  "squad-candy": [
    { helmet: dye(0xf28bb0), tunic: dye(0xffffff), boots: dye(0xd9607e) },
    { helmet: dye(0xffffff), tunic: dye(0xf28bb0), boots: dye(0xd9607e) },
  ],
  "squad-ninja": [{ helmet: dye(0x2a2624), tunic: dye(0x3b3835), boots: dye(0xd9453d) }],
  "squad-rainbow": [0xe0533d, 0xf28c3a, 0xf5cf3a, 0x4fae6b, 0x3b7fc4, 0x9b59c9].map(dye).map((tunic) => ({
    helmet: dye(0xffffff),
    tunic,
    boots: tunic,
  })),
  "squad-knight": [{ helmet: dye(0xdfe5ea), tunic: dye(0x7a6fd0), boots: dye(0x8d9aa3) }],
  "squad-gold": [{ helmet: dye(0xffe08a), tunic: dye(0xf0b32e), boots: dye(0xb07f2e) }],
};

export interface LauncherPaint {
  /** They take turns along the launcher. */
  colors: readonly number[];
  /** Rings, sights and everything small. */
  trim: number;
  /** Whether the colours change often, as stripes do. */
  isStriped?: boolean;
}

export const LAUNCHER_PAINTS: Record<LauncherSkin, LauncherPaint> = {
  "launcher-classic": { colors: themed([0xf2f5f8, 0xc3ced9], [0xffffff, 0xffc4e0], [0x8793a3, 0x5d6f84]), trim: themed(0x3f7fc0, 0xff4fa3, 0xd3ae62) },
  "launcher-highland": { colors: [0xf3e2c0, 0xd23a34, 0x23211f, 0xd23a34].map(dye), trim: dye(0x2f8f57), isStriped: true },
  "launcher-ice": { colors: [0x7fd2f2, 0xdaf5ff].map(dye), trim: dye(0x2c7fc0) },
  "launcher-tiger": { colors: [0xf28c1e, 0x2a2118].map(dye), trim: dye(0xfff1d6), isStriped: true },
  "launcher-raspberry": { colors: [0xd92f6b, 0xff8fb4].map(dye), trim: dye(0x4fae6b), isStriped: true },
  "launcher-night": { colors: [0x232a63, 0x3d47a0].map(dye), trim: dye(0xffe9a8) },
  "launcher-eagle": { colors: [0xffffff, 0xd9443f].map(dye), trim: dye(0xf0b32e) },
  "launcher-gold": { colors: [0xf0b32e, 0xffe08a].map(dye), trim: dye(0xffffff) },
};
