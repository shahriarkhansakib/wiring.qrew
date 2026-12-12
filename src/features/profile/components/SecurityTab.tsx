"use client";

import React, { useState } from "react";
import {
  API_MODE,
  useBetterAuthChangePassword,
  useChangePassword,
  useDisableTwoFactor,
  useEnrollTwoFactor,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Input,
  QrewIcon,
  Separator,
  Stack,
} from "@/components/ui";
import type { ProfileContextQuery, ProfileDto, TwoFactorEnrollResponse } from "@/contracts";
import { extractProfileApiErrors, validatePasswordFields } from "../profile-helpers";
import shellStyles from "../ProfileView.module.css";
import styles from "./SecurityTab.module.css";
import { BackupCodesModal, TwoFactorSetupModal } from "./TwoFactorModals";

export function SecurityTab({
  profile,
  apiContext,
}: {
  profile: ProfileDto;
  apiContext: ProfileContextQuery;
}) {
  const { showToast } = useUiFeedback();
  const isHttpMode = API_MODE === "http";
  const changePasswordMutation = useChangePassword(apiContext);
  const betterAuthChangePasswordMutation = useBetterAuthChangePassword();
  const enrollMutation = useEnrollTwoFactor(apiContext);
  const disableMutation = useDisableTwoFactor(apiContext);

  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdFieldErrors, setPwdFieldErrors] = useState<Record<string, string>>({});
  const [pwdFormError, setPwdFormError] = useState<string | null>(null);

  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<TwoFactorEnrollResponse | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [backupCodesOpen, setBackupCodesOpen] = useState(false);
  const [backupBanner, setBackupBanner] = useState(false);
  const [confirmedBackupCodes, setConfirmedBackupCodes] = useState<string[] | null>(null);
  const [disableConfirmOpen, setDisableConfirmOpen] = useState(false);

  const is2FA = profile.twoFactorEnabled;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clientErrors = validatePasswordFields({
      currentPassword: currentPwd,
      newPassword: newPwd,
      confirmPassword: confirmPwd,
    });
    if (Object.keys(clientErrors).length > 0) {
      setPwdFieldErrors(clientErrors);
      setPwdFormError(null);
      return;
    }

    setPwdFieldErrors({});
    setPwdFormError(null);
    try {
      if (isHttpMode) {
        await betterAuthChangePasswordMutation.mutateAsync({
          currentPassword: currentPwd,
          newPassword: newPwd,
        });
      } else {
        await changePasswordMutation.mutateAsync({
          currentPassword: currentPwd,
          newPassword: newPwd,
          confirmPassword: confirmPwd,
        });
      }
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      showToast("Password updated successfully!", "success");
    } catch (err) {
      const parsed = extractProfileApiErrors(err, "Could not update password.");
      setPwdFieldErrors(parsed.fieldErrors);
      setPwdFormError(parsed.formError);
    }
  };

  const handleStartSetup2FA = async () => {
    setTwoFaError(null);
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

  return (
    <>
      <div className={shellStyles.cardHeader}>
        <h2 className={shellStyles.cardTitle}>Security &amp; Authentication</h2>
      </div>

      <div className={shellStyles.cardBody}>
        <div>
          <h3 className={styles.securityHeading}>Change Password</h3>
          <p className={styles.securitySubtext}>
            Ensure your account uses a secure password with at least 8 characters.
          </p>

          <form
            id="security-password-form"
            className={styles.passwordForm}
            onSubmit={(e) => void handlePasswordSubmit(e)}
            noValidate
          >
            {pwdFormError ? (
              <Alert
                variant="danger"
                title="Could not update password"
                description={pwdFormError}
              />
            ) : null}

            <div className={styles.currentPasswordField}>
              <Input
                label="Current Password"
                type="password"
                id="sec-current-pwd"
                placeholder="••••••••••••"
                value={currentPwd}
                error={pwdFieldErrors.currentPassword}
                disabled={changePasswordMutation.isPending || betterAuthChangePasswordMutation.isPending}
                required
                onChange={(e) => {
                  setCurrentPwd(e.target.value);
                  setPwdFieldErrors((prev) => ({ ...prev, currentPassword: "" }));
                  setPwdFormError(null);
                }}
              />
            </div>

            <div className={styles.formGrid}>
              <Input
                label="New Password"
                type="password"
                id="sec-new-pwd"
                placeholder="Enter new password"
                value={newPwd}
                error={pwdFieldErrors.newPassword}
                disabled={changePasswordMutation.isPending || betterAuthChangePasswordMutation.isPending}
                required
                onChange={(e) => {
                  setNewPwd(e.target.value);
                  setPwdFieldErrors((prev) => ({ ...prev, newPassword: "" }));
                  setPwdFormError(null);
                }}
              />
              <Input
                label="Confirm New Password"
                type="password"
                id="sec-confirm-pwd"
                placeholder="Confirm new password"
                value={confirmPwd}
                error={pwdFieldErrors.confirmPassword}
                disabled={changePasswordMutation.isPending || betterAuthChangePasswordMutation.isPending}
                required
                onChange={(e) => {
                  setConfirmPwd(e.target.value);
                  setPwdFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                  setFormErrorClear(setPwdFormError);
                }}
              />
            </div>

            <div>
              <Button
                type="submit"
                variant="primary"
                id="btn-update-password"
                loading={changePasswordMutation.isPending || betterAuthChangePasswordMutation.isPending}
              >
                Update Password
              </Button>
            </div>
          </form>
        </div>

        {!isHttpMode ? (
          <>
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
                    loading={disableMutation.isPending}
                    onClick={() => setDisableConfirmOpen(true)}
                  >
                    Disable 2FA
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    id="btn-setup-2fa"
                    loading={enrollMutation.isPending}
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
          </>
        ) : null}
      </div>

      <TwoFactorSetupModal
        open={setupOpen}
        enrollment={enrollment}
        apiContext={apiContext}
        onClose={() => setSetupOpen(false)}
        onConfirmed={(codes) => {
          setSetupOpen(false);
          setEnrollment(null);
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

function setFormErrorClear(setter: React.Dispatch<React.SetStateAction<string | null>>) {
  setter(null);
}
