"use client";

import React from "react";
import { Alert, Button, Input, Modal, Select, Textarea } from "@/components/ui";
import type { CurrencyCode, OfficeAssignmentDto, SettlementKind, WalletDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";

interface CreateWalletModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  ownerMembershipId: string;
  onOwnerChange: (val: string) => void;
  name: string;
  onNameChange: (val: string) => void;
  members: readonly OfficeAssignmentDto[];
  existingOwnerIds: ReadonlySet<string>;
  createError: unknown;
  isPending: boolean;
}

export function CreateWalletModal({
  open,
  onClose,
  onSubmit,
  ownerMembershipId,
  onOwnerChange,
  name,
  onNameChange,
  members,
  existingOwnerIds,
  createError,
  isPending,
}: CreateWalletModalProps) {
  const terms = useTerms();
  const err = extractApiErrors(createError);
  const eligible = members.filter(
    (m) => m.status === "active" && !existingOwnerIds.has(m.membershipId.toLowerCase())
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Staff Wallet"
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-wallet-form"
            variant="primary"
            disabled={!ownerMembershipId}
            loading={isPending}
          >
            Create Wallet
          </Button>
        </div>
      }
    >
      <form id="create-wallet-form" className={styles.formGrid} onSubmit={onSubmit}>
        {err.formError ? (
          <Alert variant="danger" title="Creation failed" description={err.formError} />
        ) : null}
        <Select
          label={`Staff ${terms.Member}`}
          required
          value={ownerMembershipId}
          error={err.fieldErrors.ownerMembershipId}
          options={[
            {
              value: "",
              label:
                eligible.length === 0
                  ? `All ${terms.members} have wallets`
                  : `Select ${terms.member}...`,
            },
            ...eligible.map((m) => ({
              value: m.membershipId,
              label: `${m.userName} (${m.userEmail})`,
            })),
          ]}
          onChange={(e) => onOwnerChange(e.target.value)}
        />
        <Input
          label="Wallet Name (Optional)"
          value={name}
          error={err.fieldErrors.name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={`Defaults to ${terms.member} name`}
        />
      </form>
    </Modal>
  );
}

interface SettleWalletModalProps {
  target: WalletDto | null;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  kind: SettlementKind;
  onKindChange: (val: SettlementKind) => void;
  amountInput: string;
  onAmountChange: (val: string) => void;
  note: string;
  onNoteChange: (val: string) => void;
  amountError: string | null;
  settleError: unknown;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}

export function SettleWalletModal({
  target,
  officeCurrency,
  currencyReady,
  kind,
  onKindChange,
  amountInput,
  onAmountChange,
  note,
  onNoteChange,
  amountError,
  settleError,
  onClose,
  onSubmit,
  isPending,
}: SettleWalletModalProps) {
  const terms = useTerms();
  const err = extractApiErrors(settleError);

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      closeDisabled={isPending}
      title={`Settle Wallet — ${target?.name ?? ""}`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="settle-wallet-form"
            variant="primary"
            disabled={!currencyReady || isPending}
            loading={isPending}
          >
            Record Settlement
          </Button>
        </div>
      }
    >
      <form id="settle-wallet-form" className={styles.formGrid} onSubmit={onSubmit}>
        {err.formError ? (
          <Alert variant="danger" title="Settlement failed" description={err.formError} />
        ) : null}
        {target ? (
          <p className={styles.muted}>
            Current balance: {formatMoneyOrNeutral(target.balanceMinor, officeCurrency)}
          </p>
        ) : null}
        <Select
          label="Settlement Type"
          required
          disabled={isPending}
          value={kind}
          error={err.fieldErrors.kind}
          options={[
            { value: "return", label: "Return (staff hands cash back — debits wallet)" },
            {
              value: "reimbursement",
              label: `Reimbursement (${terms.office} pays staff — credits wallet)`,
            },
          ]}
          onChange={(e) => onKindChange(e.target.value as SettlementKind)}
        />
        <Input
          label={officeCurrency ? `Amount (${officeCurrency})` : "Amount"}
          required
          disabled={!currencyReady || isPending}
          value={amountInput}
          error={amountError ?? err.fieldErrors.amountMinor}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder="100.00"
        />
        <Textarea
          label="Note (Optional)"
          disabled={isPending}
          value={note}
          error={err.fieldErrors.note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Settlement reference or note"
        />
      </form>
    </Modal>
  );
}

interface AdjustWalletModalProps {
  target: WalletDto | null;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  direction: "credit" | "debit";
  onDirectionChange: (val: "credit" | "debit") => void;
  amountInput: string;
  onAmountChange: (val: string) => void;
  reason: string;
  onReasonChange: (val: string) => void;
  amountError: string | null;
  adjustError: unknown;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}

export function AdjustWalletModal({
  target,
  officeCurrency,
  currencyReady,
  direction,
  onDirectionChange,
  amountInput,
  onAmountChange,
  reason,
  onReasonChange,
  amountError,
  adjustError,
  onClose,
  onSubmit,
  isPending,
}: AdjustWalletModalProps) {
  const err = extractApiErrors(adjustError);

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      closeDisabled={isPending}
      title={`Adjust Wallet — ${target?.name ?? ""}`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="adjust-wallet-form"
            variant="primary"
            disabled={!currencyReady || !reason.trim() || isPending}
            loading={isPending}
          >
            Apply Adjustment
          </Button>
        </div>
      }
    >
      <form id="adjust-wallet-form" className={styles.formGrid} onSubmit={onSubmit}>
        {err.formError ? (
          <Alert variant="danger" title="Adjustment failed" description={err.formError} />
        ) : null}
        <Select
          label="Adjustment Direction"
          required
          disabled={isPending}
          value={direction}
          options={[
            { value: "credit", label: "Credit (+)" },
            { value: "debit", label: "Debit (-)" },
          ]}
          onChange={(e) => onDirectionChange(e.target.value as "credit" | "debit")}
        />
        <Input
          label={officeCurrency ? `Amount (${officeCurrency})` : "Amount"}
          required
          disabled={!currencyReady || isPending}
          value={amountInput}
          error={amountError ?? err.fieldErrors.amountMinor}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder="25.00"
        />
        <Textarea
          label="Reason"
          required
          disabled={isPending}
          value={reason}
          error={err.fieldErrors.reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Explain the manual ledger correction"
        />
      </form>
    </Modal>
  );
}
