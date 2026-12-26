/** Pictures the icon set does not have, drawn in the same line style. */

function Drawing({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function BowIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <path d="M7 3c8 1 13 6 14 14" />
      <path d="M7 3 21 17" />
      <path d="M3 21 17 7" />
      <path d="M12.5 7H17v4.5" />
      <path d="M3 17v4h4" />
    </Drawing>
  );
}

export function SlingshotIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <path d="M12 22v-7" />
      <path d="M5 3l7 12 7-12" />
      <path d="M5 3l5.5 4.5M19 3l-5.5 4.5" />
      <circle cx="12" cy="8" r="1.6" fill="currentColor" />
    </Drawing>
  );
}

export function WaveIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <circle cx="11" cy="5" r="2.3" />
      <path d="M11 8v6.5M11 14.5 8 21M11 14.5l3 6.5M11 10.5 7 13.5M11 10.5l5.5-5" />
      <path d="M18.5 2.5c1.4 1 2 2.6 1.6 4.3" />
    </Drawing>
  );
}

export function JumpIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <circle cx="12" cy="4.6" r="2.3" />
      <path d="M12 7.5v5M12 9.5 7.5 6M12 9.5 16.5 6M12 12.5l-3.5 2 1.2 3.2M12 12.5l3.5 2-1.2 3.2" />
      <path d="M7 21.5h10" />
    </Drawing>
  );
}

export function JacksIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <circle cx="12" cy="5" r="2.3" />
      <path d="M12 8v5.5M12 9.8 5.5 4M12 9.8 18.5 4M12 13.5 6.5 21M12 13.5l5.5 7.5" />
    </Drawing>
  );
}

export function FlipIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1" />
      <path d="M20.5 2.5v4h-4" />
      <circle cx="12" cy="15.4" r="1.8" />
      <path d="M12 13.5c-1.6-1.2-2-3.4-.4-4.6l2.6.8M11.6 8.9l3.2 3" />
    </Drawing>
  );
}

export function DanceIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <circle cx="10.5" cy="5" r="2.3" />
      <path d="M10.8 8l.8 6M11 10 6 8.2M11 10l4.5 2.2 1.8-2.8M11.6 14l-4 2.6.8 4.6M11.6 14l3.4 3-1 4.2" />
      <path d="M19 7.5V2.8l2.5.8" />
      <circle cx="17.9" cy="7.6" r="1.1" fill="currentColor" />
    </Drawing>
  );
}

export function BlasterIcon({ className }: { className?: string }) {
  return (
    <Drawing className={className}>
      <path d="M2 8h14v5H9l-1.5 6H4l1-6H2z" />
      <path d="M16 9.5h3" />
      <path d="M11 13v2.5H8.5" />
      <path d="m21 6 .8 1.7M22 10.5h.1M21 15l.8-1.7" />
    </Drawing>
  );
}
