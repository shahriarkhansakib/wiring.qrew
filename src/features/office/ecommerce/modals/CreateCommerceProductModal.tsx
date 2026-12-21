"use client";

import React, { useState } from "react";
import { useCreateCommerceProduct } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Grid,
  Input,
  Modal,
  QrewIcon,
  Stack,
} from "@/components/ui";
import type { FieldDefinitionDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { renderedErrorTargets } from "../commerce-field-definitions-helpers";
import {
  generateVariantRows,
  mapCommerceApiErrors,
  parseLowStockInput,
  type OptionAxisDraft,
  type VariantDraftRow,
} from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";
import { CustomFieldsUnavailable } from "../CustomFieldsUnavailable";

interface CreateCommerceProductModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly currency: string | null;
  readonly productFields: readonly FieldDefinitionDto[];
  readonly variantFields: readonly FieldDefinitionDto[];
  readonly productFieldsUnavailable: boolean;
  readonly variantFieldsUnavailable: boolean;
  readonly onClose: () => void;
  /** Called with the new product id; the parent opens the editor, where images are added. */
  readonly onCreated?: (productId: string) => void;
}

export function CreateCommerceProductModal({
  open,
  tenantId,
  officeId,
  currency,
  productFields,
  variantFields,
  productFieldsUnavailable,
  variantFieldsUnavailable,
  onClose,
  onCreated,
}: CreateCommerceProductModalProps) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateCommerceProduct(tenantId, officeId);

  const [name, setName] = useState("");
  const [fields, setFields] = useState<Record<string, unknown>>({});
  const [axes, setAxes] = useState<OptionAxisDraft[]>([]);
  const [optionNames, setOptionNames] = useState<string[]>([]);
  const [variants, setVariants] = useState<VariantDraftRow[]>(() => generateVariantRows("", []).rows);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function addOptionAxis() {
    if (axes.length >= 5) return;
    setAxes((prev) => [...prev, { id: `axis-${Date.now()}-${prev.length}`, name: "", valuesText: "" }]);
  }

  function updateAxis(id: string, patch: Partial<OptionAxisDraft>) {
    const nextAxes = axes.map((a) => (a.id === id ? { ...a, ...patch } : a));
    setAxes(nextAxes);
    const generated = generateVariantRows(name, nextAxes, variants);
    setOptionNames(generated.optionNames);
    setVariants(generated.rows);
  }

  function handleNameChange(nextName: string) {
    setName(nextName);
    const generated = generateVariantRows(nextName, axes, variants);
    setOptionNames(generated.optionNames);
    setVariants(generated.rows);
  }

  function removeAxis(id: string) {
    const nextAxes = axes.filter((a) => a.id !== id);
    setAxes(nextAxes);
    const generated = generateVariantRows(name, nextAxes, variants);
    setOptionNames(generated.optionNames);
    setVariants(generated.rows);
  }

  function handleGenerateVariants() {
    const generated = generateVariantRows(name, axes, variants);
    setOptionNames(generated.optionNames);
    setVariants(generated.rows);
  }

  function updateVariantRow(index: number, patch: Partial<VariantDraftRow>) {
    setVariants((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeVariantRow(index: number) {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const nextFieldErrors: Record<string, string> = {};
    if (!name.trim()) nextFieldErrors.name = "Product name is required";

    const payloadVariants = variants.map((row, index) => {
      const parsedPrice = parseMajorInput(row.priceMajor || "0", currency ?? "");
      if (!parsedPrice.ok) {
        nextFieldErrors[`variants.${index}.priceMinor`] = parsedPrice.message;
      }
      const lowStock = parseLowStockInput(row.lowStockThreshold);
      if (!lowStock.ok) {
        nextFieldErrors[`variants.${index}.lowStockThreshold`] = "Must be 0 or greater";
      }
      const initialStock = Number.parseInt(row.initialStock || "0", 10);
      if (Number.isNaN(initialStock) || initialStock < 0) {
        nextFieldErrors[`variants.${index}.initialStock`] = "Must be 0 or greater";
      }
      if (!row.sku.trim()) {
        nextFieldErrors[`variants.${index}.sku`] = "SKU is required";
      }
      return {
        sku: row.sku.trim(),
        options: row.options,
        priceMinor: parsedPrice.ok ? parsedPrice.minor : 0,
        lowStockThreshold: lowStock.ok ? lowStock.value : undefined,
        initialStock: Number.isNaN(initialStock) ? 0 : initialStock,
        fields: row.fields,
      };
    });

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    try {
      const created = await createMutation.mutateAsync({
        name: name.trim(),
        optionNames,
        fields,
        variants: payloadVariants,
      });
      showToast(`Created "${created.name}" with ${created.variants.length} variant(s).`, "success");
      if (onCreated) onCreated(created.id);
      else onClose();
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not create product.", {
        renderedFields: [
          "name",
          "optionNames",
          ...renderedErrorTargets(["fields.*"], productFieldsUnavailable),
          "variants.*.sku",
          "variants.*.priceMinor",
          "variants.*.lowStockThreshold",
          "variants.*.initialStock",
          "variants.*.options",
          ...renderedErrorTargets(["variants.*.fields.*"], variantFieldsUnavailable),
        ],
        variantSkus: variants.map((v) => v.sku.trim()),
      });
      if (mapped.isUnauthorized) return;
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Create product" size="xl">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <Stack direction="vertical" gap="4">
          {formError ? (
            <Alert variant="danger" title="Could not create product" description={formError} />
          ) : null}

          <Input
            label="Product name"
            required
            maxLength={200}
            value={name}
            error={fieldErrors.name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Classic Crewneck Tee"
          />

          {productFieldsUnavailable || variantFieldsUnavailable ? <CustomFieldsUnavailable /> : null}

          <CustomFieldsForm
            title="Product custom fields"
            definitions={productFields}
            values={fields}
            onChange={setFields}
            errors={fieldErrors}
            errorPrefix="fields"
          />

          <Card>
            <CardHeader>
              <Stack direction="horizontal" justify="between" align="center" wrap gap="2">
                <CardTitle>Options (optional)</CardTitle>
                <Stack direction="horizontal" gap="2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={axes.length >= 5}
                    onClick={addOptionAxis}
                  >
                    <QrewIcon name="plus" size={14} />
                    <span>Add option</span>
                  </Button>
                  {axes.length > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={handleGenerateVariants}
                    >
                      Generate variants
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            </CardHeader>
            <CardContent>
              {axes.length === 0 ? (
                <span>No options configured. A single default variant will be created.</span>
              ) : (
                <Stack direction="vertical" gap="3">
                  {fieldErrors.optionNames ? (
                    <Alert variant="danger" title="Options error" description={fieldErrors.optionNames} />
                  ) : null}
                  {axes.map((axis, idx) => (
                    <Grid key={axis.id} columns={{ base: 1, sm: 3 }} gap="2" align="end">
                      <Input
                        label={`Option ${idx + 1} name`}
                        placeholder="e.g. Size"
                        value={axis.name}
                        onChange={(e) => updateAxis(axis.id, { name: e.target.value })}
                      />
                      <Input
                        label="Values (comma-separated)"
                        placeholder="e.g. S, M, L"
                        value={axis.valuesText}
                        onChange={(e) => updateAxis(axis.id, { valuesText: e.target.value })}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => removeAxis(axis.id)}
                      >
                        Remove
                      </Button>
                    </Grid>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Stack direction="vertical" gap="3">
            <Stack direction="horizontal" justify="between" align="center">
              <h4>Variants ({variants.length})</h4>
              {currency ? <Badge variant="neutral">Currency: {currency}</Badge> : null}
            </Stack>

            {variants.map((row, index) => {
              const optionSummary =
                optionNames.length > 0
                  ? optionNames.map((n) => `${n}: ${row.options[n] ?? "—"}`).join(" · ")
                  : "Default variant";
              const rowOptionError = fieldErrors[`variants.${index}.options`];

              return (
                <Card key={row.key}>
                  <CardContent>
                    <Stack direction="vertical" gap="3">
                      <Stack direction="horizontal" justify="between" align="center">
                        <Badge variant="accent">{optionSummary}</Badge>
                        {variants.length > 1 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeVariantRow(index)}
                          >
                            Remove row
                          </Button>
                        ) : null}
                      </Stack>

                      {rowOptionError ? (
                        <Alert variant="danger" title="Option error" description={rowOptionError} />
                      ) : null}

                      <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="3">
                        <Input
                          label="SKU"
                          required
                          value={row.sku}
                          error={fieldErrors[`variants.${index}.sku`]}
                          onChange={(e) =>
                            updateVariantRow(index, { sku: e.target.value, skuEdited: true })
                          }
                        />
                        <Input
                          label={currency ? `Price (${currency})` : "Price"}
                          type="text"
                          inputMode="decimal"
                          required
                          value={row.priceMajor}
                          error={fieldErrors[`variants.${index}.priceMinor`]}
                          onChange={(e) => updateVariantRow(index, { priceMajor: e.target.value })}
                        />
                        <Input
                          label="Low-stock threshold"
                          type="number"
                          min={0}
                          placeholder="Uses the default"
                          value={row.lowStockThreshold}
                          error={fieldErrors[`variants.${index}.lowStockThreshold`]}
                          onChange={(e) =>
                            updateVariantRow(index, { lowStockThreshold: e.target.value })
                          }
                        />
                        <Input
                          label="Opening stock"
                          type="number"
                          min={0}
                          value={row.initialStock}
                          error={fieldErrors[`variants.${index}.initialStock`]}
                          onChange={(e) => updateVariantRow(index, { initialStock: e.target.value })}
                        />
                      </Grid>

                      <CustomFieldsForm
                        definitions={variantFields}
                        values={row.fields}
                        onChange={(nextFields) => updateVariantRow(index, { fields: nextFields })}
                        errors={fieldErrors}
                        errorPrefix={`variants.${index}.fields`}
                      />
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>

          <Alert
            variant="info"
            title="Images come next"
            description="Images need a saved product. After you create it, the editor opens so you can add them."
          />

          <Stack direction="horizontal" justify="end" gap="2">
            <Button
              type="button"
              variant="secondary"
              disabled={createMutation.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createMutation.isPending}
              disabled={createMutation.isPending}
            >
              Create product
            </Button>
          </Stack>
        </Stack>
      </form>
    </Modal>
  );
}
