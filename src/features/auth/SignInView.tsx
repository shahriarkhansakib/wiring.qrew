"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import { QrewIcon } from "@/components/ui/Icons";
import { assetPath } from "@/lib/asset-path";
import { routes } from "@/lib/routes";
import { WORKSPACE_DEMO_PRESETS, type WorkspaceDemoPreset } from "./demo-credentials";

export function SignInView() {
  const router = useRouter();
  const { store, mutate } = useQrewStore();
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const { showToast } = useUiFeedback();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  const selectedPreset = WORKSPACE_DEMO_PRESETS.find((p) => p.id === selectedDemoId) ?? null;

  const emailInvalid =
    emailTouched && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
  const passwordInvalid = passwordTouched && password.length < 4;

  const handleSelectDemo = (preset: WorkspaceDemoPreset) => {
    setSelectedDemoId(preset.id);
    setEmail(preset.demoAccount.email);
    setPassword(preset.demoAccount.password);
    setEmailTouched(false);
    setPasswordTouched(false);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEmailTouched(true);
    setPasswordTouched(true);
    setFormError(null);

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError("Enter an email address in the format name@company.com.");
      document.getElementById("signin-email")?.focus();
      return;
    }
    if (password.length < 4) {
      setFormError("Password must be at least 4 characters.");
      document.getElementById("signin-password")?.focus();
      return;
    }

    const matchedDemo =
      WORKSPACE_DEMO_PRESETS.find(
        (p) => p.demoAccount.email.toLowerCase() === cleanEmail.toLowerCase()
      ) ?? selectedPreset;

    const existingUser = store.data.users.find(
      (u) => u.email.toLowerCase() === cleanEmail.toLowerCase()
    );

    try {
      const signedIn = mutate((s) =>
        s.signInDemoUser({
          email: cleanEmail,
          fallbackName: matchedDemo?.demoAccount.name,
          fallbackRole: matchedDemo?.demoAccount.platformRole || "Platform User",
        })
      );

      let destination = routes.account("hub");
      if (matchedDemo && matchedDemo.demoAccount.email.toLowerCase() === cleanEmail.toLowerCase()) {
        destination = matchedDemo.href;
      } else if (existingUser?.platformRole === "Platform Owner") {
        destination = routes.platform("overview");
      }

      showToast(`Signed in as ${signedIn.name}.`, "success");
      router.push(destination);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to sign in.");
    }
  };

  return (
    <div className="landing-page auth-page">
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
                <button
                  type="button"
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
                </button>
              ) : null}
              <Link href={routes.landing()} className="btn btn-secondary landing-auth-btn">
                Back to Landing
              </Link>
              <Link href={routes.signUp()} className="btn btn-primary landing-auth-btn">
                Sign Up
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="auth-eyebrow">QREW ACCOUNT &amp; WORKSPACE ACCESS</span>
            <h1 className="auth-title">Sign in to Qrew</h1>
            <p className="auth-subtitle">
              Enter your account credentials or choose a demo preset below to auto-fill access.
            </p>
          </div>

          <div aria-live="polite" className="auth-live-region">
            {formError ? (
              <div className="auth-alert" role="alert">
                <QrewIcon name="alert" size={15} />
                <span>{formError}</span>
              </div>
            ) : null}
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="signin-email" className="auth-label">
                Work email
              </label>
              <span id="signin-email-hint" className="auth-hint">
                Format: name@company.com
              </span>
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                required
                enterKeyHint="next"
                placeholder="rafiqul.islam@meridian.com"
                className="form-input auth-input"
                value={email}
                aria-invalid={emailInvalid ? "true" : "false"}
                aria-describedby={emailInvalid ? "signin-email-hint signin-email-error" : "signin-email-hint"}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                }}
                onBlur={() => setEmailTouched(true)}
              />
              <span
                id="signin-email-error"
                className={`auth-field-error${emailInvalid ? " is-visible" : ""}`}
              >
                Please enter a valid email address.
              </span>
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label htmlFor="signin-password" className="auth-label">
                  Password
                </label>
                <button
                  type="button"
                  className="auth-toggle-pw"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <QrewIcon name={showPassword ? "eyeOff" : "eye"} size={14} />
                  <span>{showPassword ? "Hide" : "Show"} password</span>
                </button>
              </div>
              <input
                id="signin-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                minLength={4}
                enterKeyHint="done"
                placeholder="Enter your password"
                className="form-input auth-input"
                value={password}
                aria-invalid={passwordInvalid ? "true" : "false"}
                aria-describedby={passwordInvalid ? "signin-password-error" : undefined}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFormError(null);
                }}
                onBlur={() => setPasswordTouched(true)}
              />
              <span
                id="signin-password-error"
                className={`auth-field-error${passwordInvalid ? " is-visible" : ""}`}
              >
                Password must be at least 4 characters.
              </span>
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              <span>Sign In</span>
              <QrewIcon name="arrowRight" size={15} />
            </button>
          </form>

          <section className="demo-credentials-box" aria-labelledby="demo-credentials-heading">
            <div className="demo-credentials-head">
              <div>
                <h2 id="demo-credentials-heading" className="demo-credentials-title">
                  Demo Credentials
                </h2>
                <p className="demo-credentials-desc">
                  Click any workspace role to auto-fill its demo email and password above.
                </p>
              </div>
              {selectedPreset ? (
                <span className="demo-selected-chip">
                  {selectedPreset.demoAccount.roleLabel}
                </span>
              ) : null}
            </div>

            <WorkspaceSwitcherPills
              mode="select"
              selectedId={selectedDemoId}
              onSelect={handleSelectDemo}
              ariaLabel="Demo credentials"
              className="demo-pills-bar"
            />
          </section>

          <p className="auth-footer-switch">
            Don&apos;t have a Qrew Account yet?{" "}
            <Link href={routes.signUp()} className="auth-link">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
