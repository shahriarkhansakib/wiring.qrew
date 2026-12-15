"use client";

import React, { useState } from "react";
import {
  API_MODE,
  useBetterAuthDisableTwoFactor,
  useBetterAuthEnableTwoFactor,
  useDisableTwoFactor,
  useEnrollTwoFactor,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  QrewIcon,
  Separator,
  Stack,
} from "@/components/ui";
import type { ProfileContextQuery, ProfileDto, TwoFactorEnrollResponse } from "@/contracts";
import {
  extractProfileApiErrors,
  extractTotpSecret,
  formatTwoFactorEnrollmentError,
} from "../profile-helpers";
import shellStyles from "../ProfileView.module.css";
import { ChangePasswordForm } from "./ChangePasswordForm";
import styles from "./SecurityTab.module.css";
import { BackupCodesModal, TwoFactorSetupModal } from "./TwoFactorModals";
import { TwoFactorPasswordModal } from "./TwoFactorPasswordModal";

export function SecurityTab({
  profile,
  apiContext,
}: {
  profile: ProfileDto;
  apiContext: ProfileContextQuery;
}) {
  const { showToast } = useUiFeedback();
  const isHttpMode = API_MODE === "http";
  const enrollMutation = useEnrollTwoFactor(apiContext);
  const disableMutation = useDisableTwoFactor(apiContext);
  const betterAuthEnableMutation = useBetterAuthEnableTwoFactor();
  const betterAuthDisableMutation = useBetterAuthDisableTwoFactor();

  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [passwordModalMode, setPasswordModalMode] = useState<"enable" | "disable" | null>(null);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<TwoFactorEnrollResponse | null>(null);
  const [pendingHttpBackupCodes, setPendingHttpBackupCodes] = useState<string[]>([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [backupCodesOpen, setBackupCodesOpen] = useState(false);
  const [backupBanner, setBackupBanner] = useState(false);
  const [confirmedBackupCodes, setConfirmedBackupCodes] = useState<string[] | null>(null);
  const [disableConfirmOpen, setDisableConfirmOpen] = useState(false);

  const is2FA = profile.twoFactorEnabled;

  const handleStartSetup2FA = async () => {
    setTwoFaError(null);
    if (isHttpMode) {
      setPasswordModalError(null);
      setPasswordModalMode("enable");
      return;
    }
    try {
      const nextEnrollment = await enrollMutation.mutateAsync();
      setEnrollment(nextEnrollment);
      setSetupOpen(true);
    } catch (err) {
      setTwoFaError(
        extractProfileApiErrors(err, "Could not start two-factor setup.").formError,
      );
    }
  };

  const handleConfirmDisable2FA = async () => {
    setTwoFaError(null);
    try {
      await disableMutation.mutateAsync();
      setDisableConfirmOpen(false);
      setConfirmedBackupCodes(null);
      showToast("Two-Factor Authentication has been disabled.", "info");
    } catch (err) {
      setDisableConfirmOpen(false);
      setTwoFaError(
        extractProfileApiErrors(err, "Could not disable two-factor authentication.").formError,
      );
    }
  };

  const handleHttpPasswordConfirm = async (password: string) => {
    setPasswordModalError(null);
    try {
      if (passwordModalMode === "enable") {
        const res = await betterAuthEnableMutation.mutateAsync({ password });
        const manualKey = extractTotpSecret(res.totpURI) ?? res.totpURI;
        setPendingHttpBackupCodes(res.backupCodes);
        setEnrollment({
          enrollmentId: "01900000-0000-7000-8000-000000000000",
          otpauthUri: res.totpURI,
          manualKey,
          expiresAt: "",
        });
        setPasswordModalMode(null);
        setSetupOpen(true);
        return;
      }
      if (passwordModalMode === "disable") {
        await betterAuthDisableMutation.mutateAsync({ password });
        setPasswordModalMode(null);
        setConfirmedBackupCodes(null);
        setPendingHttpBackupCodes([]);
        showToast("Two-Factor Authentication has been disabled.", "info");
      }
    } catch (err) {
      setPasswordModalError(
        formatTwoFactorEnrollmentError(
          err,
          passwordModalMode === "enable"
            ? "Could not start two-factor setup."
            : "Could not disable two-factor authentication.",
        ),
      );
      throw err;
    }
  };

  return (
    <>
      <div className={shellStyles.cardHeader}>
        <h2 className={shellStyles.cardTitle}>Security &amp; Authentication</h2>
      </div>

      <div className={shellStyles.cardBody}>
        <ChangePasswordForm isHttpMode={isHttpMode} apiContext={apiContext} />

        <Separator />

        <div id="security-2fa-section">
          <Stack gap="3">
            {twoFaError ? (
              <Alert variant="danger" title="Two-factor update failed" description={twoFaError} />
            ) : null}

            <div className={styles.twoFaHeader}>
              <div>
                <div className={styles.twoFaTitleRow}>
                  <h3 className={styles.twoFaTitle}>Two-Factor Authentication (2FA)</h3>
                  <Badge id="twofa-status-badge" variant={is2FA ? "success" : "neutral"}>
                    {is2FA ? "Enabled • Protected" : "Not Configured"}
                  </Badge>
                </div>
                <p className={styles.twoFaDescription}>
                  Add an extra layer of defense to your profile. When 2FA is active, signing in
                  requires a 6-digit verification code from your authenticator app in addition to
                  your password.
                </p>
              </div>

              <div id="twofa-header-actions">
                {is2FA ? (
                  <Button
                    variant="danger-soft"
                    size="sm"
                    id="btn-disable-2fa"
                    loading={disableMutation.isPending || betterAuthDisableMutation.isPending}
                    onClick={() => {
                      if (isHttpMode) {
                        setPasswordModalError(null);
                        setPasswordModalMode("disable");
                      } else {
                        setDisableConfirmOpen(true);
                      }
                    }}
                  >
                    Disable 2FA
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    id="btn-setup-2fa"
                    loading={enrollMutation.isPending || betterAuthEnableMutation.isPending}
                    leftIcon={<QrewIcon name="shield" />}
                    onClick={() => void handleStartSetup2FA()}
                  >
                    Configure 2FA
                  </Button>
                )}
              </div>
            </div>

            <div className={`${styles.twoFaBox}${is2FA ? ` ${styles.twoFaBoxActive}` : ""}`}>
              <div className={styles.twoFaBoxRow}>
                <div className={styles.twoFaProviderMeta}>
                  <div
                    className={`${styles.twoFaIconTile}${is2FA ? ` ${styles.twoFaIconTileActive}` : ""}`}
                    aria-hidden="true"
                  >
                    <QrewIcon name="phone" size={20} />
                  </div>
                  <div>
                    <div className={styles.twoFaProviderTitle}>
                      <span>Authenticator App (TOTP)</span>
                      <Badge variant="neutral">Recommended</Badge>
                    </div>
                    <div className={styles.twoFaProviderHint}>
                      Google Authenticator, Microsoft Authenticator, 1Password, Authy
                    </div>
                  </div>
                </div>

                <div>
                  {is2FA ? (
                    <div className={styles.twoFaActiveActions}>
                      {!isHttpMode ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          id="btn-view-backup-codes"
                          onClick={() => {
                            setConfirmedBackupCodes(null);
                            setBackupBanner(false);
                            setBackupCodesOpen(true);
                          }}
                        >
                          Backup Codes
                        </Button>
                      ) : null}
                      <span className={styles.twoFaActiveIndicator}>
                        <QrewIcon name="check" />
                        <span>Active</span>
                      </span>
                    </div>
                  ) : (
                    <span className={styles.twoFaReadyText}>Ready to pair</span>
                  )}
                </div>
              </div>
            </div>
          </Stack>
        </div>
      </div>

      <TwoFactorPasswordModal
        open={passwordModalMode !== null}
        title={
          passwordModalMode === "disable"
            ? "Disable Two-Factor Authentication"
            : "Confirm Your Password"
        }
        description={
          passwordModalMode === "disable"
            ? "Enter your current password to disable two-factor authentication on your account."
            : "Enter your current password to generate a two-factor authenticator setup key."
        }
        confirmLabel={passwordModalMode === "disable" ? "Disable 2FA" : "Continue"}
        confirmVariant={passwordModalMode === "disable" ? "danger" : "primary"}
        loading={betterAuthEnableMutation.isPending || betterAuthDisableMutation.isPending}
        error={passwordModalError}
        onClearError={() => setPasswordModalError(null)}
        onClose={() => setPasswordModalMode(null)}
        onConfirm={handleHttpPasswordConfirm}
      />

      <TwoFactorSetupModal
        open={setupOpen}
        enrollment={enrollment}
        apiContext={apiContext}
        isHttpMode={isHttpMode}
        pendingBackupCodes={pendingHttpBackupCodes}
        onClose={() => setSetupOpen(false)}
        onConfirmed={(codes) => {
          setSetupOpen(false);
          setEnrollment(null);
          setPendingHttpBackupCodes([]);
          setConfirmedBackupCodes(codes);
          setBackupBanner(true);
          setBackupCodesOpen(true);
          showToast("Two-Factor Authentication enabled successfully!", "success");
        }}
      />

      <BackupCodesModal
        open={backupCodesOpen}
        apiContext={apiContext}
        showEnabledBanner={backupBanner}
        initialBackupCodes={confirmedBackupCodes}
        onClose={() => {
          setBackupCodesOpen(false);
          setBackupBanner(false);
        }}
      />

      <ConfirmDialog
        open={disableConfirmOpen}
        onClose={() => setDisableConfirmOpen(false)}
        onConfirm={() => void handleConfirmDisable2FA()}
        title="Disable Two-Factor Authentication"
        description="Are you sure you want to disable 2FA? This will remove the extra security layer from your account and make it more vulnerable."
        confirmLabel="Disable 2FA"
        variant="danger"
        loading={disableMutation.isPending}
      />
    </>
  );
}
