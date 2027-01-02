import Link from "next/link";
import { CarFront, Flag, House, PawPrint, Users, Worm } from "lucide-react";
import { pl } from "@/i18n/pl";
import { requireVillager } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const DOORS = [
  { href: "/games/pets", icon: PawPrint, title: pl.game.pets.title, look: "bg-ink" },
  { href: "/games/snakes", icon: Worm, title: pl.game.snakes.title, look: "bg-sage" },
  { href: "/games/creatures", icon: Users, title: pl.game.creatures.title, look: "bg-terracotta" },
  { href: "/games/cars", icon: CarFront, title: pl.game.cars.title, look: "bg-ink-muted" },
];

/** Big pictures to choose from; sized so all five games and the village fit on one phone screen. */
export default async function GamesPage() {
  await requireVillager();
  return (
    <main className="game-surface min-h-full flex items-center justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{pl.game.title}</h1>
      <div className="w-full max-w-2xl grid grid-cols-2 gap-3">
        <Link
          href="/"
          data-back
          className="col-span-2 h-16 sm:h-20 rounded-2xl shadow-card bg-brass text-paper flex items-center justify-center gap-3 text-lg font-semibold hover:opacity-90 transition-opacity"
        >
          <House className="w-8 h-8" />
          <span>{pl.game.village.title}</span>
        </Link>
        <Link
          href="/games/race"
          className="col-span-2 h-36 sm:h-48 rounded-3xl shadow-card bg-gradient-to-br from-[#0F172A] via-[#312E81] to-[#F59E0B] border border-amber-300/40 text-paper flex flex-col items-center justify-center gap-2 hover:opacity-90 transition-opacity"
        >
          <Flag className="w-16 h-16 sm:w-24 sm:h-24" />
          <span className="px-2 text-center text-lg font-semibold">{pl.game.race.title}</span>
        </Link>
        {DOORS.map(({ href, icon: Picture, title, look }) => (
          <Link
            key={href}
            href={href}
            className={`h-36 sm:h-48 rounded-3xl shadow-card text-paper flex flex-col items-center justify-center gap-2 hover:opacity-90 transition-opacity ${look}`}
          >
            <Picture className="w-16 h-16 sm:w-24 sm:h-24" />
            <span className="px-2 text-center text-base">{title}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
