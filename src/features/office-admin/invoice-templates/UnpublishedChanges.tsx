"use client";

import React from "react";
import { useInvoiceTemplate, useInvoiceTemplateVersion } from "@/api";
import { Badge, Skeleton } from "@/components/ui";
import type { InvoiceTemplateListItemDto } from "@/contracts";
import { diffTemplateDocuments } from "./template-helpers";

interface UnpublishedChangesProps {
  tenantId: string;
  officeId: string;
  template: InvoiceTemplateListItemDto;
}

/**
 * The list DTO does not say whether the draft differs from the published version, so this
 * compares the two documents.
 */
export function UnpublishedChanges({ tenantId, officeId, template }: UnpublishedChangesProps) {
  const published = template.latestVersionNo > 0;
  const draft = useInvoiceTemplate(tenantId, officeId, published ? template.id : "");
  const version = useInvoiceTemplateVersion(
    tenantId,
    officeId,
    template.id,
    published ? template.latestVersionNo : null,
  );

  if (!published) return <Badge variant="warning">Unpublished changes</Badge>;
  if (draft.isError || version.isError) return <span>Unknown</span>;
  if (!draft.data || !version.data) return <Skeleton width="96px" height="16px" />;
  return diffTemplateDocuments(version.data.document, draft.data.document).length > 0 ? (
    <Badge variant="warning">Unpublished changes</Badge>
  ) : (
    <span>Up to date</span>
  );
}
