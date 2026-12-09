"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { isApiError, usePermissionCatalog } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  Stack,
  Tabs,
} from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type {
  PermissionAccessType,
  PermissionCatalogItemDto,
  PermissionScopeId,
} from "@/contracts";
import { PermissionCatalogCategorySection } from "./PermissionCatalogCategorySection";
import { PermissionSelectionDock } from "./PermissionSelectionDock";
import {
  ACCESS_GROUP_META,
  buildScopeTabItems,
  countDestructiveSelected,
  countSelectedInPermissions,
  filterScopeCategories,
  getScopePermissions,
} from "./permission-catalog-helpers";
import styles from "./SuperAdminPermissionCatalogView.module.css";

const FILTER_ACTIVE_CLASS: Record<PermissionAccessType, string> = {
  read: styles.filterReadActive,
  write: styles.filterWriteActive,
  danger: styles.filterDangerActive,
};

export function SuperAdminPermissionCatalogView() {
  const { showToast } = useUiFeedback();
  const catalogQuery = usePermissionCatalog();

  const [activeTab, setActiveTab] = useState<PermissionScopeId>("platform");
  const [activeFilters, setActiveFilters] = useState<Set<PermissionAccessType>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const catalog = catalogQuery.data ?? null;
  const scopes = useMemo(() => catalog?.scopes ?? [], [catalog]);
  const totalCatalogItems = useMemo(
    () => scopes.reduce((sum, scope) => sum + getScopePermissions(scope).length, 0),
    [scopes]
  );

  const curTab = useMemo(
    () => scopes.find((s) => s.id === activeTab) ?? scopes[0],
    [scopes, activeTab]
  );

  const visibleCategories = useMemo(
    () => (curTab ? filterScopeCategories(curTab.categories, searchQuery, activeFilters) : []),
    [curTab, searchQuery, activeFilters]
  );

  const allVisiblePerms = useMemo(
    () => visibleCategories.flatMap((c) => c.visiblePerms),
    [visibleCategories]
  );

  const activeTabAllPerms = useMemo(() => getScopePermissions(curTab), [curTab]);
  const activeTabSelectedCount = useMemo(
    () => countSelectedInPermissions(activeTabAllPerms, selectedKeys),
    [activeTabAllPerms, selectedKeys]
  );
  const allVisibleSelected =
    allVisiblePerms.length > 0 && allVisiblePerms.every((p) => selectedKeys.has(p.key));
  const isFiltered = Boolean(searchQuery.trim() || activeFilters.size > 0);

  const destructiveSelectedCount = useMemo(
    () => countDestructiveSelected(scopes, selectedKeys),
    [scopes, selectedKeys]
  );

  const tabItems = useMemo(
    () => buildScopeTabItems(scopes, selectedKeys),
    [scopes, selectedKeys]
  );

  // Keyboard shortcuts: "/" focuses search, "Escape" clears or blurs search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const searchInput = searchWrapRef.current?.querySelector("input") ?? null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "/" && !isInput && searchInput) {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key === "Escape" && searchInput && target === searchInput) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInput.blur();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchQuery]);

  const togglePermission = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleBulk = (
    perms: readonly PermissionCatalogItemDto[],
    select: boolean,
    label: string
  ) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const perm of perms) {
        if (select) next.add(perm.key);
        else next.delete(perm.key);
      }
      return next;
    });
    showToast(`${select ? "Enabled" : "Disabled"} ${perms.length} ${label}`, "info");
  };

  const handleToggleAllVisibleInTab = () => {
    if (!curTab) return;
    const nextSelect = !allVisibleSelected;
    handleToggleBulk(allVisiblePerms, nextSelect, `permissions in ${curTab.name}`);
  };

  const handleClearAll = () => {
    setSelectedKeys(new Set());
    showToast("Permissions cleared", "info");
  };

  const handleCopyKeys = async () => {
    try {
      await navigator.clipboard.writeText([...selectedKeys].join("\n"));
      showToast(`Copied ${selectedKeys.size} permission keys`, "success");
    } catch {
      showToast("Copy failed. Check clipboard permissions.", "danger");
    }
  };

  return (
    <div className={styles.root}>
      <Stack gap="6">
        <PageHeader
          title="Permission Catalog"
          description={
            curTab?.description ??
            "Canonical platform, tenant, and office capability definitions — read-only inspection"
          }
          badge={catalog ? <Badge variant="accent">v{catalog.catalogVersion}</Badge> : undefined}
        />

        {catalogQuery.isPending ? (
          <Stack gap="4" role="status" aria-live="polite" aria-busy="true">
            <Skeleton variant="rect" height="calc(var(--space-16) + var(--space-8))" />
            <Skeleton variant="rect" height="calc(var(--space-16) * 3)" />
            <Skeleton variant="rect" height="calc(var(--space-16) * 3)" />
          </Stack>
        ) : catalogQuery.isError && !catalog ? (
          isApiError(catalogQuery.error) && catalogQuery.error.isForbidden ? (
            <Alert
              variant="warning"
              title="You don't have access to the permission catalog"
              description="Viewing the permission catalog requires the platform:permissions:read permission. Ask a platform owner to grant it."
            />
          ) : (
            <Alert
              variant="danger"
              title="Couldn't load permission catalog"
              description={catalogQuery.error.message}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void catalogQuery.refetch()}
                  loading={catalogQuery.isFetching}
                >
                  Retry
                </Button>
              }
            />
          )
        ) : totalCatalogItems === 0 || !curTab ? (
          <EmptyState
            icon="shield"
            variant="card"
            title="No permissions in the catalog"
            description="No permission definitions were returned by the catalog service."
          />
        ) : (
          <>
            <div className={styles.chrome}>
              <Tabs
                items={tabItems}
                activeId={curTab.id}
                onChange={(id) => setActiveTab(id as PermissionScopeId)}
                ariaLabel="Permission scope"
              />

              <div className={styles.controls}>
                <div ref={searchWrapRef} className={styles.searchWrap}>
                  <Input
                    type="search"
                    placeholder="Search permissions"
                    aria-label="Search permissions"
                    autoComplete="off"
                    leftIcon={<QrewIcon name="search" size={14} />}
                    rightSlot={!searchQuery ? <kbd className={styles.kbdHint}>/</kbd> : undefined}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className={styles.filterGroup} role="group" aria-label="Filter by access type">
                  {ACCESS_GROUP_META.map((btn) => {
                    const on = activeFilters.has(btn.id);
                    return (
                      <Button
                        key={btn.id}
                        variant={on ? "secondary" : "ghost"}
                        size="sm"
                        className={`${styles.filterBtn}${on ? ` ${FILTER_ACTIVE_CLASS[btn.id]}` : ""}`}
                        aria-pressed={on}
                        onClick={() =>
                          setActiveFilters((prev) => {
                            const next = new Set(prev);
                            if (next.has(btn.id)) next.delete(btn.id);
                            else next.add(btn.id);
                            return next;
                          })
                        }
                      >
                        {btn.label}
                      </Button>
                    );
                  })}
                </div>

                <div className={styles.toolbarEnd}>
                  <span className={styles.scopeStat}>
                    {activeTabSelectedCount} of {activeTabAllPerms.length} enabled
                  </span>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={allVisiblePerms.length === 0}
                    onClick={handleToggleAllVisibleInTab}
                  >
                    {allVisibleSelected
                      ? "Disable all"
                      : isFiltered
                        ? `Enable ${allVisiblePerms.length} shown`
                        : `Enable all ${allVisiblePerms.length}`}
                  </Button>
                </div>
              </div>
            </div>

            <div role="tabpanel" className={styles.panelBody}>
              {visibleCategories.length === 0 ? (
                <EmptyState
                  icon="search"
                  variant="card"
                  title="No matching permissions"
                  description="No permissions match your search or filter."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveFilters(new Set());
                      }}
                    >
                      Clear search and filter
                    </Button>
                  }
                />
              ) : (
                <Stack gap="5">
                  {visibleCategories.map((category) => (
                    <PermissionCatalogCategorySection
                      key={`${curTab.id}-${category.slug}`}
                      scopeId={curTab.id}
                      category={category}
                      selectedKeys={selectedKeys}
                      onTogglePermission={togglePermission}
                      onToggleBulk={handleToggleBulk}
                    />
                  ))}
                </Stack>
              )}
            </div>

            <PermissionSelectionDock
              selectedCount={selectedKeys.size}
              destructiveCount={destructiveSelectedCount}
              onReset={handleClearAll}
              onCopy={() => void handleCopyKeys()}
            />
          </>
        )}
      </Stack>
    </div>
  );
}
