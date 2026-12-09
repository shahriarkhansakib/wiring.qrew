// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Super Admin Platform Access contract (Issue #88).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { IsoDateTimeSchema } from "./office-common";

export const PLATFORM_ACCESS_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  userNotFound: "PLATFORM_USER_NOT_FOUND",
  emailAlreadyRegistered: "EMAIL_ALREADY_REGISTERED",
  roleConflict: "PLATFORM_ROLE_CONFLICT",
  lastPlatformAdmin: "LAST_PLATFORM_ADMIN",
} as const;

export const PLATFORM_ROLE_NAMES = [
  "Platform Owner",
  "Platform Admin",
  "Platform User",
] as const;

export const PlatformRoleNameSchema = z.enum(PLATFORM_ROLE_NAMES);
export type PlatformRoleName = z.infer<typeof PlatformRoleNameSchema>;

export const PlatformUserStatusSchema = z.enum(["active", "suspended"]);
export type PlatformUserStatus = z.infer<typeof PlatformUserStatusSchema>;

export const PlatformUserParamsSchema = z
  .object({
    userId: UuidV7Schema,
  })
  .strict();

export type PlatformUserParams = z.infer<typeof PlatformUserParamsSchema>;

export const PlatformRoleSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string().min(1),
  description: z.string(),
  permissions: z.array(z.string()),
});

export type PlatformRoleSummaryDto = z.infer<typeof PlatformRoleSummaryDtoSchema>;

export const PlatformUserDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  email: z.string().email(),
  platformRole: z.string().min(1),
  mfaEnrolled: z.boolean(),
  status: PlatformUserStatusSchema,
  tenantCount: z.number().int().nonnegative(),
  createdAt: IsoDateTimeSchema,
});

export type PlatformUserDto = z.infer<typeof PlatformUserDtoSchema>;

export const PlatformUserListResponseSchema = z.array(PlatformUserDtoSchema);
export type PlatformUserListResponse = z.infer<typeof PlatformUserListResponseSchema>;

export const PlatformRoleListResponseSchema = z.array(PlatformRoleSummaryDtoSchema);
export type PlatformRoleListResponse = z.infer<typeof PlatformRoleListResponseSchema>;

export const CreatePlatformUserRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    platformRole: z.string().trim().min(1).max(80),
  })
  .strict();

export type CreatePlatformUserRequest = z.infer<typeof CreatePlatformUserRequestSchema>;

export const UpdatePlatformUserRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    platformRole: z.string().trim().min(1).max(80).optional(),
    status: PlatformUserStatusSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (
      body.name === undefined &&
      body.platformRole === undefined &&
      body.status === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });

export type UpdatePlatformUserRequest = z.infer<typeof UpdatePlatformUserRequestSchema>;
