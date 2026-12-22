import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RouteNotFound } from "../RouteNotFound";

const mockUseAccess = vi.fn<() => { signInTenantSlug: string | null }>(() => ({
  signInTenantSlug: null,
}));
const mockSignOut = vi.fn();
const mockUseShellSignOut = vi.fn<
  (memberTenantSlug?: string | null) => { signOut: () => void; pending: boolean }
>(() => ({
  signOut: mockSignOut,
  pending: false,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: React.ReactNode;
  }) => React.createElement("a", { href, className }, children),
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  useAccess: () => mockUseAccess(),
}));

vi.mock("@/api", () => ({ useClientHost: () => ({ kind: "qrew" }) }));

vi.mock("../useShellSignOut", () => ({
  useShellSignOut: (memberTenantSlug?: string | null) => mockUseShellSignOut(memberTenantSlug),
}));

describe("RouteNotFound", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAccess.mockReturnValue({ signInTenantSlug: null });
    mockUseShellSignOut.mockReturnValue({ signOut: mockSignOut, pending: false });
  });

  describe("happy paths", () => {
    it("offers a member their workspace link and Sign out without the Qrew home link", () => {
      mockUseAccess.mockReturnValue({ signInTenantSlug: "harbor-shop" });

      const html = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "office" }));

      expect(html).toContain("Office not found");
      expect(html).toContain('href="/t/harbor-shop/workspace"');
      expect(html).toContain("Go to my workspace");
      expect(html).toContain("Sign out");
      expect(html).not.toContain("Go to the Qrew home page");
      expect(html).not.toContain('href="/"');
      expect(mockUseShellSignOut).toHaveBeenCalledWith("harbor-shop");
    });

    it("offers a non-member the Qrew home link without member exit actions", () => {
      mockUseAccess.mockReturnValue({ signInTenantSlug: null });

      const html = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "office" }));

      expect(html).toContain("Office not found");
      expect(html).toContain('href="/"');
      expect(html).toContain("Go to the Qrew home page");
      expect(html).not.toContain("Go to my workspace");
      expect(html).not.toContain("Sign out");
      expect(mockUseShellSignOut).not.toHaveBeenCalled();
    });
  });

  describe("edge cases", () => {
    it("disables the Sign out button while sign-out is pending", () => {
      mockUseAccess.mockReturnValue({ signInTenantSlug: "harbor-shop" });
      mockUseShellSignOut.mockReturnValue({ signOut: mockSignOut, pending: true });

      const html = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "office" }));

      expect(html).toMatch(/<button[^>]*disabled[^>]*>Sign out<\/button>/);
    });

    it("renders entity-specific copy for each missing route entity and encodes the workspace slug", () => {
      mockUseAccess.mockReturnValue({ signInTenantSlug: "harbor shop" });

      const tenantHtml = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "tenant" }));
      const deptHtml = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "department" }));
      const memberHtml = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "member" }));

      expect(tenantHtml).toContain("Tenant not found");
      expect(tenantHtml).toContain('href="/t/harbor%20shop/workspace"');
      expect(deptHtml).toContain("Department not found");
      expect(memberHtml).toContain("Member not found");
    });
  });

  describe("error cases", () => {
    it("falls back to the Qrew home link when signInTenantSlug is an empty string", () => {
      mockUseAccess.mockReturnValue({ signInTenantSlug: "" });

      const html = renderToStaticMarkup(React.createElement(RouteNotFound, { missing: "office" }));

      expect(html).toContain('href="/"');
      expect(html).toContain("Go to the Qrew home page");
      expect(html).not.toContain("/t//workspace");
      expect(mockUseShellSignOut).not.toHaveBeenCalled();
    });
  });
});
