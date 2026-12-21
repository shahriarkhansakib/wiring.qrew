import { isApiError } from "@/api";
import type { CustomFieldEntity, CustomFieldType } from "@/contracts";

export const CUSTOM_FIELD_ENTITY_TABS: readonly {
  readonly id: CustomFieldEntity;
  readonly label: string;
}[] = [
  { id: "product", label: "Products" },
  { id: "variant", label: "Variants" },
  { id: "customer", label: "Customers" },
];

/** `file` custom field definitions are shown when the office has any, or via Ops Files module config. */
const FILE_FIELD_ENTITY_TAB = { id: "file", label: "Files" } as const;

export function getCustomFieldEntityTabs(
  hasFileFields: boolean
): readonly { readonly id: CustomFieldEntity; readonly label: string }[] {
  return hasFileFields ? [...CUSTOM_FIELD_ENTITY_TABS, FILE_FIELD_ENTITY_TAB] : CUSTOM_FIELD_ENTITY_TABS;
}

export function isReadOnlyCustomFieldEntity(entity: CustomFieldEntity): boolean {
  void entity;
  return false;
}

export const CUSTOM_FIELD_TYPE_OPTIONS: readonly {
  readonly value: CustomFieldType;
  readonly label: string;
}[] = [
  { value: "text", label: "Text (single line)" },
  { value: "textarea", label: "Textarea (multi-line)" },
  { value: "number", label: "Number" },
  { value: "checkbox", label: "Checkbox" },
  { value: "date", label: "Date" },
  { value: "select", label: "Select (single choice)" },
  { value: "multiselect", label: "Multi-select" },
  { value: "url", label: "URL" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
];

export function isSelectCustomFieldType(type: CustomFieldType): boolean {
  return type === "select" || type === "multiselect";
}

/**
 * Generates a Qrew-compliant `CustomFieldKeySchema` slug (`/^[a-z][a-z0-9_]{0,63}$/`)
 * from a human-readable field label.
 */
export function slugifyCustomFieldKey(label: string): string {
  const normalized = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replace(/_+$/, "");
  return normalized.slice(0, 64);
}

export function mapCustomFieldApiError(
  err: unknown,
  fallbackMessage: string
): { formError: string | null; fieldErrors: Record<string, string> } {
  if (!isApiError(err)) {
    return {
      formError: err instanceof Error ? err.message : fallbackMessage,
      fieldErrors: {},
    };
  }

  const fieldErrors: Record<string, string> = {};
  for (const detail of err.details ?? []) {
    if (detail.field && !fieldErrors[detail.field]) {
      fieldErrors[detail.field] = detail.message;
    }
  }

  if (err.status === 409 && err.code === "DUPLICATE_KEY" && !fieldErrors.key) {
    fieldErrors.key = err.message;
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return {
    formError: hasFieldErrors ? null : err.message || fallbackMessage,
    fieldErrors,
  };
}
