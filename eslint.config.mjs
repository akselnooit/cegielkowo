import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "node_modules/**", "data/**", "next-env.d.ts"]),
  {
    rules: {
      // The pictures of the buildings are drawn on the device, there is nothing to optimise.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
