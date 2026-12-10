"use client";

import React, { useMemo } from "react";
import { Button } from "@/components/ui";
import { DAGFormulaEngine, formatCurrency } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate } from "@/lib/types";
import styles from "./StudioModals.module.css";

interface PreviewTemplateModalProps {
  template: InvoiceTemplate;
  onClose: () => void;
}

export function PreviewTemplateModalContent({ template, onClose }: PreviewTemplateModalProps) {
  const evalTokens = useMemo(() => {
    const engine = new DAGFormulaEngine(template);
    return engine.evaluateAll();
  }, [template]);

  const total =
    evalTokens.get((template.grandTotal?.token || "TOTAL").toUpperCase())?.value || 0;

  return (
    <>
      <div className="modal-body">
        <div className={styles.printableCanvas}>
          <div className={styles.invoiceHeader}>
            <div>
              <h2 className={styles.brandHeading}>SST SHIPPING &amp; LOGISTICS</h2>
              <div className={styles.brandSubtitle}>Chittagong Port Marine Terminal</div>
            </div>
            <div className={styles.invoiceMetaRight}>
              <div className={styles.invoiceTitle}>{template.name}</div>
              <div className={styles.invoiceCode}>Ref: {template.code}</div>
            </div>
          </div>

          <div className={styles.detailsGrid}>
            {(template.headerFields || []).map((f) => (
              <div key={f.key}>
                <strong>{f.label || f.key}:</strong> {f.value || "—"}
              </div>
            ))}
          </div>

          <div className={styles.previewTableWrap}>
            <table className={styles.previewTable}>
              <thead>
                <tr>
                  <th className={styles.colSl}>SL</th>
                  <th>Deliverable / Description</th>
                  <th className={styles.colAmount}>Amount ({template.currency || "USD"})</th>
                </tr>
              </thead>
              <tbody>
                {(template.sections || []).map((sec) => (
                  <React.Fragment key={sec.id}>
                    <tr>
                      <td colSpan={3} className={styles.sectionHeaderCell}>
                        {sec.title}
                      </td>
                    </tr>
                    {(sec.rows || []).map((r) => (
                      <tr key={r.id}>
                        <td className={styles.colSl}>{r.sl || ""}</td>
                        <td>{r.name}</td>
                        <td className={styles.colAmountValue}>
                          {formatCurrency(evalTokens.get(r.token.toUpperCase())?.value || 0)}
                        </td>
                      </tr>
                    ))}
                    {(sec.charges || []).map((c) => (
                      <tr key={c.id} className={styles.chargeRow}>
                        <td />
                        <td className={styles.chargeNameCell}>{c.name}</td>
                        <td className={styles.colAmountValue}>
                          {formatCurrency(evalTokens.get(c.token.toUpperCase())?.value || 0)}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.totalBanner}>
            <span>TOTAL BALANCE DUE</span>
            <span className={styles.totalAmount}>
              {formatCurrency(total, template.currencySymbol || "$")}
            </span>
          </div>
        </div>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button type="button" onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      </div>
    </>
  );
}
