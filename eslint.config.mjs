import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: {
      next: { rootDir: ["apps/control/", "apps/customer/", "apps/webhooks/"] },
    },
  },
  {
    // These Node release helpers must remain CommonJS. Keep all other checks.
    files: ["scripts/recovery/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  globalIgnores([
    "**/node_modules/**",
    "**/.next/**",
    "apps/customer/**",
    "apps/shopify-extension/**",
  ]),
]);
