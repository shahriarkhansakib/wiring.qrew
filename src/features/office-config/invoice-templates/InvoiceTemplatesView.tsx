"use client";

import React, { useState } from "react";
import { TemplateBuilder } from "./TemplateBuilder";
import { TemplateList } from "./TemplateList";
import { useTemplatePermissions } from "./useTemplatePermissions";

interface InvoiceTemplatesViewProps {
  tenantId: string;
  officeId: string;
}

export function InvoiceTemplatesView({ tenantId, officeId }: InvoiceTemplatesViewProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const permissions = useTemplatePermissions(tenantId, officeId);

  if (openId) {
    return (
      <TemplateBuilder
        key={openId}
        tenantId={tenantId}
        officeId={officeId}
        templateId={openId}
        permissions={permissions}
        onBack={() => setOpenId(null)}
      />
    );
  }
  return (
    <TemplateList
      tenantId={tenantId}
      officeId={officeId}
      permissions={permissions}
      onOpen={setOpenId}
    />
  );
}
