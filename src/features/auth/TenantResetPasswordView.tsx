"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useClientHost, useTenantResetPassword } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Card, CardContent, Input, QrewIcon, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { extractAuthApiErrors, validatePasswordConfirmation } from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";
import { portalEyebrow, PortalName } from "./portal-identity";
import { useCapturedResetToken } from "./useCapturedResetToken";

export interface TenantResetPasswordViewProps {
  tenantSlug: string;
}

export function TenantResetPasswordView({ tenantSlug }: TenantResetPasswordViewProps) {
  const router = useRouter();
  const { token, urlError } = useCapturedResetToken();

  const { setShellFlags } = useShellLayout();
  const { showToast } = useUiFeedback();
  const resetMutation = useTenantResetPassword(tenantSlug);
  const host = useClientHost();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const hasMissingOrInvalidUrlToken = Boolean(urlError) || !token;
  const apiErrors = extractAuthApiErrors(resetMutation.error);
  const newPasswordError = apiErrors.fieldErrors.password ?? blurErrors.newPassword;
  const confirmPasswordError = blurErrors.confirmPassword;

  const submitReset = async () => {
    const nextErrors: Record<string, string | undefined> = {};
    if (!newPassword) {
      nextErrors.newPassword = "New password is required.";
    }
    const confirmError = validatePasswordConfirmation(newPassword, confirmPassword);
    if (confirmError) {
      nextErrors.confirmPassword = confirmError;
    }
    if (nextErrors.newPassword || nextErrors.confirmPassword) {
      setBlurErrors(nextErrors);
      return;
    }

    setBlurErrors({});
    try {
      await resetMutation.mutateAsync({ token, password: newPassword });
      showToast("Your password has been updated. Sign in with your new password.", "success");
      router.push(`${routes.tenantSignIn(tenantSlug)}?reset=1`);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitReset();
  };

  return (
    <div className={styles.page}>
      <AuthNavbar mode="recovery" />

      <main className={styles.main}>
        <Card className={styles.authCard}>
          <CardContent className={styles.authCardBody}>
            <Stack gap="5">
              <Stack gap="1-5">
                <span className={styles.eyebrow}>
                  {portalEyebrow("STAFF PORTAL", tenantSlug, host)}
                </span>
                <h1 className={styles.title}>Set a new staff password</h1>
                <p className={styles.subtitle}>
                  Choose a new password for your{" "}
                  <PortalName tenantSlug={tenantSlug} host={host} fallback="company" /> staff account. Earlier sessions
                  in this workspace will be signed out.
                </p>
              </Stack>

              {hasMissingOrInvalidUrlToken ? (
                <Stack gap="4">
                  <Alert
                    variant="danger"
                    title="Reset link is invalid or expired"
                    description="This password reset link is missing a valid token or has expired. Request a new reset email to continue."
                  />
                  <Link
                    href={routes.tenantForgotPassword(tenantSlug)}
                    className={styles.navPrimaryLink}
                  >
                    Request a new reset email
                  </Link>
                </Stack>
              ) : (
                <>
                  {apiErrors.formError ? (
                    <Alert
                      variant="danger"
                      title={
                        apiErrors.isInvalidResetToken
                          ? "Reset link is invalid or expired"
                          : "Could not reset password"
                      }
                      description={apiErrors.formError}
                      action={
                        apiErrors.isInvalidResetToken ? (
                          <Link
                            href={routes.tenantForgotPassword(tenantSlug)}
                            className={styles.navSecondaryLink}
                          >
                            Request new email
                          </Link>
                        ) : apiErrors.canRetry ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void submitReset()}
                            loading={resetMutation.isPending}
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
                        id="tenant-reset-new-password"
                        name="password"
                        type={showNewPassword ? "text" : "password"}
                        label="New password"
                        error={newPasswordError}
                        autoComplete="new-password"
                        required
                        enterKeyHint="next"
                        size="lg"
                        placeholder="Enter your new password"
                        value={newPassword}
                        disabled={resetMutation.isPending}
                        rightSlot={
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            aria-label={showNewPassword ? "Hide password" : "Show password"}
                            aria-pressed={showNewPassword}
                            title={showNewPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowNewPassword((prev) => !prev)}
                          >
                            <QrewIcon name={showNewPassword ? "eyeOff" : "eye"} size={14} />
                          </Button>
                        }
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          setBlurErrors((prev) => ({ ...prev, newPassword: undefined }));
                          if (resetMutation.error) resetMutation.reset();
                        }}
                        onBlur={() => {
                          if (!newPassword) {
                            setBlurErrors((prev) => ({
                              ...prev,
                              newPassword: "New password is required.",
                            }));
                          }
                        }}
                      />

                      <Input
                        id="tenant-reset-confirm-password"
                        name="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        label="Confirm new password"
                        error={confirmPasswordError}
                        autoComplete="new-password"
                        required
                        enterKeyHint="done"
                        size="lg"
                        placeholder="Re-enter your new password"
                        value={confirmPassword}
                        disabled={resetMutation.isPending}
                        rightSlot={
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                            aria-pressed={showConfirmPassword}
                            title={showConfirmPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                          >
                            <QrewIcon name={showConfirmPassword ? "eyeOff" : "eye"} size={14} />
                          </Button>
                        }
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setBlurErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                          if (resetMutation.error) resetMutation.reset();
                        }}
                        onBlur={() =>
                          setBlurErrors((prev) => ({
                            ...prev,
                            confirmPassword: validatePasswordConfirmation(
                              newPassword,
                              confirmPassword,
                            ),
                          }))
                        }
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        className={styles.submitBtn}
                        loading={resetMutation.isPending}
                        rightIcon={<QrewIcon name="arrowRight" size={15} />}
                      >
                        Update password
                      </Button>
                    </Stack>
                  </form>
                </>
              )}

              <p className={styles.footerSwitch}>
                <Link href={routes.tenantForgotPassword(tenantSlug)} className={styles.authLink}>
                  Request another reset email
                </Link>
                {" · "}
                <Link href={routes.tenantSignIn(tenantSlug)} className={styles.authLink}>
                  Back to staff sign in
                </Link>
              </p>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
