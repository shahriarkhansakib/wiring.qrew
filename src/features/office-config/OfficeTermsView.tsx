"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useOfficeTerms, useUpdateOfficeTerms } from "@/api";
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
  Grid,
  Input,
  PageHeader,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { TermOverridesDto } from "@/contracts";
import {
  DEFAULT_TERMS,
  buildTerms,
  formatTermCount,
  useTerms,
  withArticle,
  type TermKey,
} from "@/lib/terms";
import styles from "./OfficeTermsView.module.css";

const TERM_FIELDS: readonly { key: TermKey; pluralKey: TermKey }[] = [
  { key: "tenant", pluralKey: "tenants" },
  { key: "office", pluralKey: "offices" },
  { key: "member", pluralKey: "members" },
];

export function OfficeTermsView({ officeId, tenantId }: { officeId: string; tenantId: string }) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const { can } = useAccess();
  const scope = { type: "office" as const, tenantId, officeId };
  const canEdit =
    can("office.settings.manage", scope).allowed ||
    can("office.settings.update", scope).allowed ||
    can("platform.office.manage", scope).allowed;

  const query = useOfficeTerms(officeId);
  const updateMutation = useUpdateOfficeTerms(officeId);

  const [draft, setDraft] = useState<TermOverridesDto | null>(null);
  const activeOverrides = useMemo(
    () => draft ?? query.data?.overrides ?? {},
    [draft, query.data?.overrides]
  );
  const previewDict = useMemo(() => buildTerms(activeOverrides), [activeOverrides]);

  const hasChanges = useMemo(() => {
    if (!query.data) return false;
    return JSON.stringify(activeOverrides) !== JSON.stringify(query.data.overrides);
  }, [query.data, activeOverrides]);

  if (query.isPending) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <PageHeader
          title="Labels & Terms"
          description={`Customize how ${t.tenant}, ${t.office}, and ${t.member} labels appear across this ${t.office}.`}
        />
        <Grid columns={{ base: 1, lg: 2 }} gap="4">
          <Skeleton height="280px" />
          <Skeleton height="280px" />
        </Grid>
      </Stack>
    );
  }

  if (query.error || !query.data) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Labels & Terms"
          description={`Customize how ${t.tenant}, ${t.office}, and ${t.member} labels appear across this ${t.office}.`}
        />
        <Alert
          variant="danger"
          title="Unable to load labels & terms"
          description={isApiError(query.error) ? query.error.message : "Could not load terms."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }

  const setField = (key: TermKey, value: string) => {
    setDraft((prev) => {
      const base = prev ?? query.data?.overrides ?? {};
      return { ...base, [key]: value };
    });
  };

  const handleSave = async (nextOverrides: TermOverridesDto) => {
    try {
      await updateMutation.mutateAsync({ overrides: nextOverrides });
      setDraft(null);
      showToast("Labels & terms saved", "success");
    } catch (err) {
      showToast(
        isApiError(err) ? err.message : "Failed to save labels & terms.",
        "danger"
      );
    }
  };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Labels & Terms"
        description={`Customize how ${t.tenant}, ${t.office}, and ${t.member} labels appear across this ${t.office}.`}
        actions={
          <div className={styles.actionsRow}>
            <Button
              variant="secondary"
              size="sm"
              disabled={!canEdit || updateMutation.isPending}
              onClick={() => void handleSave({})}
            >
              Reset defaults
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!canEdit || !hasChanges || updateMutation.isPending}
              onClick={() => void handleSave(activeOverrides)}
            >
              {updateMutation.isPending ? "Saving..." : "Save labels"}
            </Button>
          </div>
        }
      />

      <Grid columns={{ base: 1, lg: 2 }} gap="4">
        <Card>
          <CardHeader>
            <CardTitle>Dictionary Overrides</CardTitle>
            <CardDescription>
              Leave any field blank to use the default term. Plural forms auto-generate from the
              singular when left empty.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Stack gap="4">
              {TERM_FIELDS.map(({ key, pluralKey }) => (
                <Grid key={key} columns={{ base: 1, sm: 2 }} gap="3">
                  <Input
                    label={`Singular (${DEFAULT_TERMS[key]})`}
                    placeholder={DEFAULT_TERMS[key]}
                    value={activeOverrides[key] ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => setField(key, e.target.value)}
                  />
                  <Input
                    label={`Plural (${DEFAULT_TERMS[pluralKey]})`}
                    placeholder={previewDict[pluralKey]}
                    value={activeOverrides[pluralKey] ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => setField(pluralKey, e.target.value)}
                  />
                </Grid>
              ))}
            </Stack>
          </CardContent>
        </Card>

        <Card className={styles.previewCard}>
          <CardHeader>
            <div className={styles.actionsRow}>
              <div>
                <CardTitle>Live UI Preview</CardTitle>
                <CardDescription>How headings, counts, and labels will render.</CardDescription>
              </div>
              <Badge variant={Object.keys(activeOverrides).length > 0 ? "info" : "neutral"}>
                {Object.keys(activeOverrides).length > 0 ? "Customized" : "Default"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Stack gap="2">
              <div className={styles.previewRow}>
                <span className={styles.previewLabel}>Workspace header</span>
                <span className={styles.previewValue}>
                  {`${previewDict.Office} Admin`}
                </span>
              </div>
              <div className={styles.previewRow}>
                <span className={styles.previewLabel}>Organization header</span>
                <span className={styles.previewValue}>
                  {`${previewDict.Tenant} Workspace`}
                </span>
              </div>
              <div className={styles.previewRow}>
                <span className={styles.previewLabel}>Single count</span>
                <span className={styles.previewValue}>
                  {formatTermCount(1, "office", { dictionary: previewDict, capitalize: true })}
                </span>
              </div>
              <div className={styles.previewRow}>
                <span className={styles.previewLabel}>Plural count</span>
                <span className={styles.previewValue}>
                  {formatTermCount(5, "members", { dictionary: previewDict, capitalize: true })}
                </span>
              </div>
              <div className={styles.previewRow}>
                <span className={styles.previewLabel}>Sentence phrasing</span>
                <span className={styles.previewValue}>
                  {`Add ${withArticle(previewDict.member)} to this ${previewDict.office}`}
                </span>
              </div>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Stack>
  );
}
