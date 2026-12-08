import {
  AuthSessionResponseDtoSchema,
  DemoAuthPresetListResponseSchema,
  type AuthSessionResponseDto,
  type DemoAuthPresetListResponse,
  type SignInRequest,
  type SignUpRequest,
} from "@/contracts";
import { apiFetch } from "../client";

/** Authentication endpoints for `/sign-in`, `/sign-up`, and mock demo credentials. */
export const authApi = {
  /** GET /api/v1/auth/demo-presets — mock-only fictional demo account presets. */
  getDemoPresets(signal?: AbortSignal): Promise<DemoAuthPresetListResponse> {
    return apiFetch("/auth/demo-presets", {
      schema: DemoAuthPresetListResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/auth/sign-in — verify email & password and return session + redirect path. */
  signIn(body: SignInRequest): Promise<AuthSessionResponseDto> {
    return apiFetch("/auth/sign-in", {
      method: "POST",
      body,
      schema: AuthSessionResponseDtoSchema,
    });
  },

  /** POST /api/v1/auth/sign-up — register a new universal account and sign in. */
  signUp(body: SignUpRequest): Promise<AuthSessionResponseDto> {
    return apiFetch("/auth/sign-up", {
      method: "POST",
      body,
      schema: AuthSessionResponseDtoSchema,
    });
  },
};
