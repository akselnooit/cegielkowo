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
