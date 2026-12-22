"use client";

import React from "react";
import { useMyOffices } from "@/api";
import type { AccessDeniedReason } from "@/components/ui/access-denied";
import { isAssignedOffice } from "@/lib/member-landing";
import { RouteSuspenseFallback } from "./RouteSuspenseFallback";

/**
 * Why an office is closed to someone with no office grant there. The snapshot drops a grant with no
 * permissions, so `my-offices` tells an assignment without a role from no assignment at all. It is
 * read again on every visit: the assignment may have just ended.
 */
export function OfficeAccessGate({
  tenantId,
  officeId,
  render,
}: {
  tenantId: string;
  officeId: string;
  render: (reason: AccessDeniedReason) => React.ReactNode;
}) {
  const offices = useMyOffices(tenantId, { refetchOnMount: "always" });

  if (!offices.isFetchedAfterMount) return <RouteSuspenseFallback />;
  if (offices.isError) return <>{render("no-grant")}</>;

  const mine = offices.data?.find((office) => office.id.toLowerCase() === officeId.toLowerCase());
  return <>{render(mine && isAssignedOffice(mine) ? "no-role" : "not-assigned")}</>;
}
