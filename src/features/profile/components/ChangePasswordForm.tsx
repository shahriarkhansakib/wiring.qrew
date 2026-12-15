"use client";

import React, { useState } from "react";
import {
  useBetterAuthChangePassword,
  useChangePassword,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input } from "@/components/ui";
import type { ProfileContextQuery } from "@/contracts";
import { extractProfileApiErrors, validatePasswordFields } from "../profile-helpers";
import styles from "./SecurityTab.module.css";

export function ChangePasswordForm({
  isHttpMode,
  apiContext,
}: {
  isHttpMode: boolean;
  apiContext: ProfileContextQuery;
}) {
  const { showToast } = useUiFeedback();
  const changePasswordMutation = useChangePassword(apiContext);
  const betterAuthChangePasswordMutation = useBetterAuthChangePassword();

  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdFieldErrors, setPwdFieldErrors] = useState<Record<string, string>>({});
  const [pwdFormError, setPwdFormError] = useState<string | null>(null);

  const isPending = changePasswordMutation.isPending || betterAuthChangePasswordMutation.isPending;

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

  return (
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
            disabled={isPending}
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
            disabled={isPending}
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
            disabled={isPending}
            required
            onChange={(e) => {
              setConfirmPwd(e.target.value);
              setPwdFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
              setPwdFormError(null);
            }}
          />
        </div>

        <div>
          <Button
            type="submit"
            variant="primary"
            id="btn-update-password"
            loading={isPending}
          >
            Update Password
          </Button>
        </div>
      </form>
    </div>
  );
}
