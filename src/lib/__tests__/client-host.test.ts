import { describe, expect, it } from "vitest";
import { resolveSignInUrlForPath } from "../auth-redirect";
import { isQrewOwnHost } from "../client-host";

describe("client host", () => {
  describe("happy paths", () => {
    it("treats a client's own address as a client host", () => {
      expect(isQrewOwnHost("app.acme.com")).toBe(false);
      expect(isQrewOwnHost("app.sst.localhost")).toBe(false);
    });

    it("sends a signed-out visitor of a client address to that company's sign-in", () => {
      expect(
        resolveSignInUrlForPath("/office/acme/dhaka/orders", { hostname: "app.acme.com" }),
      ).toBe("/t/acme/sign-in?next=%2Foffice%2Facme%2Fdhaka%2Forders");
    });
  });

  describe("edge cases", () => {
    it.each(["localhost", "127.0.0.1", "192.168.1.20", "[::1]", "devbox", ""])(
      "keeps %s as Qrew's own",
      (hostname) => {
        expect(isQrewOwnHost(hostname)).toBe(true);
      },
    );

    it("keeps the deployment addresses as Qrew's own, whatever the case or trailing dot", () => {
      expect(isQrewOwnHost("wiring-qrew.vercel.app")).toBe(true);
      expect(isQrewOwnHost("Someone.GitHub.io.")).toBe(true);
    });

    it("keeps the universal sign-in on Qrew's own address", () => {
      expect(
        resolveSignInUrlForPath("/office/acme/dhaka/orders", { hostname: "localhost" }),
      ).toMatch(/^\/sign-in\?/);
    });
  });

  describe("error cases", () => {
    it("does not accept a look-alike of a deployment address", () => {
      expect(isQrewOwnHost("vercel.app.acme.com")).toBe(false);
      expect(isQrewOwnHost("acmevercel.app")).toBe(false);
    });
  });
});
