"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { EmptyState } from "@/components/ui/Badges";
import { routes } from "@/lib/routes";

export function TenantSlugRedirectClient({ slug }: { slug: string }) {
  const router = useRouter();
  const { store, version } = useQrewStore();
  const tenant = store.getTenantBySlug(slug);

  useEffect(() => {
    if (tenant) {
      router.replace(routes.tenant(tenant.slug, "overview"));
    }
  }, [tenant, router]);

  if (tenant) {
    return (
      <div
        style={{
          minHeight: "60dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          color: "var(--text-muted)",
          fontSize: "14px",
        }}
      >
        Opening {tenant.name} workspace...
      </div>
    );
  }

  // Saved data is not loaded yet, so a tenant created in this browser is not known.
  if (version === 0) return null;

  return (
    <div style={{ maxWidth: "560px", margin: "48px auto", padding: "0 16px" }}>
      <EmptyState
        title={`Sub-platform "/t/${slug}" not found`}
        description="This tenant slug does not exist in your local workspace store."
        action={
          <Link href={routes.account("hub")} className="btn btn-primary btn-sm">
            Return to Qrew Account Hub
          </Link>
        }
      />
    </div>
  );
}
