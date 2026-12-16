"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  CardContent,
  QrewIcon,
  SegmentedPills,
  Stack,
} from "@/components/ui";
import {
  readViewModePreference,
  writeViewModePreference,
  type LandingOfficeItem,
  type LandingViewMode,
} from "@/lib/landing";
import { officeHomePath } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import styles from "./Auth.module.css";

const VIEW_MODE_OPTIONS = [
  { id: "cards", label: "Cards" },
  { id: "list", label: "List" },
];

function subscribeNoop() {
  return () => {};
}

export interface TenantWorkspaceChooserProps {
  tenantSlug: string;
  tenantName: string;
  showTenantDashboard: boolean;
  offices: readonly LandingOfficeItem[];
  canReturnToUniversalHub?: boolean;
  onSignOut: () => void;
  signOutPending: boolean;
}

export function TenantWorkspaceChooser({
  tenantSlug,
  tenantName,
  showTenantDashboard,
  offices,
  canReturnToUniversalHub = false,
  onSignOut,
  signOutPending,
}: TenantWorkspaceChooserProps) {
  const t = useTerms();
  const [viewModeOverride, setViewModeOverride] = useState<LandingViewMode | null>(null);
  const persistedViewMode = useSyncExternalStore(
    subscribeNoop,
    readViewModePreference,
    () => "cards" as const,
  );
  const viewMode = viewModeOverride ?? persistedViewMode;

  const handleViewModeChange = (nextId: string) => {
    const nextMode: LandingViewMode = nextId === "list" ? "list" : "cards";
    setViewModeOverride(nextMode);
    writeViewModePreference(nextMode);
  };

  const tenantDashboardHref = routes.tenant(tenantSlug as TenantSlug, "overview");

  return (
    <div className={styles.page}>
      <main className={styles.chooserMain}>
        <Stack gap="5" className={styles.chooserContainer}>
          <div className={styles.chooserHeader}>
            <Stack gap="1-5">
              <span className={styles.eyebrow}>
                {tenantName} · /t/{tenantSlug}
              </span>
              <h1 className={styles.title}>Choose a workspace</h1>
              <p className={styles.subtitle}>
                Select an {t.office}
                {showTenantDashboard ? ` or open the ${t.tenant} dashboard` : ""} to continue.
              </p>
            </Stack>

            <div className={styles.chooserControls}>
              <SegmentedPills
                id="workspace-chooser-view-mode"
                options={VIEW_MODE_OPTIONS}
                activeId={viewMode}
                onChange={handleViewModeChange}
                ariaLabel="Workspace display mode"
              />
              <Button variant="secondary" size="sm" onClick={onSignOut} disabled={signOutPending}>
                Sign out
              </Button>
            </div>
          </div>

          {viewMode === "cards" ? (
            <div className={styles.chooserGrid}>
              {showTenantDashboard ? (
                <Card className={styles.chooserCard}>
                  <CardContent className={styles.chooserCardBody}>
                    <Stack gap="3" className={styles.chooserCardInner}>
                      <div className={styles.chooserCardTop}>
                        <span className={styles.chooserIconBadge} aria-hidden="true">
                          <QrewIcon name="building2" size={16} />
                        </span>
                        <Badge variant="accent">{t.Tenant} Dashboard</Badge>
                      </div>
                      <Stack gap="1">
                        <strong className={styles.chooserItemTitle}>{tenantName}</strong>
                        <span className={styles.chooserItemMeta}>
                          Manage {t.offices}, {t.members}, and roles across /t/{tenantSlug}
                        </span>
                      </Stack>
                      <div className={styles.chooserCardFooter}>
                        <Link href={tenantDashboardHref} className={styles.chooserPrimaryLink}>
                          <span>Open {t.tenant} dashboard</span>
                          <QrewIcon name="arrowRight" size={14} />
                        </Link>
                      </div>
                    </Stack>
                  </CardContent>
                </Card>
              ) : null}

              {offices.map((office) => (
                <Card key={office.id ?? office.slug} className={styles.chooserCard}>
                  <CardContent className={styles.chooserCardBody}>
                    <Stack gap="3" className={styles.chooserCardInner}>
                      <div className={styles.chooserCardTop}>
                        <span className={styles.chooserIconBadge} aria-hidden="true">
                          <QrewIcon name="offices" size={16} />
                        </span>
                        {office.effectiveRoleName ? (
                          <Badge variant="neutral">{office.effectiveRoleName}</Badge>
                        ) : null}
                      </div>
                      <Stack gap="1">
                        <strong className={styles.chooserItemTitle}>
                          {office.name ?? office.slug}
                        </strong>
                        <code className={styles.inlineCode}>
                          /{tenantSlug}/{office.slug}
                        </code>
                      </Stack>
                      <div className={styles.chooserCardFooter}>
                        <Link
                          href={officeHomePath(tenantSlug, office)}
                          className={styles.chooserPrimaryLink}
                        >
                          <span>Open {t.office}</span>
                          <QrewIcon name="arrowRight" size={14} />
                        </Link>
                      </div>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Stack gap="2-5">
              {showTenantDashboard ? (
                <div className={styles.chooserListRow}>
                  <div className={styles.chooserListInfo}>
                    <div className={styles.chooserListTitleRow}>
                      <strong className={styles.chooserItemTitle}>{tenantName}</strong>
                      <Badge variant="accent">{t.Tenant} Dashboard</Badge>
                    </div>
                    <span className={styles.chooserItemMeta}>
                      Manage {t.offices}, {t.members}, and roles across /t/{tenantSlug}
                    </span>
                  </div>
                  <Link href={tenantDashboardHref} className={styles.chooserPrimaryLink}>
                    <span>Open {t.tenant} dashboard</span>
                    <QrewIcon name="arrowRight" size={14} />
                  </Link>
                </div>
              ) : null}

              {offices.map((office) => (
                <div key={office.id ?? office.slug} className={styles.chooserListRow}>
                  <div className={styles.chooserListInfo}>
                    <div className={styles.chooserListTitleRow}>
                      <strong className={styles.chooserItemTitle}>
                        {office.name ?? office.slug}
                      </strong>
                      {office.effectiveRoleName ? (
                        <Badge variant="neutral">{office.effectiveRoleName}</Badge>
                      ) : null}
                    </div>
                    <code className={styles.inlineCode}>
                      /{tenantSlug}/{office.slug}
                    </code>
                  </div>
                  <Link
                    href={officeHomePath(tenantSlug, office)}
                    className={styles.chooserPrimaryLink}
                  >
                    <span>Open {t.office}</span>
                    <QrewIcon name="arrowRight" size={14} />
                  </Link>
                </div>
              ))}
            </Stack>
          )}

          {canReturnToUniversalHub ? (
            <p className={styles.footerSwitch}>
              <Link href={routes.account("hub")} className={styles.authLink}>
                Return to Qrew Account Hub
              </Link>
            </p>
          ) : null}
        </Stack>
      </main>
    </div>
  );
}
