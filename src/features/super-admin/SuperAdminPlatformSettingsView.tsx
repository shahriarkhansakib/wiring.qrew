"use client";

import React, { useMemo, useState } from "react";
import { isApiError, usePlatformSettings, useUpdatePlatformSettings } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { EditablePlatformSettingKey } from "@/contracts";
import { parseApiFormErrors } from "./platform-access-helpers";
import {
  PLATFORM_SETTINGS_SECTIONS,
  buildSettingsPatchPayload,
  getSettingInputValue,
  type PlatformSettingsDraftOverrides,
} from "./platform-settings-helpers";
import styles from "./SuperAdminPlatformSettingsView.module.css";
import { useTerms } from "@/lib/terms";

export function SuperAdminPlatformSettingsView() {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const settingsQuery = usePlatformSettings();
  const updateMutation = useUpdatePlatformSettings();

  const [draftOverrides, setDraftOverrides] = useState<PlatformSettingsDraftOverrides>({});
  const [editingKeys, setEditingKeys] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const settings = settingsQuery.data ?? null;

  const pendingPatch = useMemo(() => {
    if (!settings) {
      return { patch: {}, changedKeys: [], fieldErrors: {} };
    }
    return buildSettingsPatchPayload(settings, draftOverrides);
  }, [settings, draftOverrides]);

  const hasDirtyChanges =
    pendingPatch.changedKeys.length > 0 || Object.keys(draftOverrides).length > 0;

  const openInlineEditor = (key: EditablePlatformSettingKey) => {
    if (!settings) return;
    setEditingKeys((prev) => ({ ...prev, [key]: true }));
    setDraftOverrides((prev) =>
      prev[key] !== undefined ? prev : { ...prev, [key]: String(settings[key]) }
    );
    setFormError(null);
  };

  const cancelInlineEditor = (key: EditablePlatformSettingKey) => {
    setEditingKeys((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraftOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFormError(null);
  };

  const handleDiscard = () => {
    setDraftOverrides({});
    setEditingKeys({});
    setFieldErrors({});
    setFormError(null);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!settings) return;

    const result = buildSettingsPatchPayload(settings, draftOverrides);
    if (Object.keys(result.fieldErrors).length > 0) {
      setFieldErrors(result.fieldErrors);
      setFormError("Please fix the highlighted setting errors before saving.");
      return;
    }

    if (result.changedKeys.length === 0) {
      handleDiscard();
      showToast("No changes to save.", "info");
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      await updateMutation.mutateAsync(result.patch);
      setDraftOverrides({});
      setEditingKeys({});
      showToast("Platform settings updated.", "success");
    } catch (err) {
      const parsed = parseApiFormErrors(err, "Failed to update platform settings.");
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)}>
      <Stack gap="6">
        <PageHeader
          title="Platform Settings"
          description="Global Qrew platform policies and security controls — Super Admin only"
          actions={
            <div className={styles.headerActions}>
              {hasDirtyChanges ? (
                <Button
                  variant="secondary"
                  onClick={handleDiscard}
                  disabled={updateMutation.isPending}
                >
                  Discard
                </Button>
              ) : null}
              <Button
                type="submit"
                variant={pendingPatch.changedKeys.length > 0 ? "primary" : "secondary"}
                disabled={!settings || !hasDirtyChanges}
                loading={updateMutation.isPending}
              >
                <QrewIcon name="check" />
                <span>Save Changes</span>
              </Button>
            </div>
          }
        />

        {settingsQuery.isPending ? (
          <Stack gap="4" role="status" aria-live="polite" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <Skeleton key={idx} variant="rect" height="calc(var(--space-16) * 2.5)" />
            ))}
          </Stack>
        ) : settingsQuery.isError && settingsQuery.data === undefined ? (
          isApiError(settingsQuery.error) && settingsQuery.error.isForbidden ? (
            <Alert
              variant="warning"
              title="You don't have access to platform settings"
              description="Viewing global platform policies needs the platform.setting.read permission. Ask a platform owner to grant it."
            />
          ) : (
            <Alert
              variant="danger"
              title="Couldn't load platform settings"
              description={settingsQuery.error.message}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void settingsQuery.refetch()}
                  loading={settingsQuery.isFetching}
                >
                  Retry
                </Button>
              }
            />
          )
        ) : !settings ? (
          <EmptyState
            icon={<QrewIcon name="settings" />}
            title="No platform settings found"
            description="Global platform policy configuration has not been initialized yet."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void settingsQuery.refetch()}
                loading={settingsQuery.isFetching}
              >
                Reload
              </Button>
            }
          />
        ) : (
          <>
            <Alert
              variant="danger"
              title="Platform-Wide Policy Scope"
              description={`Changes here affect all ${terms.tenants} and ${terms.offices} platform-wide. High-impact changes require re-authentication.`}
            />

            {formError ? (
              <Alert
                variant="danger"
                title="Could not save platform settings"
                description={formError}
              />
            ) : null}

            {PLATFORM_SETTINGS_SECTIONS.map((section) => (
              <Section key={section.id} title={section.title} variant="surface">
                <div className={styles.sectionList}>
                  {section.fields.map((field) => {
                    const isEditing = !field.locked && Boolean(editingKeys[field.key]);
                    const isModified =
                      !field.locked && pendingPatch.changedKeys.includes(field.key);

                    return (
                      <div key={field.key} className={styles.settingRow}>
                        <div className={styles.settingMeta}>
                          <div className={styles.settingLabel}>{field.label}</div>
                          <div className={styles.settingHint}>{field.hint}</div>
                        </div>

                        <div className={styles.settingControl}>
                          {field.locked ? (
                            <>
                              <span className={styles.settingValue}>
                                {field.formatValue(settings)}
                              </span>
                              <Badge variant="danger">LOCKED</Badge>
                            </>
                          ) : isEditing ? (
                            <div className={styles.inlineEditor}>
                              <Input
                                size="sm"
                                containerClassName={styles.inlineInputWrap}
                                aria-label={field.label}
                                type={field.inputType === "number" ? "number" : "text"}
                                min={field.min}
                                max={field.max}
                                maxLength={field.maxLength}
                                hint={field.boundsHint}
                                error={fieldErrors[field.key]}
                                value={getSettingInputValue(
                                  settings,
                                  draftOverrides,
                                  field.key
                                )}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setDraftOverrides((prev) => ({
                                    ...prev,
                                    [field.key]: nextVal,
                                  }));
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    [field.key]: "",
                                  }));
                                  setFormError(null);
                                }}
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Cancel editing ${field.label}`}
                                title="Cancel edit"
                                onClick={() => cancelInlineEditor(field.key)}
                                disabled={updateMutation.isPending}
                              >
                                <QrewIcon name="close" />
                              </Button>
                            </div>
                          ) : (
                            <>
                              <span className={styles.settingValue}>
                                {field.formatValue(settings)}
                              </span>
                              {isModified ? <Badge variant="accent">Modified</Badge> : null}
                              <Button
                                variant="secondary"
                                size="sm"
                                aria-label={`Edit ${field.label}`}
                                title={`Edit ${field.label}`}
                                onClick={() => openInlineEditor(field.key)}
                              >
                                <QrewIcon name="edit" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>
            ))}
          </>
        )}
      </Stack>
    </form>
  );
}
