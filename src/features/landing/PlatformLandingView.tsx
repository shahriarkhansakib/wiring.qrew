"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_MODE, useAccessSnapshot, usePlatformLanding } from "@/api";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { HashRedirectShim } from "@/components/shell/HashRedirectShim";
import { DEMO_PERSONAS_ENABLED, useOpenPersonaModal } from "@/components/shell/PersonaModal";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import { Alert, Button, EmptyState, QrewIcon, Skeleton, Stack } from "@/components/ui";
import { assetPath } from "@/lib/asset-path";
import { landingHref, resolveLanding } from "@/lib/landing";
import { routes } from "@/lib/routes";
import styles from "./Landing.module.css";

export function PlatformLandingView() {
  const router = useRouter();
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const openPersonaModal = useOpenPersonaModal();
  const isHttpMode = API_MODE === "http";
  const landingQuery = usePlatformLanding({ enabled: !isHttpMode });
  const accessQuery = useAccessSnapshot({ enabled: isHttpMode });

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  useEffect(() => {
    if (!isHttpMode || !accessQuery.data) return;
    router.replace(landingHref(resolveLanding({ entry: "universal", snapshot: accessQuery.data })));
  }, [accessQuery.data, isHttpMode, router]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const data = landingQuery.data;

  if (isHttpMode) {
    return (
      <>
        <HashRedirectShim />
        <div className={styles.page}>
          <header className={styles.navbar}>
            <div className={`${styles.container} ${styles.navbarInner}`}>
              <div className={styles.navbarLeft}>
                <Link href={routes.landing()} className={styles.brand}>
                  <span className={styles.brandLogoImgWrap}>
                    <Image
                      src={assetPath("/assets/logo.png")}
                      alt="Qrew"
                      width={32}
                      height={32}
                      className={styles.brandLogoImg}
                      priority
                    />
                  </span>
                  <span className={styles.brandTitle}>Qrew</span>
                </Link>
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
                  <Link href={routes.signIn()} className={styles.navSecondaryLink}>
                    Sign in
                  </Link>
                  <Link href={routes.signUp()} className={styles.navPrimaryLink}>
                    Sign up
                  </Link>
                </div>
              </div>
            </div>
          </header>

          <main className={styles.heroStatic}>
            <div className={`${styles.container} ${styles.heroContent}`}>
              <h1 className={styles.heroTitle}>Qrew</h1>
              <p className={styles.heroSubtitle}>
                Workspace operations and access control for multi-location businesses.
              </p>

              <div className={styles.ctaGroup}>
                <Link href={routes.signIn()} className={styles.ctaPrimaryLink}>
                  <span>Sign in</span>
                  <QrewIcon name="arrowRight" />
                </Link>
                <Link href={routes.signUp()} className={styles.ctaSecondaryLink}>
                  <span>Sign up</span>
                </Link>
              </div>
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <HashRedirectShim />
      <div className={styles.page}>
        <header className={styles.navbar}>
          <div className={`${styles.container} ${styles.navbarInner}`}>
            <div className={styles.navbarLeft}>
              <Link href={routes.landing()} className={styles.brand}>
                <span className={styles.brandLogoImgWrap}>
                  <Image
                    src={assetPath("/assets/logo.png")}
                    alt={data?.brandName ?? "Qrew"}
                    width={32}
                    height={32}
                    className={styles.brandLogoImg}
                    priority
                  />
                </span>
                <span className={styles.brandTitle}>{data?.brandName ?? "Qrew"}</span>
              </Link>
            </div>

            <div className={styles.domainBadge}>
              <span className={styles.domainDot} aria-hidden="true" />
              <span>url: {data?.domain ?? "qrew.com"}</span>
            </div>

            <div className={styles.navbarRight}>
              <WorkspaceSwitcherPills mode="navigate" />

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
                <Link href={routes.signIn()} className={styles.navSecondaryLink}>
                  Sign In
                </Link>
                <Link href={routes.signUp()} className={styles.navPrimaryLink}>
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        </header>

        <main className={styles.hero}>
          <div className={`${styles.container} ${styles.heroContent}`}>
            {landingQuery.isPending ? (
              <Stack gap="6" align="center" aria-busy="true" aria-label="Loading platform landing">
                <Skeleton height={44} width="70%" />
                <Skeleton height={40} width="40%" />
                <Skeleton height={96} width="100%" />
              </Stack>
            ) : landingQuery.isError || !data ? (
              <div className={styles.feedbackWrap}>
                <Alert
                  variant="danger"
                  title="Unable to load platform landing"
                  description={
                    landingQuery.error instanceof Error
                      ? landingQuery.error.message
                      : "Could not load landing content."
                  }
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void landingQuery.refetch()}
                    >
                      Retry
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <h1 className={styles.heroTitle}>{data.heroTitle}</h1>

                <div className={styles.ctaGroup}>
                  <Link href={routes.platform("overview")} className={styles.ctaPrimaryLink}>
                    <span>Launch Demo Platform</span>
                    <QrewIcon name="arrowRight" />
                  </Link>
                  {DEMO_PERSONAS_ENABLED ? (
                    <Button variant="secondary" size="lg" onClick={openPersonaModal}>
                      Explore Personas
                    </Button>
                  ) : null}
                </div>

                {data.highlights.length > 0 ? (
                  <div className={styles.ribbon}>
                    {data.highlights.map((item) => (
                      <div key={item.title} className={styles.ribbonItem}>
                        <div className={styles.ribbonValue}>{item.title}</div>
                        <div className={styles.ribbonLabel}>{item.subtitle}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={styles.feedbackWrap}>
                    <EmptyState
                      title="No platform highlights published"
                      description="Platform architecture highlights will appear here once configured."
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
