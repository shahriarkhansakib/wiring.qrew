"use client";

import React, { useState } from "react";
import { useAddCommerceVariant } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Grid,
  Input,
  Stack,
} from "@/components/ui";
import type { FieldDefinitionDto, ProductDetailDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { renderedErrorTargets } from "../commerce-field-definitions-helpers";
import { mapCommerceApiErrors, parseLowStockInput } from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";

interface AddVariantFormProps {
  /** Stays mounted while closed, so a draft survives "Cancel new variant". */
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly product: ProductDetailDto;
  readonly currency: string | null;
  readonly variantFields: readonly FieldDefinitionDto[];
  readonly variantFieldsUnavailable: boolean;
  readonly onAdded: () => void;
}

export function AddVariantForm({
  open,
  tenantId,
  officeId,
  product,
  currency,
  variantFields,
  variantFieldsUnavailable,
  onAdded,
}: AddVariantFormProps) {
  const { showToast } = useUiFeedback();
  const addVariant = useAddCommerceVariant(tenantId, officeId);

  const [newSku, setNewSku] = useState("");
  const [newPrice, setNewPrice] = useState("0");
  const [newLowStock, setNewLowStock] = useState("");
  const [newInitialStock, setNewInitialStock] = useState("0");
  const [newOptions, setNewOptions] = useState<Record<string, string>>({});
  const [newVariantFields, setNewVariantFields] = useState<Record<string, unknown>>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [addFieldErrors, setAddFieldErrors] = useState<Record<string, string>>({});

  async function handleAddVariant(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddFieldErrors({});
    const parsedPrice = parseMajorInput(newPrice || "0", currency ?? "");
    if (!parsedPrice.ok) {
      setAddFieldErrors({ priceMinor: parsedPrice.message });
      return;
    }
    const lowStock = parseLowStockInput(newLowStock);
    if (!lowStock.ok) {
      setAddFieldErrors({ lowStockThreshold: "Must be 0 or greater" });
      return;
    }
    try {
      await addVariant.mutateAsync({
        productId: product.id,
        body: {
          sku: newSku.trim(),
          options: newOptions,
          priceMinor: parsedPrice.minor,
          lowStockThreshold: lowStock.value,
          initialStock: Number.parseInt(newInitialStock || "0", 10) || 0,
          fields: newVariantFields,
        },
      });
      showToast("Variant added.", "success");
      onAdded();
      setNewSku("");
      setNewPrice("0");
      setNewLowStock("");
      setNewInitialStock("0");
      setNewOptions({});
      setNewVariantFields({});
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not add variant.", {
        renderedFields: renderedErrorTargets(
          [
            "sku",
            "priceMinor",
            "lowStockThreshold",
            "initialStock",
            "options",
            "options.*",
            "fields.*",
          ],
          variantFieldsUnavailable
        ),
      });
      if (mapped.isUnauthorized) return;
      setAddError(mapped.formError);
      setAddFieldErrors(mapped.fieldErrors);
    }
  }

  if (!open) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>New variant</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleAddVariant(e)}>
          <Stack direction="vertical" gap="3">
            {addError ? <Alert variant="danger" title="Could not add variant" description={addError} /> : null}
            {addFieldErrors.options ? (
              <Alert variant="danger" title="Options error" description={addFieldErrors.options} />
            ) : null}
            {product.optionNames.length > 0 ? (
              <Grid columns={{ base: 1, sm: 2 }} gap="3">
                {product.optionNames.map((optName) => (
                  <Input
                    key={optName}
                    label={optName}
                    required
                    value={newOptions[optName] ?? ""}
                    error={addFieldErrors[`options.${optName}`]}
                    onChange={(e) =>
                      setNewOptions((prev) => ({ ...prev, [optName]: e.target.value }))
                    }
                  />
                ))}
              </Grid>
            ) : null}
            <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="3">
              <Input
                label="SKU"
                required
                value={newSku}
                error={addFieldErrors.sku}
                onChange={(e) => setNewSku(e.target.value)}
              />
              <Input
                label={currency ? `Price (${currency})` : "Price"}
                required
                value={newPrice}
                error={addFieldErrors.priceMinor}
                onChange={(e) => setNewPrice(e.target.value)}
              />
              <Input
                label="Low-stock threshold"
                type="number"
                min={0}
                placeholder="Uses the default"
                value={newLowStock}
                error={addFieldErrors.lowStockThreshold}
                onChange={(e) => setNewLowStock(e.target.value)}
              />
              <Input
                label="Opening stock"
                type="number"
                min={0}
                value={newInitialStock}
                error={addFieldErrors.initialStock}
                onChange={(e) => setNewInitialStock(e.target.value)}
              />
            </Grid>
            <CustomFieldsForm
              definitions={variantFields}
              values={newVariantFields}
              onChange={setNewVariantFields}
              errors={addFieldErrors}
              errorPrefix="fields"
            />
            <Stack direction="horizontal" justify="end">
              <Button type="submit" size="sm" variant="primary" loading={addVariant.isPending}>
                Add variant
              </Button>
            </Stack>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
