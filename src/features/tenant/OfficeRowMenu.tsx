"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useAccess } from "@/components/providers/AccessProvider";
import { Button, DropdownMenu, QrewIcon } from "@/components/ui";
import type { OfficeWithOwnerDto } from "@/contracts";
import { hasOfficeAccess } from "@/lib/access";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";

const CONFIG_POLICY = getRoutePolicy("office-config", "overview");

/** The "more" menu of one row. An action the person may not use is left out, not disabled. */
export function OfficeRowMenu({
  office,
  tenantId,
  tenantSlug,
  onOpenAdmin,
  onEdit,
  onToggleStatus,
}: {
  readonly office: OfficeWithOwnerDto;
  readonly tenantId: string;
  readonly tenantSlug: TenantSlug;
  readonly onOpenAdmin: (officeSlug: OfficeSlug) => void;
  readonly onEdit?: (office: OfficeWithOwnerDto) => void;
  readonly onToggleStatus?: (office: OfficeWithOwnerDto) => void;
}) {
  const router = useRouter();
  const t = useTerms();
  const { snapshot } = useAccess();
  const officeSlug = office.slug as OfficeSlug;
  const canConfigure = evaluateRoutePolicy(CONFIG_POLICY, snapshot, {
    tenantId,
    officeId: office.id,
  }).allowed;

  const items = [
    // Office pages open for the people assigned there, never for a tenant role alone.
    ...(hasOfficeAccess(snapshot, office.id)
      ? [
          {
            id: "open-hub",
            label: `Open ${t.Office} Hub`,
            icon: <QrewIcon name="building" />,
            onSelect: () => router.push(routes.office(tenantSlug, officeSlug)),
          },
          {
            id: "office-admin",
            label: `${t.Office} Admin`,
            icon: <QrewIcon name="shield" />,
            onSelect: () => onOpenAdmin(officeSlug),
          },
        ]
      : []),
    ...(canConfigure
      ? [
          {
            id: "configure",
            label: `Configure ${t.Office}`,
            icon: <QrewIcon name="settings" />,
            onSelect: () => router.push(routes.officeConfig(tenantSlug, officeSlug, "overview")),
          },
        ]
      : []),
    ...(onEdit
      ? [
          {
            id: "edit",
            label: `Edit ${t.Office} Details`,
            icon: <QrewIcon name="edit" />,
            onSelect: () => onEdit(office),
          },
        ]
      : []),
    ...(onToggleStatus
      ? [
          {
            id: "toggle-status",
            label: office.status === "active" ? `Archive ${t.Office}` : `Activate ${t.Office}`,
            icon: <QrewIcon name="power" />,
            onSelect: () => onToggleStatus(office),
          },
        ]
      : []),
  ];

  return (
    <DropdownMenu
      align="right"
      trigger={
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          title={`More ${t.Office} Actions`}
          aria-label={`More actions for ${office.name}`}
        >
          <QrewIcon name="moreHorizontal" />
        </Button>
      }
      items={items}
    />
  );
}
