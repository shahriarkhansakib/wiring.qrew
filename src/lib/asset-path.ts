/**
 * Prefixes a root-relative public asset path with the deploy base path.
 *
 * `next/link` and the router apply `basePath` automatically, but plain
 * `<img src>`, `next/image` src strings and metadata icons do not. When the
 * app is exported to a sub-path (e.g. GitHub Pages at `/wiring.qrew`), those
 * references must go through this helper.
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function assetPath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/") || path.startsWith(`${BASE_PATH}/`)) {
    return path;
  }
  return `${BASE_PATH}${path}`;
}
