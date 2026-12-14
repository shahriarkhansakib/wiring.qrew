"use client";

import React, { useState } from "react";
import { useCreateCommerceCustomer } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Stack } from "@/components/ui";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import styles from "../ecommerce.module.css";

interface InlineOrderCustomerFormProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly onCreated: (customerId: string) => void;
}

export function InlineOrderCustomerForm({
  tenantId,
  officeId,
  onCreated,
}: InlineOrderCustomerFormProps) {
  const { showToast } = useUiFeedback();
  const createCustomerMutation = useCreateCommerceCustomer(tenantId, officeId);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const mappedErrors = mapCommerceApiErrors(
    createCustomerMutation.error,
    "Could not create customer.",
    { renderedFields: ["name", "phone", "email"] }
  );

  async function handleSave() {
    if (!name.trim()) {
      setLocalError("Enter a customer name.");
      return;
    }
    setLocalError(null);
    try {
      const created = await createCustomerMutation.mutateAsync({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        fields: {},
      });
      setName("");
      setPhone("");
      setEmail("");
      showToast(`Customer ${created.name} created.`, "success");
      onCreated(created.id);
    } catch {
      // surfaced via mappedErrors
    }
  }

  return (
    <div className={styles.orderPanel}>
      <Stack gap="3">
        {localError ? <Alert variant="danger" title={localError} /> : null}
        {mappedErrors.formError ? <Alert variant="danger" title={mappedErrors.formError} /> : null}
        <Grid columns={{ base: 1, sm: 3 }} gap="2">
          <Input
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={mappedErrors.fieldErrors.name}
          />
          <Input
            label="Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={mappedErrors.fieldErrors.phone}
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={mappedErrors.fieldErrors.email}
          />
        </Grid>
        <Stack direction="horizontal" justify="end">
          <Button
            type="button"
            size="sm"
            loading={createCustomerMutation.isPending}
            onClick={() => void handleSave()}
          >
            Save customer
          </Button>
        </Stack>
      </Stack>
    </div>
  );
}
