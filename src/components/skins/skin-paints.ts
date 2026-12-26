import type { Hue } from "@/components/village/building-parts";
import type { CarSkin, SnakeSkin, SquadSkin } from "@/lib/skins";

/** The colours of everything that can be bought, for the games and for the pictures in the shop. */

export interface SnakePaint {
  /** They take turns along the body, two links each. */
  colors: readonly number[];
  /** Spikes along the back. */
  spikes?: number;
  /** Single links that light up now and then. */
  glitter?: number;
}

export const SNAKE_PAINTS: Record<SnakeSkin, SnakePaint> = {
  "snake-classic": { colors: [0xc8643c, 0xf3dcc0] },
  "snake-candy": { colors: [0xf28bb0, 0xffffff] },
  "snake-ocean": { colors: [0x2c7fc0, 0x8fd6ef] },
  "snake-bee": { colors: [0xf5bd2e, 0x322b26] },
  "snake-dragon": { colors: [0x3f9d4f, 0x8bcf5f], spikes: 0xf08a2c },
  "snake-rainbow": { colors: [0xe0533d, 0xf28c3a, 0xf5cf3a, 0x4fae6b, 0x3b7fc4, 0x9b59c9] },
  "snake-galaxy": { colors: [0x33286b, 0x4a3a9c], glitter: 0xffe9a8 },
  "snake-gold": { colors: [0xf0b32e, 0xffe08a], spikes: 0xfff3c4, glitter: 0xffffff },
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
  "squad-classic": [{ helmet: 0x8d9aa3, tunic: 0xb86443, boots: 0x4a3a2e }],
  "squad-forest": [{ helmet: 0x4f8f55, tunic: 0x7fb06a, boots: 0x5a3f2a }],
  "squad-ocean": [{ helmet: 0xffffff, tunic: 0x2c7fc0, boots: 0x1f3f66 }],
  "squad-candy": [
    { helmet: 0xf28bb0, tunic: 0xffffff, boots: 0xd9607e },
    { helmet: 0xffffff, tunic: 0xf28bb0, boots: 0xd9607e },
  ],
  "squad-ninja": [{ helmet: 0x2a2624, tunic: 0x3b3835, boots: 0xd9453d }],
  "squad-rainbow": [0xe0533d, 0xf28c3a, 0xf5cf3a, 0x4fae6b, 0x3b7fc4, 0x9b59c9].map((tunic) => ({
    helmet: 0xffffff,
    tunic,
    boots: tunic,
  })),
  "squad-knight": [{ helmet: 0xdfe5ea, tunic: 0x7a6fd0, boots: 0x8d9aa3 }],
  "squad-gold": [{ helmet: 0xffe08a, tunic: 0xf0b32e, boots: 0xb07f2e }],
};
