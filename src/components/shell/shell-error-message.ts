import { ApiError } from "@/api/errors";

const GENERIC =
  "Something went wrong while loading your workspace. Try again, or sign out and back in.";

const BY_CODE: Record<string, string> = {
  PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED:
    "Platform administrators cannot open customer workspaces. Use the platform admin area instead.",
  NETWORK_ERROR: "We could not reach the server. Check your connection and try again.",
  INVALID_RESPONSE: "The server sent an answer this app could not read. Try again in a moment.",
  FORBIDDEN: "Your account does not have access to this workspace.",
  PLATFORM_MFA_REQUIRED: "Two-factor sign-in is required before you can continue.",
};

/**
 * A human sentence for a shell load failure. Known codes get their own text; anything else gets
 * the generic one, never the raw API message (which can name internals).
 */
export function describeShellError(error: unknown): string {
  if (error instanceof ApiError) {
    const byCode = BY_CODE[error.code];
    if (byCode) return byCode;
    if (error.status >= 500) {
      return "The service is having trouble right now. Try again in a moment.";
    }
    if (error.status === 403) return BY_CODE.FORBIDDEN;
  }
  return GENERIC;
}
