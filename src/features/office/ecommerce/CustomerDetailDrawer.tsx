"use client";

import React, { useMemo } from "react";
import { useCommerceCustomer, useCommerceOrders } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  DescriptionList,
  Drawer,
  EmptyState,
  Grid,
  Section,
  Skeleton,
  Stack,
  StatCard,
} from "@/components/ui";
import type { CustomerDto, FieldDefinitionDto } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral } from "@/lib/money";
import { useModuleLabel } from "@/lib/terms";
import {
  formatCustomerCustomFieldValue,
  getCustomerActionAccess,
} from "./commerce-customers-helpers";
import {
  formatOrderNumber,
  ORDER_STATUS_BADGE_VARIANT,
  ORDER_STATUS_LABELS,
} from "./commerce-orders-helpers";
import { formatIsoDate, formatIsoDateTime } from "./ecommerce-helpers";
import { CustomFieldsUnavailable } from "./CustomFieldsUnavailable";
import styles from "./ecommerce.module.css";

interface CustomerDetailDrawerProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly customerId: string | null;
  readonly currency: string | null;
  readonly customerFields: readonly FieldDefinitionDto[];
  readonly customerFieldsUnavailable: boolean;
  readonly onClose: () => void;
  readonly onEdit: (customer: CustomerDto) => void;
  readonly onArchive: (customer: CustomerDto) => void;
}

export function CustomerDetailDrawer({
  open,
  tenantId,
  officeId,
  customerId,
  currency,
  customerFields,
  customerFieldsUnavailable,
  onClose,
  onEdit,
  onArchive,
}: CustomerDetailDrawerProps) {
  const clientsLabel = useModuleLabel("clients");
  const singularLower = clientsLabel.singular.toLowerCase();
  const officeScope = { type: "office" as const, tenantId, officeId };
  const canUpdatePerm = useCan("office.client.update", officeScope).allowed;
  const canArchivePerm = useCan("office.client.archive", officeScope).allowed;

  const detailQuery = useCommerceCustomer(tenantId, officeId, open ? customerId : null);
  const ordersQuery = useCommerceOrders(
    tenantId,
    officeId,
    { customerId: customerId ?? undefined, pageSize: 5 },
    { enabled: open && Boolean(customerId) }
  );

  const detail = detailQuery.data;
  const recentOrders = ordersQuery.data?.items ?? [];
  const effectiveCurrency = currency ?? recentOrders[0]?.currency ?? null;

  const activeDefinitions = useMemo(
    () =>
      customerFields
        .filter((d) => d.retiredAt === null)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [customerFields]
  );

  const access = detail
    ? getCustomerActionAccess({ status: detail.status, canUpdatePerm, canArchivePerm })
    : null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={detail?.name ?? `${clientsLabel.singular} details`}
      description={
        detail
          ? `Added ${formatIsoDate(detail.createdAt)}`
          : "Order totals, custom attributes, and recent orders."
      }
      side="right"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {detail && access?.canEdit ? (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onEdit(detail);
              }}
            >
              {`Edit ${singularLower}`}
            </Button>
          ) : null}
          {detail && access?.isArchived ? (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                onEdit(detail);
              }}
            >
              View record
            </Button>
          ) : null}
          {detail && access?.canArchive ? (
            <Button
              variant="danger"
              onClick={() => {
                onClose();
                onArchive(detail);
              }}
            >
              Archive
            </Button>
          ) : null}
        </>
      }
    >
      {detailQuery.isPending ? (
        <Stack direction="vertical" gap="3">
          <Skeleton height={80} />
          <Skeleton height={140} />
          <Skeleton height={160} />
        </Stack>
      ) : detailQuery.isError || !detail ? (
        <Alert
          variant="danger"
          title={`Could not load ${singularLower}`}
          description={detailQuery.error?.message ?? `${clientsLabel.singular} details unavailable.`}
        />
      ) : (
        <Stack direction="vertical" gap="5">
          <Stack direction="horizontal" align="center" justify="between" gap="2">
            <Badge variant={detail.status === "active" ? "success" : "neutral"}>
              {detail.status}
            </Badge>
            <span className={styles.metaText}>
              Updated {formatIsoDateTime(detail.updatedAt)}
            </span>
          </Stack>

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <StatCard label="Orders" value={detail.orderCount} />
            <StatCard
              label="Total spent"
              value={formatMoneyOrNeutral(detail.totalSpentMinor, effectiveCurrency)}
            />
          </Grid>

          {customerFieldsUnavailable ? <CustomFieldsUnavailable /> : null}

          <Section title="Contact & attributes" headingLevel="h3" variant="surface" gap="3">
            <DescriptionList
              columns={1}
              items={[
                { label: "Phone", value: detail.phone ?? "—" },
                { label: "Email", value: detail.email ?? "—" },
                ...(detail.archivedAt
                  ? [{ label: "Archived", value: formatIsoDateTime(detail.archivedAt) }]
                  : []),
                ...activeDefinitions.map((def) => ({
                  label: def.label,
                  value: formatCustomerCustomFieldValue(detail.fields[def.key], def),
                })),
              ]}
            />
          </Section>

          <Section title="Recent orders" headingLevel="h3" variant="surface" gap="3">
            {ordersQuery.isLoading ? (
              <Skeleton height={72} />
            ) : ordersQuery.isError ? (
              <Alert variant="warning" title="Recent orders unavailable" />
            ) : recentOrders.length === 0 ? (
              <EmptyState
                size="sm"
                title="No recent orders"
                description={`Orders placed by this ${singularLower} will appear here.`}
              />
            ) : (
              <Stack direction="vertical" gap="2">
                {recentOrders.map((order) => (
                  <Card key={order.id}>
                    <CardContent>
                      <Stack
                        direction="horizontal"
                        align="center"
                        justify="between"
                        gap="2"
                        wrap
                      >
                        <Stack direction="vertical" gap="0-5">
                          <span className={styles.mono}>{formatOrderNumber(order.number)}</span>
                          <span className={styles.metaText}>
                            {formatIsoDate(order.createdAt)}
                          </span>
                        </Stack>
                        <Stack direction="horizontal" align="center" gap="2">
                          <Badge variant={ORDER_STATUS_BADGE_VARIANT[order.status]}>
                            {ORDER_STATUS_LABELS[order.status]}
                          </Badge>
                          <strong>{formatMoney(order.totalMinor, order.currency)}</strong>
                        </Stack>
                      </Stack>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            )}
          </Section>
        </Stack>
      )}
    </Drawer>
  );
}
