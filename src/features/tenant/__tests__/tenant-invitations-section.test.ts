import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import type { TenantInvitationDto } from "@/contracts";
import { TenantInvitationsSection } from "../TenantInvitationsSection";

const invitation = (over: Partial<TenantInvitationDto>) =>
  ({
    id: "019b5a00-0000-7000-8000-000000000001",
    email: "new@sst.test",
    roleName: "Tenant Member",
    officeName: null,
    officeRoleKey: null,
    status: "pending",
    expiresAt: "2026-12-31T00:00:00.000Z",
    ...over,
  }) as TenantInvitationDto;

function render(over: Partial<React.ComponentProps<typeof TenantInvitationsSection>> = {}) {
  return renderToStaticMarkup(
    React.createElement(TenantInvitationsSection, {
      invitations: [invitation({})],
      isLoading: false,
      isError: false,
      error: null,
      canRevokeInvite: true,
      onRevokeInvitation: vi.fn(),
      ...over,
    })
  );
}

describe("TenantInvitationsSection", () => {
  describe("happy paths", () => {
    it("lists an invitation with its columns and the revoke action", () => {
      const html = render();
      for (const text of ["Email", "Status", "Expires", "Actions", "new@sst.test", "2026-12-31"]) {
        expect(html).toContain(text);
      }
      expect(html).toContain("Revoke");
    });
  });

  describe("edge cases", () => {
    it("shows the shared empty state when there are none", () => {
      const html = render({ invitations: [] });
      expect(html).toContain("No invitations");
      expect(html).toContain("Pending and past staff invitations appear here.");
    });

    it("offers no revoke for an invitation that is over", () => {
      expect(render({ invitations: [invitation({ status: "accepted" })] })).not.toContain("Revoke");
    });
  });

  describe("error cases", () => {
    it("hides the revoke action from someone who may not use it", () => {
      expect(render({ canRevokeInvite: false })).not.toContain("Revoke");
    });

    it("shows the server's message instead of the list", () => {
      const error = new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Invites down" });
      const html = render({ isError: true, error });
      expect(html).toContain("Invites down");
      expect(html).not.toContain("<table");
    });
  });
});
