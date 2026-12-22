"use client";

import React, { useState } from "react";
import { InvoicePaper } from "@/components/invoice-paper";
import { Button, PageHeader, SegmentedPills } from "@/components/ui";
import { INVOICE_PAPER_SAMPLES, type InvoicePaperSampleId } from "./invoice-paper/samples";
import styles from "./invoice-paper/invoice-paper-gallery.module.css";

export function UiComponentsInvoicePaperView() {
  const [sampleId, setSampleId] = useState<InvoicePaperSampleId>("short");

  const activeSample =
    INVOICE_PAPER_SAMPLES.find((sample) => sample.id === sampleId) ?? INVOICE_PAPER_SAMPLES[0];

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className={styles.gallery}>
      <div className={styles.noPrint}>
        <PageHeader
          title="Invoice Paper"
          description="Read-only computed invoice view with A4 print styles, repeated table headings, and dark-mode print isolation."
          actions={
            <Button variant="primary" size="sm" onClick={handlePrint}>
              Print / Save PDF
            </Button>
          }
        />

        <div className={styles.controlsCard}>
          <SegmentedPills
            ariaLabel="Invoice sample"
            activeId={activeSample.id}
            options={INVOICE_PAPER_SAMPLES.map((sample) => ({
              id: sample.id,
              label: sample.label,
            }))}
            onChange={(id) => setSampleId(id as InvoicePaperSampleId)}
          />
          <p className={styles.sampleSummary}>{activeSample.description}</p>
        </div>
      </div>

      <InvoicePaper invoice={activeSample.invoice} meta={activeSample.meta} />
    </div>
  );
}
