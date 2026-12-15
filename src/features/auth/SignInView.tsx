"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  API_MODE,
  useDemoAuthPresets,
  useResendVerificationEmail,
  useSignIn,
  useVerifySignInTwoFactor,
} from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Card,
  CardContent,
  Input,
  QrewIcon,
  Stack,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  extractAuthApiErrors,
  resolvePostSignInDestination,
  toDemoSwitcherItems,
  validateSignInField,
  type DemoSwitcherPresetItem,
  type TwoFactorVerifyMode,
} from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";
import { DemoCredentialsSection } from "./DemoCredentialsSection";
import { TwoFactorVerifyStep } from "./TwoFactorVerifyStep";

const subscribeNoop = () => () => {};

function getSignInStatusNotice(): "reset" | "verified" | "session_expired" | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("reset") === "1") return "reset";
  if (params.get("verified") === "1") return "verified";
  if (params.get("reason") === "session_expired") return "session_expired";
  return null;
}

export function SignInView() {
  const router = useRouter();
  const { setShellFlags } = useShellLayout();
  const { showToast } = useUiFeedback();

  const demoPresetsQuery = useDemoAuthPresets();
  const signInMutation = useSignIn();
  const verifyTwoFactorMutation = useVerifySignInTwoFactor();
  const resendVerificationMutation = useResendVerificationEmail();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});
  const statusNotice = useSyncExternalStore(subscribeNoop, getSignInStatusNotice, () => null);
  const isSubmitting =
    signInMutation.isPending || verifyTwoFactorMutation.isPending || isRedirecting;

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const demoPresets = useMemo(
    () => toDemoSwitcherItems(demoPresetsQuery.data ?? []),
    [demoPresetsQuery.data],
  );

  const selectedPreset = useMemo(
    () => demoPresets.find((p) => p.id === selectedDemoId) ?? null,
    [demoPresets, selectedDemoId],
  );

  const apiErrors = extractAuthApiErrors(signInMutation.error);
  const emailError = apiErrors.fieldErrors.email ?? blurErrors.email;
  const passwordError = apiErrors.fieldErrors.password ?? blurErrors.password;

  const handleSelectDemo = (preset: DemoSwitcherPresetItem) => {
    setSelectedDemoId(preset.id);
    setEmail(preset.email);
    setPassword(preset.password);
    setBlurErrors({});
    if (signInMutation.error) signInMutation.reset();
  };

  const submitCredentials = async () => {
    setBlurErrors({});
    setIsRedirecting(true);
    try {
      const result = await signInMutation.mutateAsync({
        email: email.trim(),
        password,
      });
      if (result.twoFactorRequired) {
        verifyTwoFactorMutation.reset();
        setMfaStep(true);
        return;
      }
      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const destination = await resolvePostSignInDestination(
        nextParam,
        result.accessContext.defaultRedirectPath,
      );
      showToast(`Signed in as ${result.auth.user.name}.`, "success");
      router.push(destination);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    } finally {
      setIsRedirecting(false);
    }
  };

  const handleTwoFactorSubmit = async (mode: TwoFactorVerifyMode, code: string) => {
    setIsRedirecting(true);
    try {
      const { auth, accessContext } = await verifyTwoFactorMutation.mutateAsync({ mode, code });
      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const destination = await resolvePostSignInDestination(
        nextParam,
        accessContext.defaultRedirectPath,
      );
      showToast(`Signed in as ${auth.user?.name ?? email.trim()}.`, "success");
      router.push(destination);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    } finally {
      setIsRedirecting(false);
    }
  };

  const handleBackFromTwoFactor = () => {
    setMfaStep(false);
    verifyTwoFactorMutation.reset();
    signInMutation.reset();
  };

  const handleResendVerification = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    const callbackURL =
      typeof window !== "undefined"
        ? `${window.location.origin}${routes.signIn()}?verified=1`
        : `${routes.signIn()}?verified=1`;
    try {
      await resendVerificationMutation.mutateAsync({
        email: cleanEmail,
        callbackURL,
      });
      showToast(`Verification email sent to ${cleanEmail}.`, "success");
    } catch {
      showToast("Could not resend verification email. Please try again.", "danger");
    }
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
                <span className={styles.eyebrow}>QREW ACCOUNT &amp; WORKSPACE ACCESS</span>
                <h1 className={styles.title}>
                  {mfaStep ? "Two-factor verification" : "Sign in to Qrew"}
                </h1>
                <p className={styles.subtitle}>
                  {mfaStep
                    ? "Verify your second factor to complete workspace access."
                    : API_MODE === "mock"
                      ? "Enter your account credentials or choose a demo preset below to auto-fill access."
                      : "Enter your Qrew account email and password to access your workspaces."}
                </p>
              </Stack>

              {mfaStep ? (
                <TwoFactorVerifyStep
                  email={email.trim()}
                  error={verifyTwoFactorMutation.error}
                  isSubmitting={isSubmitting}
                  onClearError={() => {
                    if (verifyTwoFactorMutation.error) verifyTwoFactorMutation.reset();
                  }}
                  onBack={handleBackFromTwoFactor}
                  onSubmit={handleTwoFactorSubmit}
                />
              ) : (
                <>
                  {statusNotice && !apiErrors.formError ? (
                    <Alert
                      variant={statusNotice === "session_expired" ? "warning" : "success"}
                      title={
                        statusNotice === "session_expired"
                          ? "Session ended"
                          : statusNotice === "reset"
                            ? "Password updated"
                            : "Email verified"
                      }
                      description={
                        statusNotice === "session_expired"
                          ? "Your session ended, sign in again."
                          : statusNotice === "reset"
                            ? "Your password has been updated. Sign in with your new password."
                            : "Your email address is verified. Sign in to continue."
                      }
                    />
                  ) : null}

                  {apiErrors.formError ? (
                    <Alert
                      variant={
                        apiErrors.isUnverifiedEmail || apiErrors.isForbidden ? "warning" : "danger"
                      }
                      title={
                        apiErrors.isUnverifiedEmail
                          ? "Email verification required"
                          : apiErrors.isPlatformMfaRequired
                            ? "Multi-factor authentication required"
                            : apiErrors.isForbidden
                              ? "Sign in restricted"
                              : "Sign in failed"
                      }
                      description={apiErrors.formError}
                      action={
                        apiErrors.isUnverifiedEmail ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleResendVerification()}
                            loading={resendVerificationMutation.isPending}
                          >
                            Resend verification email
                          </Button>
                        ) : apiErrors.canRetry ? (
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
                        id="signin-email"
                        name="email"
                        type="email"
                        label="Work email"
                        hint="Format: name@company.com"
                        error={emailError}
                        autoComplete="username"
                        spellCheck={false}
                        required
                        enterKeyHint="next"
                        size="lg"
                        placeholder={API_MODE === "http" ? "name@company.com" : "rafiqul.islam@meridian.com"}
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
                        id="signin-password"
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

                  <DemoCredentialsSection
                    demoPresets={demoPresets}
                    selectedPreset={selectedPreset}
                    selectedDemoId={selectedDemoId}
                    isPending={demoPresetsQuery.isPending}
                    error={demoPresetsQuery.error}
                    isFetching={demoPresetsQuery.isFetching}
                    onRefetch={() => void demoPresetsQuery.refetch()}
                    onSelect={handleSelectDemo}
                  />
                </>
              )}

              <p className={styles.footerSwitch}>
                <Link href={routes.forgotPassword()} className={styles.authLink}>
                  Forgot password?
                </Link>
                {" · "}
                New to Qrew? Accounts are provisioned by the Qrew onboarding team.
              </p>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
