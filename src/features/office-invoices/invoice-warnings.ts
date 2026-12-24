import type {
  ComputedInvoice,
  InvoiceFormulaWarning,
  InvoiceProblem,
} from "@/contracts/qrew1/invoices";

interface WarningsInput {
  readonly clientId: string | null;
  readonly recipientName: string | null;
  readonly computed: ComputedInvoice | null;
  readonly formulaWarnings: readonly InvoiceFormulaWarning[];
  readonly problems: readonly InvoiceProblem[];
}

/** What to look at before issuing. None of it stops the invoice; the first three are Qrew's rules. */
export function invoiceWarnings({
  clientId,
  recipientName,
  computed,
  formulaWarnings,
  problems,
}: WarningsInput): string[] {
  const warnings: string[] = [];
  if (!clientId && !recipientName?.trim()) warnings.push("There is no recipient.");
  if (computed) {
    if (computed.sections.every((section) => section.rows.length === 0)) {
      warnings.push("There are no lines.");
    } else if (computed.totalMinor === 0) {
      warnings.push("The total is 0.");
    }
    // A file value that a formula needs stops the computation, so it is an error, not a warning.
    warnings.push(...problems.filter((p) => p.code.startsWith("FILE_VALUE_")).map(sentence));
  }
  warnings.push(...formulaWarnings.map(sentence));
  // Several formulas may name the same line.
  return [...new Set(warnings)];
}

function sentence({ message }: { readonly message: string }): string {
  return message.endsWith(".") ? message : `${message}.`;
}
