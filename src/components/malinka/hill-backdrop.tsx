/** Always the same flakes, so that nothing jumps when the page is drawn again. */
const FLAKES = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37.7) % 104 - 4,
  size: 3 + ((i * 7) % 5) * 1.3,
  lasts: 7 + ((i * 11) % 9),
  since: -((i * 5.3) % 16),
}));
const TREES = Array.from({ length: 46 }, (_, i) => {
  const x = (i * 61.3) % 400;
  return { x, y: 262 + ((i * 29) % 26) + Math.abs(x - 200) * -0.13, size: 9 + ((i * 13) % 8) };
});

/** The hill from afar on a winter evening: what one sees before one is there. */
export function HillBackdrop({ children }: { children?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#dfeaf4]">
      <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="hill-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2f5f96" />
            <stop offset="0.55" stopColor="#8fb8de" />
            <stop offset="0.8" stopColor="#f7d9c4" />
          </linearGradient>
          <linearGradient id="hill-snow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#c9dcec" />
          </linearGradient>
        </defs>
        <rect width="400" height="400" fill="url(#hill-sky)" />
        <circle cx="318" cy="66" r="17" fill="#fff6e0" opacity="0.92" />
        <path d="M0 232 46 190l40 26 52-58 44 40 46-52 60 62 38-30 74 54v174H0z" fill="#a9c1da" />
        <path d="M46 190l40 26-14 6-16-10-14 12zM138 158l44 40-20 2-18-16-20 12zM228 146l60 62-26-6-22-22-18 10z" fill="#eef5fb" />
        <path d="M0 268q60-34 128-22t120-6q80-26 152 20v140H0z" fill="#41685c" />
        <path d="M0 286q70-26 140-14t130-2q70-18 130 14v116H0z" fill="#33564c" />
        {/* The jump: the track on its pillars, the table, and the landing below. */}
        <path d="M252 128l-54 120-5 1.500 2-6 51-117z" fill="#e7eef5" stroke="#5d7286" strokeWidth="1.500" />
        <path d="M250 128v58M238 154v52M226 180v46M214 206v34" stroke="#5d7286" strokeWidth="2.200" />
        <path d="M244 118h20v12h-20zM241 114h26l-3 5h-20z" fill="#c9604a" stroke="#7c3a2c" strokeWidth="1" />
        <path d="M194 249q-14 8-26 58t-40 72h110q-22-40-24-84t-20-46z" fill="url(#hill-snow)" />
        <path d="M181 290q14-3 31 0M170 318q22-4 44 0" stroke="#d2463c" strokeWidth="1.800" fill="none" />
        <path d="M176 304q18-3 37 0" stroke="#2478e0" strokeWidth="1.800" fill="none" />
        <path d="M262 256h16v36h-16zM259 251h22v6h-22z" fill="#c9b28d" stroke="#6b5a40" strokeWidth="1" />
        <path d="M264 260h12v7h-12z" fill="#2c4a66" />
        <path d="M0 350q90-26 200-8t200-6v64H0z" fill="url(#hill-snow)" />
        {TREES.map(({ x, y, size }, i) => (
          <g key={i}>
            <path d={`M${x} ${y - size * 2}l${size * 0.7} ${size * 2.1}h${-size * 1.4}z`} fill="#24463d" />
            <path d={`M${x} ${y - size * 2}l${size * 0.32} ${size}q${-size * 0.32} ${-size * 0.3} ${-size * 0.64} 0z`} fill="#ffffff" />
          </g>
        ))}
        {/* The chairlift. */}
        <path d="M60 372 246 150" stroke="#2b3644" strokeWidth="1.200" />
        {[0.12, 0.33, 0.54, 0.75].map((share) => (
          <g key={share} transform={`translate(${60 + 186 * share} ${372 - 222 * share})`}>
            <path d="M0 0v7M-3.500 7h7v4h-7z" stroke="#2b3644" strokeWidth="1.300" fill="#d2463c" />
          </g>
        ))}
      </svg>
      <div aria-hidden="true">
        {FLAKES.map(({ left, size, lasts, since }, i) => (
          <span
            key={i}
            className="snowflake absolute top-0 rounded-full bg-white/90"
            style={{ left: `${left}%`, width: size, height: size, animationDuration: `${lasts}s`, animationDelay: `${since}s` }}
          />
        ))}
      </div>
      {children}
    </div>
  );
}
