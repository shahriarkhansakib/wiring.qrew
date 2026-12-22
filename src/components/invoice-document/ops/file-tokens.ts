import type { TokenLabels } from "@/lib/formula";
import type { HeaderCell } from "@/lib/invoice-file-values";
import type { InvoiceDocumentValues } from "../types";
import type { FormulaTokenItem } from "./formula-tokens";

/** The token of a `file` header cell; only a numeric file field can be used in a formula. */
export function fileCellToken(
  cell: HeaderCell,
  labels: TokenLabels,
  values: InvoiceDocumentValues | undefined,
  liveValue: string | null,
): FormulaTokenItem | null {
  const { source } = cell;
  if (source.kind !== "file") return null;
  const field = values?.fileFields?.find((f) => f.key === source.field);
  if (!field?.numeric) return null;
  return {
    id: cell.id,
    name: labels[cell.id] ?? (cell.label || field.label),
    category: "header",
    subLabel: "File field",
    liveValue,
  };
}

/** One `EXP_<token>` per expense category the document can total. */
export function expenseCategoryTokens(
  labels: TokenLabels,
  values: InvoiceDocumentValues | undefined,
): FormulaTokenItem[] {
  return (values?.expenseCategories ?? []).map(({ token, name }) => {
    const id = `EXP_${token}`;
    return {
      id,
      name: labels[id] ?? name,
      category: "header",
      subLabel: "Expense category",
      liveValue: values?.resolveExpenseCategory?.(id) ?? null,
    };
  });
}
