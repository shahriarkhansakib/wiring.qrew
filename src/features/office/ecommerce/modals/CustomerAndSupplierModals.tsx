"use client";

import React, { useState } from "react";
import {
  isApiError,
  useCreateEcommerceCustomer,
  useCreateEcommerceSupplier,
  useUpdateEcommerceCustomer,
  useUpdateEcommerceSupplier,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  DescriptionList,
  Grid,
  Input,
  Modal,
  Select,
  Stack,
  Textarea,
} from "@/components/ui";
import type {
  EcommerceCustomerDto,
  EcommerceSupplierDto,
  EcommerceSupplierStatus,
  OfficeConfiguredFields,
  OfficePageFieldConfigDto,
} from "@/contracts";
import { ConfiguredFieldsInputs, extractApiErrors } from "../../office-ui-helpers";

const CORE_CUSTOMER_KEYS = new Set(["name", "email", "phone", "address"]);
const CORE_SUPPLIER_KEYS = new Set([
  "name",
  "contactPerson",
  "email",
  "phone",
  "address",
  "website",
  "notes",
  "status",
]);

export function CustomerFormModal({
  open,
  officeId,
  customer,
  pageFields,
  onClose,
}: {
  open: boolean;
  officeId: string;
  customer: EcommerceCustomerDto | null;
  pageFields: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateEcommerceCustomer(officeId);
  const updateMutation = useUpdateEcommerceCustomer(officeId);

  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [fields, setFields] = useState<OfficeConfiguredFields>(customer?.fields ?? {});

  const isPending = createMutation.isPending || updateMutation.isPending;
  const { fieldErrors, formError } = extractApiErrors(
    updateMutation.error ?? createMutation.error
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (customer) {
        await updateMutation.mutateAsync({
          customerId: customer.id,
          body: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            address: address.trim(),
            ...(Object.keys(fields).length > 0 ? { fields } : {}),
          },
        });
        showToast("Customer updated.", "success");
      } else {
        await createMutation.mutateAsync({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          ...(Object.keys(fields).length > 0 ? { fields } : {}),
        });
        showToast("Customer added.", "success");
      }
      onClose();
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        showToast("Customer no longer exists.", "warning");
        onClose();
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={customer ? "Edit customer" : "Add customer"}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-customer-form" loading={isPending}>
            {customer ? "Save customer" : "Add customer"}
          </Button>
        </>
      }
    >
      <form id="ec-customer-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title={formError} /> : null}
          <Input
            label="Full name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
          />
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <Input
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone}
            />
          </Grid>
          <Textarea
            label="Address"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <ConfiguredFieldsInputs
            fieldConfigs={pageFields.filter((f) => !CORE_CUSTOMER_KEYS.has(f.key))}
            values={fields}
            onChange={(key, value) => setFields((prev) => ({ ...prev, [key]: value }))}
            fieldErrors={fieldErrors}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function SupplierFormModal({
  open,
  officeId,
  supplier,
  pageFields,
  onClose,
}: {
  open: boolean;
  officeId: string;
  supplier: EcommerceSupplierDto | null;
  pageFields: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateEcommerceSupplier(officeId);
  const updateMutation = useUpdateEcommerceSupplier(officeId);

  const [name, setName] = useState(supplier?.name ?? "");
  const [contactPerson, setContactPerson] = useState(supplier?.contactPerson ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [address, setAddress] = useState(supplier?.address ?? "");
  const [website, setWebsite] = useState(supplier?.website ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [status, setStatus] = useState<EcommerceSupplierStatus>(supplier?.status ?? "Active");
  const [fields, setFields] = useState<OfficeConfiguredFields>(supplier?.fields ?? {});

  const isPending = createMutation.isPending || updateMutation.isPending;
  const { fieldErrors, formError } = extractApiErrors(
    updateMutation.error ?? createMutation.error
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        website: website.trim(),
        notes: notes.trim(),
        status,
        ...(Object.keys(fields).length > 0 ? { fields } : {}),
      };
      if (supplier) {
        await updateMutation.mutateAsync({ supplierId: supplier.id, body: payload });
        showToast("Supplier updated.", "success");
      } else {
        await createMutation.mutateAsync(payload);
        showToast("Supplier added.", "success");
      }
      onClose();
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        showToast("Supplier no longer exists.", "warning");
        onClose();
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={supplier ? "Edit supplier" : "Add supplier"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-supplier-form" loading={isPending}>
            {supplier ? "Save supplier" : "Add supplier"}
          </Button>
        </>
      }
    >
      <form id="ec-supplier-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title={formError} /> : null}
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Supplier name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
            />
            <Input
              label="Contact person"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <Input
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone}
            />
            <Input
              label="Website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <Select
              label="Status"
              value={status}
              options={[
                { value: "Active", label: "Active" },
                { value: "Inactive", label: "Inactive" },
              ]}
              onChange={(e) => setStatus(e.target.value as EcommerceSupplierStatus)}
            />
          </Grid>
          <Input
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <Textarea
            label="Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <ConfiguredFieldsInputs
            fieldConfigs={pageFields.filter((f) => !CORE_SUPPLIER_KEYS.has(f.key))}
            values={fields}
            onChange={(key, value) => setFields((prev) => ({ ...prev, [key]: value }))}
            fieldErrors={fieldErrors}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function RecordDetailsModal({
  open,
  title,
  items,
  onClose,
}: {
  open: boolean;
  title: string;
  items: Array<{ label: string; value: React.ReactNode }>;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <DescriptionList items={items} />
    </Modal>
  );
}
