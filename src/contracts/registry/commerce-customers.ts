import { z } from "zod";
import {
  CreateCustomerRequestSchema,
  CustomerDetailDtoSchema,
  CustomerListDtoSchema,
  ListCustomersQuerySchema,
  UpdateCustomerRequestSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const OfficeParamsSchema = z.object({ tenantId: UuidV7Schema, officeId: UuidV7Schema }).strict();
const CustomerParamsSchema = OfficeParamsSchema.extend({ customerId: UuidV7Schema }).strict();

const COMMON_ERRORS = [
  err(401, ["UNAUTHORIZED"]),
  err(403, ["FORBIDDEN"]),
  err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
  err(422, ["VALIDATION_ERROR"]),
];

export const COMMERCE_CUSTOMERS_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers",
    operationId: "listCommerceCustomers",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "List and search the customers of an office",
    permission: "office.crm.contact.read",
    params: OfficeParamsSchema,
    query: ListCustomersQuerySchema,
    response: { status: 200, schema: CustomerListDtoSchema },
    errors: COMMON_ERRORS,
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers/{customerId}",
    operationId: "getCommerceCustomer",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Read a customer with their order totals",
    permission: "office.crm.contact.read",
    params: CustomerParamsSchema,
    response: { status: 200, schema: CustomerDetailDtoSchema },
    errors: [...COMMON_ERRORS, err(404, ["CUSTOMER_NOT_FOUND"])],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers",
    operationId: "createCommerceCustomer",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Create a customer",
    permission: "office.crm.contact.create",
    params: OfficeParamsSchema,
    body: CreateCustomerRequestSchema,
    response: { status: 201, schema: CustomerDetailDtoSchema },
    errors: [...COMMON_ERRORS, err(409, ["CUSTOMER_PHONE_TAKEN"])],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers/{customerId}",
    operationId: "updateCommerceCustomer",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Change the name, phone, email or custom fields of a customer",
    permission: "office.crm.contact.update",
    params: CustomerParamsSchema,
    body: UpdateCustomerRequestSchema,
    response: { status: 200, schema: CustomerDetailDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["CUSTOMER_NOT_FOUND"]),
      err(409, ["CUSTOMER_PHONE_TAKEN", "RECORD_ARCHIVED"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers/{customerId}/archive",
    operationId: "archiveCommerceCustomer",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Archive a customer",
    permission: "office.crm.contact.archive",
    params: CustomerParamsSchema,
    response: { status: 200, schema: CustomerDetailDtoSchema },
    errors: [...COMMON_ERRORS, err(404, ["CUSTOMER_NOT_FOUND"])],
  },
];
