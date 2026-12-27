import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const color = (name: string) => `rgb(var(--color-${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/components/**/*.tsx", "./src/app/**/*.tsx"],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: color("paper"),
          subtle: color("paper-subtle"),
          elevated: color("paper-elevated"),
          muted: color("paper-muted"),
        },
        ink: { DEFAULT: color("ink"), muted: color("ink-muted"), subtle: color("ink-subtle") },
        line: { DEFAULT: color("line"), strong: color("line-strong") },
        sage: { DEFAULT: color("sage"), soft: color("sage-soft") },
        terracotta: { DEFAULT: color("terracotta"), soft: color("terracotta-soft") },
        brass: { DEFAULT: color("brass"), soft: color("brass-soft") },
        shade: color("shade"),
        meadow: color("meadow"),
        sky: color("sky"),
      },
      fontFamily: {
        // Every system brings its own round letters, so the game ships none.
        sans: ["ui-rounded", "SF Pro Rounded", "Nunito", "Segoe UI", "Roboto", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(28, 27, 25, 0.12)",
      },
    },
  },
  plugins: [
    // For phones that are held sideways, where there is hardly any height for buttons.
    plugin(({ addVariant }) => addVariant("short", "@media (max-height: 500px)")),
  ],
};

export default config;
