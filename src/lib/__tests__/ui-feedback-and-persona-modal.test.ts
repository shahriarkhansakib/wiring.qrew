import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  UiFeedbackProvider,
  readSkipConfirmFlag,
  resolveConfirmKey,
  resolveConfirmVariant,
  resolveModalSize,
  useUiFeedback,
  writeSkipConfirmFlag,
} from "../../components/providers/UiFeedbackProvider";
import { DEMO_PERSONAS } from "../../components/shell/PersonaModal";
import { scanRawTokenViolations } from "./design-token-scales.test";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const ROOT_DIR = path.resolve(process.cwd());

describe("UiFeedbackProvider and PersonaModal", () => {
  describe("happy paths", () => {
    it("derives consistent confirm preference keys from titles or explicit overrides", () => {
      expect(resolveConfirmKey("Delete Item?")).toBe("qrew_skip_confirm_delete_item_");
      expect(resolveConfirmKey("Ignored Title", "custom_skip_key")).toBe("custom_skip_key");
    });

    it("maps legacy confirmClass hints and modal sizes cleanly", () => {
      expect(resolveConfirmVariant("btn-danger")).toBe("danger");
      expect(resolveConfirmVariant(undefined)).toBe("danger");
      expect(resolveConfirmVariant("btn-primary")).toBe("default");
      expect(resolveConfirmVariant("btn-secondary")).toBe("default");

      expect(resolveModalSize(undefined)).toBe("md");
      expect(resolveModalSize("sm")).toBe("sm");
      expect(resolveModalSize("lg")).toBe("lg");
      expect(resolveModalSize("xl")).toBe("xl");
    });

    it("provides all 4 distinct demo personas with tokenized badge and avatar variants", () => {
      expect(DEMO_PERSONAS).toHaveLength(4);
      const ids = new Set(DEMO_PERSONAS.map((p) => p.userId));
      expect(ids.size).toBe(4);
      for (const persona of DEMO_PERSONAS) {
        expect(persona.href.startsWith("/")).toBe(true);
        expect(["platform", "tenant", "office", "member"]).toContain(persona.avatarVariant);
      }
    });

    it("renders UiFeedbackProvider with Modal and ConfirmDialog children cleanly", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          UiFeedbackProvider,
          null,
          React.createElement("main", null, "App Content"),
        ),
      );

      expect(html).toContain("App Content");
      expect(html).toContain("<dialog");
      expect(html).toContain("qrew-ui-confirm-dialog");
    });
  });

  describe("edge cases", () => {
    it("returns null preference key when neither title nor explicit key is provided", () => {
      expect(resolveConfirmKey(undefined, null)).toBeNull();
      expect(resolveConfirmKey("", null)).toBeNull();
    });

    it("handles missing or throwing localStorage safely in skip-confirm helpers", () => {
      expect(readSkipConfirmFlag("qrew_skip_confirm_any")).toBe(false);
      expect(() => writeSkipConfirmFlag("qrew_skip_confirm_any")).not.toThrow();

      const throwingStorage = {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      };
      vi.stubGlobal("window", { localStorage: throwingStorage });
      try {
        expect(readSkipConfirmFlag("qrew_skip_confirm_test")).toBe(false);
        expect(() => writeSkipConfirmFlag("qrew_skip_confirm_test")).not.toThrow();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("keeps updated modal.tsx and ui-primitives.css free of raw token violations", () => {
      const modalSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/ui/modal.tsx"),
        "utf8",
      );
      const primitivesCss = fs.readFileSync(
        path.join(ROOT_DIR, "src/styles/ui-primitives.css"),
        "utf8",
      );

      expect(scanRawTokenViolations("src/components/ui/modal.tsx", modalSrc)).toEqual([]);
      expect(scanRawTokenViolations("src/styles/ui-primitives.css", primitivesCss)).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("throws a helpful error when useUiFeedback is called outside UiFeedbackProvider", () => {
      function OrphanConsumer() {
        useUiFeedback();
        return null;
      }

      expect(() => renderToStaticMarkup(React.createElement(OrphanConsumer))).toThrow(
        "useUiFeedback must be used inside UiFeedbackProvider.",
      );
    });
  });
});
