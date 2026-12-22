"use client";

import React from "react";
import Link from "next/link";
import {
  API_MODE,
  isApiError,
  useOfficeDeliverySettings,
  useOfficeMembers,
  useOfficePaymentSettings,
  useOfficeRoles,
} from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Grid,
  PageHeader,
  QrewIcon,
  Skeleton,
  Stack,
  StatCard,
} from "@/components/ui";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import styles from "./OfficeAdminOverviewView.module.css";

export function OfficeAdminOverviewView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
}: {
  tenantId: string;
  officeId: string;
  tenantSlug: string;
  officeSlug: string;
}) {
  const t = useTerms();
  const isMock = API_MODE !== "http";
  const { can, snapshot } = useAccess();
  const scope = { type: "office" as const, tenantId, officeId };

  const canReadRoles =
    can("office.role.read", scope).allowed ||
    can("office.settings.read", scope).allowed ||
    can("office.settings.manage", scope).allowed;
  const canReadMembers =
    can("office.member.read", scope).allowed ||
    can("office.member.manage", scope).allowed ||
    can("office.member.add", scope).allowed;

  const rolesQuery = useOfficeRoles(canReadRoles ? tenantId : "", canReadRoles ? officeId : "");
  const membersQuery = useOfficeMembers(
    canReadMembers ? tenantId : "",
    canReadMembers ? officeId : ""
  );
  const canOpenPage = (view: string) =>
    evaluateRoutePolicy(getRoutePolicy("office-admin", view), snapshot, { tenantId, officeId })
      .allowed;
  const showDelivery = isMock && canOpenPage("delivery-settings");
  const showPayment = isMock && canOpenPage("payment-settings");
  const deliveryQuery = useOfficeDeliverySettings(showDelivery ? officeId : "");
  const paymentQuery = useOfficePaymentSettings(showPayment ? officeId : "");

  const isLoading =
    (canReadRoles && rolesQuery.isPending) ||
    (canReadMembers && membersQuery.isPending) ||
    (showDelivery && deliveryQuery.isPending) ||
    (showPayment && paymentQuery.isPending);

  const rolesHref = routes.officeAdmin(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "roles"
  );
  const staffHref = routes.officeAdmin(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "staffs-management"
  );
  const deliveryHref = routes.officeAdmin(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "delivery-settings"
  );
  const paymentHref = routes.officeAdmin(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "payment-settings"
  );
  const canOpenAdminRoles = canOpenPage("roles");
  const canOpenAdminStaff = canOpenPage("staffs-management");

  if (!canReadRoles && !canReadMembers && !showDelivery && !showPayment) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={`${t.Office} Admin`}
          description={`Roles, ${t.members}, and administrative status for this ${t.office}.`}
        />
        <EmptyState
          variant="card"
          icon="shield"
          title="No admin tiles available"
          description={`Your role does not include administrative permissions for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (isLoading) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading {t.office} admin dashboard…</span>
        <PageHeader
          title={`${t.Office} Admin`}
          description={`Roles, ${t.members}, and administrative status for this ${t.office}.`}
        />
        <Grid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} height="104px" />
          ))}
        </Grid>
      </Stack>
    );
  }

  const firstError =
    (canReadRoles ? rolesQuery.error : null) ?? (canReadMembers ? membersQuery.error : null);

  if (firstError) {
    const isForbidden = isApiError(firstError) && firstError.isForbidden;
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={`${t.Office} Admin`}
          description={`Roles, ${t.members}, and administrative status for this ${t.office}.`}
        />
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.office} admin summary`}
          description={isApiError(firstError) ? firstError.message : "Could not load admin data."}
          action={
            isForbidden ? undefined : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (canReadRoles) void rolesQuery.refetch();
                  if (canReadMembers) void membersQuery.refetch();
                }}
              >
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const hasRoles = canReadRoles && rolesQuery.data !== undefined;
  const hasMembers = canReadMembers && membersQuery.data !== undefined;
  const activeMembers = hasMembers
    ? membersQuery.data!.filter((m) => m.status === "active").length
    : 0;

  const hasAnyTile = hasRoles || hasMembers || showDelivery || showPayment;

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={`${t.Office} Admin`}
        description={`Roles, ${t.members}, and administrative status for this ${t.office}.`}
      />

      {!hasAnyTile ? (
        <EmptyState
          variant="card"
          icon="shield"
          title="No admin tiles available"
          description={`No administrative tiles are available for your current permissions.`}
        />
      ) : (
        <Grid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
          {hasRoles ? (
            canOpenAdminRoles ? (
              <Link href={rolesHref} className={styles.tileLink}>
                <StatCard
                  label={`${t.Office} Roles`}
                  value={rolesQuery.data!.length}
                  hint={`View or manage ${t.office} roles`}
                  icon={<QrewIcon name="shield" size={16} />}
                />
              </Link>
            ) : (
              <StatCard
                label={`${t.Office} Roles`}
                value={rolesQuery.data!.length}
                hint={`View or manage ${t.office} roles`}
                icon={<QrewIcon name="shield" size={16} />}
              />
            )
          ) : null}

          {hasMembers ? (
            canOpenAdminStaff ? (
              <Link href={staffHref} className={styles.tileLink}>
                <StatCard
                  label={`Assigned ${t.Members}`}
                  value={activeMembers}
                  hint={`Active staff assignments in this ${t.office}`}
                  icon={<QrewIcon name="users" size={16} />}
                />
              </Link>
            ) : (
              <StatCard
                label={`Assigned ${t.Members}`}
                value={activeMembers}
                hint={`Active staff assignments in this ${t.office}`}
                icon={<QrewIcon name="users" size={16} />}
              />
            )
          ) : null}

          {showDelivery ? (
              <Link href={deliveryHref} className={styles.tileLink}>
                <Card className={styles.statusCard}>
                  <CardContent className={styles.statusCardBody}>
                    <Stack gap="2">
                      <div className={styles.statusHeader}>
                        <strong className={styles.statusTitle}>Delivery Settings</strong>
                        <Badge variant={deliveryQuery.data?.webOrders.enabled ? "success" : "neutral"}>
                          {deliveryQuery.data?.webOrders.enabled ? "Active" : "No fee"}
                        </Badge>
                      </div>
                      <p className={styles.statusDesc}>
                        Configure delivery fee rules for web and staff orders.
                      </p>
                    </Stack>
                  </CardContent>
                </Card>
              </Link>
          ) : null}

          {showPayment ? (
              <Link href={paymentHref} className={styles.tileLink}>
                <Card className={styles.statusCard}>
                  <CardContent className={styles.statusCardBody}>
                    <Stack gap="2">
                      <div className={styles.statusHeader}>
                        <strong className={styles.statusTitle}>Payment Settings</strong>
                        <Badge variant={paymentQuery.data?.cashOnDeliveryEnabled ? "success" : "warning"}>
                          {paymentQuery.data?.cashOnDeliveryEnabled ? "COD on" : "COD off"}
                        </Badge>
                      </div>
                      <p className={styles.statusDesc}>
                        Cash on delivery is active; online gateways coming later.
                      </p>
                    </Stack>
                  </CardContent>
                </Card>
              </Link>
          ) : null}
        </Grid>
      )}
    </Stack>
  );
}
