"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import { assetPath } from "@/lib/asset-path";
import { routes } from "@/lib/routes";

export function SignUpView() {
  const router = useRouter();
  const { mutate } = useQrewStore();
  const { setShellFlags } = useShellLayout();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const { showToast } = useUiFeedback();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [nameTouched, setNameTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const resolvedDark = theme.resolvedMode === "dark";
  const themeLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  const nameInvalid = nameTouched && fullName.trim().length < 2;
  const emailInvalid =
    emailTouched && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
  const passwordInvalid = passwordTouched && password.length < 8;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNameTouched(true);
    setEmailTouched(true);
    setPasswordTouched(true);
    setFormError(null);

    if (fullName.trim().length < 2) {
      setFormError("Please enter your full name (at least 2 characters).");
      document.getElementById("signup-name")?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError("Enter an email address in the format name@company.com.");
      document.getElementById("signup-email")?.focus();
      return;
    }
    if (password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      document.getElementById("signup-password")?.focus();
      return;
    }

    try {
      const created = mutate((s) =>
        s.registerDemoUser({
          name: fullName.trim(),
          email: email.trim(),
        })
      );
      showToast(`Welcome, ${created.name}! Your Qrew Account is ready.`, "success");
      router.push(routes.account("hub"));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to create account.");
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
              <Link href={routes.signIn()} className="btn btn-secondary landing-auth-btn">
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="auth-eyebrow">NEW UNIVERSAL IDENTITY</span>
            <h1 className="auth-title">Create your Qrew Account</h1>
            <p className="auth-subtitle">
              Start in Qrew Account Hub to provision isolated tenant sub-platforms at{" "}
              <code>/t/&lt;slug&gt;</code>.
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
              <label htmlFor="signup-name" className="auth-label">
                Full name
              </label>
              <input
                id="signup-name"
                name="fullname"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                enterKeyHint="next"
                placeholder="Rafiqul Islam"
                className="form-input auth-input"
                value={fullName}
                aria-invalid={nameInvalid ? "true" : "false"}
                aria-describedby={nameInvalid ? "signup-name-error" : undefined}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFormError(null);
                }}
                onBlur={() => setNameTouched(true)}
              />
              <span
                id="signup-name-error"
                className={`auth-field-error${nameInvalid ? " is-visible" : ""}`}
              >
                Please enter your full name (at least 2 characters).
              </span>
            </div>

            <div className="auth-field">
              <label htmlFor="signup-email" className="auth-label">
                Work email
              </label>
              <span id="signup-email-hint" className="auth-hint">
                Format: name@company.com
              </span>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                required
                enterKeyHint="next"
                placeholder="you@company.com"
                className="form-input auth-input"
                value={email}
                aria-invalid={emailInvalid ? "true" : "false"}
                aria-describedby={emailInvalid ? "signup-email-hint signup-email-error" : "signup-email-hint"}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                }}
                onBlur={() => setEmailTouched(true)}
              />
              <span
                id="signup-email-error"
                className={`auth-field-error${emailInvalid ? " is-visible" : ""}`}
              >
                Enter an email address in the format name@company.com.
              </span>
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label htmlFor="signup-password" className="auth-label">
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
              <span id="signup-password-hint" className="auth-hint">
                At least 8 characters
              </span>
              <input
                id="signup-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                enterKeyHint="done"
                placeholder="Create a strong password"
                className="form-input auth-input"
                value={password}
                aria-invalid={passwordInvalid ? "true" : "false"}
                aria-describedby={
                  passwordInvalid ? "signup-password-hint signup-password-error" : "signup-password-hint"
                }
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFormError(null);
                }}
                onBlur={() => setPasswordTouched(true)}
              />
              <span
                id="signup-password-error"
                className={`auth-field-error${passwordInvalid ? " is-visible" : ""}`}
              >
                Password must be at least 8 characters.
              </span>
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              <span>Create Qrew Account</span>
              <QrewIcon name="arrowRight" size={15} />
            </button>
          </form>

          <p className="auth-footer-switch">
            Already have a Qrew Account?{" "}
            <Link href={routes.signIn()} className="auth-link">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
