import type { CustomerDetailDto, CustomerDto, FieldDefinitionDto, OrderDetailDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { resolveOffice } from "./office-state";

export function seedCustomerFieldDefinitions(
  tenantId: string,
  officeId: string,
  now: string
): FieldDefinitionDto[] {
  return [
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "customer",
      key: "district",
      label: "District",
      type: "text",
      required: false,
      options: [],
      sortOrder: 10,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "customer",
      key: "notes",
      label: "Notes",
      type: "textarea",
      required: false,
      options: [],
      sortOrder: 20,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function seedCommerceCustomers(
  db: DataStore,
  tenantId: string,
  officeId: string
): CustomerDto[] {
  const officeResolved = resolveOffice(db, { officeId });
  const legacyCustomers =
    "state" in officeResolved ? officeResolved.state.ecommerce.customers : [];
  return legacyCustomers.map((c) => {
    const normalizedPhone = c.phone.replace(/[\s().-]/g, "");
    return {
      id: c.id,
      tenantId,
      officeId,
      name: c.name,
      phone: normalizedPhone || null,
      email: c.email || null,
      fields: c.address ? { district: "Chittagong" } : {},
      status: c.lifecycleStatus,
      archivedAt: c.archivedAt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  });
}

export function toCustomerDetailDto(
  orders: readonly OrderDetailDto[],
  customer: CustomerDto
): CustomerDetailDto {
  let orderCount = 0;
  let totalSpentMinor = 0;
  for (const order of orders) {
    if (order.customerId === customer.id && order.status !== "cancelled") {
      orderCount += 1;
      totalSpentMinor += order.totalMinor;
    }
  }
  return {
    ...customer,
    orderCount,
    totalSpentMinor,
  };
}
