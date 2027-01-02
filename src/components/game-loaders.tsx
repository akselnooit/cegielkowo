"use client";

import dynamic from "next/dynamic";

// The games read from the device and draw with WebGL, so the server renders nothing.

export const LaneGameLoader = dynamic(
  () => import("@/components/creatures/lane-game-view").then((module) => module.LaneGameView),
  { ssr: false }
);

export const SnakeGameLoader = dynamic(
  () => import("@/components/snakes/snake-game-view").then((module) => module.SnakeGameView),
  { ssr: false }
);

export const CarGameLoader = dynamic(
  () => import("@/components/cars/car-game-view").then((module) => module.CarGameView),
  { ssr: false }
);

export const RaceGameLoader = dynamic(
  () => import("@/components/race/race-game-view").then((module) => module.RaceGameView),
  { ssr: false }
);

export const PetGameLoader = dynamic(
  () => import("@/components/pets/pet-game-view").then((module) => module.PetGameView),
  { ssr: false }
);

export const VillageLoader = dynamic(
  () => import("@/components/village/village-view").then((module) => module.VillageView),
  { ssr: false }
);

export const WelcomeLoader = dynamic(
  () => import("@/components/welcome/welcome-view").then((module) => module.WelcomeView),
  { ssr: false, loading: () => <div className="fixed inset-0 bg-meadow" /> }
);

/** It is dark in the lift until the film begins. */
export const CaveLoader = dynamic(() => import("@/components/cave/cave-view").then((module) => module.CaveView), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-shade" />,
});
