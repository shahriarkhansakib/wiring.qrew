"use client";

import React from "react";
import { isApiError } from "@/api";
import {
  Alert,
  Button,
  EmptyState,
  Grid,
  PageHeader,
  Skeleton,
  Stack,
} from "@/components/ui";
import { useTerms, withArticle } from "@/lib/terms";

interface OfficeConfigQueryBoundaryProps {
  title: string;
  description: string;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  hasData: boolean;
  variant?: "overview" | "section";
  notFoundTitle?: string;
  notFoundDescription?: string;
  onRetry: () => void;
}

export function OfficeConfigQueryBoundary({
  title,
  description,
  isLoading,
  isError,
  error,
  hasData,
  variant = "section",
  notFoundTitle = "Configuration Not Found",
  notFoundDescription,
  onRetry,
}: OfficeConfigQueryBoundaryProps): React.ReactNode | null {
  const terms = useTerms();
  if (isLoading) {
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader title={title} description={description} />
        {variant === "overview" ? (
          <Grid columns={{ base: 1, md: 2 }} gap="4">
            <Skeleton height="220px" />
            <Skeleton height="220px" />
          </Grid>
        ) : (
          <Skeleton height="220px" />
        )}
        <Skeleton height="320px" />
      </Stack>
    );
  }

  if (isError) {
    if (isApiError(error) && error.status === 403) {
      return (
        <Stack direction="vertical" gap="6">
          <PageHeader title={title} description={description} />
          <Alert variant="danger" title="Access denied" description={error.message} />
        </Stack>
      );
    }
    if (isApiError(error) && error.status === 404) {
      return (
        <EmptyState
          icon="info"
          title={notFoundTitle}
          description={notFoundDescription ?? `Select ${withArticle(terms.office)} from the sidebar to continue.`}
        />
      );
    }
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader title={title} description={description} />
        <Alert
          variant="danger"
          title={`Unable to load ${terms.office} configuration`}
          description={isApiError(error) ? error.message : "An unexpected error occurred."}
          action={
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }

  if (!hasData) {
    return (
      <EmptyState
        icon="info"
        title={notFoundTitle}
        description={notFoundDescription ?? `Select ${withArticle(terms.office)} from the sidebar to continue.`}
        action={
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Reload
          </Button>
        }
      />
    );
  }

  return null;
}

interface OfficeConfigAlertsProps {
  conflictBanner: string | null;
  versionDrift: boolean;
  serverVersion: number;
  formError: string | null;
  onReloadLatest: () => void;
  onDismissError: () => void;
}

export function OfficeConfigAlerts({
  conflictBanner,
  versionDrift,
  serverVersion,
  formError,
  onReloadLatest,
  onDismissError,
}: OfficeConfigAlertsProps) {
  return (
    <>
      {conflictBanner || versionDrift ? (
        <Alert
          variant="warning"
          title="Configuration changed in another session"
          description={
            conflictBanner ??
            `Server configuration moved to v${serverVersion} while you have unsaved edits.`
          }
          action={
            <Button size="sm" variant="secondary" onClick={onReloadLatest}>
              Reload Latest
            </Button>
          }
        />
      ) : null}

      {formError ? (
        <Alert
          variant="danger"
          title="Unable to update configuration"
          description={formError}
          action={
            <Button size="sm" variant="secondary" onClick={onDismissError}>
              Dismiss
            </Button>
          }
        />
      ) : null}
    </>
  );
}

export interface MutationErrorHandlers {
  setFieldErrors: (errors: Record<string, string>) => void;
  setFormError: (message: string | null) => void;
  setConflictBanner: (message: string | null) => void;
  onNotFound: (message: string) => void;
}

export function handleOfficeConfigMutationError(
  err: unknown,
  fallbackMessage: string,
  handlers: MutationErrorHandlers
): void {
  if (isApiError(err)) {
    if (err.status === 422) {
      const nextFields: Record<string, string> = {};
      for (const detail of err.details) {
        if (detail.field) nextFields[detail.field] = detail.message;
      }
      handlers.setFieldErrors(nextFields);
      handlers.setFormError(err.message);
      return;
    }
    if (err.status === 409 && err.code === "OFFICE_CONFIG_CONFLICT") {
      handlers.setConflictBanner(err.message);
      return;
    }
    if (err.status === 404) {
      handlers.onNotFound(err.message);
      return;
    }
    handlers.setFormError(err.message);
    return;
  }
  handlers.setFormError(fallbackMessage);
}
