"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { Button, QrewIcon } from "@/components/ui";
import type { TenantLandingDto, TenantPortalSummaryDto } from "@/contracts";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { formatTermCount, useTerms } from "@/lib/terms";
import styles from "./Landing.module.css";

export function HttpTenantLandingView({ portal }: { portal: TenantPortalSummaryDto }) {
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();

  useEffect(() => {
    setShellFlags({ workspace: "tenant-landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const signInHref = routes.tenantSignIn(portal.slug);

  return (
    <div className={styles.page}>
      <header className={styles.navbar}>
        <div className={`${styles.container} ${styles.navbarInner}`}>
          <div className={styles.navbarLeft}>
            <Link href={routes.tenantLanding(portal.slug as TenantSlug)} className={styles.brand}>
              <span className={styles.brandLogo} aria-hidden="true">
                {portal.name.charAt(0).toUpperCase()}
              </span>
              <span className={styles.brandTitle}>{portal.name}</span>
            </Link>

            <div className="workspace-tabs" role="tablist" aria-label="Platform Switcher">
              <Link
                href={routes.landing()}
                className="workspace-tab"
                role="tab"
                title="Return to Qrew"
              >
                <span className="ws-tab-indicator platform" aria-hidden="true" />
                <span className="ws-tab-text">Qrew</span>
              </Link>
            </div>
          </div>

          <div className={styles.navbarRight}>
            <div className={styles.authButtons}>
              {governance.effectiveFeatures.allowModeSwitch ? (
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={styles.themeToggle}
                  id="landing-theme-toggle"
                  title={themeLabel}
                  aria-label={themeLabel}
                  onClick={() => togglePersonalMode()}
                >
                  <span className="theme-toggle-icon-sun" aria-hidden="true">
                    <QrewIcon name="sun" />
                  </span>
                  <span className="theme-toggle-icon-moon" aria-hidden="true">
                    <QrewIcon name="moon" />
                  </span>
                </Button>
              ) : null}
              <Link href={signInHref} className={styles.navPrimaryLink}>
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className={styles.heroStatic}>
        <div className={`${styles.container} ${styles.heroContent}`}>
          <h1 className={styles.heroTitle}>{portal.name}</h1>
          {portal.status === "suspended" ? (
            <p className={styles.heroSubtitle}>This workspace portal is currently suspended.</p>
          ) : null}

          <div className={styles.ctaGroup}>
            <Link href={signInHref} className={styles.ctaPrimaryLink}>
              <span>Sign in</span>
              <QrewIcon name="arrowRight" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export function TenantLandingView({ landing }: { landing: TenantLandingDto }) {
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const t = useTerms();

  useEffect(() => {
    setShellFlags({ workspace: "tenant-landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const allowModeSwitch =
    landing.branding.allowModeSwitch && governance.effectiveFeatures.allowModeSwitch;

  return (
    <div className={styles.page}>
      <header className={styles.navbar}>
        <div className={`${styles.container} ${styles.navbarInner}`}>
          <div className={styles.navbarLeft}>
            <Link href={routes.tenantLanding(landing.slug as TenantSlug)} className={styles.brand}>
              <span className={styles.brandLogo} aria-hidden="true">
                {landing.name.charAt(0).toUpperCase()}
              </span>
              <span className={styles.brandTitle}>{landing.name}</span>
            </Link>

            <div className="workspace-tabs" role="tablist" aria-label="Platform Switcher">
              <Link
                href={routes.landing()}
                className="workspace-tab"
                role="tab"
                title="Return to Qrew Global SaaS Landing"
              >
                <span className="ws-tab-indicator platform" aria-hidden="true" />
                <span className="ws-tab-text">Qrew Platform</span>
              </Link>
            </div>
          </div>

          <div className={styles.domainBadge}>
            <span className={styles.domainDot} aria-hidden="true" />
            <span>url: {landing.domain}</span>
          </div>

          <div className={styles.navbarRight}>
            <div className="workspace-tabs" role="tablist" aria-label={`${t.Tenant} Navigation`}>
              <Link
                href={landing.links.adminPanelHref}
                className="workspace-tab"
                role="tab"
                title={`Open ${t.Tenant} Admin Panel`}
              >
                <span className="ws-tab-indicator tenant" aria-hidden="true" />
                <span className="ws-tab-text">{t.Tenant} Admin Panel</span>
              </Link>
            </div>

            <div className={styles.authButtons}>
              {allowModeSwitch ? (
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={styles.themeToggle}
                  id="landing-theme-toggle"
                  title={themeLabel}
                  aria-label={themeLabel}
                  onClick={() => togglePersonalMode()}
                >
                  <span className="theme-toggle-icon-sun" aria-hidden="true">
                    <QrewIcon name="sun" />
                  </span>
                  <span className="theme-toggle-icon-moon" aria-hidden="true">
                    <QrewIcon name="moon" />
                  </span>
                </Button>
              ) : null}
              <Link href={landing.links.signInHref} className={styles.navSecondaryLink}>
                Sign In
              </Link>
              <Link href={landing.links.signUpHref} className={styles.navPrimaryLink}>
                Sign Up
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className={styles.hero}>
        <div className={`${styles.container} ${styles.heroContent}`}>
          <h1 className={styles.heroTitle}>{landing.name} Operations Portal</h1>

          <div className={styles.ctaGroup}>
            <Link href={landing.links.adminPanelHref} className={styles.ctaPrimaryLink}>
              <span>Open {t.Tenant} Admin Panel</span>
              <QrewIcon name="arrowRight" />
            </Link>
            <Link href={landing.links.officesHref} className={styles.ctaSecondaryLink}>
              <span>Manage {t.Offices} Directory</span>
            </Link>
            <Link href={landing.links.staffWorkspaceHref} className={styles.ctaSecondaryLink}>
              <span>Staff Workspace</span>
            </Link>
          </div>

          <div className={styles.ribbon}>
            <div className={styles.ribbonItem}>
              <div className={styles.ribbonValue}>
                {formatTermCount(landing.officeCount, "office", { capitalize: true, dictionary: t })}
              </div>
              <div className={styles.ribbonLabel}>Physical {t.Office} Facilities</div>
            </div>
            <div className={styles.ribbonItem}>
              <div className={styles.ribbonValue}>
                {formatTermCount(landing.memberCount, "member", { capitalize: true, dictionary: t })}
              </div>
              <div className={styles.ribbonLabel}>Verified Personnel Pool</div>
            </div>
            <div className={styles.ribbonItem}>
              <div className={styles.ribbonValue}>{landing.lifecycleStatus}</div>
              <div className={styles.ribbonLabel}>Organization Lifecycle</div>
            </div>
            <div className={styles.ribbonItem}>
              <div className={styles.ribbonValue}>Tier-3 Scoping</div>
              <div className={styles.ribbonLabel}>Strict Multi-{t.Tenant} Isolation</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
