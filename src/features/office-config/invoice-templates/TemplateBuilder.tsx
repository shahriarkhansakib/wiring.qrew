"use client";

import React, { useEffect, useState } from "react";
import { isApiError, useInvoiceTemplate } from "@/api";
import { whenDocumentSaved } from "@/components/invoice-document";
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
  // Zero until the draft has been read successfully: a cached one may have an old lockVersion.
  const [generation, setGeneration] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const { refetch } = query;
  const load = () => setAttempt((n) => n + 1);

  // Read after any save still running from an earlier visit, so the draft is the newest one.
  useEffect(() => {
    let current = true;
    void whenDocumentSaved(templateId)
      .then(() => refetch())
      .then((result) => {
        if (current && result.isSuccess) setGeneration((n) => n + 1);
      });
    return () => {
      current = false;
    };
  }, [templateId, refetch, attempt]);

  const back = (
    <Button variant="ghost" size="sm" onClick={onBack}>
      Back to templates
    </Button>
  );

  // A failed refetch must not throw away a session that holds unsaved edits.
  if (query.error && generation === 0) {
    return (
      <Stack gap="4" className={styles.page}>
        <div>{back}</div>
        <Alert
          variant="danger"
          title="Unable to load the template"
          description={isApiError(query.error) ? query.error.message : undefined}
          action={
            <Button variant="secondary" size="sm" onClick={load}>
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }
  if (!query.data || generation === 0) {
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
      onBack={onBack}
      onReload={load}
    />
  );
}
