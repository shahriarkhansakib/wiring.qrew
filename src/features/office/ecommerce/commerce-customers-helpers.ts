import type {
  CatalogStatus,
  CreateCustomerRequest,
  EcommerceOrderDto,
  FieldDefinitionDto,
  UpdateCustomerRequest,
} from "@/contracts";

export interface CustomerFormValues {
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  /** Left out when the field definitions could not be read, so stored values stay as they are. */
  readonly fields?: Record<string, unknown>;
}

export function buildCreateCustomerPayload(values: CustomerFormValues): CreateCustomerRequest {
  const phone = values.phone.trim();
  const email = values.email.trim();
  return {
    name: values.name.trim(),
    phone: phone || null,
    email: email || null,
    fields: values.fields ?? {},
  };
}

export function buildUpdateCustomerPayload(values: CustomerFormValues): UpdateCustomerRequest {
  const phone = values.phone.trim();
  const email = values.email.trim();
  return {
    name: values.name.trim(),
    phone: phone || null,
    email: email || null,
    ...(values.fields ? { fields: values.fields } : {}),
  };
}

export function formatCustomerCustomFieldValue(
  value: unknown,
  def: Pick<FieldDefinitionDto, "type">
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (def.type === "checkbox" || typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    const items = value.map((v) => String(v)).filter(Boolean);
    return items.length > 0 ? items.join(", ") : "—";
  }
  return String(value);
}

export function filterCustomerRecentOrders(
  orders: readonly EcommerceOrderDto[],
  customerId: string,
  limit = 5
): EcommerceOrderDto[] {
  return orders
    .filter((order) => order.customerId === customerId)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export interface CustomerActionAccess {
  readonly isArchived: boolean;
  readonly isReadOnly: boolean;
  readonly canEdit: boolean;
  readonly canArchive: boolean;
}

export function getCustomerActionAccess(input: {
  readonly status: CatalogStatus;
  readonly canUpdatePerm: boolean;
  readonly canArchivePerm: boolean;
}): CustomerActionAccess {
  const isArchived = input.status === "archived";
  const canEdit = !isArchived && input.canUpdatePerm;
  return {
    isArchived,
    isReadOnly: !canEdit,
    canEdit,
    canArchive: !isArchived && input.canArchivePerm,
  };
}
