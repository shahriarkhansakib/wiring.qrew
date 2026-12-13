import React, { Suspense } from "react";
import type { Metadata } from "next";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { ResetPasswordView } from "@/features/auth/ResetPasswordView";

/** The reset token is in the URL: never send it on as a referrer. */
export const metadata: Metadata = { referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <ResetPasswordView />
    </Suspense>
  );
}
