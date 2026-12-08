export interface CubicBezierPoints {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
}

const NUMBER_PATTERN = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

export function parseCubicBezier(path: string, edgeId = "unknown"): CubicBezierPoints {
  const coordinates = path.match(NUMBER_PATTERN)?.map(Number);
  if (!coordinates || coordinates.length !== 8 || coordinates.some((value) => !Number.isFinite(value))) {
    throw new Error(`Could not calculate the Bezier route for transition "${edgeId}".`);
  }
  const [x0, y0, x1, y1, x2, y2, x3, y3] = coordinates;
  return { x0, y0, x1, y1, x2, y2, x3, y3 };
}

export function formatCubicBezier(points: CubicBezierPoints): string {
  return `M${points.x0},${points.y0} C${points.x1},${points.y1} ${points.x2},${points.y2} ${points.x3},${points.y3}`;
}

export function offsetCubicBezier(points: CubicBezierPoints, curveOffset: number): CubicBezierPoints {
  if (curveOffset === 0) return points;
  return {
    ...points,
    x1: points.x1 + curveOffset,
    x2: points.x2 + curveOffset,
  };
}

export function shortenCubicBezier(points: CubicBezierPoints, pullbackPx = 26): CubicBezierPoints {
  const approxLen = Math.hypot(points.x3 - points.x0, points.y3 - points.y0);
  if (approxLen === 0) return points;

  const t = Math.max(0.76, Math.min(0.92, 1 - pullbackPx / Math.max(approxLen, 80)));
  const lerp = (a: number, b: number) => a + (b - a) * t;

  const q0x = lerp(points.x0, points.x1);
  const q0y = lerp(points.y0, points.y1);
  const q1x = lerp(points.x1, points.x2);
  const q1y = lerp(points.y1, points.y2);
  const q2x = lerp(points.x2, points.x3);
  const q2y = lerp(points.y2, points.y3);

  const r0x = lerp(q0x, q1x);
  const r0y = lerp(q0y, q1y);
  const r1x = lerp(q1x, q2x);
  const r1y = lerp(q1y, q2y);

  const endX = lerp(r0x, r1x);
  const endY = lerp(r0y, r1y);

  return {
    x0: points.x0,
    y0: points.y0,
    x1: q0x,
    y1: q0y,
    x2: r0x,
    y2: r0y,
    x3: endX,
    y3: endY,
  };
}

export function buildTransitionEdgePaths(
  basePath: string,
  curveOffset: number,
  edgeId = "unknown",
): { path: string; markerPath: string } {
  const basePoints = parseCubicBezier(basePath, edgeId);
  const offsetPoints = offsetCubicBezier(basePoints, curveOffset);
  const shortenedPoints = shortenCubicBezier(offsetPoints);
  return {
    path: formatCubicBezier(offsetPoints),
    markerPath: formatCubicBezier(shortenedPoints),
  };
}
