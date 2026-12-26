import type { Icon } from "@/components/shared/game-ui";
import type { DanceId } from "@/lib/ball";

/** A little figure of lines, like those on the buttons for greeting. */
function dancer(head: [number, number], lines: string, extra?: string): Icon {
  return function DancerIcon({ className }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <circle cx={head[0]} cy={head[1]} r="2.2" />
        <path d={lines} />
        {extra && <path d={extra} strokeWidth={1.6} />}
      </svg>
    );
  };
}

export const DANCE_ICONS: Record<DanceId, Icon> = {
  twirl: dancer([12, 6.5], "M12 9v6M12 10.500 8.500 5.500 11 2.500M12 10.500l3.500-5L13 2.500M12 15v5M12 15l4 1.500-2 2.500", "M4 18.500c1 3 15 3 16 0M20 18.500l1 2.200M20 18.500l-2.300.6"),
  sway: dancer([15, 5], "M14 7.500 11.500 14M13.500 9l5-1.500M13.500 9 8 9.500M11.500 14 8 20.500M11.500 14l3 6.500", "M4 5c-1.300 2-1.300 4 0 6M20.500 12c1 1.700 1 3.500 0 5"),
  clap: dancer([12, 8], "M12 10.500V16M12 12 7.500 8.500 11 3.500M12 12l4.500-3.500L13 3.500M12 16l-3 5M12 16l3 5", "M6.500 3 5 1.800M17.500 3 19 1.800M12 1.500V.8"),
  kick: dancer([9, 4.500], "M9 7v6.500M9 9 5 11.500M9 9l5 .5M9 13.500 7.500 21M9 13.500l6-1 5-3"),
  wiggle: dancer([12, 4.500], "M12 7v6.500M12 9 8 10l1.500 3M12 9l4 1-1.500 3M12 13.500 9.500 17l1 4M12 13.500l2.500 3.500-1 4", "M4 11c-1.200 1.500-1.200 3.500 0 5M20 11c1.200 1.500 1.200 3.500 0 5"),
  bow: dancer([6.500, 10.500], "M8.500 9.500C11 7.500 14 8 15.500 10.500M11 8.500 9 14.500M13.500 8.500l5-3M15.500 10.500 14 21M15.500 10.500l3 5 .5 5.500"),
};
