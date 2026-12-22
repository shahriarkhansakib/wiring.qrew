"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useClientHost, useTenantForgotPassword } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { Alert, Button, Card, CardContent, Input, QrewIcon, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { extractAuthApiErrors, validateEmailField } from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";
import { portalEyebrow, PortalName } from "./portal-identity";
import { terms } from "@/lib/terms";

const DEFAULT_NEUTRAL_MESSAGE =
  `If an eligible ${terms.member} account exists in this workspace, a password reset link has been sent.`;

export interface TenantForgotPasswordViewProps {
  tenantSlug: string;
}

export function TenantForgotPasswordView({ tenantSlug }: TenantForgotPasswordViewProps) {
  const { setShellFlags } = useShellLayout();
  const forgotMutation = useTenantForgotPassword(tenantSlug);
  const host = useClientHost();

  const [email, setEmail] = useState("");
  const [blurError, setBlurError] = useState<string | undefined>();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const apiErrors = extractAuthApiErrors(forgotMutation.error);
  const emailError = apiErrors.fieldErrors.email ?? blurError;

  const submitRequest = async () => {
    const cleanEmail = email.trim();
    const validationError = validateEmailField(cleanEmail);
    if (validationError) {
      setBlurError(validationError);
      return;
    }

    setBlurError(undefined);
    try {
      const response = await forgotMutation.mutateAsync({ email: cleanEmail });
      setSuccessMessage(response.message || DEFAULT_NEUTRAL_MESSAGE);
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
                <span className={styles.eyebrow}>
                  {portalEyebrow("STAFF PORTAL", tenantSlug, host)}
                </span>
                <h1 className={styles.title}>Reset staff password</h1>
                <p className={styles.subtitle}>
                  Enter your staff email for <PortalName tenantSlug={tenantSlug} host={host} />{" "}
                  and we&apos;ll send a reset link if your account is eligible.
                </p>
              </Stack>

              {successMessage ? (
                <Stack gap="4">
                  <Alert variant="success" title="Check your email" description={successMessage} />
                  <Button
                    variant="secondary"
                    size="lg"
                    className={styles.submitBtn}
                    onClick={() => {
                      setSuccessMessage(null);
                      forgotMutation.reset();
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
                            loading={forgotMutation.isPending}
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
                        id="tenant-forgot-password-email"
                        name="email"
                        type="email"
                        label="Staff email"
                        hint="Format: name@company.com"
                        error={emailError}
                        autoComplete="username"
                        spellCheck={false}
                        required
                        enterKeyHint="done"
                        size="lg"
                        placeholder="staff@company.com"
                        value={email}
                        disabled={forgotMutation.isPending}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setBlurError(undefined);
                          if (forgotMutation.error) forgotMutation.reset();
                        }}
                        onBlur={() => setBlurError(validateEmailField(email))}
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        className={styles.submitBtn}
                        loading={forgotMutation.isPending}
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
