// The site Remotion renders from: src/remotion, bundled. Building it takes
// a while (minutes on a fresh server), so the worker's image has it ready
// (Dockerfile.worker runs this file) and REMOTION_BUNDLE_DIR says where.
// Without it, in development, each render builds it.
import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { bundle } from "@remotion/bundler"

export function buildBundle(outDir?: string) {
  // webpack's cache (node_modules/.cache) makes repeat bundles quick.
  return bundle({
    entryPoint: resolve(process.cwd(), "src/remotion/index.ts"),
    outDir,
    // The app's "@/…" imports.
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        alias: {
          ...config.resolve?.alias,
          "@": resolve(process.cwd(), "src"),
        },
      },
    }),
  })
}

/** The bundle that came with the image, or a new one. */
export async function getBundle() {
  const ready = process.env.REMOTION_BUNDLE_DIR
  if (ready && existsSync(join(ready, "index.html"))) return ready
  return buildBundle()
}

// Run directly: node --import tsx src/shared/render/bundle.ts <directory>
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await buildBundle(resolve(process.argv[2]!))
}
