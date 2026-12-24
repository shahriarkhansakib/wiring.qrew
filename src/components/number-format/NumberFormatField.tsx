"use client";

import React, { useId, useMemo, useRef } from "react";
import { Badge, Button, Grid, Input, Select, Stack } from "@/components/ui";
import {
  getAvailableNumberTokens,
  insertTokenAt,
  MAX_NUMBER_FORMAT_LENGTH,
  previewNextNumber,
  RESET_PERIOD_OPTIONS,
  validateNumberFormatValue,
  type NumberFormatErrors,
  type NumberFormatValue,
  type NumberResetPeriod,
} from "./number-format-helpers";
import styles from "./NumberFormatField.module.css";

export interface NumberFormatFieldProps {
  readonly value: NumberFormatValue;
  readonly defaultFormat: string;
  readonly onChange: (next: NumberFormatValue) => void;
  readonly allowFileNo?: boolean;
  readonly prefixFallbackFormat?: string;
  readonly disabled?: boolean;
  /** The caller fixes `value.prefix` (an invoice template's code), so there is nothing to type. */
  readonly hidePrefix?: boolean;
  readonly errors?: NumberFormatErrors;
  /** The server's next number for this very format; without it the field shows an example. */
  readonly nextNumber?: string;
  readonly sampleSeq?: number;
  readonly sampleDate?: Date;
  readonly sampleFileNo?: string;
}

export function NumberFormatField({
  value,
  defaultFormat,
  onChange,
  allowFileNo = false,
  prefixFallbackFormat,
  disabled = false,
  hidePrefix = false,
  errors,
  nextNumber,
  sampleSeq = 1,
  sampleDate,
  sampleFileNo = "FILE-0001",
}: NumberFormatFieldProps) {
  const formatInputId = useId();
  const selectionRef = useRef<{ start: number; end: number } | undefined>(undefined);

  const tokens = useMemo(() => getAvailableNumberTokens(allowFileNo), [allowFileNo]);

  const liveErrors = useMemo(
    () => validateNumberFormatValue(value, defaultFormat, { allowFileNo }),
    [value, defaultFormat, allowFileNo]
  );

  const formatError = errors?.format ?? liveErrors.format;
  const prefixError = errors?.prefix ?? liveErrors.prefix;
  const resetPeriodError = errors?.resetPeriod ?? liveErrors.resetPeriod;

  const preview = useMemo(
    () =>
      previewNextNumber(value, defaultFormat, {
        allowFileNo,
        prefixFallbackFormat,
        seq: sampleSeq,
        now: sampleDate,
        fileNo: sampleFileNo,
      }),
    [value, defaultFormat, allowFileNo, prefixFallbackFormat, sampleSeq, sampleDate, sampleFileNo]
  );

  function captureSelection(el: HTMLInputElement) {
    if (typeof el.selectionStart === "number" && typeof el.selectionEnd === "number") {
      selectionRef.current = { start: el.selectionStart, end: el.selectionEnd };
    }
  }

  function handleInsertToken(token: string) {
    const inserted = insertTokenAt(value.format, token, selectionRef.current);
    onChange({ ...value, format: inserted.value });
    selectionRef.current = { start: inserted.cursor, end: inserted.cursor };
    requestAnimationFrame(() => {
      const el = document.getElementById(formatInputId);
      if (el instanceof HTMLInputElement && !disabled) {
        el.focus();
        el.setSelectionRange(inserted.cursor, inserted.cursor);
      }
    });
  }

  return (
    <Stack gap="4" className={styles.root}>
      <Grid columns={{ base: 1, sm: 2 }} gap="4">
        <Input
          id={formatInputId}
          label="Number format"
          value={value.format}
          placeholder={defaultFormat}
          maxLength={MAX_NUMBER_FORMAT_LENGTH}
          disabled={disabled}
          error={formatError}
          hint={`Leave blank to use default (${defaultFormat}). Must include {SEQ}.`}
          className={styles.monoInput}
          onChange={(e) => {
            captureSelection(e.target);
            onChange({ ...value, format: e.target.value });
          }}
          onSelect={(e) => captureSelection(e.currentTarget)}
          onClick={(e) => captureSelection(e.currentTarget)}
          onKeyUp={(e) => captureSelection(e.currentTarget)}
        />

        <Select
          label="Reset sequence"
          value={value.resetPeriod}
          disabled={disabled}
          error={resetPeriodError}
          hint="Yearly requires {YYYY} or {YY}; monthly also requires {MM}."
          options={[...RESET_PERIOD_OPTIONS]}
          onChange={(e) =>
            onChange({ ...value, resetPeriod: e.target.value as NumberResetPeriod })
          }
        />
      </Grid>

      <div className={styles.tokenBar}>
        <span className={styles.tokenLabel}>Insert token</span>
        <div className={styles.tokenButtons}>
          {tokens.map((item) => (
            <Button
              key={item.token}
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled}
              title={item.description}
              onClick={() => handleInsertToken(item.token)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      <Grid columns={{ base: 1, sm: 2 }} gap="4" align="start">
        {hidePrefix ? null : (
          <Input
            label="Prefix (for {PREFIX})"
            value={value.prefix}
            placeholder="Optional"
            maxLength={16}
            disabled={disabled}
            error={prefixError}
            hint="Letters, numbers, hyphens, or underscores (max 16 chars)."
            onChange={(e) => onChange({ ...value, prefix: e.target.value })}
          />
        )}

        <div className={styles.previewBox} aria-live="polite">
          <div className={styles.previewHeader}>
            <span className={styles.previewLabel}>
              {nextNumber ? "Next number" : "Example number"}
            </span>
            {preview.ok && preview.usingDefault ? (
              <Badge variant="neutral">Default</Badge>
            ) : null}
          </div>
          {preview.ok ? (
            <>
              <code className={styles.previewValue}>{nextNumber ?? preview.preview}</code>
              {preview.prefixUnused ? (
                <span className={styles.previewHint}>
                  Add {"{PREFIX}"} to the format to include this prefix.
                </span>
              ) : null}
            </>
          ) : (
            <span className={styles.previewFallback}>Fix format or reset period to preview</span>
          )}
        </div>
      </Grid>
    </Stack>
  );
}
