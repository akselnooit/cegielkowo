import { pl } from "@/i18n/pl";

/** The frame of everything that comes before the game: the sign with the name, on a green meadow. */
export function Door({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-full flex flex-col items-center justify-center gap-6 bg-[#a9c88b] px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="text-center">
        <img src="/icon-512.png" alt="" width={128} height={128} className="mx-auto w-32 h-32 rounded-[2rem] shadow-card" />
        <h1 className="mt-3 text-4xl font-bold text-ink">{pl.title}</h1>
      </header>
      <div className="w-full max-w-sm rounded-3xl bg-paper shadow-card p-5 space-y-4 text-center">{children}</div>
    </main>
  );
}
