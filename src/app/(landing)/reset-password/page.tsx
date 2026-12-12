import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { ResetPasswordView } from "@/features/auth/ResetPasswordView";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <ResetPasswordView />
    </Suspense>
  );
}
