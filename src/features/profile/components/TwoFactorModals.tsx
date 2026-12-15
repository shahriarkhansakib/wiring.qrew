"use client";

import React, { useState } from "react";
import {
  isApiError,
  useBetterAuthVerifyTwoFactorEnrollment,
  useConfirmTwoFactor,
  useTwoFactorBackupCodes,
} from "@/api";
import {
  Alert,
  Button,
  Input,
  Modal,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { ProfileContextQuery, TwoFactorEnrollResponse } from "@/contracts";
import {
  extractProfileApiErrors,
  formatTwoFactorEnrollmentError,
  normalizeTwoFactorCode,
} from "../profile-helpers";
import styles from "./SecurityTab.module.css";

export function BackupCodesModal({
  open,
  apiContext,
  showEnabledBanner = false,
  initialBackupCodes = null,
  onClose,
}: {
  open: boolean;
  apiContext: ProfileContextQuery;
  showEnabledBanner?: boolean;
  initialBackupCodes?: readonly string[] | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const shouldFetch = open && !initialBackupCodes;
  const codesQuery = useTwoFactorBackupCodes(apiContext, shouldFetch);

  const codes = initialBackupCodes ?? codesQuery.data?.backupCodes ?? [];

  const handleCopy = () => {
    if (codes.length === 0) return;
    void navigator.clipboard?.writeText(codes.join("\n"));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        showEnabledBanner
          ? "Two-Factor Authentication Enabled"
          : "Emergency Backup Recovery Codes"
      }
      size="md"
      footer={
        <div className={styles.modalFooterActions}>
          <Button
            variant="secondary"
            disabled={codes.length === 0}
            onClick={handleCopy}
          >
            {copied ? "Codes Copied!" : "Copy All Codes"}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {showEnabledBanner ? "Done" : "Close"}
          </Button>
        </div>
      }
    >
      <Stack gap="3">
        {showEnabledBanner ? (
          <div className={styles.modalBannerSuccess}>
            <QrewIcon name="shield" size={20} />
            <span>Your account is now protected with 2FA</span>
          </div>
        ) : null}

        <p className={styles.modalCopy}>
          {showEnabledBanner
            ? "Save these emergency recovery codes in a safe place. If you ever lose access to your phone or authenticator app, each code can be used once to sign in:"
            : "Each code below can be used once if you lose access to your authenticator app. Store them safely:"}
        </p>

        {shouldFetch && codesQuery.isPending ? (
          <Stack gap="2" role="status" aria-live="polite" aria-busy="true">
            <Skeleton height="var(--space-10)" />
            <Skeleton height="var(--space-10)" />
          </Stack>
        ) : shouldFetch && codesQuery.isError ? (
          <Alert
            variant={isApiError(codesQuery.error) && codesQuery.error.isForbidden ? "warning" : "danger"}
            title="Could not load recovery codes"
            description={codesQuery.error.message}
            action={
              isApiError(codesQuery.error) && codesQuery.error.isForbidden ? undefined : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void codesQuery.refetch()}
                  loading={codesQuery.isFetching}
                >
                  Retry
                </Button>
              )
            }
          />
        ) : (
          <div className={styles.backupGrid}>
            {codes.map((code) => (
              <div className={styles.backupCode} key={code}>
                {code}
              </div>
            ))}
          </div>
        )}
      </Stack>
    </Modal>
  );
}

export function TwoFactorSetupModal({
  open,
  enrollment,
  apiContext,
  isHttpMode = false,
  pendingBackupCodes = [],
  onClose,
  onConfirmed,
}: {
  open: boolean;
  enrollment: TwoFactorEnrollResponse | null;
  apiContext: ProfileContextQuery;
  isHttpMode?: boolean;
  pendingBackupCodes?: readonly string[];
  onClose: () => void;
  onConfirmed: (backupCodes: string[]) => void;
}) {
  const confirmMutation = useConfirmTwoFactor(apiContext);
  const betterAuthVerifyMutation = useBetterAuthVerifyTwoFactorEnrollment();
  const [code, setCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const isSubmitting = confirmMutation.isPending || betterAuthVerifyMutation.isPending;

  const handleCopySecret = () => {
    if (!enrollment) return;
    void navigator.clipboard?.writeText(enrollment.manualKey.replace(/\s+/g, ""));
    setCopiedSecret(true);
    window.setTimeout(() => setCopiedSecret(false), 1500);
  };

  const handleCopyUri = () => {
    if (!enrollment) return;
    void navigator.clipboard?.writeText(enrollment.otpauthUri);
    setCopiedUri(true);
    window.setTimeout(() => setCopiedUri(false), 1500);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeTwoFactorCode(code);
    if (!/^\d{6}$/.test(clean)) {
      setFieldError(
        "Please enter the 6-digit verification code from your authenticator app.",
      );
      setFormError(null);
      return;
    }

    setFieldError("");
    setFormError(null);
    try {
      if (isHttpMode) {
        await betterAuthVerifyMutation.mutateAsync({ code: clean });
        setCode("");
        onConfirmed([...pendingBackupCodes]);
      } else {
        const result = await confirmMutation.mutateAsync({ code: clean });
        setCode("");
        onConfirmed(result.backupCodes);
      }
    } catch (err) {
      if (isHttpMode) {
        setFormError(formatTwoFactorEnrollmentError(err, "Could not verify 2FA code."));
      } else {
        const parsed = extractProfileApiErrors(err, "Could not verify 2FA code.");
        setFieldError(parsed.fieldErrors.code ?? "");
        setFormError(parsed.formError);
      }
    }
  };

  return (
    <Modal
      open={open && Boolean(enrollment)}
      onClose={onClose}
      closeDisabled={isSubmitting}
      title="Set Up Two-Factor Authentication"
      size="md"
      footer={
        <div className={styles.modalFooterActions}>
          <Button
            variant="secondary"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="twofa-verify-form"
            variant="primary"
            loading={isSubmitting}
          >
            Verify &amp; Activate 2FA
          </Button>
        </div>
      }
    >
      <form id="twofa-verify-form" onSubmit={(e) => void handleVerify(e)} noValidate>
        <Stack gap="4">
          {formError ? (
            <Alert variant="danger" title="Verification failed" description={formError} />
          ) : null}

          <div className={styles.stepCard}>
            <div className={styles.stepHeader}>
              <span className={styles.stepNum}>1</span>
              <span className={styles.stepTitle}>
                {isHttpMode
                  ? "Add setup key to your Authenticator app"
                  : "Scan QR code with Authenticator app"}
              </span>
            </div>
            <p className={styles.modalCopy}>
              {isHttpMode
                ? "Add this setup key or TOTP URI in Google Authenticator, 1Password, Microsoft Authenticator, or Authy:"
                : "Use Google Authenticator, 1Password, Microsoft Authenticator or Authy on your mobile phone to scan this QR code:"}
            </p>

            {!isHttpMode ? (
              <div className={styles.qrContainer}>
                <svg
                  width="140"
                  height="140"
                  viewBox="0 0 140 140"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="2FA QR Code"
                >
                  <rect width="140" height="140" rx="8" className={styles.qrSurface} />
                  <rect x="14" y="14" width="35" height="35" rx="3" className={styles.qrModule} />
                  <rect x="21" y="21" width="21" height="21" rx="2" className={styles.qrSurface} />
                  <rect x="26" y="26" width="11" height="11" rx="1" className={styles.qrAccent} />
                  <rect x="91" y="14" width="35" height="35" rx="3" className={styles.qrModule} />
                  <rect x="98" y="21" width="21" height="21" rx="2" className={styles.qrSurface} />
                  <rect x="103" y="26" width="11" height="11" rx="1" className={styles.qrAccent} />
                  <rect x="14" y="91" width="35" height="35" rx="3" className={styles.qrModule} />
                  <rect x="21" y="98" width="21" height="21" rx="2" className={styles.qrSurface} />
                  <rect x="26" y="103" width="11" height="11" rx="1" className={styles.qrAccent} />
                  <rect x="56" y="18" width="7" height="7" className={styles.qrModule} />
                  <rect x="68" y="18" width="7" height="7" className={styles.qrModule} />
                  <rect x="56" y="32" width="7" height="7" className={styles.qrModule} />
                  <rect x="75" y="32" width="7" height="7" className={styles.qrModule} />
                  <rect x="62" y="44" width="7" height="7" className={styles.qrModule} />
                  <rect x="75" y="44" width="7" height="7" className={styles.qrModule} />
                  <rect x="18" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="32" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="44" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="56" y="56" width="14" height="14" rx="2" className={styles.qrAccent} />
                  <rect x="77" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="91" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="105" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="115" y="56" width="7" height="7" className={styles.qrModule} />
                  <rect x="18" y="68" width="7" height="7" className={styles.qrModule} />
                  <rect x="37" y="68" width="7" height="7" className={styles.qrModule} />
                  <rect x="75" y="68" width="7" height="7" className={styles.qrModule} />
                  <rect x="98" y="68" width="7" height="7" className={styles.qrModule} />
                  <rect x="115" y="68" width="7" height="7" className={styles.qrModule} />
                  <rect x="56" y="80" width="7" height="7" className={styles.qrModule} />
                  <rect x="68" y="80" width="7" height="7" className={styles.qrModule} />
                  <rect x="85" y="80" width="7" height="7" className={styles.qrModule} />
                  <rect x="105" y="80" width="7" height="7" className={styles.qrModule} />
                  <rect x="56" y="94" width="7" height="7" className={styles.qrModule} />
                  <rect x="75" y="94" width="7" height="7" className={styles.qrModule} />
                  <rect x="91" y="94" width="7" height="7" className={styles.qrModule} />
                  <rect x="112" y="94" width="7" height="7" className={styles.qrModule} />
                  <rect x="62" y="108" width="7" height="7" className={styles.qrModule} />
                  <rect x="80" y="108" width="7" height="7" className={styles.qrModule} />
                  <rect x="98" y="108" width="7" height="7" className={styles.qrModule} />
                  <rect x="115" y="108" width="7" height="7" className={styles.qrModule} />
                </svg>
              </div>
            ) : null}

            <div className={styles.secretPrompt}>
              {isHttpMode ? "Manual setup key:" : "Or manually enter the setup key:"}
            </div>
            <div className={styles.secretBox}>
              <span className={styles.secretValue}>{enrollment?.manualKey ?? ""}</span>
              <Button size="sm" variant="secondary" onClick={handleCopySecret}>
                {copiedSecret ? "Copied!" : "Copy"}
              </Button>
            </div>

            {isHttpMode && enrollment?.otpauthUri ? (
              <>
                <div className={styles.secretPrompt}>Or copy the TOTP URI:</div>
                <div className={styles.secretBox}>
                  <span className={styles.secretValue}>{enrollment.otpauthUri}</span>
                  <Button size="sm" variant="secondary" onClick={handleCopyUri}>
                    {copiedUri ? "Copied!" : "Copy URI"}
                  </Button>
                </div>
              </>
            ) : null}
          </div>

          <div className={styles.stepCard}>
            <div className={styles.stepHeader}>
              <span className={styles.stepNum}>2</span>
              <span className={styles.stepTitle}>Verify 6-digit authentication code</span>
            </div>
            <p className={styles.modalCopy}>
              Enter the current 6-digit one-time code generated by your authenticator app:
            </p>
            <Input
              aria-label="6-digit verification code"
              className={styles.codeInput}
              placeholder="000 000"
              maxLength={7}
              autoComplete="one-time-code"
              value={code}
              error={fieldError}
              disabled={isSubmitting}
              onChange={(e) => {
                setCode(e.target.value);
                setFieldError("");
                setFormError(null);
              }}
            />
          </div>
        </Stack>
      </form>
    </Modal>
  );
}
