import type { DocumentError } from "@/lib/formula";

/** Each reason once, however many checks found it. */
export function reasonsOf(errors: readonly DocumentError[] | undefined): string[] {
  return [...new Set(errors?.map((error) => error.message.replace(/\.?$/, ".")))];
}

/**
 * The mistakes in formulas, which have no box in Fill to show them. Errors of a line show under
 * it, and a missing file value is the screen's to report.
 */
export function formulaErrors(
  errorsByLocation: ReadonlyMap<string, readonly DocumentError[]>,
): string[] {
  return reasonsOf(
    [...errorsByLocation].flatMap(([place, errors]) =>
      /^(row|cell|header):/.test(place) ? [] : errors,
    ),
  );
}
