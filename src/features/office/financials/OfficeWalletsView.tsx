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
  useServerTable,
  type DataTableColumn,
} from "@/components/ui";
import type {
  AdjustWalletRequest,
  CurrencyCode,
  SettleWalletRequest,
  SettlementKind,
  WalletDto,
} from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { useSubmitOnce } from "@/lib/use-submit-once";
import { OfficeQueryErrorAlert, ServerPaginationBar } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { buildWalletColumns, WALLET_LIST } from "./office-wallet-columns";
import {
  AdjustWalletModal,
  CreateWalletModal,
  SettleWalletModal,
} from "./OfficeWalletModals";
import { MyWalletSection } from "./MyWalletSection";
import { OfficeWalletStatementDrawer, WalletStatementTable } from "./OfficeWalletStatementDrawer";

const PAGE_SIZE = 25;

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
  const canSeeEveryone = useCan("office.wallet.read_all", scope).allowed;
  const canCreate = useCan("office.wallet.create", scope).allowed;
  const canSettle = useCan("office.wallet.settle", scope).allowed;
  const canAdjust = useCan("office.wallet.adjust", scope).allowed;

  const list = useServerTable(WALLET_LIST);
  const [statementPage, setStatementPage] = useState(1);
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

  const settleOnce = useSubmitOnce(Boolean(settleTarget));
  const adjustOnce = useSubmitOnce(Boolean(adjustTarget));

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const walletsQuery = useOfficeWallets(
    tenantId,
    officeId,
    { ...list.query, pageSize: PAGE_SIZE },
    { enabled: canRead }
  );
  // Not the list above: a search there hides people who already have a wallet.
  const ownersQuery = useOfficeWallets(
    tenantId,
    officeId,
    { pageSize: 100 },
    { enabled: canCreate && createOpen }
  );
  const membersQuery = useOfficeMembers(tenantId, officeId);
  // Without the "everyone" permission the list holds the person's own wallet, or nothing.
  const myWallet = canSeeEveryone ? null : (walletsQuery.data?.items[0] ?? null);
  const statementWallet = canSeeEveryone ? selectedWallet : myWallet;
  const statementQuery = useOfficeWalletStatement(
    tenantId,
    officeId,
    statementWallet?.id ?? "",
    { page: statementPage, pageSize: PAGE_SIZE },
    { enabled: canRead && Boolean(statementWallet) }
  );

  const createMutation = useCreateOfficeWallet(tenantId, officeId);
  const settleMutation = useSettleOfficeWallet(tenantId, officeId);
  const adjustMutation = useAdjustOfficeWallet(tenantId, officeId);

  const officeCurrency = settingsQuery.data?.currency as CurrencyCode | undefined;
  const currencyReady = Boolean(officeCurrency) && !settingsQuery.isError;

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of membersQuery.data ?? []) {
      map.set(m.membershipId.toLowerCase(), m.userName);
      if (m.userId) map.set(m.userId.toLowerCase(), m.userName);
    }
    return map;
  }, [membersQuery.data]);

  const existingOwnerIds = useMemo(
    () => new Set((ownersQuery.data?.items ?? []).map((w) => w.ownerMembershipId.toLowerCase())),
    [ownersQuery.data]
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
    if (settleMutation.isPending) return;
    if (!settleTarget || !currencyReady || !officeCurrency) return;
    setSettleAmountError(null);
    const parsed = parseMajorInput(settleAmountInput, officeCurrency, { noun: "amount" });
    if (!parsed.ok) {
      setSettleAmountError(parsed.message);
      return;
    }
    if (parsed.minor <= 0) {
      setSettleAmountError("Amount must be greater than 0");
      return;
    }
    const walletId = settleTarget.id;
    const body: SettleWalletRequest = {
      kind: settleKind,
      amountMinor: parsed.minor,
      ...(settleNote.trim() ? { note: settleNote.trim() } : {}),
    };
    try {
      const settled = await settleOnce({ walletId, body }, (idempotencyKey) =>
        settleMutation.mutateAsync({ walletId, idempotencyKey, body })
      );
      if (!settled) return;
      setSettleTarget(null);
      setSettleAmountInput("");
      setSettleNote("");
    } catch {
      // surfaced via settleMutation.error
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjustMutation.isPending) return;
    if (!adjustTarget || !currencyReady || !officeCurrency) return;
    setAdjustAmountError(null);
    const parsed = parseMajorInput(adjustAmountInput, officeCurrency, { noun: "amount" });
    if (!parsed.ok) {
      setAdjustAmountError(parsed.message);
      return;
    }
    if (parsed.minor <= 0) {
      setAdjustAmountError("Amount must be greater than 0");
      return;
    }
    const walletId = adjustTarget.id;
    const body: AdjustWalletRequest = {
      amountMinor: adjustDirection === "debit" ? -parsed.minor : parsed.minor,
      reason: adjustReason.trim(),
    };
    try {
      const adjusted = await adjustOnce({ walletId, body }, (idempotencyKey) =>
        adjustMutation.mutateAsync({ walletId, idempotencyKey, body })
      );
      if (!adjusted) return;
      setAdjustTarget(null);
      setAdjustAmountInput("");
      setAdjustReason("");
    } catch {
      // surfaced via adjustMutation.error
    }
  };

  const openSettle = (row: WalletDto) => {
    setSettleTarget(row);
    setSettleKind("return");
    setSettleAmountInput("");
    setSettleNote("");
    setSettleAmountError(null);
  };
  const openAdjust = (row: WalletDto) => {
    setAdjustTarget(row);
    setAdjustDirection("credit");
    setAdjustAmountInput("");
    setAdjustReason("");
    setAdjustAmountError(null);
  };

  const walletColumns: DataTableColumn<WalletDto>[] = buildWalletColumns({
    officeCurrency,
    currencyReady,
    memberNameById,
    canSettle,
    canAdjust,
    onOpenStatement: (row) => {
      setSelectedWallet(row);
      setStatementPage(1);
    },
    onOpenSettle: openSettle,
    onOpenAdjust: openAdjust,
  });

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

  const balanceMinor = statementQuery.data?.balanceMinor ?? statementWallet?.balanceMinor ?? 0;
  const statement = {
    officeCurrency,
    items: statementQuery.data?.items ?? [],
    meta: statementQuery.data?.meta,
    page: statementPage,
    onPageChange: setStatementPage,
    isPending: statementQuery.isPending,
    isError: statementQuery.isError,
    error: statementQuery.error,
    onRetry: () => void statementQuery.refetch(),
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>{canSeeEveryone ? "Staff Wallets" : "My Wallet"}</h1>
            {officeCurrency ? <Badge variant="mono">{officeCurrency}</Badge> : null}
          </div>
          <p className={styles.subtitle}>
            {canSeeEveryone
              ? "Track wallet balances, settlements, and immutable ledger entries. Negative balances indicate expenses exceeding disbursements."
              : "What you were given, spent and returned."}
          </p>
        </div>
        {canCreate ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            Create Wallet
          </Button>
        ) : null}
      </div>

      {settingsQuery.isError ? (
        <Alert
          variant="info"
          title="Currency settings unavailable"
          description={`Configure commerce settings for this ${terms.office} before settling or adjusting monetary amounts.`}
        />
      ) : null}

      {walletsQuery.isError && !canSeeEveryone ? (
        <OfficeQueryErrorAlert error={walletsQuery.error} onRetry={() => walletsQuery.refetch()} />
      ) : !canSeeEveryone ? (
        <MyWalletSection
          wallet={myWallet}
          isPending={walletsQuery.isPending}
          officeCurrency={officeCurrency}
          currencyReady={currencyReady}
          balanceMinor={balanceMinor}
          canSettle={canSettle}
          canAdjust={canAdjust}
          onOpenSettle={openSettle}
          onOpenAdjust={openAdjust}
        >
          <WalletStatementTable {...statement} />
        </MyWalletSection>
      ) : (
        <>
          <DataTable
            ariaLabel={`${terms.Office} wallets`}
            enableToolbar
            server={list.server}
            totalItems={walletsQuery.data?.meta.totalItems}
            error={
              walletsQuery.isError ? (
                <OfficeQueryErrorAlert
                  error={walletsQuery.error}
                  onRetry={() => walletsQuery.refetch()}
                />
              ) : undefined
            }
            searchPlaceholder="Search wallet name"
            columns={walletColumns}
            rows={walletsQuery.data?.items ?? []}
            rowKey={(row) => row.id}
            isLoading={walletsQuery.isPending}
            emptyTitle="No staff wallets"
            emptyDescription={`Wallets open automatically on first requisition or expense for ${terms.office} ${terms.members}.`}
          />
          <ServerPaginationBar
            meta={walletsQuery.data?.meta}
            page={list.page}
            onPageChange={list.setPage}
            itemLabel="wallets"
          />
        </>
      )}

      <OfficeWalletStatementDrawer
        {...statement}
        selectedWallet={canSeeEveryone ? selectedWallet : null}
        balanceMinor={balanceMinor}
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
        currencyReady={currencyReady}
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
        currencyReady={currencyReady}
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
