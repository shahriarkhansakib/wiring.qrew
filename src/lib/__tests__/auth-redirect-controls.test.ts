import { describe, expect, it } from "vitest";
import { parseInvitationSignInPath, sanitizeReturnPath } from "../auth-redirect";

describe("return paths with control characters", () => {
  describe("happy paths", () => {
    it("keeps an ordinary path", () => {
      expect(sanitizeReturnPath("/office/shop/main/orders")).toBe("/office/shop/main/orders");
    });
  });

  describe("edge cases", () => {
    it("keeps an encoded tab, which stays part of the path", () => {
      expect(sanitizeReturnPath("/account/a%09b")).toBe("/account/a%09b");
    });
  });

  describe("error cases", () => {
    it("rejects characters a URL parser would drop", () => {
      for (const path of ["/\t/evil.example", "/\n/evil.example", "/\u0000/evil.example"]) {
        expect(sanitizeReturnPath(path)).toBeNull();
      }
      expect(parseInvitationSignInPath("/t/sh\top/sign-in")).toBeNull();
    });
  });
});
