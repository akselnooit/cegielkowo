import { pl } from "@/i18n/pl";

/** The frame of everything that comes before the game: the sign with the name, on a green meadow. */
export function Door({
  isSmall = false,
  corner,
  children,
}: {
  isSmall?: boolean;
  /** A button in the corner of the sheet, beside its first line. */
  corner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-full flex flex-col items-center justify-center gap-6 bg-meadow px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <header className={isSmall ? "flex items-center gap-3" : "text-center"}>
        <img
          src="/icon-512.png"
          alt=""
          width={128}
          height={128}
          className={`shadow-card ${isSmall ? "w-14 h-14 rounded-2xl" : "mx-auto w-32 h-32 rounded-[2rem]"}`}
        />
        <h1 className={`font-bold text-ink ${isSmall ? "text-2xl" : "mt-3 text-4xl"}`}>{pl.title}</h1>
      </header>
      <div className="relative w-full max-w-sm rounded-3xl bg-paper shadow-card p-5 text-center">
        {corner}
        <div className="space-y-4">{children}</div>
      </div>
    </main>
  );
}
