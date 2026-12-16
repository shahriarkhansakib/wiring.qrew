"use client";

import React from "react";
import { isApiError, type ApiError } from "@/api";
import { Alert, Button, Skeleton } from "@/components/ui";
import { useTerms } from "@/lib/terms";

export function TenantListSkeleton() {
  const terms = useTerms();
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="tree-root-list">
      <span className="sr-only">Loading {terms.tenants}…</span>
      {[0, 1, 2].map((row) => (
        <div className="tree-tenant-card" key={row} aria-hidden="true">
          <div className="tree-tenant-row">
            <div className="tree-col-identity">
              <Skeleton variant="circle" width="var(--icon-lg)" height="var(--icon-lg)" />
              <div className="tree-title-group tenant-skeleton-title">
                <Skeleton width="60%" />
                <Skeleton width="40%" />
              </div>
            </div>
            <div className="tree-col-detail">
              <Skeleton width="70%" />
            </div>
            <div className="tree-col-stats">
              <Skeleton width="80%" />
            </div>
            <div className="tree-col-status">
              <Skeleton width="var(--space-16)" />
            </div>
            <div className="tree-col-date">
              <Skeleton width="var(--space-16)" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Error state of a query: forbidden (403) has no Retry; anything else does. */
export function QueryErrorAlert({
  error,
  resource,
  onRetry,
  retrying,
}: {
  error: ApiError | Error;
  resource: "tenants" | "offices";
  onRetry: () => void;
  retrying: boolean;
}) {
  const terms = useTerms();
  const resourceLabel = resource === "tenants" ? terms.tenants : terms.offices;
  if (isApiError(error) && error.isForbidden) {
    return (
      <Alert
        variant="warning"
        title={`You don't have access to ${resourceLabel}`}
        description="Viewing them needs the platform:tenants:read permission. Ask a platform owner to grant it."
      />
    );
  }
  return (
    <Alert
      variant="danger"
      title={`Couldn't load ${resourceLabel}`}
      description={error.message}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
          Retry
        </Button>
      }
    />
  );
}
