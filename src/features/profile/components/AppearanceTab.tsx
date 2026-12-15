"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  isApiError,
  useProfileAppearance,
  useResetProfileAppearance,
  useUpdateProfileAppearance,
} from "@/api";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { ThemeCustomizer } from "@/components/theme/ThemeCustomizer";
import { Alert, Button, EmptyState, QrewIcon, Skeleton, Stack } from "@/components/ui";
import type { ProfileContextQuery } from "@/contracts";
import { buildAppearanceSyncPayload, extractProfileApiErrors } from "../profile-helpers";
import styles from "../ProfileView.module.css";
import { useTerms } from "@/lib/terms";

export function AppearanceTab({ apiContext }: { apiContext: ProfileContextQuery }) {
  const terms = useTerms();
  const { governance, personalGlobalMode, personalOverride, resetPersonalOverrides } =
    useQrewTheme();
  const { showToast } = useUiFeedback();

  const appearanceQuery = useProfileAppearance(apiContext);
  const updateAppearanceMutation = useUpdateProfileAppearance(apiContext);
  const resetAppearanceMutation = useResetProfileAppearance(apiContext);

  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationForbidden, setMutationForbidden] = useState(false);

  const currentPayload = useMemo(
    () => buildAppearanceSyncPayload(personalGlobalMode, personalOverride),
    [personalGlobalMode, personalOverride],
  );
  const serializedPayload = useMemo(() => JSON.stringify(currentPayload), [currentPayload]);
  const lastSyncedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!appearanceQuery.data) return;
    if (lastSyncedRef.current === null) {
      lastSyncedRef.current = serializedPayload;
      return;
    }
    if (lastSyncedRef.current === serializedPayload) return;

    lastSyncedRef.current = serializedPayload;
    setMutationError(null);
    setMutationForbidden(false);
    void updateAppearanceMutation.mutateAsync(currentPayload).catch((err) => {
      setMutationForbidden(isApiError(err) && err.isForbidden);
      setMutationError(
        extractProfileApiErrors(err, "Could not save personal appearance preference.").formError,
      );
    });
  }, [appearanceQuery.data, currentPayload, serializedPayload, updateAppearanceMutation]);

  const handleReset = async () => {
    setMutationError(null);
    setMutationForbidden(false);
    try {
      await resetAppearanceMutation.mutateAsync();
      lastSyncedRef.current = null;
      resetPersonalOverrides();
      showToast("Reverted to default appearance.", "info");
    } catch (err) {
      setMutationForbidden(isApiError(err) && err.isForbidden);
      setMutationError(
        extractProfileApiErrors(err, "Could not reset appearance preferences.").formError,
      );
    }
  };

  const hasPersonalOverride =
    governance.hasPersonalOverride || Boolean(appearanceQuery.data?.hasPersonalOverride);

  return (
    <>
      <div className={styles.cardHeader}>
        <div>
          <h2 className={styles.cardTitle}>Personal Appearance</h2>
          <p className={styles.cardSubtitle}>
            Customize or override the theme only for yourself. Unchanged settings inherit your
            {terms.tenant} and platform defaults.
          </p>
        </div>
        {hasPersonalOverride && appearanceQuery.data ? (
          <Button
            variant="secondary"
            size="sm"
            loading={resetAppearanceMutation.isPending}
            onClick={() => void handleReset()}
          >
            Reset to Default
          </Button>
        ) : null}
      </div>

      <div className={styles.cardBody}>
        {appearanceQuery.isPending ? (
          <Stack gap="4" role="status" aria-live="polite" aria-busy="true">
            <span className="sr-only">Loading appearance settings…</span>
            <Skeleton height="var(--space-12)" />
            <Skeleton variant="rect" height="calc(var(--space-16) * 3)" />
          </Stack>
        ) : appearanceQuery.isError && appearanceQuery.data === undefined ? (
          isApiError(appearanceQuery.error) && appearanceQuery.error.isForbidden ? (
            <Alert
              variant="warning"
              title="Appearance customization is restricted"
              description={appearanceQuery.error.message}
            />
          ) : (
            <Alert
              variant="danger"
              title="Couldn't load appearance preferences"
              description={appearanceQuery.error.message}
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void appearanceQuery.refetch()}
                  loading={appearanceQuery.isFetching}
                >
                  Retry
                </Button>
              }
            />
          )
        ) : !appearanceQuery.data ? (
          <EmptyState
            icon={<QrewIcon name="palette" />}
            title="No appearance package available"
            description="No personal appearance configuration was found for this scope."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void appearanceQuery.refetch()}
                loading={appearanceQuery.isFetching}
              >
                Reload
              </Button>
            }
          />
        ) : (
          <Stack gap="4">
            {mutationError ? (
              <Alert
                variant={mutationForbidden ? "warning" : "danger"}
                title={
                  mutationForbidden
                    ? `Restricted by ${terms.tenant} Theme Package`
                    : "Could not save appearance preference"
                }
                description={mutationError}
              />
            ) : null}
            <ThemeCustomizer variant="page" scope="personal" />
          </Stack>
        )}
      </div>
    </>
  );
}
