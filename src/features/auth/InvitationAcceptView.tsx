"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAcceptInvitation, useClientHost, useInvitationPreview } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  EmptyState,
  Input,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import { parseInvitationSignInPath } from "@/lib/auth-redirect";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import { extractAuthApiErrors } from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";
import {
  getInvitationAcceptFormError,
  getInvitationPreviewErrorMessage,
  getInvitationStatusNotice,
  resolveAcceptedInvitationDestination,
  validateInvitationAcceptField,
} from "./invitation-helpers";
import { portalEyebrow } from "./portal-identity";

export interface InvitationAcceptViewProps {
  tenantSlug: string;
}

export function InvitationAcceptView({ tenantSlug }: InvitationAcceptViewProps) {
  const router = useRouter();
  const terms = useTerms();
  const { setShellFlags } = useShellLayout();
  const { showToast } = useUiFeedback();

  const [token] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("token")?.trim() ?? "")
      : ""
  );
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [hasExistingAccount, setHasExistingAccount] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const previewQuery = useInvitationPreview(tenantSlug, token);
  const acceptMutation = useAcceptInvitation(tenantSlug);
  const host = useClientHost();

  const apiErrors = extractAuthApiErrors(acceptMutation.error);
  const formError = getInvitationAcceptFormError(acceptMutation.error, hasExistingAccount);
  const nameError = apiErrors.fieldErrors.name ?? blurErrors.name;
  const passwordError = apiErrors.fieldErrors.password ?? blurErrors.password;
  const isSubmitting = acceptMutation.isPending || isRedirecting;

  const submitAcceptance = async () => {
    setBlurErrors({});
    setIsRedirecting(true);
    try {
      const isOfficeInvite = Boolean(previewQuery.data?.officeName);
      const payload =
        isOfficeInvite && hasExistingAccount
          ? { token }
          : { token, name: name.trim(), password };
      const result = await acceptMutation.mutateAsync(payload);
      const destination = await resolveAcceptedInvitationDestination(
        result,
        tenantSlug,
        previewQuery.data?.email ?? "",
      );
      const goesToSignIn = Boolean(parseInvitationSignInPath(destination));
      showToast(
        goesToSignIn ? "Invitation accepted. You can now sign in." : "Invitation accepted.",
        "success",
      );
      router.push(destination);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    } finally {
      setIsRedirecting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitAcceptance();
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
                  {portalEyebrow("STAFF INVITATION", tenantSlug, host)}
                </span>
                <h1 className={styles.title}>Accept your invitation</h1>
                <p className={styles.subtitle}>
                  Set your name and password to activate your staff account.
                </p>
              </Stack>

              {token && previewQuery.isPending ? (
                <Stack gap="3" role="status" aria-live="polite" aria-busy="true">
                  <span className="sr-only">Checking invitation…</span>
                  <Skeleton width="100%" height="var(--control-h-lg)" />
                  <Skeleton width="100%" height="var(--control-h-lg)" />
                </Stack>
              ) : !token ? (
                <EmptyState
                  size="sm"
                  variant="dashed"
                  icon="info"
                  title="Missing invitation token"
                  description="Open the full invitation link from your email to continue."
                />
              ) : previewQuery.error ? (
                <Alert
                  variant="danger"
                  title="Invitation unavailable"
                  description={getInvitationPreviewErrorMessage(previewQuery.error)}
                />
              ) : previewQuery.data ? (
                (() => {
                  const statusNotice = getInvitationStatusNotice(
                    previewQuery.data.status,
                    previewQuery.data.officeName,
                  );
                  if (statusNotice) {
                    return (
                      <Alert
                        variant={statusNotice.variant}
                        title={statusNotice.title}
                        description={statusNotice.description}
                      />
                    );
                  }
                  const isOfficeInvite = Boolean(previewQuery.data.officeName);
                  return (
                    <>
                      <Stack direction="horizontal" gap="2" wrap>
                        <Badge variant="accent">{previewQuery.data.tenantName}</Badge>
                        <Badge variant="neutral">{previewQuery.data.roleName ?? "No role"}</Badge>
                        {previewQuery.data.officeName ? (
                          <Badge variant="neutral">{previewQuery.data.officeName}</Badge>
                        ) : null}
                      </Stack>

                      {formError ? (
                        <Alert
                          variant="danger"
                          title="Could not accept invitation"
                          description={formError}
                        />
                      ) : null}

                      <form onSubmit={handleSubmit} noValidate>
                        <Stack gap="4">
                          <Input
                            id="invite-email"
                            name="email"
                            type="email"
                            label="Invited email"
                            size="lg"
                            value={previewQuery.data.email}
                            disabled
                          />

                          {isOfficeInvite ? (
                            <Checkbox
                              id="invite-existing-account"
                              label="I already have an account here"
                              description={`Keep your existing ${terms.tenant} role and password — you will only be added to ${previewQuery.data.officeName}.`}
                              checked={hasExistingAccount}
                              disabled={isSubmitting}
                              onChange={(e) => {
                                setHasExistingAccount(e.target.checked);
                                setBlurErrors({});
                                if (acceptMutation.error) acceptMutation.reset();
                              }}
                            />
                          ) : null}

                          {isOfficeInvite && hasExistingAccount ? (
                            <Alert
                              variant="info"
                              title="Existing account"
                              description={`Your current ${terms.tenant} role and password will stay unchanged.`}
                            />
                          ) : (
                            <>
                              <Input
                                id="invite-name"
                                name="name"
                                type="text"
                                label="Full name"
                                error={nameError}
                                autoComplete="name"
                                required
                                enterKeyHint="next"
                                size="lg"
                                placeholder="Your full name"
                                value={name}
                                disabled={isSubmitting}
                                onChange={(e) => {
                                  setName(e.target.value);
                                  setBlurErrors((prev) => ({ ...prev, name: undefined }));
                                  if (acceptMutation.error) acceptMutation.reset();
                                }}
                                onBlur={() =>
                                  setBlurErrors((prev) => ({
                                    ...prev,
                                    name: validateInvitationAcceptField("name", name),
                                  }))
                                }
                              />

                              <Input
                                id="invite-password"
                                name="password"
                                type={showPassword ? "text" : "password"}
                                label="Create password"
                                hint="At least 8 characters"
                                error={passwordError}
                                autoComplete="new-password"
                                required
                                enterKeyHint="done"
                                size="lg"
                                placeholder="Choose a strong password"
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
                                  if (acceptMutation.error) acceptMutation.reset();
                                }}
                                onBlur={() =>
                                  setBlurErrors((prev) => ({
                                    ...prev,
                                    password: validateInvitationAcceptField("password", password),
                                  }))
                                }
                              />
                            </>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            className={styles.submitBtn}
                            loading={isSubmitting}
                            rightIcon={<QrewIcon name="arrowRight" size={15} />}
                          >
                            Accept Invitation
                          </Button>
                        </Stack>
                      </form>
                    </>
                  );
                })()
              ) : null}

              <p className={styles.footerSwitch}>
                Already activated?{" "}
                <Link href={routes.tenantSignIn(tenantSlug)} className={styles.authLink}>
                  Go to sign in
                </Link>
              </p>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
