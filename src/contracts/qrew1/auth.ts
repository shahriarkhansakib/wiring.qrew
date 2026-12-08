// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/qrew1 packages/contracts/src/auth.ts
// Commit: ad5229128717f59f8e0faf47c1138816d75e251e (whole file, verbatim)
import { z } from 'zod';
import { UuidV7Schema } from './common';

export const AuthenticatedUserDtoSchema = z.object({
  id: UuidV7Schema,
  email: z.string().email(),
  name: z.string(),
  emailVerified: z.boolean(),
  mfaEnabled: z.boolean(),
});

export type AuthenticatedUserDto = z.infer<typeof AuthenticatedUserDtoSchema>;

export const SessionResponseDtoSchema = z.object({
  authenticated: z.literal(true),
  user: AuthenticatedUserDtoSchema,
});

export type SessionResponseDto = z.infer<typeof SessionResponseDtoSchema>;
