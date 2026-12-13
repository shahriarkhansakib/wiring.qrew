import { describe, expect, it } from "vitest";
import { buildAuthAliasRedirects } from "../config";

describe("auth alias redirects", () => {
  describe("happy paths", () => {
    it("redirects /login to /sign-in in every mode", () => {
      for (const mode of ["mock", "hybrid", "http"]) {
        expect(buildAuthAliasRedirects(mode)).toContainEqual({
          source: "/login",
          destination: "/sign-in",
          permanent: false,
        });
      }
    });

    it("sends / to the account hub in http mode", () => {
      expect(buildAuthAliasRedirects("http")).toContainEqual({
        source: "/",
        destination: "/account/hub",
        permanent: false,
      });
    });
  });

  describe("edge cases", () => {
    it("keeps the landing page at / in mock and hybrid mode", () => {
      for (const mode of ["mock", "hybrid"]) {
        expect(buildAuthAliasRedirects(mode).some((r) => r.source === "/")).toBe(false);
      }
    });
  });

  describe("error cases", () => {
    it("treats unset and unknown modes as mock (no / redirect)", () => {
      expect(buildAuthAliasRedirects(undefined).map((r) => r.source)).toEqual(["/login"]);
      expect(buildAuthAliasRedirects("prod").map((r) => r.source)).toEqual(["/login"]);
    });
  });
});
