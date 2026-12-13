import type { NextConfig } from "next";
import {
  buildAuthAliasRedirects,
  buildBackendRewrites,
  buildDocsGateRewrites,
} from "./src/api/config";

/**
 * Static export for GitHub Pages is opt-in via STATIC_EXPORT=true so local
 * `pnpm dev` / `pnpm build` keep server redirects and the root base path.
 * NEXT_PUBLIC_BASE_PATH is the repo sub-path, e.g. "/wiring.qrew".
 */
const isStaticExport = process.env.STATIC_EXPORT === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;
const backendRewrites = buildBackendRewrites(process.env.QREW_BACKEND_ORIGIN);
const docsGateRewrites = buildDocsGateRewrites(process.env.NEXT_PUBLIC_API_MODE);

const nextConfig: NextConfig = {
  // Cache Components and partial prefetching enable PPR, which `output: "export"`
  // rejects. The app uses no "use cache" APIs, so export loses nothing here.
  cacheComponents: !isStaticExport,
  partialPrefetching: !isStaticExport,
  reactCompiler: true,
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        // Exclude CSS Modules so Next.js handles them instead of @tailwindcss/turbopack (`as: "*.css"`
        // compiles them as global CSS, breaks `:global(...)`, and makes module exports `undefined`).
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isStaticExport
    ? {
        output: "export" as const,
        basePath,
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        async redirects() {
          return [
            ...buildAuthAliasRedirects(process.env.NEXT_PUBLIC_API_MODE),
            { source: "/platform", destination: "/platform/overview", permanent: false },
            { source: "/super-admin", destination: "/super-admin/overview", permanent: false },
            { source: "/tenant", destination: "/tenant/sst/overview", permanent: false },
            { source: "/tenant/:tenantSlug", destination: "/tenant/:tenantSlug/overview", permanent: false },
            {
              source: "/tenant-super-admin",
              destination: "/tenant-super-admin/sst/overview",
              permanent: false,
            },
            {
              source: "/tenant-super-admin/:tenantSlug",
              destination: "/tenant-super-admin/:tenantSlug/overview",
              permanent: false,
            },
            { source: "/tenant-landing", destination: "/tenant-landing/sst", permanent: false },
            { source: "/docs", destination: "/docs/ui-components/design-system", permanent: false },
            {
              source: "/docs/ui-components",
              destination: "/docs/ui-components/design-system",
              permanent: false,
            },
            {
              source: "/ui-components",
              destination: "/docs/ui-components/design-system",
              permanent: false,
            },
            {
              source: "/ui-components/overview",
              destination: "/docs/ui-components/design-system",
              permanent: false,
            },
            {
              source: "/ui-components/:path*",
              destination: "/docs/ui-components/:path*",
              permanent: false,
            },
          ];
        },
        ...(docsGateRewrites.length > 0 || backendRewrites.length > 0
          ? {
              async rewrites() {
                if (docsGateRewrites.length === 0) {
                  return backendRewrites;
                }
                return {
                  beforeFiles: docsGateRewrites,
                  afterFiles: backendRewrites,
                  fallback: [],
                };
              },
            }
          : {}),
      }),
};

export default nextConfig;
