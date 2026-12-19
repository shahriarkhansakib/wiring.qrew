"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useOfficeDeliverySettings,
  useUpdateOfficeDeliverySettings,
} from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Grid,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { DeliveryChannelRule, DeliveryFeeRuleType } from "@/contracts";
import { formatMoney, majorNumberToMinor, minorToMajorNumber } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import styles from "./OfficeDeliverySettingsView.module.css";

function computeDeliveryFee(rule: DeliveryChannelRule, subtotalMinor: number): number {
  if (!rule.enabled || rule.feeType === "disabled") return 0;
  if (rule.feeType === "free_above" && rule.freeAboveMinor !== null && subtotalMinor >= rule.freeAboveMinor) {
    return 0;
  }
  return rule.flatFeeMinor;
}

function ChannelRuleEditor({
  title,
  description,
  currency,
  rule,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  currency: string;
  rule: DeliveryChannelRule;
  disabled: boolean;
  onChange: (next: DeliveryChannelRule) => void;
}) {
  const flatFeeMajor = String(minorToMajorNumber(rule.flatFeeMinor, currency));
  const thresholdMajor =
    rule.freeAboveMinor !== null ? String(minorToMajorNumber(rule.freeAboveMinor, currency)) : "";

  const sampleSubtotals = [50000, 150000];

  return (
    <Card>
      <CardHeader>
        <div className={styles.channelHeader}>
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <Badge variant={rule.enabled && rule.feeType !== "disabled" ? "success" : "neutral"}>
            {rule.enabled && rule.feeType !== "disabled" ? "Active" : "No fee"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Stack gap="4">
          <Checkbox
            label="Charge delivery fee for this channel"
            checked={rule.enabled}
            disabled={disabled}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                ...rule,
                enabled: checked,
                feeType: checked && rule.feeType === "disabled" ? "flat" : rule.feeType,
              });
            }}
          />

          <Select
            label="Fee rule"
            value={rule.feeType}
            disabled={disabled || !rule.enabled}
            onChange={(e) => {
              const feeType = e.target.value as DeliveryFeeRuleType;
              onChange({
                ...rule,
                feeType,
                freeAboveMinor:
                  feeType === "free_above" ? (rule.freeAboveMinor ?? 100000) : null,
              });
            }}
            options={[
              { value: "flat", label: "Flat delivery fee" },
              { value: "free_above", label: "Flat fee, free above order subtotal" },
              { value: "disabled", label: "Free delivery (no fee)" },
            ]}
          />

          {rule.enabled && rule.feeType !== "disabled" ? (
            <Grid columns={{ base: 1, sm: rule.feeType === "free_above" ? 2 : 1 }} gap="3">
              <Input
                label={`Flat fee (${currency})`}
                type="number"
                min={0}
                step="0.01"
                value={flatFeeMajor}
                disabled={disabled}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  const minor = Number.isFinite(parsed) && parsed >= 0
                    ? majorNumberToMinor(parsed, currency)
                    : 0;
                  onChange({ ...rule, flatFeeMinor: minor });
                }}
              />
              {rule.feeType === "free_above" ? (
                <Input
                  label={`Free delivery above (${currency})`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={thresholdMajor}
                  disabled={disabled}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    const minor = Number.isFinite(parsed) && parsed >= 0
                      ? majorNumberToMinor(parsed, currency)
                      : 0;
                    onChange({ ...rule, freeAboveMinor: minor });
                  }}
                />
              ) : null}
            </Grid>
          ) : null}

          <div className={styles.previewBox}>
            <Stack gap="1">
              <span className={styles.previewTitle}>Checkout Fee Preview</span>
              {sampleSubtotals.map((sub) => {
                const fee = computeDeliveryFee(rule, sub);
                return (
                  <div key={sub} className={styles.previewRow}>
                    <span>Order subtotal {formatMoney(sub, currency)}</span>
                    <span className={styles.previewValue}>
                      {fee === 0 ? "Free" : formatMoney(fee, currency)}
                    </span>
                  </div>
                );
              })}
            </Stack>
          </div>
        </Stack>
      </CardContent>
    </Card>
  );
}

export function OfficeDeliverySettingsView({ officeId, tenantId }: { officeId: string; tenantId: string }) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const { can } = useAccess();
  const scope = { type: "office" as const, tenantId, officeId };
  const canEdit =
    can("office.settings.manage", scope).allowed ||
    can("office.settings.update", scope).allowed ||
    can("platform.office.manage", scope).allowed;

  const query = useOfficeDeliverySettings(officeId);
  const updateMutation = useUpdateOfficeDeliverySettings(officeId);

  const [draftWeb, setDraftWeb] = useState<DeliveryChannelRule | null>(null);
  const [draftStaff, setDraftStaff] = useState<DeliveryChannelRule | null>(null);

  const webRule = draftWeb ?? query.data?.webOrders ?? null;
  const staffRule = draftStaff ?? query.data?.staffOrders ?? null;
  const hasChanges = useMemo(() => {
    if (!query.data || !webRule || !staffRule) return false;
    return (
      JSON.stringify(webRule) !== JSON.stringify(query.data.webOrders) ||
      JSON.stringify(staffRule) !== JSON.stringify(query.data.staffOrders)
    );
  }, [query.data, webRule, staffRule]);

  if (query.isPending) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <PageHeader
          title="Delivery Settings"
          description={`Configure delivery fee rules for web and staff orders in this ${t.office}.`}
        />
        <Grid columns={{ base: 1, lg: 2 }} gap="4">
          <Skeleton height="260px" />
          <Skeleton height="260px" />
        </Grid>
      </Stack>
    );
  }

  if (query.error || !query.data || !webRule || !staffRule) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Delivery Settings"
          description={`Configure delivery fee rules for web and staff orders in this ${t.office}.`}
        />
        <Alert
          variant="danger"
          title="Unable to load delivery settings"
          description={isApiError(query.error) ? query.error.message : "Could not load delivery settings."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({
        webOrders: webRule,
        staffOrders: staffRule,
      });
      setDraftWeb(null);
      setDraftStaff(null);
      showToast("Delivery settings saved", "success");
    } catch (err) {
      showToast(
        isApiError(err) ? err.message : "Failed to save delivery settings.",
        "danger"
      );
    }
  };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Delivery Settings"
        description={`Configure delivery fee rules for web and staff orders in this ${t.office}.`}
        actions={
          <div className={styles.actionsRow}>
            {hasChanges ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDraftWeb(null);
                  setDraftStaff(null);
                }}
              >
                Discard
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              disabled={!canEdit || !hasChanges || updateMutation.isPending}
              onClick={() => void handleSave()}
            >
              {updateMutation.isPending ? "Saving..." : "Save delivery rules"}
            </Button>
          </div>
        }
      />

      <Grid columns={{ base: 1, lg: 2 }} gap="4">
        <ChannelRuleEditor
          title="Web (Storefront) Orders"
          description="Applied automatically at storefront checkout."
          currency={query.data.currency}
          rule={webRule}
          disabled={!canEdit}
          onChange={setDraftWeb}
        />
        <ChannelRuleEditor
          title="Staff Orders"
          description="Applied when staff create delivery orders from the workspace."
          currency={query.data.currency}
          rule={staffRule}
          disabled={!canEdit}
          onChange={setDraftStaff}
        />
      </Grid>
    </Stack>
  );
}
