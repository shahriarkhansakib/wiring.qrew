"use client";

import { useState, type FormEvent } from "react";
import { useApproveOfficeRequisition } from "@/api";
import type { CurrencyCode, RequisitionDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { extractApiErrors } from "../office-ui-helpers";

/** Approving more than was asked asks once per amount, whatever the office's switches say. */
export function needsAboveRequestConfirm(
  target: Pick<RequisitionDto, "requestedAmountMinor">,
  approvedAmountMinor: number | undefined,
  confirmedMinor: number | null
): boolean {
  return (
    approvedAmountMinor !== undefined &&
    approvedAmountMinor > target.requestedAmountMinor &&
    approvedAmountMinor !== confirmedMinor
  );
}

/** The approve dialog's state and submit. `modalProps` go straight to `ApproveRequisitionModal`. */
export function useApproveRequisition({
  tenantId,
  officeId,
  officeCurrency,
  currencyReady,
  onActionError,
}: {
  tenantId: string;
  officeId: string;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  onActionError: (message: string | null) => void;
}) {
  const mutation = useApproveOfficeRequisition(tenantId, officeId);
  const [target, setTarget] = useState<RequisitionDto | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [aboveRequestMinor, setAboveRequestMinor] = useState<number | null>(null);

  const open = (row: RequisitionDto) => {
    setTarget(row);
    setAmountInput("");
    setNote("");
    setAmountError(null);
    setAboveRequestMinor(null);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setAmountError(null);
    onActionError(null);

    let approvedAmountMinor: number | undefined;
    if (amountInput.trim()) {
      if (!currencyReady || !officeCurrency) return;
      const parsed = parseMajorInput(amountInput, officeCurrency, { noun: "amount" });
      if (!parsed.ok || parsed.minor <= 0) {
        setAmountError(!parsed.ok ? parsed.message : "Amount must be greater than 0");
        return;
      }
      approvedAmountMinor = parsed.minor;
    }
    if (needsAboveRequestConfirm(target, approvedAmountMinor, aboveRequestMinor)) {
      setAboveRequestMinor(approvedAmountMinor ?? null);
      return;
    }

    try {
      await mutation.mutateAsync({
        requisitionId: target.id,
        body: {
          ...(approvedAmountMinor !== undefined ? { approvedAmountMinor } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      setTarget(null);
    } catch (err) {
      onActionError(extractApiErrors(err).formError ?? "Approval failed.");
    }
  };

  return {
    open,
    isPending: mutation.isPending,
    modalProps: {
      target,
      officeCurrency,
      currencyReady,
      approvedAmountInput: amountInput,
      onApprovedAmountChange: (value: string) => {
        setAmountInput(value);
        setAboveRequestMinor(null);
      },
      aboveRequestMinor,
      note,
      onNoteChange: setNote,
      amountError,
      approveError: mutation.error,
      onClose: () => setTarget(null),
      onSubmit: (e: FormEvent) => void onSubmit(e),
      isPending: mutation.isPending,
    },
  };
}
