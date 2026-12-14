"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useUpdateCommerceVariant } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, Card, CardContent, Grid, Input, Stack } from "@/components/ui";
import type { FieldDefinitionDto, ProductVariantDto } from "@/contracts";
import { minorToInputValue, parseMajorInput } from "@/lib/money";
import { renderedErrorTargets } from "../commerce-field-definitions-helpers";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";

export interface VariantEditorCardProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly variant: ProductVariantDto;
  readonly optionNames: readonly string[];
  readonly currency: string | null;
  readonly variantFields: readonly FieldDefinitionDto[];
  readonly variantFieldsUnavailable: boolean;
  readonly inventoryHref: string;
  readonly isProductArchived: boolean;
  readonly canUpdateVariant: boolean;
  readonly canSetPrice: boolean;
  readonly canArchiveVariant: boolean;
  readonly onRequestArchive: (v: ProductVariantDto) => void;
}

export function VariantEditorCard({
  tenantId,
  officeId,
  variant,
  optionNames,
  currency,
  variantFields,
  variantFieldsUnavailable,
  inventoryHref,
  isProductArchived,
  canUpdateVariant,
  canSetPrice,
  canArchiveVariant,
  onRequestArchive,
}: VariantEditorCardProps) {
  const { showToast } = useUiFeedback();
  const updateVariant = useUpdateCommerceVariant(tenantId, officeId);

  const [sku, setSku] = useState(variant.sku);
  const [priceMajor, setPriceMajor] = useState(() => minorToInputValue(variant.priceMinor, currency ?? ""));
  const [lowStock, setLowStock] = useState(String(variant.lowStockThreshold));
  const [fields, setFields] = useState<Record<string, unknown>>({ ...variant.fields });
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowFieldErrors, setRowFieldErrors] = useState<Record<string, string>>({});

  const readOnly = isProductArchived || variant.status === "archived" || !canUpdateVariant;
  const optionLabel =
    optionNames.length > 0
      ? optionNames.map((n) => `${n}: ${variant.options[n] ?? "—"}`).join(" · ")
      : "Default variant";

  async function handleSaveVariant() {
    setRowError(null);
    setRowFieldErrors({});
    const parsedPrice = parseMajorInput(priceMajor || "0", currency ?? "");
    if (!parsedPrice.ok) {
      setRowFieldErrors({ priceMinor: parsedPrice.message });
      return;
    }
    try {
      await updateVariant.mutateAsync({
        variantId: variant.id,
        body: {
          sku: sku.trim(),
          ...(canSetPrice ? { priceMinor: parsedPrice.minor } : {}),
          lowStockThreshold: Number.parseInt(lowStock || "0", 10) || 0,
          ...(variantFieldsUnavailable ? {} : { fields }),
        },
      });
      showToast(`Saved variant ${sku.trim()}.`, "success");
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not update variant.", {
        renderedFields: renderedErrorTargets(
          ["sku", "priceMinor", "lowStockThreshold", "fields.*"],
          variantFieldsUnavailable
        ),
      });
      if (mapped.isUnauthorized) return;
      setRowError(mapped.formError);
      setRowFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Card>
      <CardContent>
        <Stack direction="vertical" gap="3">
          <Stack direction="horizontal" justify="between" align="center" wrap gap="2">
            <Stack direction="horizontal" gap="2" align="center">
              <Badge variant="accent">{optionLabel}</Badge>
              <Badge variant={variant.status === "active" ? "success" : "neutral"}>
                {variant.status}
              </Badge>
              <Link href={inventoryHref}>Stock: {variant.stockOnHand} (manage in Inventory)</Link>
            </Stack>
            {!isProductArchived && variant.status === "active" && canArchiveVariant ? (
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => onRequestArchive(variant)}
              >
                Archive variant
              </Button>
            ) : null}
          </Stack>

          {rowError ? <Alert variant="danger" title="Variant error" description={rowError} /> : null}

          <Grid columns={{ base: 1, sm: 3 }} gap="3">
            <Input
              label="SKU"
              disabled={readOnly}
              value={sku}
              error={rowFieldErrors.sku}
              onChange={(e) => setSku(e.target.value)}
            />
            <Input
              label={currency ? `Price (${currency})` : "Price"}
              disabled={readOnly || !canSetPrice}
              value={priceMajor}
              error={rowFieldErrors.priceMinor}
              onChange={(e) => setPriceMajor(e.target.value)}
            />
            <Input
              label="Low-stock threshold"
              type="number"
              min={0}
              disabled={readOnly}
              value={lowStock}
              error={rowFieldErrors.lowStockThreshold}
              onChange={(e) => setLowStock(e.target.value)}
            />
          </Grid>

          <CustomFieldsForm
            definitions={variantFields}
            values={fields}
            onChange={setFields}
            errors={rowFieldErrors}
            errorPrefix="fields"
            disabled={readOnly}
          />

          {!readOnly ? (
            <Stack direction="horizontal" justify="end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={updateVariant.isPending}
                onClick={() => void handleSaveVariant()}
              >
                Save variant
              </Button>
            </Stack>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
