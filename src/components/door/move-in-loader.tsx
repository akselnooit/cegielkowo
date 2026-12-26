"use client";

import dynamic from "next/dynamic";

/** What is being moved lies on the device, so the server renders nothing. */
export const MoveInLoader = dynamic(() => import("@/components/door/move-in").then((module) => module.MoveInDoor), {
  ssr: false,
});
