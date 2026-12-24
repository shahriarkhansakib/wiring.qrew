"use client";

import { useState, type FormEvent } from "react";
import { useApproveOfficeRequisition } from "@/api";
import type { CurrencyCode, RequisitionDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { extractApiErrors } from "../office-ui-helpers";

/** A second press this soon is a double click, not an answer. */
const DOUBLE_CLICK_MS = 700;

export interface AboveRequestQuestion {
  readonly minor: number;
  readonly askedAt: number;
}

type ApprovalStep =
  | { readonly step: "error"; readonly message: string }
  | { readonly step: "ask"; readonly question: AboveRequestQuestion }
  | { readonly step: "send"; readonly approvedAmountMinor: number | undefined };

/**
 * What pressing "approve" does. More than was asked is asked about once per amount, whatever the
 * office's switches say; an empty amount approves what was requested.
 */
export function nextApprovalStep({
  target,
  amountInput,
  currency,
  question,
  now,
}: {
  target: Pick<RequisitionDto, "requestedAmountMinor">;
  amountInput: string;
  currency: CurrencyCode;
  question: AboveRequestQuestion | null;
  now: number;
}): ApprovalStep {
  if (!amountInput.trim()) return { step: "send", approvedAmountMinor: undefined };
  const parsed = parseMajorInput(amountInput, currency, { noun: "amount" });
  if (!parsed.ok) return { step: "error", message: parsed.message };
  const { minor } = parsed;
  if (minor <= 0) return { step: "error", message: "Amount must be greater than 0" };
  if (minor > target.requestedAmountMinor) {
    if (question?.minor !== minor) return { step: "ask", question: { minor, askedAt: now } };
    if (now - question.askedAt < DOUBLE_CLICK_MS) return { step: "ask", question };
  }
  return { step: "send", approvedAmountMinor: minor };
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
  const [question, setQuestion] = useState<AboveRequestQuestion | null>(null);

  const open = (row: RequisitionDto) => {
    setTarget(row);
    setAmountInput("");
    setNote("");
    setAmountError(null);
    setQuestion(null);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target || !currencyReady || !officeCurrency) return;
    setAmountError(null);
    onActionError(null);

    const next = nextApprovalStep({
      target,
      amountInput,
      currency: officeCurrency,
      question,
      now: Date.now(),
    });
    if (next.step === "error") {
      setAmountError(next.message);
      return;
    }
    if (next.step === "ask") {
      setQuestion(next.question);
      return;
    }
    const { approvedAmountMinor } = next;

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
        setQuestion(null);
      },
      aboveRequestMinor: question?.minor ?? null,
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
