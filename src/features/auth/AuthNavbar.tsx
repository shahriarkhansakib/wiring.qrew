"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { Button, QrewIcon } from "@/components/ui";
import { API_MODE } from "@/api/config";
import { assetPath } from "@/lib/asset-path";
import { routes } from "@/lib/routes";
import styles from "./Auth.module.css";

interface AuthNavbarProps {
  mode: "sign-in" | "sign-up" | "recovery";
}

export function AuthNavbar({ mode }: AuthNavbarProps) {
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  return (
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
            <Link href={routes.landing()} className={styles.navSecondaryLink}>
              Back to Landing
            </Link>
            {mode === "sign-in" ? (
              API_MODE === "http" ? null : (
                <Link href={routes.signUp()} className={styles.navPrimaryLink}>
                  Sign Up
                </Link>
              )
            ) : (
              <Link href={routes.signIn()} className={styles.navSecondaryLink}>
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
