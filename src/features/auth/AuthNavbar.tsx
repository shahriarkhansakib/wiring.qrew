"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { Button, QrewIcon } from "@/components/ui";
import { assetPath } from "@/lib/asset-path";
import { routes } from "@/lib/routes";
import styles from "./Auth.module.css";

interface AuthNavbarProps {
  mode: "sign-in" | "sign-up";
}

export function AuthNavbar({ mode }: AuthNavbarProps) {
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  return (
    <header className="landing-navbar">
      <div className="landing-container landing-navbar-inner">
        <div className="landing-navbar-left">
          <Link href={routes.landing()} className="landing-brand">
            <div className="landing-brand-logo has-img">
              <Image
                src={assetPath("/assets/logo.png")}
                alt="Qrew"
                width={32}
                height={32}
                className="brand-logo-img"
                priority
              />
            </div>
            <span className="landing-brand-title">Qrew</span>
          </Link>
        </div>

        <div className="landing-navbar-right">
          <div className="landing-auth-buttons">
            {governance.effectiveFeatures.allowModeSwitch ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                className="landing-theme-toggle"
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
              <Link href={routes.signUp()} className={styles.navPrimaryLink}>
                Sign Up
              </Link>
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
