"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { isApiError, useArchiveTenant, useTenants } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Skeleton,
  Stack,
} from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { PlatformTenantListItemDto } from "@/contracts";
import { routes } from "@/lib/routes";
import styles from "./PlatformArchiveView.module.css";
import { DeleteTenantModal } from "./TenantInfoAndDeleteModals";
import { useTerms, formatTermCount } from "@/lib/terms";

export function PlatformArchiveView() {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const tenantsQuery = useTenants();
  const archiveMutation = useArchiveTenant();

  const [searchTerm, setSearchTerm] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<PlatformTenantListItemDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlatformTenantListItemDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const suspendedTenants = useMemo(
    () => (tenantsQuery.data ?? []).filter((t) => (t.lifecycleStatus ?? t.status) === "suspended"),
    [tenantsQuery.data]
  );

  const term = searchTerm.toLowerCase().trim();
  const filtered = useMemo(() => {
    if (!term) return suspendedTenants;
    return suspendedTenants.filter(
      (t) =>
        t.name.toLowerCase().includes(term) ||
        t.id.toLowerCase().includes(term) ||
        t.slug.toLowerCase().includes(term) ||
        (t.ownerName ?? "").toLowerCase().includes(term) ||
        (t.ownerEmail ?? "").toLowerCase().includes(term)
    );
  }, [suspendedTenants, term]);

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setActionError(null);
    try {
      await archiveMutation.mutateAsync({
        tenantId: restoreTarget.id,
        body: { archived: false },
      });
      showToast(`Organization "${restoreTarget.name}" restored to Active.`, "success");
      setRestoreTarget(null);
    } catch (err) {
      setActionError(isApiError(err) ? err.message : "Failed to restore organization.");
    }
  };

  return (
    <>
      <div className={styles.pageHeader}>
        <div className="page-title-group">
          <h1 className="page-title">Archived Organizations</h1>
        </div>
        <div className="page-actions">
          <Link href={routes.platform("tenants")} className={styles.linkButton}>
            <Button variant="primary" leftIcon={<QrewIcon name="tenants" />}>
              Active {terms.Tenants}
            </Button>
          </Link>
        </div>
      </div>

      {actionError ? (
        <Alert variant="danger" title="Action failed" description={actionError} />
      ) : null}

      <div className="tree-view-wrapper">
        <div className="tree-toolbar">
          <div className={styles.toolbarLeft}>
            <div className={styles.searchWrap}>
              <Input
                id="archive-search-input"
                aria-label="Search archived organizations"
                placeholder="Search archived organizations by name, slug, ID, or owner email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="tree-toolbar-actions">
            <Badge variant="neutral" id="archive-stats-badge">
              {filtered.length} Archived Organization{filtered.length === 1 ? "" : "s"}
            </Badge>
          </div>
        </div>

        <div id="archive-tenants-list" className={styles.listBody}>
          {tenantsQuery.isPending ? (
            <Stack gap="3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height="var(--space-16)" />
              ))}
            </Stack>
          ) : tenantsQuery.isError && !tenantsQuery.data ? (
            isApiError(tenantsQuery.error) && tenantsQuery.error.isForbidden ? (
              <Alert
                variant="warning"
                title={`You don't have access to archived ${terms.tenants}`}
                description={`Viewing them needs the platform:${terms.tenants}:read permission.`}
              />
            ) : (
              <Alert
                variant="danger"
                title="Couldn't load archived organizations"
                description={tenantsQuery.error.message}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => tenantsQuery.refetch()}
                    loading={tenantsQuery.isFetching}
                  >
                    Retry
                  </Button>
                }
              />
            )
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<QrewIcon name="archive" />}
              title={
                term ? `No archived organizations match "${term}"` : "No Archived Organizations"
              }
              description={
                term
                  ? "Try searching by organization name, slug, ID, or owner email."
                  : `Suspended ${terms.tenant} organizations will be listed here. You can reactivate them or permanently delete them.`
              }
              action={
                <Link href={routes.platform("tenants")} className={styles.linkButton}>
                  <Button variant="primary" size="sm" leftIcon={<QrewIcon name="tenants" />}>
                    Go to Active {terms.Tenants}
                  </Button>
                </Link>
              }
            />
          ) : (
            <Stack gap="3">
              {filtered.map((t) => (
                <div key={t.id} className={styles.card}>
                  <div className={styles.cardMain}>
                    <div className={styles.cardIcon} aria-hidden="true">
                      <QrewIcon name="archive" />
                    </div>
                    <div className={styles.cardInfo}>
                      <div className={styles.cardTitleRow}>
                        <span className={styles.cardName}>{t.name}</span>
                        <Badge variant="mono">{t.slug}</Badge>
                        <Badge variant="danger">Suspended</Badge>
                        <Badge variant="neutral">Plan: {t.planKey || "Enterprise"}</Badge>
                      </div>
                      <div className={styles.cardMetaRow}>
                        <span className={styles.cardMetaOwner}>
                          <QrewIcon name="users" /> Owner:{" "}
                          <strong>{t.ownerName || "—"}</strong>{" "}
                          {t.ownerEmail ? `(${t.ownerEmail})` : ""}
                        </span>
                        <span>•</span>
                        <span>
                          {formatTermCount(t.officeCount, "office")}
                        </span>
                        <span>•</span>
                        <span>
                          {formatTermCount(t.memberCount, "member")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.cardActions}>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<QrewIcon name="play" />}
                      onClick={() => setRestoreTarget(t)}
                    >
                      Restore
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      leftIcon={<QrewIcon name="trash" />}
                      onClick={() => setDeleteTarget(t)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title="Restore Organization"
        description={
          restoreTarget
            ? `Reactivate organization "${restoreTarget.name}"? This will restore active operational access for this ${terms.tenant} and its facilities.`
            : ""
        }
        confirmLabel="Restore to Active"
        loading={archiveMutation.isPending}
        onConfirm={handleConfirmRestore}
      />

      {deleteTarget ? (
        <DeleteTenantModal tenant={deleteTarget} onClose={() => setDeleteTarget(null)} />
      ) : null}
    </>
  );
}
