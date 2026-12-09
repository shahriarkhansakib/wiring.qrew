import { describe, expect, it } from "vitest";
import {
  buildTransitionEdgePaths,
  offsetCubicBezier,
  parseCubicBezier,
  shortenCubicBezier,
} from "../edge-geometry";

describe("edge-geometry", () => {
  describe("happy", () => {
    it("offsets control points and shortens the marker path before the target handle", () => {
      const basePath = "M0,0 C0,100 0,100 0,200";
      const { path, markerPath } = buildTransitionEdgePaths(basePath, 24, "edge-1");

      expect(path).toBe("M0,0 C24,100 24,100 0,200");

      const markerPoints = parseCubicBezier(markerPath, "edge-1");
      expect(markerPoints.x0).toBe(0);
      expect(markerPoints.y0).toBe(0);
      expect(markerPoints.y3).toBeGreaterThan(150);
      expect(markerPoints.y3).toBeLessThan(200);
    });
  });

  describe("edge", () => {
    it("returns identical control points when curveOffset is zero", () => {
      const points = parseCubicBezier("M10,20 C10,60 50,60 50,100");
      expect(offsetCubicBezier(points, 0)).toBe(points);
    });

    it("handles very short edges without collapsing or producing NaN", () => {
      const points = parseCubicBezier("M0,0 C0,2 0,2 0,4");
      const shortened = shortenCubicBezier(points);

      expect(Number.isFinite(shortened.x3)).toBe(true);
      expect(Number.isFinite(shortened.y3)).toBe(true);
      expect(shortened.y3).toBeGreaterThan(0);
      expect(shortened.y3).toBeLessThan(4);
    });

    it("handles zero-length edges safely", () => {
      const points = parseCubicBezier("M10,10 C10,10 10,10 10,10");
      expect(shortenCubicBezier(points)).toEqual(points);
    });
  });

  describe("error", () => {
    it("throws a descriptive error for malformed path strings", () => {
      expect(() => parseCubicBezier("M0,0 L100,100", "bad-edge")).toThrow(
        'Could not calculate the Bezier route for transition "bad-edge".',
      );
      expect(() => parseCubicBezier("not-a-path", "bad-edge-2")).toThrow(
        'Could not calculate the Bezier route for transition "bad-edge-2".',
      );
    });
  });
});
