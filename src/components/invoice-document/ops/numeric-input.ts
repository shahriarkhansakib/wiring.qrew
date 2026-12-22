/**
 * Validates transient and completed numeric input strings.
 * Allows empty string, optional leading minus, digits, and at most one decimal point.
 */
export function isValidNumericInput(value: string): boolean {
  return value === "" || /^-?\d*\.?\d*$/.test(value);
}

/**
 * Sanitizes transient numeric strings (such as "-", ".", or "-.") to ""
 * so live formula computation does not fail mid-keystroke.
 */
export function sanitizeTransientNumeric(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
    return "";
  }
  return value;
}
