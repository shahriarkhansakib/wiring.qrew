"use client";

import React, { useState } from "react";
import {
  isApiError,
  useCreateCommerceCustomer,
  useUpdateCommerceCustomer,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Modal, Stack } from "@/components/ui";
import type { CustomerDto, FieldDefinitionDto } from "@/contracts";
import { useModuleLabel } from "@/lib/terms";
import { renderedErrorTargets } from "../commerce-field-definitions-helpers";
import {
  buildCreateCustomerPayload,
  buildUpdateCustomerPayload,
  getCustomerActionAccess,
} from "../commerce-customers-helpers";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";
import { CustomFieldsUnavailable } from "../CustomFieldsUnavailable";

interface CustomerEditorModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly customer: CustomerDto | null;
  readonly customerFields: readonly FieldDefinitionDto[];
  readonly customerFieldsUnavailable: boolean;
  readonly onClose: () => void;
}

export function CustomerEditorModal({
  open,
  tenantId,
  officeId,
  customer,
  customerFields,
  customerFieldsUnavailable,
  onClose,
}: CustomerEditorModalProps) {
  const { showToast } = useUiFeedback();
  const clientsLabel = useModuleLabel("clients");
  const singularLower = clientsLabel.singular.toLowerCase();
  const pluralLower = clientsLabel.plural.toLowerCase();
  const officeScope = { type: "office" as const, tenantId, officeId };
  const canUpdatePerm = useCan("office.client.update", officeScope).allowed;
  const canArchivePerm = useCan("office.client.archive", officeScope).allowed;

  const createMutation = useCreateCommerceCustomer(tenantId, officeId);
  const updateMutation = useUpdateCommerceCustomer(tenantId, officeId);

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [fields, setFields] = useState<Record<string, unknown>>(() => ({
    ...(customer?.fields ?? {}),
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const access = customer
    ? getCustomerActionAccess({ status: customer.status, canUpdatePerm, canArchivePerm })
    : { isArchived: false, isReadOnly: false, canEdit: true, canArchive: false };
  const isPending = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (access.isReadOnly) return;

    setFormError(null);
    setFieldErrors({});
    if (!name.trim()) {
      setFieldErrors({ name: `${clientsLabel.singular} name is required` });
      return;
    }

    const values = { name, phone, email, ...(customerFieldsUnavailable ? {} : { fields }) };
    try {
      if (customer) {
        await updateMutation.mutateAsync({
          customerId: customer.id,
          body: buildUpdateCustomerPayload(values),
        });
        showToast(`${clientsLabel.singular} updated.`, "success");
      } else {
        await createMutation.mutateAsync(
          buildCreateCustomerPayload(values)
        );
        showToast(`${clientsLabel.singular} added.`, "success");
      }
      onClose();
    } catch (error) {
      if (isApiError(error) && error.status === 404) {
        showToast(`${clientsLabel.singular} no longer exists.`, "warning");
        onClose();
        return;
      }
      const mapped = mapCommerceApiErrors(error, `Could not save ${singularLower}.`, {
        renderedFields: renderedErrorTargets(
          ["name", "phone", "email", "fields.*"],
          customerFieldsUnavailable
        ),
      });
      if (mapped.isUnauthorized) return;
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        customer
          ? access.isReadOnly
            ? `${clientsLabel.singular} record`
            : `Edit ${singularLower}`
          : `Add ${singularLower}`
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            {access.isReadOnly ? "Close" : "Cancel"}
          </Button>
          {!access.isReadOnly ? (
            <Button type="submit" form="commerce-customer-form" loading={isPending}>
              {customer ? `Save ${singularLower}` : `Add ${singularLower}`}
            </Button>
          ) : null}
        </>
      }
    >
      <form id="commerce-customer-form" onSubmit={(e) => void handleSubmit(e)}>
        <Stack direction="vertical" gap="4">
          {access.isArchived ? (
            <Alert
              variant="info"
              title={`Archived ${singularLower}`}
              description={`Archived ${pluralLower} are read-only and cannot be edited or picked for new orders.`}
            />
          ) : null}
          {formError ? (
            <Alert
              variant="danger"
              title={`Could not save ${singularLower}`}
              description={formError}
            />
          ) : null}

          <Input
            label="Full name"
            required
            disabled={access.isReadOnly}
            value={name}
            error={fieldErrors.name}
            onChange={(e) => setName(e.target.value)}
          />

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Phone"
              type="tel"
              placeholder="+8801711220144"
              disabled={access.isReadOnly}
              value={phone}
              error={fieldErrors.phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Email"
              type="email"
              placeholder="name@example.com"
              disabled={access.isReadOnly}
              value={email}
              error={fieldErrors.email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Grid>

          {customerFieldsUnavailable ? <CustomFieldsUnavailable /> : null}

          <CustomFieldsForm
            title="Custom fields"
            definitions={customerFields}
            values={fields}
            onChange={setFields}
            errors={fieldErrors}
            errorPrefix="fields"
            disabled={access.isReadOnly}
          />
        </Stack>
      </form>
    </Modal>
  );
}
