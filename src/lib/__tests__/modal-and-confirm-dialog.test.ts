import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import {
  Modal,
  type ModalProps,
  getModalAriaProps,
  isPointerOutsideRect,
  resolveModalClosedBy,
} from "../../components/ui/modal";
import { scanRawTokenViolations } from "./design-token-scales.test";

const ROOT_DIR = path.resolve(process.cwd());
const ModalElement = Modal as React.ComponentType<Omit<ModalProps, "children">>;

describe("Modal and ConfirmDialog primitives", () => {
  describe("happy paths", () => {
    it("resolves closedby and aria attributes cleanly when dismissible with description", () => {
      expect(resolveModalClosedBy(true)).toBe("any");
      expect(getModalAriaProps("title-1", "desc-1", true)).toEqual({
        "aria-labelledby": "title-1",
        "aria-describedby": "desc-1",
      });
    });

    it("renders Modal as a native <dialog> without redundant dialog ARIA attributes or form wrappers", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          ModalElement,
          {
            open: false,
            onClose: () => {},
            title: "Edit Tenant",
            description: "Updates workspace billing defaults.",
            size: "lg",
            footer: React.createElement("span", null, "Footer Actions"),
          },
          React.createElement("p", null, "Middle scrollable content"),
        ),
      );

      expect(html).toContain("<dialog");
      expect(html).toContain('class="qrew-ui-modal qrew-ui-modal--lg"');
      expect(html).toContain('aria-labelledby="');
      expect(html).toContain('aria-describedby="');
      expect(html).not.toContain('role="dialog"');
      expect(html).not.toContain('aria-modal="true"');
      expect(html).not.toContain("<form");
      expect(html).toContain("qrew-ui-modal-header");
      expect(html).toContain("qrew-ui-modal-body");
      expect(html).toContain("qrew-ui-modal-footer");
      expect(html).toContain('aria-label="Close dialog"');
      expect(html).toContain("Edit Tenant");
      expect(html).toContain("Updates workspace billing defaults.");
    });

    it("renders ConfirmDialog with title, description, optional Do not ask again checkbox, and Cancel/Confirm controls", () => {
      const html = renderToStaticMarkup(
        React.createElement(ConfirmDialog, {
          open: false,
          onClose: () => {},
          onConfirm: () => {},
          title: "Apply Policy?",
          description: "Updates default settings.",
          confirmLabel: "Apply",
          cancelLabel: "Back",
          icon: "shield",
          doNotAskAgain: {
            label: "Skip next time",
            checked: true,
            onChange: () => {},
          },
        }),
      );

      expect(html).toContain("Apply Policy?");
      expect(html).toContain("Updates default settings.");
      expect(html).toContain("Skip next time");
      expect(html).toContain("checked");
      expect(html).toContain("Back");
      expect(html).toContain("Apply");
      expect(html).toContain("qrew-ui-confirm-icon--default");
    });

    it("keeps modal.tsx, confirm-dialog.tsx, and ui-primitives.css free of raw token violations", () => {
      const modalSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/ui/modal.tsx"),
        "utf8",
      );
      const confirmSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/ui/confirm-dialog.tsx"),
        "utf8",
      );
      const primitivesCss = fs.readFileSync(
        path.join(ROOT_DIR, "src/styles/ui-primitives.css"),
        "utf8",
      );

      expect(scanRawTokenViolations("src/components/ui/modal.tsx", modalSrc)).toEqual([]);
      expect(
        scanRawTokenViolations("src/components/ui/confirm-dialog.tsx", confirmSrc),
      ).toEqual([]);
      expect(scanRawTokenViolations("src/styles/ui-primitives.css", primitivesCss)).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("detects outside backdrop pointers accurately so drag-out releases from inside do not dismiss", () => {
      const rect = { left: 100, right: 500, top: 80, bottom: 420 };
      // Inside and border points are NOT outside
      expect(isPointerOutsideRect(250, 200, rect)).toBe(false);
      expect(isPointerOutsideRect(100, 80, rect)).toBe(false);
      expect(isPointerOutsideRect(500, 420, rect)).toBe(false);
      // Outside backdrop points ARE outside
      expect(isPointerOutsideRect(99, 200, rect)).toBe(true);
      expect(isPointerOutsideRect(501, 200, rect)).toBe(true);
      expect(isPointerOutsideRect(250, 79, rect)).toBe(true);
      expect(isPointerOutsideRect(250, 421, rect)).toBe(true);
    });

    it("locks dismissal (`closedby=none`) and omits header close button when dismissible is false", () => {
      expect(resolveModalClosedBy(false)).toBe("none");

      const html = renderToStaticMarkup(
        React.createElement(
          ModalElement,
          {
            open: false,
            onClose: () => {},
            title: "Unsaved Changes",
            dismissible: false,
          },
          React.createElement("p", null, "Body"),
        ),
      );

      expect(html).not.toContain('aria-label="Close dialog"');
    });

    it("renders danger ConfirmDialog styling and disables close, cancel, and confirm buttons while loading without hiding the close button", () => {
      const html = renderToStaticMarkup(
        React.createElement(ConfirmDialog, {
          open: false,
          onClose: () => {},
          onConfirm: () => {},
          title: "Revoke Key?",
          description: "Tokens stop working immediately.",
          variant: "danger",
          loading: true,
          confirmLabel: "Revoke",
          cancelLabel: "Keep Key",
          icon: "alert",
        }),
      );

      expect(html).toContain("qrew-ui-confirm-icon--danger");
      expect(html).toContain("qrew-ui-btn--danger");
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Close dialog"');
      // Close, Cancel, and Confirm buttons should all be disabled while loading
      const disabledMatches = html.match(/disabled=""/g) ?? [];
      expect(disabledMatches.length).toBe(3);
    });
  });

  describe("error cases", () => {
    it("omits aria-describedby when no description is provided", () => {
      expect(getModalAriaProps("title-1", "desc-1", false)).toEqual({
        "aria-labelledby": "title-1",
      });

      const html = renderToStaticMarkup(
        React.createElement(
          ModalElement,
          {
            open: false,
            onClose: () => {},
            title: "Minimal Dialog",
          },
          React.createElement("div", null, "Content"),
        ),
      );

      expect(html).toContain('aria-labelledby="');
      expect(html).not.toContain("aria-describedby=");
    });

    it("never injects an unconditional open attribute when closed", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          ModalElement,
          {
            open: false,
            onClose: () => {},
            title: "Closed Dialog",
          },
          React.createElement("div", null, "Hidden"),
        ),
      );

      expect(html).not.toMatch(/<dialog[^>]*\sopen(?:=|\s|>)/);
    });
  });
});
