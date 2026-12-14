"use client";

import React from "react";
import { Button, Input, QrewIcon, Stack } from "@/components/ui";
import { formatMoneyOrNeutral } from "@/lib/money";
import type { OrderDraftLine } from "../commerce-orders-helpers";
import { formatVariantOptions } from "../commerce-stock-helpers";
import styles from "../ecommerce.module.css";

export interface AvailableOrderVariant {
  readonly variantId: string;
  readonly productName: string;
  readonly sku: string;
  readonly options: Record<string, string>;
  readonly priceMinor: number;
  readonly stockOnHand: number;
}

interface OrderItemsPickerSectionProps {
  readonly currency: string | null;
  readonly variantSearch: string;
  readonly onVariantSearchChange: (value: string) => void;
  readonly availableVariants: readonly AvailableOrderVariant[];
  readonly lines: readonly OrderDraftLine[];
  readonly lineStockErrors: Readonly<Record<number, string>>;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly onAddVariant: (variant: AvailableOrderVariant) => void;
  readonly onLineQuantityChange: (variantId: string, rawQty: string) => void;
  readonly onRemoveLine: (variantId: string) => void;
}

export function OrderItemsPickerSection({
  currency,
  variantSearch,
  onVariantSearchChange,
  availableVariants,
  lines,
  lineStockErrors,
  fieldErrors,
  onAddVariant,
  onLineQuantityChange,
  onRemoveLine,
}: OrderItemsPickerSectionProps) {
  return (
    <>
      <Stack gap="2">
        <Input
          label="Add items"
          placeholder="Search variant by product name, SKU, or options"
          value={variantSearch}
          onChange={(e) => onVariantSearchChange(e.target.value)}
        />
        <div className={styles.orderPickerList}>
          {availableVariants.slice(0, 12).map((variant) => {
            const optionLabel = formatVariantOptions(variant.options);
            return (
              <div key={variant.variantId} className={styles.orderPickerRow}>
                <Stack gap="1">
                  <strong>{variant.productName}</strong>
                  <span className={styles.metaText}>
                    <span className={styles.mono}>{variant.sku}</span>
                    {optionLabel !== "—" ? ` · ${optionLabel}` : ""} ·{" "}
                    {formatMoneyOrNeutral(variant.priceMinor, currency)} · {variant.stockOnHand} avail
                  </span>
                </Stack>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={variant.stockOnHand <= 0}
                  onClick={() => onAddVariant(variant)}
                >
                  <QrewIcon name="plus" size={14} />
                  <span>Add</span>
                </Button>
              </div>
            );
          })}
        </div>
      </Stack>

      {lines.length > 0 ? (
        <Stack gap="2">
          {lines.map((line, index) => (
            <div key={line.variantId} className={styles.orderLineRow}>
              <Stack gap="1">
                <strong>{line.productName}</strong>
                <span className={styles.metaText}>
                  <span className={styles.mono}>{line.sku}</span> ·{" "}
                  {formatMoneyOrNeutral(line.unitPriceMinor, currency)} each · {line.stockOnHand} in stock
                </span>
              </Stack>
              <Input
                aria-label={`Quantity for ${line.sku}`}
                type="number"
                min={1}
                value={String(line.quantity)}
                onChange={(e) => onLineQuantityChange(line.variantId, e.target.value)}
                error={lineStockErrors[index] ?? fieldErrors[`items.${index}.quantity`]}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${line.sku}`}
                onClick={() => onRemoveLine(line.variantId)}
              >
                <QrewIcon name="trash" size={14} />
              </Button>
            </div>
          ))}
        </Stack>
      ) : null}
    </>
  );
}
