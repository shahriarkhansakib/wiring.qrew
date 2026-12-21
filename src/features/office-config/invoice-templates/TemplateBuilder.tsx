"use client";

import React, { useState } from "react";
import { isApiError, useInvoiceTemplate } from "@/api";
import { Alert, Button, Skeleton, Stack } from "@/components/ui";
import { TemplateDraftSession } from "./TemplateDraftSession";
import type { TemplatePermissions } from "./useTemplatePermissions";
import styles from "./InvoiceTemplates.module.css";

interface TemplateBuilderProps {
  tenantId: string;
  officeId: string;
  templateId: string;
  permissions: TemplatePermissions;
  onBack: () => void;
}

/** Loads the template, then hands it to one editing session. */
export function TemplateBuilder({
  tenantId,
  officeId,
  templateId,
  permissions,
  onBack,
}: TemplateBuilderProps) {
  const query = useInvoiceTemplate(tenantId, officeId, templateId);
  // A new generation throws the session away and starts from the server's draft again.
  const [generation, setGeneration] = useState(0);

  const back = (
    <Button variant="ghost" size="sm" onClick={onBack}>
      Back to templates
    </Button>
  );

  // A failed refetch must not throw away a session that holds unsaved edits.
  if (query.error && !query.data) {
    return (
      <Stack gap="4" className={styles.page}>
        <div>{back}</div>
        <Alert
          variant="danger"
          title="Unable to load the template"
          description={isApiError(query.error) ? query.error.message : undefined}
          action={
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }
  // Never start from a cached draft: its lockVersion may be old.
  if (!query.data || !query.isFetchedAfterMount) {
    return (
      <Stack gap="4" className={styles.page} role="status" aria-busy="true">
        <span className="sr-only">Loading the template…</span>
        <Skeleton height="48px" />
        <Skeleton height="360px" />
      </Stack>
    );
  }

  return (
    <TemplateDraftSession
      key={generation}
      tenantId={tenantId}
      officeId={officeId}
      template={query.data}
      permissions={permissions}
      back={back}
      onReload={() =>
        void query.refetch().then((result) => {
          if (result.isSuccess) setGeneration((n) => n + 1);
        })
      }
    />
  );
}
