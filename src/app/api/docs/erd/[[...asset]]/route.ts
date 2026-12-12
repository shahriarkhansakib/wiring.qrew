import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isDocsEnabled } from "@/api/config";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function resolveErdAssetPath(erdRoot: string, segments: string[]): string | null {
  const joined = segments.length > 0 ? segments.join("/") : "index.html";
  if (joined.includes("\0")) return null;
  const resolved = path.resolve(erdRoot, joined);
  const rootPrefix = erdRoot.endsWith(path.sep) ? erdRoot : `${erdRoot}${path.sep}`;
  if (resolved !== erdRoot && !resolved.startsWith(rootPrefix)) {
    return null;
  }
  return resolved;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ asset?: string[] }> },
): Promise<NextResponse> {
  if (!isDocsEnabled()) {
    return new NextResponse(null, { status: 404 });
  }

  const { asset } = await context.params;
  const segments = asset && asset.length > 0 ? asset : ["index.html"];
  if (segments.some((seg) => seg === ".." || seg === "." || seg.includes("\\"))) {
    return new NextResponse(null, { status: 404 });
  }

  const erdRoot = path.resolve(process.cwd(), "docs", "schema", "erd");
  const filePath = resolveErdAssetPath(erdRoot, segments);
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return new NextResponse(null, { status: 404 });
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";
  const body = fs.readFileSync(filePath);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    },
  });
}
