import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Vertical-slice boundaries.
const noAppImports = {
  group: ["@/app", "@/app/*"],
  message: "Nothing may import from src/app — routes are leaves.",
};
const noFeatureInternals = {
  // client.ts: the browser-safe part of a slice's API, for other slices'
  // client components (index.ts also exports server-only queries).
  // server.ts: the UI-free part, for code the job worker loads (index.ts
  // also exports components, which the worker can't load).
  group: ["@/features/*/*", "!@/features/*/client", "!@/features/*/server"],
  message:
    "Import other features only through their public API: '@/features/<name>' (index.ts), '@/features/<name>/client' from client components, or '@/features/<name>/server' from code the worker loads.",
};
const noFeatures = {
  group: ["@/features", "@/features/*"],
  message: "src/shared must not depend on features.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/app/**", "src/features/**", "src/remotion/**", "src/worker/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noAppImports, noFeatureInternals] },
      ],
    },
  },
  {
    // The worker may also import a feature's `jobs` entry (its job handlers),
    // because the feature's index.ts carries UI code the worker must not load.
    files: ["src/worker/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            noAppImports,
            {
              group: ["@/features/*/*", "!@/features/*/jobs"],
              message:
                "The worker imports features only via '@/features/<name>/jobs'.",
            },
          ],
        },
      ],
    },
  },
  {
    // Renders the worker's emails: only their templates, which carry no
    // server code (see src/shared/email/worker.ts).
    files: ["src/worker/render-email.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            noAppImports,
            {
              group: ["@/features/*/*", "!@/features/*/emails"],
              message:
                "render-email.tsx imports features only via '@/features/<name>/emails'.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/shared/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noAppImports, noFeatures] },
      ],
    },
  },
  {
    // `_`-prefixed names are intentionally unused (e.g. a Playwright
    // fixture requested only for its side effect).
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // Playwright fixtures pass values via a callback named `use`, which the
    // React hooks rule mistakes for React's use() hook.
    files: ["tests/e2e/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Prisma generated client
    "src/shared/db/generated/**",
  ]),
]);

export default eslintConfig;
