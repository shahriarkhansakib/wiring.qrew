"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useClientHost, useTenantSignIn, useTenantVerifyTwoFactor } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Card, CardContent, Input, QrewIcon, Stack } from "@/components/ui";
import type { TenantPortalAccessContextDto } from "@/contracts";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import {
  extractAuthApiErrors,
  resolveTenantPostSignInDestination,
  validateSignInField,
  type TwoFactorVerifyMode,
} from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";
import { portalEyebrow, PortalName } from "./portal-identity";
import { TwoFactorVerifyStep } from "./TwoFactorVerifyStep";

const subscribeNoop = () => () => {};

function getTenantSignInStatusNotice(): "reset" | "session_expired" | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("reset") === "1") return "reset";
  if (params.get("reason") === "session_expired") return "session_expired";
  return null;
}

export interface TenantSignInViewProps {
  tenantSlug: string;
}

export function TenantSignInView({ tenantSlug }: TenantSignInViewProps) {
  const router = useRouter();
  const { setShellFlags } = useShellLayout();
  const { showToast } = useUiFeedback();
  const t = useTerms();

  const signInMutation = useTenantSignIn(tenantSlug);
  const verifyMutation = useTenantVerifyTwoFactor(tenantSlug);
  const host = useClientHost();
  const [codeStep, setCodeStep] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});
  const statusNotice = useSyncExternalStore(
    subscribeNoop,
    getTenantSignInStatusNotice,
    () => null
  );
  const isSubmitting = signInMutation.isPending || isRedirecting;

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const apiErrors = extractAuthApiErrors(signInMutation.error);
  const emailError = apiErrors.fieldErrors.email ?? blurErrors.email;
  const passwordError = apiErrors.fieldErrors.password ?? blurErrors.password;

  const enterWorkspace = async (session: TenantPortalAccessContextDto) => {
    const nextParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("next")
        : null;
    const destination = await resolveTenantPostSignInDestination(nextParam, tenantSlug, session);
    showToast(`Signed in as ${session.membership.name}.`, "success");
    router.push(destination);
  };

  const submitCredentials = async () => {
    setBlurErrors({});
    setIsRedirecting(true);
    try {
      const result = await signInMutation.mutateAsync({ email: email.trim(), password });
      if ("twoFactorRequired" in result) {
        setCodeStep(true);
        return;
      }
      await enterWorkspace(result);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    } finally {
      setIsRedirecting(false);
    }
  };

  const submitCode = async (mode: TwoFactorVerifyMode, code: string) => {
    setIsRedirecting(true);
    try {
      const session = await verifyMutation.mutateAsync({
        code,
        method: mode === "backup" ? "backup_code" : "totp",
      });
      await enterWorkspace(session);
    } catch {
      // Mutation error is surfaced by the code step.
    } finally {
      setIsRedirecting(false);
    }
  };

  const leaveCodeStep = () => {
    setCodeStep(false);
    setPassword("");
    signInMutation.reset();
    verifyMutation.reset();
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitCredentials();
  };

  return (
    <div className={styles.page}>
      <AuthNavbar mode="sign-in" />

      <main className={styles.main}>
        <Card className={styles.authCard}>
          <CardContent className={styles.authCardBody}>
            <Stack gap="5">
              <Stack gap="1-5">
                <span className={styles.eyebrow}>
                  {portalEyebrow("STAFF PORTAL", tenantSlug, host)}
                </span>
                <h1 className={styles.title}>Staff sign in</h1>
                <p className={styles.subtitle}>
                  Sign in with your workspace staff credentials for{" "}
                  <PortalName tenantSlug={tenantSlug} host={host} />.
                </p>
              </Stack>

              {codeStep ? (
                <TwoFactorVerifyStep
                  email={email.trim()}
                  error={verifyMutation.error}
                  isSubmitting={verifyMutation.isPending || isRedirecting}
                  onClearError={() => {
                    if (verifyMutation.error) verifyMutation.reset();
                  }}
                  onBack={leaveCodeStep}
                  onSubmit={submitCode}
                />
              ) : (
                <>
                {statusNotice && !apiErrors.formError ? (
                  <Alert
                    variant={statusNotice === "session_expired" ? "warning" : "success"}
                    title={statusNotice === "session_expired" ? "Session ended" : "Password updated"}
                    description={
                      statusNotice === "session_expired"
                        ? "Your session ended, sign in again."
                        : "Your password has been updated. Sign in with your new password."
                    }
                  />
                ) : null}

                {apiErrors.formError ? (
                  <Alert
                    variant={apiErrors.isForbidden ? "warning" : "danger"}
                    title={apiErrors.isForbidden ? "Sign in restricted" : "Sign in failed"}
                    description={apiErrors.formError}
                    action={
                      apiErrors.canRetry ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void submitCredentials()}
                          loading={isSubmitting}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  />
                ) : null}

                <form onSubmit={handleSubmit} noValidate>
                  <Stack gap="4">
                    <Input
                      id="tenant-signin-email"
                      name="email"
                      type="email"
                      label="Staff email"
                      hint="Format: name@company.com"
                      error={emailError}
                      autoComplete="username"
                      spellCheck={false}
                      required
                      enterKeyHint="next"
                      size="lg"
                      placeholder="staff@company.com"
                      value={email}
                      disabled={isSubmitting}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setBlurErrors((prev) => ({ ...prev, email: undefined }));
                        if (signInMutation.error) signInMutation.reset();
                      }}
                      onBlur={() =>
                        setBlurErrors((prev) => ({
                          ...prev,
                          email: validateSignInField("email", email),
                        }))
                      }
                    />

                    <Input
                      id="tenant-signin-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      label="Password"
                      error={passwordError}
                      autoComplete="current-password"
                      required
                      enterKeyHint="done"
                      size="lg"
                      placeholder="Enter your password"
                      value={password}
                      disabled={isSubmitting}
                      rightSlot={
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          title={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          <QrewIcon name={showPassword ? "eyeOff" : "eye"} size={14} />
                        </Button>
                      }
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setBlurErrors((prev) => ({ ...prev, password: undefined }));
                        if (signInMutation.error) signInMutation.reset();
                      }}
                      onBlur={() =>
                        setBlurErrors((prev) => ({
                          ...prev,
                          password: validateSignInField("password", password),
                        }))
                      }
                    />

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      className={styles.submitBtn}
                      loading={isSubmitting}
                      rightIcon={<QrewIcon name="arrowRight" size={15} />}
                    >
                      Sign In
                    </Button>
                  </Stack>
                </form>

                <p className={styles.footerSwitch}>
                  <Link href={routes.tenantForgotPassword(tenantSlug)} className={styles.authLink}>
                    Forgot password?
                  </Link>
                  {host.kind === "qrew" ? (
                    <>
                      {" · "}
                      {t.Tenant} owner with several {t.tenants}, or platform admin?{" "}
                      <Link href={routes.signIn()} className={styles.authLink}>
                        Sign in with your Qrew account
                      </Link>
                    </>
                  ) : null}
                </p>
                </>
              )}
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
