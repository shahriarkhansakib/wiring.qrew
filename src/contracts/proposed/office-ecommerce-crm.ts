// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office E-commerce Customers & Suppliers contracts (Issue #78).
// Soft-archive only (409 OFFICE_RECORD_ARCHIVED), with dynamic OfficeConfiguredFieldsSchema.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldsSchema,
  OfficeRecordLifecycleStatusSchema,
  OfficeRouteParamsSchema,
} from "./office-common";

export const EcommerceCustomerDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});
export type EcommerceCustomerDto = z.infer<typeof EcommerceCustomerDtoSchema>;

export const EcommerceCustomerRouteParamsSchema = OfficeRouteParamsSchema.extend({
  customerId: UuidV7Schema,
}).strict();

export const ListEcommerceCustomersQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceCustomersQuery = z.infer<typeof ListEcommerceCustomersQuerySchema>;

export const PaginatedEcommerceCustomersResponseSchema = createPaginatedResponseSchema(
  EcommerceCustomerDtoSchema
);
export type PaginatedEcommerceCustomersResponse = z.infer<
  typeof PaginatedEcommerceCustomersResponseSchema
>;

export const CreateEcommerceCustomerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceCustomerRequest = z.infer<typeof CreateEcommerceCustomerRequestSchema>;

export const UpdateEcommerceCustomerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
  });
export type UpdateEcommerceCustomerRequest = z.infer<typeof UpdateEcommerceCustomerRequestSchema>;

export const EcommerceSupplierStatusSchema = z.enum(["Active", "Inactive"]);
export type EcommerceSupplierStatus = z.infer<typeof EcommerceSupplierStatusSchema>;

export const EcommerceSupplierDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1).max(160),
  contactPerson: z.string().trim().max(120),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  website: z.string().trim().max(240),
  notes: z.string().trim().max(500),
  status: EcommerceSupplierStatusSchema,
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});
export type EcommerceSupplierDto = z.infer<typeof EcommerceSupplierDtoSchema>;

export const EcommerceSupplierRouteParamsSchema = OfficeRouteParamsSchema.extend({
  supplierId: UuidV7Schema,
}).strict();

export const ListEcommerceSuppliersQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  status: EcommerceSupplierStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceSuppliersQuery = z.infer<typeof ListEcommerceSuppliersQuerySchema>;

export const PaginatedEcommerceSuppliersResponseSchema = createPaginatedResponseSchema(
  EcommerceSupplierDtoSchema
);
export type PaginatedEcommerceSuppliersResponse = z.infer<
  typeof PaginatedEcommerceSuppliersResponseSchema
>;

export const CreateEcommerceSupplierRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    contactPerson: z.string().trim().max(120).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    website: z.string().trim().max(240).optional(),
    notes: z.string().trim().max(500).optional(),
    status: EcommerceSupplierStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceSupplierRequest = z.infer<typeof CreateEcommerceSupplierRequestSchema>;

export const UpdateEcommerceSupplierRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    contactPerson: z.string().trim().max(120).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    website: z.string().trim().max(240).optional(),
    notes: z.string().trim().max(500).optional(),
    status: EcommerceSupplierStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
  });
export type UpdateEcommerceSupplierRequest = z.infer<typeof UpdateEcommerceSupplierRequestSchema>;
