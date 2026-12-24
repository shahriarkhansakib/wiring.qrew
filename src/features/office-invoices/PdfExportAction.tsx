"use client";

import React, { useRef, useState } from "react";
import { isApiError, useDownloadInvoicePdf } from "@/api";
import { Alert, Button, Modal, Stack } from "@/components/ui";
import { triggerBlobDownload } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";

interface PdfExportActionProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoiceId: string;
  readonly fallbackFilename: string;
  readonly pdfWarnings: readonly string[];
  readonly revisionNo?: number;
  readonly onPrint?: () => void;
  readonly size?: "sm" | "md";
}

export function PdfExportAction({
  tenantId,
  officeId,
  invoiceId,
  fallbackFilename,
  pdfWarnings,
  revisionNo,
  onPrint,
  size = "sm",
}: PdfExportActionProps) {
  const download = useDownloadInvoicePdf(tenantId, officeId, invoiceId);
  const [warningOpen, setWarningOpen] = useState(false);
  /** Print waits until the dialog has gone, or it would be on the paper. */
  const printNext = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runDownload = async () => {
    setErrorMessage(null);
    try {
      const file = await download.mutateAsync(
        revisionNo !== undefined ? { revision: revisionNo } : {},
      );
      triggerBlobDownload(file.blob, file.filename ?? fallbackFilename);
      setWarningOpen(false);
    } catch (err) {
      setWarningOpen(false);
      setErrorMessage(
        isApiError(err) ? err.message : "Could not download the PDF. Try again.",
      );
    }
  };

  const handleClick = () => {
    if (pdfWarnings.length > 0) {
      setWarningOpen(true);
      return;
    }
    void runDownload();
  };

  return (
    <>
      <Button
        type="button"
        size={size}
        variant="secondary"
        loading={download.isPending}
        onClick={handleClick}
      >
        Download PDF
      </Button>

      {errorMessage && (
        <div className={styles.pdfErrorBanner}>
          <Alert
            variant="danger"
            title="PDF download failed"
            description={errorMessage}
            action={
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={download.isPending}
                onClick={() => void runDownload()}
              >
                Retry
              </Button>
            }
          />
        </div>
      )}

      <Modal
        open={warningOpen}
        onClose={() => setWarningOpen(false)}
        onClosed={() => {
          if (!printNext.current) return;
          printNext.current = false;
          onPrint?.();
        }}
        title="Some characters cannot appear in the PDF"
        description="The server PDF font prints unsupported characters (such as Bangla script) as '?'. Browser Print renders them correctly."
      >
        <Stack gap="4">
          <Stack gap="2">
            <p className={styles.hintText}>Fields affected:</p>
            <ul className={styles.problemList}>
              {pdfWarnings.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
          </Stack>

          <div className={styles.modalActions}>
            <Button type="button" variant="ghost" onClick={() => setWarningOpen(false)}>
              Cancel
            </Button>
            {onPrint && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  printNext.current = true;
                  setWarningOpen(false);
                }}
              >
                Print instead
              </Button>
            )}
            <Button
              type="button"
              loading={download.isPending}
              onClick={() => void runDownload()}
            >
              Download PDF anyway
            </Button>
          </div>
        </Stack>
      </Modal>
    </>
  );
}
