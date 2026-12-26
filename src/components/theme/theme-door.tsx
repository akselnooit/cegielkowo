"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, Sparkles } from "lucide-react";
import { Sheet } from "@/components/shared/sheet";
import { ThemePicture } from "@/components/theme/theme-pictures";
import { pl } from "@/i18n/pl";
import { forget, readStored, store } from "@/lib/storage";
import { THEMES, THEME_KEY, parseTheme, type ThemeId } from "@/lib/themes";

function change(theme: ThemeId): void {
  // The usual style is the one a device has when it remembers nothing.
  if (theme === "classic") forget(THEME_KEY);
  else store(THEME_KEY, theme);
  // Everything is drawn for one style, so it all begins anew. Moves that wait are kept on the device.
  window.location.reload();
}

const never = () => () => {};

/** Chooses the style of the game on this device. Nobody else can see which one it is. */
export function ThemeDoor({ className, iconClass }: { className: string; iconClass: string }) {
  const [open, setOpen] = useState(false);
  // On the server nobody knows the style yet.
  const current = useSyncExternalStore(never, () => parseTheme(readStored(THEME_KEY)), () => "classic" as ThemeId);
  return (
    <>
      <button type="button" aria-label={pl.themes.title} onClick={() => setOpen(true)} className={className}>
        <Sparkles className={iconClass} />
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60] text-ink">
            <Sheet label={pl.themes.title} onClose={() => setOpen(false)}>
              <ul className="overflow-y-auto overscroll-contain px-4 pt-16 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
                {THEMES.map((theme) => (
                  <li key={theme}>
                    <button
                      type="button"
                      aria-pressed={theme === current}
                      aria-label={pl.themes.names[theme]}
                      onClick={() => (theme === current ? setOpen(false) : change(theme))}
                      className={`relative w-full rounded-2xl border-4 overflow-hidden transition-colors ${
                        theme === current ? "border-sage" : "border-line-strong hover:border-sage"
                      }`}
                    >
                      <ThemePicture theme={theme} className="block w-full h-32" />
                      {theme === current && (
                        <span className="absolute right-2 top-2 w-10 h-10 rounded-full bg-sage text-paper inline-flex items-center justify-center">
                          <Check className="w-7 h-7" />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </Sheet>
          </div>,
          document.body
        )}
    </>
  );
}
