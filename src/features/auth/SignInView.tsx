"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  API_MODE,
  isApiError,
  useDemoAuthPresets,
  useResendVerificationEmail,
  useSignIn,
} from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  extractAuthApiErrors,
  resolvePostSignInDestination,
  toDemoSwitcherItems,
  validateSignInField,
  type DemoSwitcherPresetItem,
} from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";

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
  const resendVerificationMutation = useResendVerificationEmail();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});
  const statusNotice = useSyncExternalStore(subscribeNoop, getSignInStatusNotice, () => null);
  const isSubmitting = signInMutation.isPending || isRedirecting;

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
      const { auth, accessContext } = await signInMutation.mutateAsync({
        email: email.trim(),
        password,
      });
      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const destination = await resolvePostSignInDestination(
        nextParam,
        accessContext.defaultRedirectPath,
      );
      showToast(`Signed in as ${auth.user.name}.`, "success");
      router.push(destination);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    } finally {
      setIsRedirecting(false);
    }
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

  const renderDemoCredentials = () => {
    // Literal env check: inlined at build time so `http` bundles drop this markup.
    if (process.env.NEXT_PUBLIC_API_MODE === "http" || API_MODE !== "mock") return null;

    return (
      <Stack gap="2-5" as="section" className={styles.demoSection} aria-labelledby="demo-credentials-heading">
        <Stack direction="horizontal" justify="between" align="start" gap="2-5" wrap>
          <div>
            <h2 id="demo-credentials-heading" className={styles.demoTitle}>
              Demo Credentials
            </h2>
            <p className={styles.demoDesc}>
              Click any workspace role to auto-fill its demo email and password above.
            </p>
          </div>
          {selectedPreset ? <Badge variant="accent">{selectedPreset.roleLabel}</Badge> : null}
        </Stack>

        {demoPresetsQuery.isPending ? (
          <div
            className={styles.skeletonPills}
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            <span className="sr-only">Loading demo credentials…</span>
            {[0, 1, 2, 3].map((idx) => (
              <Skeleton
                key={idx}
                width="var(--space-16)"
                height="var(--control-h-md)"
              />
            ))}
          </div>
        ) : demoPresetsQuery.error ? (
          isApiError(demoPresetsQuery.error) && demoPresetsQuery.error.isForbidden ? (
            <Alert
              variant="warning"
              title="Demo presets restricted"
              description={demoPresetsQuery.error.message}
            />
          ) : (
            <Alert
              variant="danger"
              title="Couldn't load demo credentials"
              description={demoPresetsQuery.error.message}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void demoPresetsQuery.refetch()}
                  loading={demoPresetsQuery.isFetching}
                >
                  Retry
                </Button>
              }
            />
          )
        ) : demoPresets.length === 0 ? (
          <EmptyState
            size="sm"
            variant="dashed"
            icon="info"
            title="No demo presets available"
            description="Enter your credentials manually above or create a new Qrew account."
          />
        ) : (
          <WorkspaceSwitcherPills
            mode="select"
            items={demoPresets}
            selectedId={selectedDemoId}
            onSelect={handleSelectDemo}
            ariaLabel="Demo credentials"
            className="demo-pills-bar"
          />
        )}
      </Stack>
    );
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
                <h1 className={styles.title}>Sign in to Qrew</h1>
                <p className={styles.subtitle}>
                  {API_MODE === "mock"
                    ? "Enter your account credentials or choose a demo preset below to auto-fill access."
                    : "Enter your Qrew account email and password to access your workspaces."}
                </p>
              </Stack>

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

              {renderDemoCredentials()}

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
