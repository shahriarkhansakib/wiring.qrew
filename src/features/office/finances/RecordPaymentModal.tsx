"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  useCommerceCustomers,
  useOfficeSummary,
  usePaymentMethods,
  useQrewOfficeFiles,
  useRecordPayment,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Modal, Select, Stack, Textarea } from "@/components/ui";
import type { CurrencyCode } from "@/contracts";
import { todayIsoDateInTimeZone } from "@/lib/summary-format";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";
import {
  buildLinkedFileOptions,
  resolveSelectedFileOption,
  type SelectedFileOption,
} from "../office-ui-helpers";
import {
  currencyOptions,
  mapFinancesApiError,
  parsePaymentAmountInput,
  todayIsoDate,
} from "./finances-helpers";

interface RecordPaymentModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  /** The currency the form starts in. */
  readonly currencyCode: string;
  /** The choices; with one or none, there is nothing to choose. */
  readonly currencies?: readonly string[];
  readonly fixedClient?: { readonly id: string; readonly name: string } | null;
  readonly onClose: () => void;
  readonly onSuccess?: () => void;
}

export function RecordPaymentModal({
  open,
  tenantId,
  officeId,
  currencyCode: defaultCurrency,
  currencies = [],
  fixedClient,
  onClose,
  onSuccess,
}: RecordPaymentModalProps) {
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );
  const canReadFiles = useCan("office.ops.file.read", officeScope).allowed;
  const canReadOffice = useCan("office.read", officeScope).allowed;
  const canReadProfile = useCan("office.profile.read", officeScope).allowed;
  const canReadOrders = useCan("office.commerce.order.read", officeScope).allowed;
  const canReadStock = useCan("office.commerce.stock.read", officeScope).allowed;
  const canReadSummary = canReadOffice || canReadProfile || canReadOrders || canReadStock;

  const [fileSearch, setFileSearch] = useState("");
  const [selectedFile, setSelectedFile] = useState<SelectedFileOption | null>(null);

  const summaryQuery = useOfficeSummary(tenantId, officeId, {
    enabled: open && canReadSummary,
  });
  const officeToday = todayIsoDateInTimeZone(summaryQuery.data?.timeZone);

  const methodsQuery = usePaymentMethods(tenantId, officeId, { enabled: open });
  const customersQuery = useCommerceCustomers(tenantId, officeId, {
    page: 1,
    pageSize: 100,
    status: "active",
  });
  const filesQuery = useQrewOfficeFiles(
    tenantId,
    officeId,
    {
      pageSize: 100,
      ...(fileSearch.trim() ? { search: fileSearch.trim() } : {}),
    },
    { enabled: open && canReadFiles }
  );
  const recordMutation = useRecordPayment(tenantId, officeId);

  const activeMethods = useMemo(
    () => (methodsQuery.data?.items ?? []).filter((m) => m.status === "active"),
    [methodsQuery.data]
  );

  const [clientId, setClientId] = useState(fixedClient?.id ?? "");
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(null);
  const currency = pickedCurrency ?? defaultCurrency;
  const currencyChoice = currencyOptions(currencies, defaultCurrency);
  const [amountInput, setAmountInput] = useState("");
  const [paidOn, setPaidOn] = useState(todayIsoDate());
  const [methodId, setMethodId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const effectiveClientId = fixedClient?.id ?? clientId;
  const effectiveMethodId = methodId || activeMethods[0]?.id || "";
  const idempotency = useIdempotencyKey(open, {
    clientId: effectiveClientId,
    currency,
    amountInput,
    paidOn,
    methodId: effectiveMethodId,
    fileId: selectedFile?.id ?? "",
    reference,
    note,
  });
  const submittingRef = useRef(false);

  function resetForm() {
    setClientId(fixedClient?.id ?? "");
    setPickedCurrency(null);
    setAmountInput("");
    setPaidOn(officeToday);
    setMethodId("");
    setFileSearch("");
    setSelectedFile(null);
    setReference("");
    setNote("");
    setFormError(null);
    setFieldErrors({});
  }

  function handleClose() {
    if (recordMutation.isPending) return;
    resetForm();
    onClose();
  }

  function handleFileIdChange(nextId: string) {
    setSelectedFile((prev) =>
      resolveSelectedFileOption(nextId, filesQuery.data?.items ?? [], prev)
    );
    setFieldErrors((prev) => (prev.fileId ? { ...prev, fileId: "" } : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (recordMutation.isPending || submittingRef.current) return;
    setFormError(null);
    const errors: Record<string, string> = {};

    if (!effectiveClientId) {
      errors.clientId = "Select a client";
    }
    const parsedAmount = parsePaymentAmountInput(amountInput, currency);
    if (!parsedAmount.ok) {
      errors.amountMinor = parsedAmount.message;
    }
    if (!paidOn) {
      errors.paidOn = "Enter the payment date";
    } else if (paidOn > officeToday) {
      errors.paidOn = "Payment date cannot be in the future";
    }
    if (!effectiveMethodId) {
      errors.methodId = "Select an active payment method";
    }

    if (Object.keys(errors).length > 0 || !parsedAmount.ok) {
      setFieldErrors(errors);
      return;
    }

    submittingRef.current = true;
    try {
      const result = await recordMutation.mutateAsync({
        clientId: effectiveClientId,
        idempotencyKey: idempotency.key,
        body: {
          amountMinor: parsedAmount.minor,
          currency: currency as CurrencyCode,
          paidOn,
          methodId: effectiveMethodId,
          ...(selectedFile?.id ? { fileId: selectedFile.id } : {}),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      idempotency.reset();
      showToast(`Recorded payment ${result.payment.number}`, "success");
      resetForm();
      onSuccess?.();
      onClose();
    } catch (err) {
      idempotency.markError();
      const mapped = mapFinancesApiError(err, "Failed to record payment.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    } finally {
      submittingRef.current = false;
    }
  }

  const customerOptions = [
    { value: "", label: customersQuery.isLoading ? "Loading clients..." : "Select a client" },
    ...(customersQuery.data?.items ?? []).map((c) => ({
      value: c.id,
      label: c.name,
    })),
  ];
  const methodOptions = [
    ...(activeMethods.length === 0
      ? [{ value: "", label: methodsQuery.isLoading ? "Loading methods..." : "No active methods" }]
      : []),
    ...activeMethods.map((m) => ({
      value: m.id,
      label: m.name,
    })),
  ];
  const fileOptions = buildLinkedFileOptions(filesQuery.data?.items ?? [], selectedFile);

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Record payment"
      description="Receive a payment from a client and post it to their ledger."
      size="md"
      closeDisabled={recordMutation.isPending}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={recordMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-payment-form"
            variant="primary"
            size="sm"
            loading={recordMutation.isPending}
            disabled={recordMutation.isPending || activeMethods.length === 0}
          >
            Record payment
          </Button>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={(e) => void handleSubmit(e)}>
        <Stack gap="4">
          {formError ? (
            <Alert variant="danger" title="Could not record payment" description={formError} />
          ) : null}
          {!methodsQuery.isLoading && activeMethods.length === 0 ? (
            <Alert
              variant="warning"
              title="No active payment methods"
              description="Enable or add a payment method in Finances configuration before recording a payment."
            />
          ) : null}

          {fixedClient ? (
            <Input label="Client" value={fixedClient.name} disabled />
          ) : (
            <Select
              label="Client"
              value={effectiveClientId}
              options={customerOptions}
              disabled={recordMutation.isPending || customersQuery.isLoading}
              error={fieldErrors.clientId}
              onChange={(e) => setClientId(e.target.value)}
            />
          )}

          {currencyChoice.length > 1 ? (
            <Select
              label="Currency"
              value={currency}
              options={currencyChoice}
              hint="A payment settles only what is owed in the same currency."
              disabled={recordMutation.isPending}
              error={fieldErrors.currency}
              onChange={(e) => setPickedCurrency(e.target.value)}
            />
          ) : null}

          <Grid columns={{ base: 1, sm: 2 }} gap="4">
            <Input
              label={`Amount (${currency})`}
              value={amountInput}
              placeholder="0.00"
              disabled={recordMutation.isPending}
              error={fieldErrors.amountMinor}
              onChange={(e) => setAmountInput(e.target.value)}
            />
            <Input
              label="Paid on"
              type="date"
              max={officeToday}
              value={paidOn}
              disabled={recordMutation.isPending}
              error={fieldErrors.paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </Grid>

          <Grid columns={{ base: 1, sm: 2 }} gap="4">
            <Select
              label="Payment method"
              value={effectiveMethodId}
              options={methodOptions}
              disabled={recordMutation.isPending || activeMethods.length === 0}
              error={fieldErrors.methodId}
              onChange={(e) => setMethodId(e.target.value)}
            />
            <Input
              label="Reference (optional)"
              value={reference}
              placeholder="Receipt or transaction ref"
              maxLength={120}
              disabled={recordMutation.isPending}
              error={fieldErrors.reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Grid>

          {canReadFiles ? (
            <Stack gap="3">
              {filesQuery.isError ? (
                <Alert
                  variant="warning"
                  title="Could not load files"
                  description="You can still record this payment without linking a file."
                  action={
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void filesQuery.refetch()}
                    >
                      Retry
                    </Button>
                  }
                />
              ) : null}
              <Grid columns={{ base: 1, sm: 2 }} gap="4">
                <Input
                  label="Search files (optional)"
                  value={fileSearch}
                  placeholder="Search by file number or title"
                  disabled={recordMutation.isPending}
                  onChange={(e) => setFileSearch(e.target.value)}
                />
                <Select
                  label="Linked file (optional)"
                  value={selectedFile?.id ?? ""}
                  options={fileOptions}
                  disabled={recordMutation.isPending}
                  error={fieldErrors.fileId}
                  onChange={(e) => handleFileIdChange(e.target.value)}
                />
              </Grid>
            </Stack>
          ) : null}

          <Textarea
            label="Note (optional)"
            value={note}
            placeholder="Internal note for this payment"
            maxLength={500}
            rows={2}
            disabled={recordMutation.isPending}
            error={fieldErrors.note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Stack>
      </form>
    </Modal>
  );
}
