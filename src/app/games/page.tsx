import Link from "next/link";
import { CarFront, House, PawPrint, Users, Worm } from "lucide-react";
import { ThemeDoor } from "@/components/theme/theme-door";
import { pl } from "@/i18n/pl";
import { requireVillager } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const DOORS = [
  { href: "/", icon: House, title: pl.game.village.title, look: "col-span-2 bg-brass" },
  { href: "/games/pets", icon: PawPrint, title: pl.game.pets.title, look: "bg-ink" },
  { href: "/games/snakes", icon: Worm, title: pl.game.snakes.title, look: "bg-sage" },
  { href: "/games/creatures", icon: Users, title: pl.game.creatures.title, look: "bg-terracotta" },
  { href: "/games/cars", icon: CarFront, title: pl.game.cars.title, look: "bg-ink-muted" },
];

/** Big pictures to choose from; the children who play cannot read yet. */
export default async function GamesPage() {
  await requireVillager();
  return (
    <main className="game-surface min-h-full flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <h1 className="sr-only">{pl.game.title}</h1>
      <div className="w-full max-w-2xl grid grid-cols-2 gap-4">
        {DOORS.map(({ href, icon: Picture, title, look }) => (
          <Link
            key={href}
            href={href}
            className={`h-44 sm:h-56 rounded-3xl shadow-card text-paper flex flex-col items-center justify-center gap-3 hover:opacity-90 transition-opacity ${look}`}
          >
            <Picture className="w-20 h-20 sm:w-28 sm:h-28" />
            <span className="px-2 text-center text-base">{title}</span>
          </Link>
        ))}
        <ThemeDoor
          className="col-span-2 h-16 rounded-3xl bg-paper-elevated border border-line text-brass inline-flex items-center justify-center hover:border-line-strong transition-colors"
          iconClass="w-9 h-9"
        />
      </div>
    </main>
  );
}
