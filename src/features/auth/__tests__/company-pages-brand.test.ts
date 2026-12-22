import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientHost } from "@/lib/client-host";
import { InvitationAcceptView } from "../InvitationAcceptView";
import { TenantForgotPasswordView } from "../TenantForgotPasswordView";
import { TenantResetPasswordView } from "../TenantResetPasswordView";
import { TenantSignInView } from "../TenantSignInView";

const host = vi.hoisted(() => ({ current: { kind: "qrew" } as ClientHost }));

vi.mock("@/api", async (importOriginal) => {
  const mutation = () => ({ error: null, isPending: false, mutateAsync: vi.fn(), reset: vi.fn() });
  return {
    ...(await importOriginal<typeof import("@/api")>()),
    useClientHost: () => host.current,
    useTenantSignIn: mutation,
    useTenantVerifyTwoFactor: mutation,
    useTenantForgotPassword: mutation,
    useTenantResetPassword: mutation,
    useAcceptInvitation: mutation,
    useInvitationPreview: () => ({ data: undefined, error: null, isPending: false }),
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("token=reset-token"),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => React.createElement("img", { src, alt }),
}));
vi.mock("@/components/providers/QrewThemeProvider", () => ({
  useQrewTheme: () => ({
    theme: { resolvedMode: "light" },
    governance: { effectiveFeatures: { allowModeSwitch: true } },
    togglePersonalMode: vi.fn(),
  }),
}));
vi.mock("@/components/providers/ShellLayoutProvider", () => ({
  useShellLayout: () => ({ setShellFlags: vi.fn() }),
}));
vi.mock("@/components/providers/UiFeedbackProvider", () => ({
  useUiFeedback: () => ({ showToast: vi.fn() }),
}));

const PAGES = [
  ["sign-in", TenantSignInView],
  ["forgot password", TenantForgotPasswordView],
  ["reset password", TenantResetPasswordView],
  ["invitation accept", InvitationAcceptView],
] as const;

const BRAND = { displayName: "Acme Freight", logoUrl: null, iconUrl: null };

function render(view: React.ComponentType<{ tenantSlug: string }>): string {
  const markup = renderToStaticMarkup(React.createElement(view, { tenantSlug: "acme" }));
  // Class names are the design system's (`qrew-ui-*`); only what a person can see or follow counts.
  return markup.replace(/ class="[^"]*"/g, "");
}

/** Links out of the company's own pages. */
const OUTSIDE_HREF_RE = /href="\/(?:"|sign-in|sign-up|account|platform)/;

describe("company pages by address", () => {
  beforeEach(() => {
    host.current = { kind: "client", tenantSlug: "acme", brand: BRAND };
  });

  describe("happy paths", () => {
    it.each(PAGES)("%s shows the client's logo on its address", (_name, view) => {
      host.current = {
        kind: "client",
        tenantSlug: "acme",
        brand: { ...BRAND, logoUrl: "https://cdn.acme.com/logo.png" },
      };

      const html = render(view);

      expect(html).toContain('src="https://cdn.acme.com/logo.png"');
      expect(html).toContain('alt="Acme Freight"');
    });
  });

  describe("edge cases", () => {
    it.each(PAGES)("%s shows the display name as text without a logo", (_name, view) => {
      const html = render(view);

      expect(html).toContain(">Acme Freight</span>");
      expect(html).not.toContain("<img");
    });

    it.each(PAGES)("%s names neither Qrew nor Google on a client address", (_name, view) => {
      const html = render(view);

      expect(html).not.toMatch(/qrew|google/i);
      expect(html).not.toMatch(OUTSIDE_HREF_RE);
    });

    it.each(PAGES)("%s keeps the Qrew brand on Qrew's own address", (_name, view) => {
      host.current = { kind: "qrew" };

      const html = render(view);

      expect(html).toContain('alt="Qrew"');
      expect(html).toContain("/t/acme");
    });
  });

  describe("error cases", () => {
    it.each(PAGES)("%s shows no brand until the address is known", (_name, view) => {
      for (const kind of ["pending", "unknown"] as const) {
        host.current = { kind };
        expect(render(view)).not.toMatch(/qrew|<img/i);
      }
    });
  });
});
