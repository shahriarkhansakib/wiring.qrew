// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Authentication contracts for /sign-in, /sign-up, and mock-mode demo presets.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { SessionResponseDtoSchema } from "../qrew1/auth";

export const SIGN_IN_PASSWORD_MIN_LENGTH = 1;
export const SIGN_UP_PASSWORD_MIN_LENGTH = 8;
export const AUTH_PASSWORD_MAX_LENGTH = 128;
export const AUTH_NAME_MIN_LENGTH = 2;
export const AUTH_NAME_MAX_LENGTH = 120;

export const AUTH_ERROR_CODES = {
  invalidCredentials: "INVALID_CREDENTIALS",
  emailAlreadyRegistered: "EMAIL_ALREADY_REGISTERED",
} as const;

export const SignInRequestSchema = z
  .object({
    email: z.string().trim().email("Enter an email address in the format name@company.com."),
    password: z
      .string()
      .min(SIGN_IN_PASSWORD_MIN_LENGTH, "Password is required.")
      .max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type SignInRequest = z.infer<typeof SignInRequestSchema>;

export const SignUpRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(AUTH_NAME_MIN_LENGTH, "Please enter your full name (at least 2 characters).")
      .max(AUTH_NAME_MAX_LENGTH),
    email: z.string().trim().email("Enter an email address in the format name@company.com."),
    password: z
      .string()
      .min(SIGN_UP_PASSWORD_MIN_LENGTH, "Password must be at least 8 characters.")
      .max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;

/** Extends qrew1's `SessionResponseDtoSchema` additively with post-auth routing. */
export const AuthSessionResponseDtoSchema = SessionResponseDtoSchema.extend({
  defaultRedirectPath: z.string().min(1),
});

export type AuthSessionResponseDto = z.infer<typeof AuthSessionResponseDtoSchema>;

/** Mock-only demo credential preset returned by `GET /api/v1/auth/demo-presets`. */
export const DemoAuthPresetDtoSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  title: z.string().min(1),
  indicatorClass: z.string().min(1),
  icon: z.string().optional(),
  email: z.string().email(),
  password: z.string().min(1),
  roleLabel: z.string().min(1),
  redirectPath: z.string().min(1),
});

export type DemoAuthPresetDto = z.infer<typeof DemoAuthPresetDtoSchema>;

export const DemoAuthPresetListResponseSchema = z.array(DemoAuthPresetDtoSchema);

export type DemoAuthPresetListResponse = z.infer<typeof DemoAuthPresetListResponseSchema>;
