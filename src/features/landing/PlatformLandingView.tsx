"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { HashRedirectShim } from "@/components/shell/HashRedirectShim";
import { DEMO_PERSONAS_ENABLED, useOpenPersonaModal } from "@/components/shell/PersonaModal";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import { QrewIcon } from "@/components/ui/Icons";
import { routes } from "@/lib/routes";
import { assetPath } from "@/lib/asset-path";

export function PlatformLandingView() {
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const openPersonaModal = useOpenPersonaModal();

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const toggleTheme = () => togglePersonalMode();

  return (
    <>
      <HashRedirectShim />
      <div className="landing-page">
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

            <div className="landing-domain-badge">
              <span className="landing-domain-dot" />
              <span>url: qrew.com</span>
            </div>

            <div className="landing-navbar-right">
              <WorkspaceSwitcherPills mode="navigate" />

              <div className="landing-auth-buttons">
                {governance.effectiveFeatures.allowModeSwitch ? (
                  <button
                    type="button"
                    className="landing-theme-toggle"
                    id="landing-theme-toggle"
                    title={themeLabel}
                    aria-label={themeLabel}
                    onClick={toggleTheme}
                  >
                    <span className="theme-toggle-icon-sun" aria-hidden="true">
                      <QrewIcon name="sun" />
                    </span>
                    <span className="theme-toggle-icon-moon" aria-hidden="true">
                      <QrewIcon name="moon" />
                    </span>
                  </button>
                ) : null}
                <Link href={routes.signIn()} className="btn btn-secondary landing-auth-btn landing-signin-btn">
                  Sign In
                </Link>
                <Link href={routes.signUp()} className="btn btn-primary landing-auth-btn landing-signup-btn">
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        </header>

        <section className="landing-hero">
          <div className="landing-container">
            <h1 className="landing-hero-title">
              Hierarchical Multi-Tenant Access Control &amp; Operations Mesh
            </h1>

            <div className="landing-cta-group">
              <Link href={routes.platform("overview")} className="btn btn-primary landing-btn-lg">
                <span>Launch Demo Platform</span>
                <QrewIcon name="arrowRight" />
              </Link>
              {DEMO_PERSONAS_ENABLED ? (
                <button
                  type="button"
                  className="btn btn-secondary landing-btn-lg"
                  onClick={openPersonaModal}
                >
                  <span>Explore Personas</span>
                </button>
              ) : null}
            </div>

            <div className="hero-ribbon">
              <div className="hero-ribbon-item">
                <div className="hero-ribbon-val">4 Isolated Tiers</div>
                <div className="hero-ribbon-label">Platform → Tenant → Office → Dept</div>
              </div>
              <div className="hero-ribbon-item">
                <div className="hero-ribbon-val">Next.js App Router</div>
                <div className="hero-ribbon-label">TypeScript &amp; Modular Workspaces</div>
              </div>
              <div className="hero-ribbon-item">
                <div className="hero-ribbon-val">Tamper-Evident</div>
                <div className="hero-ribbon-label">Chronological audit activity trail</div>
              </div>
              <div className="hero-ribbon-item">
                <div className="hero-ribbon-val">Contextual RBAC</div>
                <div className="hero-ribbon-label">Strict tier permission isolation</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
