"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useOfficePaymentSettings,
  useUpdateOfficePaymentSettings,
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
  PageHeader,
  Skeleton,
  Stack,
  Textarea,
} from "@/components/ui";
import { useTerms } from "@/lib/terms";
import styles from "./OfficePaymentSettingsView.module.css";

export function OfficePaymentSettingsView({ officeId, tenantId }: { officeId: string; tenantId: string }) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const { can } = useAccess();
  const scope = { type: "office" as const, tenantId, officeId };
  const canEdit =
    can("office.settings.manage", scope).allowed ||
    can("office.settings.update", scope).allowed ||
    can("platform.office.manage", scope).allowed;

  const query = useOfficePaymentSettings(officeId);
  const updateMutation = useUpdateOfficePaymentSettings(officeId);

  const [draftCodEnabled, setDraftCodEnabled] = useState<boolean | null>(null);
  const [draftInstructions, setDraftInstructions] = useState<string | null>(null);

  const codEnabled = draftCodEnabled ?? query.data?.cashOnDeliveryEnabled ?? true;
  const instructions = draftInstructions ?? query.data?.cashOnDeliveryInstructions ?? "";

  const hasChanges = useMemo(() => {
    if (!query.data) return false;
    return (
      codEnabled !== query.data.cashOnDeliveryEnabled ||
      instructions !== query.data.cashOnDeliveryInstructions
    );
  }, [query.data, codEnabled, instructions]);

  if (query.isPending) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <PageHeader
          title="Payment Settings"
          description={`Manage accepted payment methods for this ${t.office}.`}
        />
        <Grid columns={{ base: 1, lg: 2 }} gap="4">
          <Skeleton height="220px" />
          <Skeleton height="220px" />
        </Grid>
      </Stack>
    );
  }

  if (query.error || !query.data) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Payment Settings"
          description={`Manage accepted payment methods for this ${t.office}.`}
        />
        <Alert
          variant="danger"
          title="Unable to load payment settings"
          description={isApiError(query.error) ? query.error.message : "Could not load payment settings."}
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
        cashOnDeliveryEnabled: codEnabled,
        cashOnDeliveryInstructions: instructions,
      });
      setDraftCodEnabled(null);
      setDraftInstructions(null);
      showToast("Payment settings saved", "success");
    } catch (err) {
      showToast(
        isApiError(err) ? err.message : "Failed to save payment settings.",
        "danger"
      );
    }
  };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Payment Settings"
        description={`Manage accepted payment methods for this ${t.office}.`}
        actions={
          <div className={styles.actionsRow}>
            {hasChanges ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDraftCodEnabled(null);
                  setDraftInstructions(null);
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
              {updateMutation.isPending ? "Saving..." : "Save payment settings"}
            </Button>
          </div>
        }
      />

      <Grid columns={{ base: 1, lg: 2 }} gap="4">
        <Card>
          <CardHeader>
            <div className={styles.headerRow}>
              <div>
                <CardTitle>Cash on Delivery</CardTitle>
                <CardDescription>Collect cash when orders are delivered to customers.</CardDescription>
              </div>
              <Badge variant={codEnabled ? "success" : "neutral"}>
                {codEnabled ? "Enabled" : "Disabled"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Stack gap="4">
              <Checkbox
                label="Accept Cash on Delivery (COD) at checkout"
                checked={codEnabled}
                disabled={!canEdit}
                onChange={(e) => setDraftCodEnabled(e.target.checked)}
              />

              <Textarea
                label="Delivery & collection instructions"
                placeholder="Instructions shown to customers and couriers for COD orders"
                rows={3}
                value={instructions}
                disabled={!canEdit || !codEnabled}
                onChange={(e) => setDraftInstructions(e.target.value)}
              />
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className={styles.headerRow}>
              <div>
                <CardTitle>Online Payment Methods</CardTitle>
                <CardDescription>Card, mobile wallet, and bank checkout gateways.</CardDescription>
              </div>
              <Badge variant="warning">Coming later</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Stack gap="3">
              <Checkbox
                label="Enable online gateway checkout"
                checked={false}
                disabled
                onChange={() => {}}
              />
              <p className={styles.mutedNote}>
                Online payment gateways will be added in a future release. Cash on Delivery is
                supported today for both storefront and staff orders.
              </p>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Stack>
  );
}
