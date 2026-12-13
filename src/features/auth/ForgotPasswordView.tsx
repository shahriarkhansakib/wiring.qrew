"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRequestPasswordReset } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { Alert, Button, Card, CardContent, Input, QrewIcon, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { extractAuthApiErrors, validateEmailField } from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";

const NEUTRAL_RESET_SENT_MESSAGE =
  "If an account exists for that email address, a password reset link is on its way.";

export function ForgotPasswordView() {
  const { setShellFlags } = useShellLayout();
  const requestResetMutation = useRequestPasswordReset();

  const [email, setEmail] = useState("");
  const [blurError, setBlurError] = useState<string | undefined>();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const apiErrors = extractAuthApiErrors(requestResetMutation.error);
  const emailError = apiErrors.fieldErrors.email ?? blurError;

  const submitRequest = async () => {
    const cleanEmail = email.trim();
    const validationError = validateEmailField(cleanEmail);
    if (validationError) {
      setBlurError(validationError);
      return;
    }

    setBlurError(undefined);
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}${routes.resetPassword()}`
        : routes.resetPassword();

    try {
      await requestResetMutation.mutateAsync({ email: cleanEmail, redirectTo });
      setSubmittedEmail(cleanEmail);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitRequest();
  };

  return (
    <div className={styles.page}>
      <AuthNavbar mode="recovery" />

      <main className={styles.main}>
        <Card className={styles.authCard}>
          <CardContent className={styles.authCardBody}>
            <Stack gap="5">
              <Stack gap="1-5">
                <span className={styles.eyebrow}>QREW ACCOUNT RECOVERY</span>
                <h1 className={styles.title}>Forgot your password?</h1>
                <p className={styles.subtitle}>
                  Enter the email address for your Qrew account and we&apos;ll send you a link to
                  set a new password.
                </p>
              </Stack>

              {submittedEmail ? (
                <Stack gap="4">
                  <Alert
                    variant="success"
                    title="Check your email"
                    description={NEUTRAL_RESET_SENT_MESSAGE}
                  />
                  <Button
                    variant="secondary"
                    size="lg"
                    className={styles.submitBtn}
                    onClick={() => {
                      setSubmittedEmail(null);
                      requestResetMutation.reset();
                    }}
                  >
                    Try a different email
                  </Button>
                </Stack>
              ) : (
                <>
                  {apiErrors.formError ? (
                    <Alert
                      variant="danger"
                      title="Could not send reset link"
                      description={apiErrors.formError}
                      action={
                        apiErrors.canRetry ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void submitRequest()}
                            loading={requestResetMutation.isPending}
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
                        id="forgot-password-email"
                        name="email"
                        type="email"
                        label="Work email"
                        hint="Format: name@company.com"
                        error={emailError}
                        autoComplete="username"
                        spellCheck={false}
                        required
                        enterKeyHint="done"
                        size="lg"
                        placeholder="name@company.com"
                        value={email}
                        disabled={requestResetMutation.isPending}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setBlurError(undefined);
                          if (requestResetMutation.error) requestResetMutation.reset();
                        }}
                        onBlur={() => setBlurError(validateEmailField(email))}
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        className={styles.submitBtn}
                        loading={requestResetMutation.isPending}
                        rightIcon={<QrewIcon name="arrowRight" size={15} />}
                      >
                        Send reset link
                      </Button>
                    </Stack>
                  </form>
                </>
              )}

              <p className={styles.footerSwitch}>
                Remember your password?{" "}
                <Link href={routes.signIn()} className={styles.authLink}>
                  Back to sign in
                </Link>
              </p>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
