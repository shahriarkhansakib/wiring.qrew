"use client";

import React, { useState } from "react";
import { Tabs } from "@/components/ui";
import styles from "../office-views.module.css";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";
import { OfficeExpensesView } from "./OfficeExpensesView";
import { OfficeWalletsView } from "./OfficeWalletsView";
import { useTerms } from "@/lib/terms";

type FinancialsTab = "requisitions" | "expenses" | "wallets";

export function OfficeFinancialsView({
  officeId,
  tenantId,
  initialTab = "requisitions",
}: {
  officeId: string;
  tenantId?: string;
  initialTab?: FinancialsTab;
}) {
  const terms = useTerms();
  const [activeTab, setActiveTab] = useState<FinancialsTab>(initialTab);

  return (
    <div className={styles.page}>
      <Tabs
        ariaLabel={`${terms.Office} financials sections`}
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as FinancialsTab)}
        items={[
          { id: "requisitions", label: "Requisitions" },
          { id: "expenses", label: "Expenses" },
          { id: "wallets", label: "Wallets" },
        ]}
      />
      {activeTab === "requisitions" ? (
        <OfficeRequisitionsView officeId={officeId} tenantId={tenantId} />
      ) : null}
      {activeTab === "expenses" ? (
        <OfficeExpensesView officeId={officeId} tenantId={tenantId} />
      ) : null}
      {activeTab === "wallets" ? (
        <OfficeWalletsView officeId={officeId} tenantId={tenantId} />
      ) : null}
    </div>
  );
}
