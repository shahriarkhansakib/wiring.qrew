"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Input, QrewIcon, Stack } from "@/components/ui";
import {
  extractTwoFactorApiErrors,
  validateTwoFactorCode,
  type TwoFactorVerifyMode,
} from "./auth-helpers";
import styles from "./Auth.module.css";

export function TwoFactorVerifyStep({
  email,
  error,
  isSubmitting,
  onClearError,
  onBack,
  onSubmit,
}: {
  email: string;
  error: unknown;
  isSubmitting: boolean;
  onClearError: () => void;
  onBack: () => void;
  onSubmit: (mode: TwoFactorVerifyMode, code: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<TwoFactorVerifyMode>("totp");
  const [code, setCode] = useState("");
  const [clientError, setClientError] = useState<string | undefined>(undefined);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        event.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onBack]);

  const apiErrors = extractTwoFactorApiErrors(error, mode);
  const codeError = apiErrors.fieldError ?? clientError;

  const handleToggleMode = () => {
    setMode((prev) => (prev === "totp" ? "backup" : "totp"));
    setCode("");
    setClientError(undefined);
    onClearError();
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationError = validateTwoFactorCode(mode, code);
    if (validationError) {
      setClientError(validationError);
      return;
    }
    setClientError(undefined);
    await onSubmit(mode, mode === "totp" ? code.replace(/\s+/g, "") : code.trim());
  };

  return (
    <Stack gap="4">
      {apiErrors.formError ? (
        <Alert
          variant="danger"
          title={
            apiErrors.isLockedOut
              ? "Account temporarily locked"
              : apiErrors.isChallengeExpired
                ? "Verification challenge expired"
                : "Verification failed"
          }
          description={apiErrors.formError}
        />
      ) : null}

      <form onSubmit={(e) => void handleFormSubmit(e)} noValidate>
        <Stack gap="4">
          <Input
            id="signin-2fa-code"
            name="code"
            type="text"
            inputMode={mode === "totp" ? "numeric" : "text"}
            autoComplete={mode === "totp" ? "one-time-code" : "off"}
            autoFocus
            required
            size="lg"
            maxLength={mode === "totp" ? 7 : 64}
            label={mode === "totp" ? "Authentication code" : "Backup recovery code"}
            hint={
              mode === "totp"
                ? `Enter the 6-digit code from your authenticator app for ${email}.`
                : "Enter one of your single-use backup recovery codes."
            }
            placeholder={mode === "totp" ? "000 000" : "Enter backup code"}
            error={codeError}
            value={code}
            disabled={isSubmitting || apiErrors.isLockedOut}
            onChange={(e) => {
              setCode(e.target.value);
              setClientError(undefined);
              onClearError();
            }}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className={styles.submitBtn}
            loading={isSubmitting}
            disabled={apiErrors.isLockedOut || apiErrors.isChallengeExpired}
            rightIcon={<QrewIcon name="arrowRight" size={15} />}
          >
            Verify &amp; Sign In
          </Button>
        </Stack>
      </form>

      <Stack direction="horizontal" justify="between" align="center" gap="2" wrap>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isSubmitting}
          onClick={handleToggleMode}
        >
          {mode === "totp" ? "Use a backup recovery code" : "Use authenticator app code"}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isSubmitting}
          leftIcon={<QrewIcon name="chevronLeft" size={14} />}
          onClick={onBack}
        >
          Back to sign in
        </Button>
      </Stack>
    </Stack>
  );
}
