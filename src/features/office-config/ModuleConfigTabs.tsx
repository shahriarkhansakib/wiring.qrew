"use client";

import React from "react";
import { Tabs } from "@/components/ui";

export type ModuleConfigTab = "general" | "status" | "payment-methods" | "stages" | "setup";

interface ModuleConfigTabsProps {
  readonly moduleName: string;
  readonly activeTab: ModuleConfigTab;
  readonly onChange: (tab: ModuleConfigTab) => void;
  /** The module's own tab next to "Labels & Settings"; no tabs without one. */
  readonly second?: { readonly id: ModuleConfigTab; readonly label: string };
}

export function ModuleConfigTabs({ moduleName, activeTab, onChange, second }: ModuleConfigTabsProps) {
  if (!second) return null;
  return (
    <Tabs
      ariaLabel={`${moduleName} configuration sections`}
      activeId={activeTab === second.id ? second.id : "general"}
      onChange={(id) => onChange(id === second.id ? second.id : "general")}
      items={[{ id: "general", label: "Labels & Settings" }, second]}
    />
  );
}
