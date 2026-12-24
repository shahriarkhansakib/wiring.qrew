export { InvoiceDocumentEditor } from "./InvoiceDocumentEditor";
export {
  completeDocumentNumbers,
  completeHeaderNumbers,
  isValidNumericInput,
  sanitizeTransientNumeric,
} from "./ops/numeric-input";
export { describeFieldPath, saveErrorReasons } from "./ops/field-path";
export { InvoiceDocumentFill } from "./fill/InvoiceDocumentFill";
export { useEditHistory } from "./useEditHistory";
export {
  ALL_CAPABILITIES,
  INVOICE_EDITOR_CAPABILITIES,
  READ_ONLY_CAPABILITIES,
  resolveCapabilities,
  type ClientFieldOption,
  type EditHistoryControls,
  type ExpenseCategoryOption,
  type FileFieldOption,
  type FormulaTarget,
  type FormulaUsage,
  type InvoiceDocumentCapabilities,
  type InvoiceDocumentEditorProps,
  type InvoiceDocumentValues,
} from "./types";
export * from "./ops/document-ops";
export * from "./ops/formula-editing";
export * from "./ops/formula-helpers";
export * from "./ops/formula-tokens";
export * from "./ops/header-ops";
export * from "./ops/history";
export { FileSourcesAlert } from "./FileSourcesAlert";
export { useFileSources } from "./useFileSources";
export {
  createDocumentAutosaver,
  isStaleDocument,
  useDocumentAutosave,
  whenDocumentSaved,
  AUTOSAVE_DELAY_MS,
  type AutosaveSnapshot,
  type AutosaveStatus,
  type DocumentAutosaver,
  type DocumentAutosaverOptions,
  type UseDocumentAutosaveOptions,
} from "./useDocumentAutosave";
