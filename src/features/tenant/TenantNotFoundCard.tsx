import React from "react";
import Link from "next/link";
import { Card, CardContent, EmptyState } from "@/components/ui";
import { routes } from "@/lib/routes";
import styles from "./TenantNotFoundCard.module.css";
import { useTerms } from "@/lib/terms";

export function TenantNotFoundCard({ tenantId }: { tenantId: string }) {
  const terms = useTerms();
  return (
    <Card>
      <CardContent>
        <EmptyState
          title={`${terms.Tenant} Organization Not Found`}
          description={`The ${terms.tenant} "${tenantId}" does not exist in the database.`}
          action={
            <Link href={routes.platform("tenants")} className={styles.actionLink}>
              Return to {terms.Tenants} Directory
            </Link>
          }
        />
      </CardContent>
    </Card>
  );
}
