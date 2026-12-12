import React from "react";
import Link from "next/link";
import { Card, CardContent, EmptyState } from "@/components/ui";
import { routes } from "@/lib/routes";
import styles from "./TenantNotFoundCard.module.css";

export function TenantNotFoundCard({ tenantId }: { tenantId: string }) {
  return (
    <Card>
      <CardContent>
        <EmptyState
          title="Tenant Organization Not Found"
          description={`The tenant "${tenantId}" does not exist in the database.`}
          action={
            <Link href={routes.platform("tenants")} className={styles.actionLink}>
              Return to Tenants Directory
            </Link>
          }
        />
      </CardContent>
    </Card>
  );
}
