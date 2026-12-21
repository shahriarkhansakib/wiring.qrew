import {
  MAX_NUMBER_FORMAT_LENGTH,
  NUMBER_RESET_PERIODS,
  numberFormatNeedsFileNo,
  numberResetProblem,
  parseNumberFormat,
  renderNumber,
  type NumberResetPeriod,
} from "@/contracts";

export { MAX_NUMBER_FORMAT_LENGTH, NUMBER_RESET_PERIODS, type NumberResetPeriod };

export interface NumberFormatValue {
  readonly format: string;
  readonly prefix: string;
  readonly resetPeriod: NumberResetPeriod;
}

export interface NumberFormatErrors {
  readonly format?: string;
  readonly prefix?: string;
  readonly resetPeriod?: string;
}

export interface NumberTokenDescriptor {
  readonly token: string;
  readonly label: string;
  readonly description: string;
}

const ALL_NUMBER_TOKENS: readonly NumberTokenDescriptor[] = [
  { token: "{PREFIX}", label: "{PREFIX}", description: "Custom prefix" },
  { token: "{YYYY}", label: "{YYYY}", description: "4-digit year" },
  { token: "{YY}", label: "{YY}", description: "2-digit year" },
  { token: "{MM}", label: "{MM}", description: "2-digit month" },
  { token: "{SEQ:4}", label: "{SEQ:4}", description: "4-digit sequence" },
  { token: "{FILE_NO}", label: "{FILE_NO}", description: "Linked file number" },
];

export const RESET_PERIOD_OPTIONS: readonly { value: NumberResetPeriod; label: string }[] = [
  { value: "never", label: "Never (continuous)" },
  { value: "yearly", label: "Yearly (every Jan 1 UTC)" },
  { value: "monthly", label: "Monthly (every 1st UTC)" },
];

const PREFIX_PATTERN = /^[A-Za-z0-9_-]*$/;
const MAX_PREFIX_LENGTH = 16;

export function getAvailableNumberTokens(allowFileNo: boolean): readonly NumberTokenDescriptor[] {
  return allowFileNo
    ? ALL_NUMBER_TOKENS
    : ALL_NUMBER_TOKENS.filter((item) => item.token !== "{FILE_NO}");
}

export function insertTokenAt(
  current: string,
  token: string,
  selection?: { readonly start: number; readonly end: number }
): { readonly value: string; readonly cursor: number } {
  if (!selection) {
    const value = `${current}${token}`;
    return { value, cursor: value.length };
  }
  const start = Math.max(0, Math.min(selection.start, current.length));
  const end = Math.max(start, Math.min(selection.end, current.length));
  const value = `${current.slice(0, start)}${token}${current.slice(end)}`;
  return { value, cursor: start + token.length };
}

export function validateNumberFormatValue(
  value: NumberFormatValue,
  defaultFormat: string,
  options?: { readonly allowFileNo?: boolean }
): NumberFormatErrors {
  const errors: { format?: string; prefix?: string; resetPeriod?: string } = {};

  const trimmedPrefix = value.prefix.trim();
  if (trimmedPrefix.length > MAX_PREFIX_LENGTH) {
    errors.prefix = `Prefix must be at most ${MAX_PREFIX_LENGTH} characters`;
  } else if (trimmedPrefix.length > 0 && !PREFIX_PATTERN.test(trimmedPrefix)) {
    errors.prefix = "Prefix may contain letters, numbers, hyphens, or underscores";
  }

  const trimmedFormat = value.format.trim();
  const effectiveFormat = trimmedFormat || defaultFormat;
  const parsed = parseNumberFormat(effectiveFormat);
  if (!parsed.ok) {
    errors.format = parsed.error;
    return errors;
  }

  if (!options?.allowFileNo && numberFormatNeedsFileNo(parsed.parts)) {
    errors.format = "Token {FILE_NO} is not available here";
    return errors;
  }

  const resetIssue = numberResetProblem(parsed.parts, value.resetPeriod);
  if (resetIssue) {
    errors.resetPeriod = resetIssue;
  }

  return errors;
}

export type NumberPreviewResult =
  | {
      readonly ok: true;
      readonly preview: string;
      readonly usingDefault: boolean;
      readonly prefixUnused: boolean;
    }
  | { readonly ok: false; readonly error: string };

export function previewNextNumber(
  value: NumberFormatValue,
  defaultFormat: string,
  options?: {
    readonly allowFileNo?: boolean;
    readonly prefixFallbackFormat?: string;
    readonly seq?: number;
    readonly now?: Date;
    readonly fileNo?: string;
  }
): NumberPreviewResult {
  const trimmedFormat = value.format.trim();
  const trimmedPrefix = value.prefix.trim();
  const usingDefault = trimmedFormat.length === 0;
  const effectiveFormat = usingDefault
    ? trimmedPrefix && options?.prefixFallbackFormat
      ? options.prefixFallbackFormat
      : defaultFormat
    : trimmedFormat;

  const parsed = parseNumberFormat(effectiveFormat);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  if (!options?.allowFileNo && numberFormatNeedsFileNo(parsed.parts)) {
    return { ok: false, error: "Token {FILE_NO} is not available here" };
  }
  const resetIssue = numberResetProblem(parsed.parts, value.resetPeriod);
  if (resetIssue) {
    return { ok: false, error: resetIssue };
  }

  const preview = renderNumber(parsed.parts, {
    seq: options?.seq ?? 1,
    now: options?.now ?? new Date(),
    prefix: trimmedPrefix || undefined,
    fileNo: options?.fileNo ?? "FILE-0001",
  });
  const prefixUnused =
    trimmedPrefix.length > 0 && !parsed.parts.some((part) => part.kind === "prefix");
  return { ok: true, preview, usingDefault, prefixUnused };
}
