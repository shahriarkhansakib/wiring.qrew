"use client";

import React, { useState } from "react";
import { useOfficeInvoiceTemplateResources } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, QrewIcon } from "@/components/ui";
import type { EvaluatedToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, PremadeDeliverable } from "@/lib/types";
import { cloneTemplate } from "./header-grid";
import { AddConstantModalContent } from "./TemplateFormulaModals";
import { TokenPoolCatalogTab } from "./TokenPoolCatalogTab";
import { TokenPoolTokensTab } from "./TokenPoolTokensTab";
import styles from "./TokenPoolSidebar.module.css";

export type SidebarTabId = "tokens" | "catalog" | "files";

interface TokenPoolSidebarProps {
  officeId: string;
  tenantId: string;
  template: InvoiceTemplate;
  evaluatedTokens: Map<string, EvaluatedToken>;
  sidebarOpen: boolean;
  onCloseSidebar: () => void;
  onInsertToken: (token: string) => void;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onDragPremadeStart: (item: PremadeDeliverable | null) => void;
}

export function TokenPoolSidebar({
  officeId,
  template,
  evaluatedTokens,
  sidebarOpen,
  onCloseSidebar,
  onInsertToken,
  onChangeTemplate,
  onDragPremadeStart,
}: TokenPoolSidebarProps) {
  const { showToast, openModal, closeModal } = useUiFeedback();
  const [activeTab, setActiveTab] = useState<SidebarTabId>("tokens");

  const resourcesQuery = useOfficeInvoiceTemplateResources(officeId);
  const catalog = resourcesQuery.data?.catalog ?? [];
  const operationalFiles = resourcesQuery.data?.operationalFiles ?? [];

  const handleOpenAddConstant = (scope: "Global" | "Template") => {
    openModal({
      title: `Add ${scope} Constant`,
      content: (
        <AddConstantModalContent
          scopeLabel={scope}
          defaultValue={scope === "Global" ? "100" : "50"}
          onCancel={closeModal}
          onSave={(token, value) => {
            const next = cloneTemplate(template);
            if (scope === "Global") {
              if (!next.globalConstants) next.globalConstants = {};
              next.globalConstants[token] = value;
            } else {
              if (!next.localConstants) next.localConstants = {};
              next.localConstants[token] = value;
            }
            onChangeTemplate(next);
            closeModal();
            showToast(`${scope} Constant "${token} = ${value}" added.`, "success");
          }}
        />
      ),
    });
  };

  return (
    <aside
      className={`${styles.sidebar} ${sidebarOpen ? "" : styles.collapsed}`.trim()}
      id="docked-token-pool"
    >
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <span># Token Pool</span>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            id="btn-close-sidebar"
            className={styles.closeBtn}
            title="Close Sidebar"
            aria-label="Close Sidebar"
            onClick={onCloseSidebar}
          >
            <QrewIcon name="close" size={14} />
          </Button>
        </div>

        <div className={styles.tabsTrack}>
          <Button
            size="sm"
            variant="ghost"
            className={`${styles.tabBtn} ${activeTab === "tokens" ? styles.tabBtnActive : ""}`.trim()}
            onClick={() => setActiveTab("tokens")}
          >
            Tokens
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={`${styles.tabBtn} ${activeTab === "catalog" ? styles.tabBtnActive : ""}`.trim()}
            onClick={() => setActiveTab("catalog")}
          >
            Catalog
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={`${styles.tabBtn} ${activeTab === "files" ? styles.tabBtnActive : ""}`.trim()}
            onClick={() => setActiveTab("files")}
          >
            Projects
          </Button>
        </div>
      </div>

      <div className={styles.body}>
        {activeTab === "tokens" ? (
          <TokenPoolTokensTab
            template={template}
            evaluatedTokens={evaluatedTokens}
            onInsertToken={onInsertToken}
            onAddConstant={handleOpenAddConstant}
          />
        ) : (
          <TokenPoolCatalogTab
            mode={activeTab}
            template={template}
            catalog={catalog}
            operationalFiles={operationalFiles}
            isLoading={resourcesQuery.isLoading}
            isError={resourcesQuery.isError}
            error={resourcesQuery.error}
            onRetry={() => void resourcesQuery.refetch()}
            onDragPremadeStart={onDragPremadeStart}
            onApplyFile={(next, title) => {
              onChangeTemplate(next);
              showToast(`Applied header details from ${title}!`, "success");
            }}
          />
        )}
      </div>
    </aside>
  );
}
