import { describe, expect, it } from "vitest";
import { isChatbotEnabled } from "../QrewChatbot";

describe("QrewChatbot http-mode gate", () => {
  describe("happy paths", () => {
    it("enables the prototype chatbot in mock and hybrid modes", () => {
      expect(isChatbotEnabled("mock")).toBe(true);
      expect(isChatbotEnabled("hybrid")).toBe(true);
    });

    it("disables the prototype chatbot in http production mode", () => {
      expect(isChatbotEnabled("http")).toBe(false);
    });
  });
});
