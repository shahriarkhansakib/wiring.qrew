"use client";

import React from "react";
import Link from "next/link";
import { Section, Switch } from "@/components/ui";
import type { OfficeConfigurablePageId, OfficeWorkspaceConfigDto } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import styles from "./OfficeConfigShared.module.css";
import { ECOMMERCE_PAGE_LINKS, STANDARD_PAGE_LINKS } from "./office-section-config-meta";
import { useTerms } from "@/lib/terms";

interface OfficeConfigPagesDirectoryProps {
  officeName: string;
  tenantSlug: string;
  officeSlug: string;
  wsConfig: OfficeWorkspaceConfigDto;
  onTogglePageVisibility: (pageId: OfficeConfigurablePageId, enabled: boolean) => void;
}

export function OfficeConfigPagesDirectory({
  officeName,
  tenantSlug,
  officeSlug,
  wsConfig,
  onTogglePageVisibility,
}: OfficeConfigPagesDirectoryProps) {
  const terms = useTerms();
  const pageLinks =
    wsConfig.mode === "ecommerce" ? ECOMMERCE_PAGE_LINKS : STANDARD_PAGE_LINKS;

  return (
    <Section
      variant="surface"
      headingLevel="h2"
      title={`Configured ${terms.Office} Pages`}
      description={
        <>
          Toggle visibility, rename titles, edit fields, or customize options for every page in{" "}
          <strong>{officeName}</strong>.
        </>
      }
    >
      <div className={styles.pagesDirectoryGrid}>
        {pageLinks.map(({ pageId, configView }) => {
          const pageCfg = wsConfig.pages[pageId];
          const customFieldCount = pageCfg.fields.filter((f) => !f.isSystem).length;
          const visibleFieldCount = pageCfg.fields.filter((f) => f.showInTable).length;
          return (
            <article key={pageId} className={styles.pageSummaryCard}>
              <div className={styles.pageSummaryTop}>
                <div className={styles.pageSummaryTitleGroup}>
                  <h3 className={styles.pageSummaryTitle}>{pageCfg.sidebarLabel} Config</h3>
                  <span className={styles.pageSummaryTarget}>
                    {terms.Office} title: <strong>{pageCfg.title}</strong>
                  </span>
                </div>
                <div className={styles.switchBox}>
                  <Switch
                    checked={pageCfg.enabled}
                    label={pageCfg.enabled ? "Visible" : "Hidden"}
                    ariaLabel={`Show or hide ${pageCfg.sidebarLabel} in ${terms.Office}`}
                    onCheckedChange={(enabled) => onTogglePageVisibility(pageId, enabled)}
                  />
                </div>
              </div>
              <p className={styles.pageSummaryDesc}>{pageCfg.description}</p>
              <div className={styles.pageSummaryMeta}>
                {pageCfg.fields.length > 0 ? (
                  <span>
                    {visibleFieldCount} table columns · {customFieldCount} custom fields
                  </span>
                ) : (
                  <span>
                    {pageCfg.widgets.filter((w) => w.enabled).length}/{pageCfg.widgets.length}{" "}
                    widgets active
                  </span>
                )}
              </div>
              <div className={styles.pageSummaryActions}>
                <Link
                  href={routes.officeConfig(
                    tenantSlug as TenantSlug,
                    officeSlug as OfficeSlug,
                    configView
                  )}
                  className="qrew-ui-btn qrew-ui-btn--secondary qrew-ui-btn--sm"
                >
                  Configure Page
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
