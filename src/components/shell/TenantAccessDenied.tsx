"use client";

import React from "react";
import Link from "next/link";
import { useMyOffices, useTenantAccessContext } from "@/api";
import { AccessDenied, type AccessDeniedProps, Button, Stack } from "@/components/ui";
import { tenantAccessLinks } from "./tenant-access-links";
import { useShellSignOut } from "./useShellSignOut";

/**
 * A 403 on a tenant or office route: links to what this session can open, and Sign out. A tenant
 * member is never sent to the universal Account Hub, which their account cannot use.
 */
export function TenantAccessDenied({
  tenantSlug,
  officeSlug,
  reason,
}: {
  tenantSlug: string;
  officeSlug?: string;
  reason: AccessDeniedProps["reason"];
}) {
  const access = useTenantAccessContext(tenantSlug);
  const offices = useMyOffices(access.data?.tenant.id ?? "");
  const { signOut, pending } = useShellSignOut(
    access.data?.actorKind === "universal_user" ? null : undefined
  );
  const links = tenantAccessLinks({
    tenantSlug,
    officeSlug,
    access: access.data,
    offices: offices.data,
  });

  return (
    <AccessDenied
      reason={reason}
      actions={
        <Stack direction="horizontal" gap="2" wrap>
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="btn btn-primary btn-sm">
              {link.label}
            </Link>
          ))}
          {offices.error ? (
            <Button variant="secondary" size="sm" onClick={() => void offices.refetch()}>
              Try again
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={signOut} disabled={pending}>
            Sign out
          </Button>
        </Stack>
      }
    />
  );
}
