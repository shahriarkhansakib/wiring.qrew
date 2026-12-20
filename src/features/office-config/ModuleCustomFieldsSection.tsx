"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCommerceFieldDefinitions,
  usePlatformFieldDefinitions,
  useRetireFieldDefinition,
  useRetirePlatformFieldDefinition,
  useUpdateFieldDefinition,
  useUpdatePlatformFieldDefinition,
  type ModuleConfigContextMode,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  Tabs,
} from "@/components/ui";
import type { CustomFieldEntity, FieldDefinitionDto } from "@/contracts";
import { CustomFieldsForm } from "@/features/office";
import { OfficeCustomFieldModal } from "./OfficeCustomFieldModal";
import styles from "./OfficeCustomFieldsView.module.css";

interface ModuleCustomFieldsSectionProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly entities: readonly CustomFieldEntity[];
  readonly context: ModuleConfigContextMode;
  readonly singularLabel: string;
}

function getEntityTabLabel(entity: CustomFieldEntity, singularLabel: string): string {
  if (entity === "customer") return singularLabel;
  if (entity === "variant") return "Variant";
  return singularLabel;
}

export function ModuleCustomFieldsSection({
  tenantId,
  officeId,
  entities,
  context,
  singularLabel,
}: ModuleCustomFieldsSectionProps) {
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();
  const [selectedEntity, setSelectedEntity] = useState<CustomFieldEntity>(
    entities[0] ?? "product"
  );
  const activeEntity = entities.includes(selectedEntity)
    ? selectedEntity
    : (entities[0] ?? "product");
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});

  const scope = useMemo(
    () =>
      context === "platform"
        ? ({ type: "platform" } as const)
        : ({ type: "office" as const, tenantId, officeId }),
    [context, tenantId, officeId]
  );

  const canRead = useCan(
    context === "platform" ? "platform.office.module.read" : "office.custom_field.read",
    scope
  ).allowed;
  const canCreate = useCan(
    context === "platform" ? "platform.office.module.update" : "office.custom_field.create",
    scope
  ).allowed;
  const canUpdate = useCan(
    context === "platform" ? "platform.office.module.update" : "office.custom_field.update",
    scope
  ).allowed;
  const canRetire = useCan(
    context === "platform" ? "platform.office.module.update" : "office.custom_field.retire",
    scope
  ).allowed;

  const officeFieldsQuery = useCommerceFieldDefinitions(
    context === "office" && canRead ? tenantId : "",
    context === "office" && canRead ? officeId : "",
    activeEntity
  );
  const platformFieldsQuery = usePlatformFieldDefinitions(
    context === "platform" && canRead ? tenantId : "",
    context === "platform" && canRead ? officeId : "",
    activeEntity,
    { enabled: context === "platform" && canRead }
  );
  const fieldsQuery = context === "platform" ? platformFieldsQuery : officeFieldsQuery;

  const officeUpdateMutation = useUpdateFieldDefinition(tenantId, officeId);
  const officeRetireMutation = useRetireFieldDefinition(tenantId, officeId);
  const platformUpdateMutation = useUpdatePlatformFieldDefinition(tenantId, officeId);
  const platformRetireMutation = useRetirePlatformFieldDefinition(tenantId, officeId);

  const updateMutation = context === "platform" ? platformUpdateMutation : officeUpdateMutation;
  const retireMutation = context === "platform" ? platformRetireMutation : officeRetireMutation;

  const definitions = useMemo(
    () => (fieldsQuery.data ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder),
    [fieldsQuery.data]
  );

  if (entities.length === 0) return null;

  const nextSortOrder =
    definitions.length > 0 ? definitions[definitions.length - 1]!.sortOrder + 10 : 10;
  const activeEntityLabel = getEntityTabLabel(activeEntity, singularLabel);

  function openAddModal() {
    openModal({
      title: `Add ${activeEntityLabel} Field`,
      content: (
        <OfficeCustomFieldModal
          tenantId={tenantId}
          officeId={officeId}
          entity={activeEntity}
          nextSortOrder={nextSortOrder}
          context={context}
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
          tenantId={tenantId}
          officeId={officeId}
          entity={activeEntity}
          existingField={field}
          nextSortOrder={nextSortOrder}
          context={context}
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

  return (
    <Section
      title="Custom Fields"
      description={`Define custom attributes for ${activeEntityLabel.toLowerCase()} records.`}
      actions={
        canCreate ? (
          <Button variant="primary" size="sm" onClick={openAddModal}>
            <QrewIcon name="plus" size={14} />
            Add Field
          </Button>
        ) : undefined
      }
    >
      <Stack gap="4">
        {entities.length > 1 ? (
          <Tabs
            items={entities.map((entity) => ({
              id: entity,
              label: getEntityTabLabel(entity, singularLabel),
            }))}
            activeId={activeEntity}
            onChange={(id) => {
              setSelectedEntity(id as CustomFieldEntity);
              setPreviewValues({});
            }}
          />
        ) : null}

        {!canRead ? (
          <Alert
            variant="danger"
            title="Access denied"
            description="You do not have permission to view custom field definitions."
          />
        ) : fieldsQuery.isLoading ? (
          <div className={styles.layout}>
            <Skeleton height="220px" />
            <Skeleton height="220px" />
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
            <Stack gap="3">
              {definitions.length === 0 ? (
                <EmptyState
                  title="No custom fields defined"
                  description="Add a custom field to capture extra attributes on this entity."
                  action={
                    canCreate ? (
                      <Button variant="primary" size="sm" onClick={openAddModal}>
                        Add Field
                      </Button>
                    ) : undefined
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
            </Stack>

            <Stack gap="3">
              <p className={styles.previewHint}>
                Live Form Preview: how active fields appear on forms.
              </p>
              {definitions.length === 0 ? (
                <p className={styles.previewHint}>
                  Add at least one active field to preview it here.
                </p>
              ) : (
                <CustomFieldsForm
                  definitions={definitions}
                  values={previewValues}
                  onChange={setPreviewValues}
                />
              )}
            </Stack>
          </div>
        )}
      </Stack>
    </Section>
  );
}
