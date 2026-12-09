import { HttpResponse } from "msw";
import {
  OFFICE_ERROR_CODES as CODES,
  type CreateEcommerceCustomerRequest,
  type CreateEcommerceSupplierRequest,
  type EcommerceCustomerDto,
  type EcommerceSupplierDto,
  type UpdateEcommerceCustomerRequest,
  type UpdateEcommerceSupplierRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { notifyMockDbChanged } from "./db";
import { errorResponse } from "./http";
import { validateEcommerceFields } from "./office-ecommerce-ops";
import { newUuidV7, nowIso, type OfficeMockState } from "./office-state";

export function createEcommerceCustomer(
  db: DataStore,
  state: OfficeMockState,
  body: CreateEcommerceCustomerRequest
): Response {
  const email = (body.email ?? "").trim();
  if (
    email &&
    state.ecommerce.customers.some(
      (c) => c.lifecycleStatus === "active" && c.email.toLowerCase() === email.toLowerCase()
    )
  ) {
    return errorResponse(409, CODES.customerEmailConflict, "A customer with this email already exists", [
      { field: "email", message: "Email is already registered" },
    ]);
  }
  const fieldsCheck = validateEcommerceFields(db, state.officeId, "customers", body.fields, false);
  if (!fieldsCheck.ok) return fieldsCheck.response;

  const now = nowIso();
  const created: EcommerceCustomerDto = {
    id: newUuidV7(),
    officeId: state.officeId,
    name: body.name,
    email,
    phone: (body.phone ?? "").trim(),
    address: (body.address ?? "").trim(),
    lifecycleStatus: "active",
    fields: fieldsCheck.data,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  state.ecommerce.customers.push(created);
  notifyMockDbChanged();
  return HttpResponse.json(created, { status: 201 });
}

export function updateEcommerceCustomer(
  db: DataStore,
  state: OfficeMockState,
  customerId: string,
  body: UpdateEcommerceCustomerRequest
): Response {
  const customer = state.ecommerce.customers.find((c) => c.id === customerId);
  if (!customer) return errorResponse(404, CODES.customerNotFound, "Customer not found");
  if (customer.lifecycleStatus === "archived") {
    return errorResponse(409, CODES.recordArchived, "Archived customers are read-only until restored");
  }
  if (body.email !== undefined) {
    const email = body.email.trim();
    if (
      email &&
      state.ecommerce.customers.some(
        (c) =>
          c.id !== customer.id &&
          c.lifecycleStatus === "active" &&
          c.email.toLowerCase() === email.toLowerCase()
      )
    ) {
      return errorResponse(409, CODES.customerEmailConflict, "A customer with this email already exists", [
        { field: "email", message: "Email is already registered" },
      ]);
    }
    customer.email = email;
  }
  if (body.fields !== undefined) {
    const fieldsCheck = validateEcommerceFields(db, state.officeId, "customers", body.fields, true);
    if (!fieldsCheck.ok) return fieldsCheck.response;
    customer.fields = { ...customer.fields, ...fieldsCheck.data };
  }
  if (body.name !== undefined) customer.name = body.name;
  if (body.phone !== undefined) customer.phone = body.phone.trim();
  if (body.address !== undefined) customer.address = body.address.trim();
  customer.updatedAt = nowIso();
  notifyMockDbChanged();
  return HttpResponse.json(customer);
}

export function createEcommerceSupplier(
  db: DataStore,
  state: OfficeMockState,
  body: CreateEcommerceSupplierRequest
): Response {
  const nameLower = body.name.toLowerCase();
  const emailLower = (body.email ?? "").trim().toLowerCase();
  if (
    state.ecommerce.suppliers.some(
      (s) =>
        s.lifecycleStatus === "active" &&
        (s.name.toLowerCase() === nameLower || (emailLower && s.email.toLowerCase() === emailLower))
    )
  ) {
    return errorResponse(409, CODES.supplierConflict, "A supplier with this name or email already exists");
  }
  const fieldsCheck = validateEcommerceFields(db, state.officeId, "suppliers", body.fields, false);
  if (!fieldsCheck.ok) return fieldsCheck.response;

  const now = nowIso();
  const created: EcommerceSupplierDto = {
    id: newUuidV7(),
    officeId: state.officeId,
    name: body.name,
    contactPerson: (body.contactPerson ?? "").trim(),
    email: emailLower,
    phone: (body.phone ?? "").trim(),
    address: (body.address ?? "").trim(),
    website: (body.website ?? "").trim(),
    notes: (body.notes ?? "").trim(),
    status: body.status ?? "Active",
    lifecycleStatus: "active",
    fields: fieldsCheck.data,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  state.ecommerce.suppliers.push(created);
  notifyMockDbChanged();
  return HttpResponse.json(created, { status: 201 });
}

export function updateEcommerceSupplier(
  db: DataStore,
  state: OfficeMockState,
  supplierId: string,
  body: UpdateEcommerceSupplierRequest
): Response {
  const supplier = state.ecommerce.suppliers.find((s) => s.id === supplierId);
  if (!supplier) return errorResponse(404, CODES.supplierNotFound, "Supplier not found");
  if (supplier.lifecycleStatus === "archived") {
    return errorResponse(409, CODES.recordArchived, "Archived suppliers are read-only until restored");
  }
  const nextName = (body.name ?? supplier.name).toLowerCase();
  const nextEmail = (body.email ?? supplier.email).trim().toLowerCase();
  if (
    state.ecommerce.suppliers.some(
      (s) =>
        s.id !== supplier.id &&
        s.lifecycleStatus === "active" &&
        (s.name.toLowerCase() === nextName || (nextEmail && s.email.toLowerCase() === nextEmail))
    )
  ) {
    return errorResponse(409, CODES.supplierConflict, "A supplier with this name or email already exists");
  }
  if (body.fields !== undefined) {
    const fieldsCheck = validateEcommerceFields(db, state.officeId, "suppliers", body.fields, true);
    if (!fieldsCheck.ok) return fieldsCheck.response;
    supplier.fields = { ...supplier.fields, ...fieldsCheck.data };
  }
  if (body.name !== undefined) supplier.name = body.name;
  if (body.contactPerson !== undefined) supplier.contactPerson = body.contactPerson.trim();
  if (body.email !== undefined) supplier.email = nextEmail;
  if (body.phone !== undefined) supplier.phone = body.phone.trim();
  if (body.address !== undefined) supplier.address = body.address.trim();
  if (body.website !== undefined) supplier.website = body.website.trim();
  if (body.notes !== undefined) supplier.notes = body.notes.trim();
  if (body.status !== undefined) supplier.status = body.status;
  supplier.updatedAt = nowIso();
  notifyMockDbChanged();
  return HttpResponse.json(supplier);
}
