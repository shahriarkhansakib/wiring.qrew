"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCommerceFieldDefinitions,
  useRetireFieldDefinition,
  useUpdateFieldDefinition,
} from "@/api";
import { Can, useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  Tabs,
} from "@/components/ui";
import type { CustomFieldEntity, FieldDefinitionDto } from "@/contracts";
import { CustomFieldsForm } from "@/features/office";
import { useTerms } from "@/lib/terms";
import { OfficeCustomFieldModal } from "./OfficeCustomFieldModal";
import { getCustomFieldEntityTabs, isReadOnlyCustomFieldEntity } from "./office-custom-fields-helpers";
import styles from "./OfficeCustomFieldsView.module.css";

interface OfficeCustomFieldsViewProps {
  readonly tenantId?: string | null;
  readonly officeId: string;
}

export function OfficeCustomFieldsView({ tenantId, officeId }: OfficeCustomFieldsViewProps) {
  const t = useTerms();
  const resolvedTenantId = tenantId ?? "";
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();
  const [selectedEntity, setActiveEntity] = useState<CustomFieldEntity>("product");
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});

  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId: resolvedTenantId, officeId }),
    [resolvedTenantId, officeId]
  );

  const canRead = useCan("office.custom_field.read", officeScope).allowed;
  const fileFieldsQuery = useCommerceFieldDefinitions(resolvedTenantId, officeId, "file");
  const entityTabs = getCustomFieldEntityTabs((fileFieldsQuery.data?.length ?? 0) > 0);
  // Another office may have no file fields, so the selected tab can disappear.
  const activeEntity = entityTabs.some((tab) => tab.id === selectedEntity) ? selectedEntity : "product";
  const isReadOnly = isReadOnlyCustomFieldEntity(activeEntity);
  const canUpdate = useCan("office.custom_field.update", officeScope).allowed && !isReadOnly;
  const canRetire = useCan("office.custom_field.retire", officeScope).allowed && !isReadOnly;

  const fieldsQuery = useCommerceFieldDefinitions(resolvedTenantId, officeId, activeEntity);
  const updateMutation = useUpdateFieldDefinition(resolvedTenantId, officeId);
  const retireMutation = useRetireFieldDefinition(resolvedTenantId, officeId);

  const definitions = useMemo(
    () => (fieldsQuery.data ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder),
    [fieldsQuery.data]
  );

  const nextSortOrder =
    definitions.length > 0 ? definitions[definitions.length - 1]!.sortOrder + 10 : 10;

  function openAddModal() {
    openModal({
      title: `Add ${entityTabs.find((tab) => tab.id === activeEntity)?.label ?? ""} Field`,
      content: (
        <OfficeCustomFieldModal
          tenantId={resolvedTenantId}
          officeId={officeId}
          entity={activeEntity}
          nextSortOrder={nextSortOrder}
          onClose={closeModal}
        />
      ),
    });
  }

  function openEditModal(field: FieldDefinitionDto) {
    openModal({
      title: `Edit ${field.label}`,
      content: (
        <OfficeCustomFieldModal
          tenantId={resolvedTenantId}
          officeId={officeId}
          entity={activeEntity}
          existingField={field}
          nextSortOrder={nextSortOrder}
          onClose={closeModal}
        />
      ),
    });
  }

  function handleRetire(field: FieldDefinitionDto) {
    confirmDialog({
      title: `Retire "${field.label}"?`,
      message:
        "Retired fields disappear from active forms while existing values remain read-only on saved records. You can re-add the same key later if needed.",
      confirmText: "Retire Field",
      onConfirm: async () => {
        try {
          await retireMutation.mutateAsync(field.id);
          showToast(`Retired field "${field.label}"`, "success");
        } catch (err) {
          showToast(
            isApiError(err) ? err.message : "Failed to retire custom field",
            "danger"
          );
        }
      },
    });
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= definitions.length) return;
    const current = definitions[index];
    const neighbor = definitions[targetIndex];
    if (!current || !neighbor) return;

    const currentOrder = current.sortOrder === neighbor.sortOrder ? index * 10 : current.sortOrder;
    const neighborOrder =
      current.sortOrder === neighbor.sortOrder ? targetIndex * 10 : neighbor.sortOrder;

    try {
      await Promise.all([
        updateMutation.mutateAsync({ fieldId: current.id, body: { sortOrder: neighborOrder } }),
        updateMutation.mutateAsync({ fieldId: neighbor.id, body: { sortOrder: currentOrder } }),
      ]);
    } catch (err) {
      showToast(isApiError(err) ? err.message : "Failed to reorder fields", "danger");
    }
  }

  const header = (
    <PageHeader
      title={`${t.Office} Custom Fields`}
      description={`Custom attributes for ${entityTabs.map((tab) => tab.label.toLowerCase()).join(", ")} in this ${t.office}.`}
      actions={
        isReadOnly ? null : (
          <Can permission="office.custom_field.create" scope={officeScope}>
            <Button variant="primary" size="sm" onClick={openAddModal}>
              <QrewIcon name="plus" size={14} />
              Add Field
            </Button>
          </Can>
        )
      }
    />
  );

  if (!canRead) {
    return (
      <Stack direction="vertical" gap="5">
        {header}
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view custom field definitions for this ${t.office}.`}
        />
      </Stack>
    );
  }

  return (
    <Stack direction="vertical" gap="5">
      {header}

      <Tabs
        items={[...entityTabs]}
        activeId={activeEntity}
        onChange={(id) => {
          setActiveEntity(id as CustomFieldEntity);
          setPreviewValues({});
        }}
      />

      {fieldsQuery.isLoading ? (
        <div className={styles.layout}>
          <Skeleton height="280px" />
          <Skeleton height="280px" />
        </div>
      ) : fieldsQuery.isError ? (
        <Alert
          variant="danger"
          title={
            isApiError(fieldsQuery.error) && fieldsQuery.error.status === 403
              ? "Access denied"
              : "Unable to load custom fields"
          }
          description={
            isApiError(fieldsQuery.error)
              ? fieldsQuery.error.message
              : "An unexpected error occurred while loading custom field definitions."
          }
          action={
            isApiError(fieldsQuery.error) && fieldsQuery.error.status === 403 ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void fieldsQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      ) : (
        <div className={styles.layout}>
          <Section title="Active Field Definitions">
            {definitions.length === 0 ? (
              <EmptyState
                title="No custom fields defined"
                description="Add a custom field to capture extra attributes on this entity."
                action={
                  isReadOnly ? undefined : (
                    <Can permission="office.custom_field.create" scope={officeScope}>
                      <Button variant="primary" size="sm" onClick={openAddModal}>
                        Add Field
                      </Button>
                    </Can>
                  )
                }
              />
            ) : (
              <div className={styles.fieldList}>
                {definitions.map((field, index) => (
                  <div
                    key={field.id}
                    className={styles.fieldRow}
                    data-testid={`custom-field-row-${field.key}`}
                  >
                    <div className={styles.fieldMain}>
                      <div className={styles.fieldTitleRow}>
                        <span className={styles.fieldLabel}>{field.label}</span>
                        <code className={styles.fieldKey}>{field.key}</code>
                        <Badge variant="neutral">{field.type}</Badge>
                        {field.required ? <Badge variant="accent">Required</Badge> : null}
                      </div>
                      {field.options.length > 0 ? (
                        <span className={styles.fieldMeta}>
                          Options: {field.options.join(", ")}
                        </span>
                      ) : null}
                    </div>

                    <div className={styles.fieldActions}>
                      {canUpdate ? (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Move ${field.label} up`}
                            disabled={index === 0 || updateMutation.isPending}
                            onClick={() => void handleMove(index, -1)}
                          >
                            ↑
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Move ${field.label} down`}
                            disabled={index === definitions.length - 1 || updateMutation.isPending}
                            onClick={() => void handleMove(index, 1)}
                          >
                            ↓
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Edit ${field.label}`}
                            onClick={() => openEditModal(field)}
                          >
                            Edit
                          </Button>
                        </>
                      ) : null}
                      {canRetire ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Retire ${field.label}`}
                          disabled={retireMutation.isPending}
                          onClick={() => handleRetire(field)}
                        >
                          Retire
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Live Form Preview">
            <Stack direction="vertical" gap="3">
              <p className={styles.previewHint}>
                Interactive preview of how active fields appear on forms.
              </p>
              {definitions.length === 0 ? (
                <p className={styles.previewHint}>Add at least one active field to preview it here.</p>
              ) : (
                <CustomFieldsForm
                  definitions={definitions}
                  values={previewValues}
                  onChange={setPreviewValues}
                />
              )}
            </Stack>
          </Section>
        </div>
      )}
    </Stack>
  );
}
