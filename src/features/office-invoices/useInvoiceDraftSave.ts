"use client";

import { useEffect, useRef, useState } from "react";
import { useUpdateInvoice } from "@/api";
import { useDocumentAutosave, type useEditHistory } from "@/components/invoice-document";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { invalidFields, withoutFields, withServerRowFlags } from "./draft-state";
import {
  refusedFields,
  toDraft,
  type DraftFieldErrors,
  type InvoiceDraft,
} from "./invoice-helpers";

interface InvoiceDraftSaveOptions {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly history: Pick<ReturnType<typeof useEditHistory<InvoiceDraft>>, "replace">;
  readonly onReload: () => Promise<boolean>;
  readonly onLeaveUnsaved: () => void;
}

/** Saves a draft as it is edited, and reloads it when someone else saved a newer one. */
export function useInvoiceDraftSave({
  tenantId,
  officeId,
  invoice,
  history,
  onReload,
  onLeaveUnsaved,
}: InvoiceDraftSaveOptions) {
  const update = useUpdateInvoice(tenantId, officeId, invoice.id);
  const [saved, setSaved] = useState(invoice);
  const savedRef = useRef(invoice);
  /** Fields the last save left out, and why. */
  const [fieldErrors, setFieldErrors] = useState<DraftFieldErrors>({});
  const fieldErrorsRef = useRef(fieldErrors);

  const autosave = useDocumentAutosave<InvoiceDraft, InvoiceDto>({
    lockVersion: invoice.lockVersion,
    documentKey: invoice.id,
    save: async (payload, lockVersion) => {
      const leftOut = (errors: DraftFieldErrors) => {
        fieldErrorsRef.current = errors;
        setFieldErrors(errors);
      };
      // One bad field must not hold back the other edits: it is sent as it was last saved.
      const last = toDraft(savedRef.current);
      const invalid = invalidFields(payload);
      const accepted = withoutFields(payload, invalid, last);
      try {
        const result = await update.mutateAsync({ ...accepted, lockVersion });
        leftOut(invalid);
        return result;
      } catch (error) {
        const refused = refusedFields(error);
        if (!refused) throw error;
        const result = await update.mutateAsync({
          ...withoutFields(accepted, refused, last),
          lockVersion,
        });
        leftOut({ ...invalid, ...refused });
        return result;
      }
    },
    onSaved: (result, { isLatest }) => {
      savedRef.current = result;
      setSaved(result);
      if (!isLatest) return;
      history.replace((local) => {
        const document = withServerRowFlags(local.document, result.document);
        return document === local.document ? local : { ...local, document };
      });
    },
    onLeaveUnsaved,
  });

  // Someone else saved since this session started, as after coming back to a kept page.
  const { dirty, status: saveStatus, getLockVersion } = autosave;
  const latestVersion = invoice.lockVersion;
  const reloading = useRef(false);
  useEffect(() => {
    if (dirty || saveStatus === "failed" || saveStatus === "conflict") return;
    if (latestVersion <= getLockVersion() || reloading.current) return;
    reloading.current = true;
    void onReload().finally(() => {
      reloading.current = false;
    });
  }, [dirty, saveStatus, latestVersion, getLockVersion, onReload]);

  return {
    autosave,
    saved,
    fieldErrors,
    /** Read after a flush, before the screen has rendered its result. */
    hasFieldErrors: () => Object.keys(fieldErrorsRef.current).length > 0,
  };
}
