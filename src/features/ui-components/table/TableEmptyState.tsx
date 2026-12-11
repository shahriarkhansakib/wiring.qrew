"use client";

import React from "react";
import { Button, EmptyState } from "@/components/ui";

interface TableEmptyStateProps {
  currentTab: "active" | "archived";
  hasAnyFilter: boolean;
  variant?: "plain" | "card";
  onSwitchToActive: () => void;
  onResetFilters: () => void;
}

export function TableEmptyState({
  currentTab,
  hasAnyFilter,
  variant = "plain",
  onSwitchToActive,
  onResetFilters,
}: TableEmptyStateProps) {
  if (currentTab === "archived" && !hasAnyFilter) {
    return (
      <EmptyState
        variant={variant}
        icon="archive"
        title="No archived records"
        description="Records archived from the Active tab will appear here. You can unarchive them anytime."
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            id="btn-switch-to-active"
            onClick={onSwitchToActive}
          >
            Go to Active Clients
          </Button>
        }
      />
    );
  }

  return (
    <EmptyState
      variant={variant}
      icon={null}
      title="No matching records found"
      description="Try clearing cell filters or search queries"
      action={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          id="btn-clear-search-empty"
          onClick={onResetFilters}
        >
          Reset All Filters
        </Button>
      }
    />
  );
}
