import { describe, expect, it } from "vitest";
import { buildAuthAliasRedirects } from "../config";

describe("auth alias redirects", () => {
  describe("happy paths", () => {
    it("redirects /login to /sign-in in every mode", () => {
      for (const mode of ["mock", "hybrid", "http"]) {
        expect(buildAuthAliasRedirects(mode)).toEqual([
          {
            source: "/login",
            destination: "/sign-in",
            permanent: false,
          },
        ]);
      }
    });
  });

  describe("edge cases", () => {
    it("keeps the landing page at / in every mode including http", () => {
      for (const mode of ["mock", "hybrid", "http"]) {
        expect(buildAuthAliasRedirects(mode).some((r) => r.source === "/")).toBe(false);
      }
    });
  });

  describe("error cases", () => {
    it("treats unset and unknown modes consistently without redirecting /", () => {
      expect(buildAuthAliasRedirects(undefined).map((r) => r.source)).toEqual(["/login"]);
      expect(buildAuthAliasRedirects("prod").map((r) => r.source)).toEqual(["/login"]);
    });
  });
});
