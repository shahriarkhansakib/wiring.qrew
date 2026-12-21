"use client";

import React, { useMemo, useState } from "react";
import {
  useAdjustOfficeWallet,
  useCommerceOfficeSettings,
  useCreateOfficeWallet,
  useOfficeMembers,
  useOfficeWalletStatement,
  useOfficeWallets,
  useSettleOfficeWallet,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, SettlementKind, WalletDto } from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import {
  AdjustWalletModal,
  CreateWalletModal,
  SettleWalletModal,
} from "./OfficeWalletModals";
import { OfficeWalletStatementDrawer } from "./OfficeWalletStatementDrawer";

export function OfficeWalletsView({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const terms = useTerms();
  const scope = useMemo(() => ({ type: "office" as const, tenantId, officeId }), [tenantId, officeId]);

  const canRead = useCan("office.wallet.read", scope).allowed;
  const canCreate = useCan("office.wallet.create", scope).allowed;
  const canSettle = useCan("office.wallet.settle", scope).allowed;
  const canAdjust = useCan("office.wallet.adjust", scope).allowed;

  const [selectedWallet, setSelectedWallet] = useState<WalletDto | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [ownerMembershipId, setOwnerMembershipId] = useState("");
  const [walletName, setWalletName] = useState("");

  const [settleTarget, setSettleTarget] = useState<WalletDto | null>(null);
  const [settleKind, setSettleKind] = useState<SettlementKind>("return");
  const [settleAmountInput, setSettleAmountInput] = useState("");
  const [settleNote, setSettleNote] = useState("");
  const [settleAmountError, setSettleAmountError] = useState<string | null>(null);

  const [adjustTarget, setAdjustTarget] = useState<WalletDto | null>(null);
  const [adjustDirection, setAdjustDirection] = useState<"credit" | "debit">("credit");
  const [adjustAmountInput, setAdjustAmountInput] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustAmountError, setAdjustAmountError] = useState<string | null>(null);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const walletsQuery = useOfficeWallets(tenantId, officeId, {}, { enabled: canRead });
  const membersQuery = useOfficeMembers(tenantId, officeId);
  const statementQuery = useOfficeWalletStatement(
    tenantId,
    officeId,
    selectedWallet?.id ?? "",
    {},
    { enabled: canRead && Boolean(selectedWallet) }
  );

  const createMutation = useCreateOfficeWallet(tenantId, officeId);
  const settleMutation = useSettleOfficeWallet(tenantId, officeId);
  const adjustMutation = useAdjustOfficeWallet(tenantId, officeId);

  const officeCurrency: CurrencyCode = (settingsQuery.data?.currency as CurrencyCode) ?? "USD";

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of membersQuery.data ?? []) {
      map.set(m.membershipId.toLowerCase(), m.userName);
      if (m.userId) map.set(m.userId.toLowerCase(), m.userName);
    }
    return map;
  }, [membersQuery.data]);

  const existingOwnerIds = useMemo(
    () => new Set((walletsQuery.data?.items ?? []).map((w) => w.ownerMembershipId.toLowerCase())),
    [walletsQuery.data]
  );

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerMembershipId) return;
    try {
      await createMutation.mutateAsync({
        ownerMembershipId,
        ...(walletName.trim() ? { name: walletName.trim() } : {}),
      });
      setOwnerMembershipId("");
      setWalletName("");
      setCreateOpen(false);
    } catch {
      // surfaced via createMutation.error
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    setSettleAmountError(null);
    const parsed = parseMajorInput(settleAmountInput, officeCurrency);
    if (!parsed.ok || parsed.minor <= 0) {
      setSettleAmountError("Enter a valid positive amount.");
      return;
    }
    try {
      await settleMutation.mutateAsync({
        walletId: settleTarget.id,
        body: {
          kind: settleKind,
          amountMinor: parsed.minor,
          ...(settleNote.trim() ? { note: settleNote.trim() } : {}),
        },
      });
      setSettleTarget(null);
      setSettleAmountInput("");
      setSettleNote("");
    } catch {
      // surfaced via settleMutation.error
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjustAmountError(null);
    const parsed = parseMajorInput(adjustAmountInput, officeCurrency);
    if (!parsed.ok || parsed.minor <= 0) {
      setAdjustAmountError("Enter a valid positive amount.");
      return;
    }
    const signedMinor = adjustDirection === "debit" ? -parsed.minor : parsed.minor;
    try {
      await adjustMutation.mutateAsync({
        walletId: adjustTarget.id,
        body: {
          amountMinor: signedMinor,
          reason: adjustReason.trim(),
        },
      });
      setAdjustTarget(null);
      setAdjustAmountInput("");
      setAdjustReason("");
    } catch {
      // surfaced via adjustMutation.error
    }
  };

  const walletColumns: DataTableColumn<WalletDto>[] = [
    {
      key: "name",
      header: "Wallet",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        `${row.name} ${memberNameById.get(row.ownerMembershipId.toLowerCase()) ?? ""}`,
      sortValue: (row) => row.name,
      render: (row, ctx) => {
        const ownerName = memberNameById.get(row.ownerMembershipId.toLowerCase());
        return (
          <div>
            <div>{ctx.highlight(row.name)}</div>
            {ownerName && ownerName !== row.name ? (
              <div className={styles.muted}>{ctx.highlight(ownerName)}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "balanceMinor",
      header: "Balance",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.balanceMinor, officeCurrency),
      sortValue: (row) => row.balanceMinor,
      render: (row, ctx) => (
        <span className={row.balanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {ctx.highlight(formatMoney(row.balanceMinor, officeCurrency))}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      sortable: true,
      sortValue: (row) => row.createdAt,
      render: (row) => <span className={styles.mono}>{row.createdAt.slice(0, 10)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          <Button size="sm" variant="secondary" onClick={() => setSelectedWallet(row)}>
            Statement
          </Button>
          {canSettle ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSettleTarget(row);
                setSettleKind("return");
                setSettleAmountInput("");
                setSettleNote("");
                setSettleAmountError(null);
              }}
            >
              Settle
            </Button>
          ) : null}
          {canAdjust ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setAdjustTarget(row);
                setAdjustDirection("credit");
                setAdjustAmountInput("");
                setAdjustReason("");
                setAdjustAmountError(null);
              }}
            >
              Adjust
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  if (!canRead) {
    return (
      <div className={styles.page}>
        <Alert
          variant="danger"
          title="Access restricted"
          description={`You do not have permission to view ${terms.office} wallets.`}
        />
      </div>
    );
  }

  const drawerBalance = statementQuery.data?.balanceMinor ?? selectedWallet?.balanceMinor ?? 0;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Staff Wallets</h1>
            <Badge variant="mono">{officeCurrency}</Badge>
          </div>
          <p className={styles.subtitle}>
            Track wallet balances, settlements, and immutable ledger entries. Negative balances
            indicate expenses exceeding disbursements.
          </p>
        </div>
        {canCreate ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            Create Wallet
          </Button>
        ) : null}
      </div>

      {walletsQuery.isError ? (
        <OfficeQueryErrorAlert error={walletsQuery.error} onRetry={() => walletsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} wallets`}
          enableToolbar
          searchPlaceholder="Search staff wallets..."
          columns={walletColumns}
          rows={walletsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={walletsQuery.isPending}
          emptyTitle="No staff wallets"
          emptyDescription={`Wallets open automatically on first requisition or expense for ${terms.office} ${terms.members}.`}
        />
      )}

      <OfficeWalletStatementDrawer
        selectedWallet={selectedWallet}
        officeCurrency={officeCurrency}
        balanceMinor={drawerBalance}
        items={statementQuery.data?.items ?? []}
        isPending={statementQuery.isPending}
        isError={statementQuery.isError}
        error={statementQuery.error}
        onRetry={() => statementQuery.refetch()}
        onClose={() => setSelectedWallet(null)}
      />

      {canCreate ? (
        <CreateWalletModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreateWallet}
          ownerMembershipId={ownerMembershipId}
          onOwnerChange={setOwnerMembershipId}
          name={walletName}
          onNameChange={setWalletName}
          members={membersQuery.data ?? []}
          existingOwnerIds={existingOwnerIds}
          createError={createMutation.error}
          isPending={createMutation.isPending}
        />
      ) : null}

      <SettleWalletModal
        target={settleTarget}
        officeCurrency={officeCurrency}
        kind={settleKind}
        onKindChange={setSettleKind}
        amountInput={settleAmountInput}
        onAmountChange={setSettleAmountInput}
        note={settleNote}
        onNoteChange={setSettleNote}
        amountError={settleAmountError}
        settleError={settleMutation.error}
        onClose={() => setSettleTarget(null)}
        onSubmit={handleSettle}
        isPending={settleMutation.isPending}
      />

      <AdjustWalletModal
        target={adjustTarget}
        officeCurrency={officeCurrency}
        direction={adjustDirection}
        onDirectionChange={setAdjustDirection}
        amountInput={adjustAmountInput}
        onAmountChange={setAdjustAmountInput}
        reason={adjustReason}
        onReasonChange={setAdjustReason}
        amountError={adjustAmountError}
        adjustError={adjustMutation.error}
        onClose={() => setAdjustTarget(null)}
        onSubmit={handleAdjust}
        isPending={adjustMutation.isPending}
      />
    </div>
  );
}
