"use client";

import React, { useMemo, useState } from "react";
import { useCan } from "@/components/providers/AccessProvider";
import { Alert, Tabs } from "@/components/ui";
import { useTerms } from "@/lib/terms";
import styles from "../office-views.module.css";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";
import { OfficeExpensesView } from "./OfficeExpensesView";
import { OfficeWalletsView } from "./OfficeWalletsView";

type FinancialsTab = "requisitions" | "expenses" | "wallets";

export function OfficeFinancialsView({
  tenantId,
  officeId,
  initialTab = "requisitions",
}: {
  tenantId: string;
  officeId: string;
  initialTab?: FinancialsTab;
}) {
  const terms = useTerms();
  const scope = useMemo(() => ({ type: "office" as const, tenantId, officeId }), [tenantId, officeId]);

  const canRequisitions = useCan("office.requisition.read", scope, { requiredModule: "wallets" }).allowed;
  const canExpenses = useCan("office.expense.read", scope, { requiredModule: "expenses" }).allowed;
  const canWallets = useCan("office.wallet.read", scope, { requiredModule: "wallets" }).allowed;

  const items = useMemo(() => {
    const tabs: Array<{ id: FinancialsTab; label: string }> = [];
    if (canRequisitions) tabs.push({ id: "requisitions", label: "Requisitions" });
    if (canExpenses) tabs.push({ id: "expenses", label: "Expenses" });
    if (canWallets) tabs.push({ id: "wallets", label: "Wallets" });
    return tabs;
  }, [canRequisitions, canExpenses, canWallets]);

  const [selectedTab, setSelectedTab] = useState<FinancialsTab>(initialTab);
  const activeTab = items.some((item) => item.id === selectedTab)
    ? selectedTab
    : (items[0]?.id ?? "requisitions");

  if (items.length === 0) {
    return (
      <div className={styles.page}>
        <Alert
          variant="danger"
          title="Access restricted"
          description={`You do not have permission to view ${terms.office} financials.`}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Tabs
        ariaLabel={`${terms.Office} financials sections`}
        activeId={activeTab}
        onChange={(id) => setSelectedTab(id as FinancialsTab)}
        items={items}
      />
      {activeTab === "requisitions" && canRequisitions ? (
        <OfficeRequisitionsView tenantId={tenantId} officeId={officeId} />
      ) : null}
      {activeTab === "expenses" && canExpenses ? (
        <OfficeExpensesView tenantId={tenantId} officeId={officeId} />
      ) : null}
      {activeTab === "wallets" && canWallets ? (
        <OfficeWalletsView tenantId={tenantId} officeId={officeId} />
      ) : null}
    </div>
  );
}
