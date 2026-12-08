"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  PERMISSION_CATALOG_DATA,
  type CatalogPermissionItem,
  type PermissionAccessType,
  type PermissionScopeId,
} from "./permission-catalog-data";
import "./permission-catalog.css";
import styles from "./SuperAdminPermissionCatalogView.module.css";

const ACCESS_GROUPS: Array<{
  id: PermissionAccessType;
  label: string;
  groupClass: string;
  filterActiveClass: string;
}> = [
  {
    id: "read",
    label: "View",
    groupClass: styles.typeGroupRead,
    filterActiveClass: styles.filterReadActive,
  },
  {
    id: "write",
    label: "Modify",
    groupClass: styles.typeGroupWrite,
    filterActiveClass: styles.filterWriteActive,
  },
  {
    id: "danger",
    label: "Destructive",
    groupClass: styles.typeGroupDanger,
    filterActiveClass: styles.filterDangerActive,
  },
];

const SCOPE_ORDER: PermissionScopeId[] = ["platform", "tenant", "office"];

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function CatalogSvg({
  name,
  size = 16,
  strokeWidth = 2,
}: {
  name: "platform" | "tenant" | "office" | "lock" | "check" | "x" | "search";
  size?: number;
  strokeWidth?: number;
}) {
  const sw = name === "check" || name === "x" ? 3 : strokeWidth;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "platform" ? (
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      ) : name === "tenant" ? (
        <>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01" />
        </>
      ) : name === "office" ? (
        <path d="M3 21h18M19 21v-4M19 7V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v17M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1" />
      ) : name === "lock" ? (
        <>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
      ) : name === "search" ? (
        <>
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </>
      ) : name === "x" ? (
        <>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </>
      ) : (
        <polyline points="20 6 9 17 4 12" />
      )}
    </svg>
  );
}

function getTabPermissions(tabId: PermissionScopeId): CatalogPermissionItem[] {
  return Object.values(PERMISSION_CATALOG_DATA[tabId].categories).flat();
}

export function SuperAdminPermissionCatalogView() {
  const { showToast } = useUiFeedback();
  const [activeTab, setActiveTab] = useState<PermissionScopeId>("platform");
  const [activeFilters, setActiveFilters] = useState<Set<PermissionAccessType>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const curTab = PERMISSION_CATALOG_DATA[activeTab];
  const categories = useMemo(() => Object.entries(curTab.categories), [curTab]);

  const visibleCategories = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return categories
      .map(([categoryName, perms]) => {
        const filteredPerms = perms.filter((p) => {
          const matchesType = activeFilters.size === 0 || activeFilters.has(p.type);
          const matchesSearch =
            !q || `${p.key} ${p.title} ${p.description}`.toLowerCase().includes(q);
          return matchesType && matchesSearch;
        });
        return {
          name: categoryName,
          slug: slugify(categoryName),
          allPerms: perms,
          visiblePerms: filteredPerms,
        };
      })
      .filter((c) => c.visiblePerms.length > 0);
  }, [categories, searchQuery, activeFilters]);

  const allVisiblePerms = useMemo(
    () => visibleCategories.flatMap((c) => c.visiblePerms),
    [visibleCategories]
  );

  // Keyboard shortcuts: "/" focuses search, "Escape" blurs or clears search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && target === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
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

  const setPermissionsBulk = (perms: CatalogPermissionItem[], select: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      perms.forEach((p) => {
        if (select) next.add(p.key);
        else next.delete(p.key);
      });
      return next;
    });
  };

  const handleToggleAllVisibleInTab = () => {
    const allSelected =
      allVisiblePerms.length > 0 && allVisiblePerms.every((p) => selectedKeys.has(p.key));
    const nextSelect = !allSelected;
    setPermissionsBulk(allVisiblePerms, nextSelect);
    showToast(
      `${nextSelect ? "Enabled" : "Disabled"} ${allVisiblePerms.length} permissions in ${curTab.name}`,
      "info"
    );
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

  const activeTabAllPerms = useMemo(() => getTabPermissions(activeTab), [activeTab]);
  const activeTabSelectedCount = activeTabAllPerms.filter((p) => selectedKeys.has(p.key)).length;
  const allVisibleSelected =
    allVisiblePerms.length > 0 && allVisiblePerms.every((p) => selectedKeys.has(p.key));
  const isFiltered = Boolean(searchQuery.trim() || activeFilters.size > 0);

  const destructiveSelectedCount = useMemo(() => {
    return SCOPE_ORDER.flatMap((id) => getTabPermissions(id)).filter(
      (p) => p.type === "danger" && selectedKeys.has(p.key)
    ).length;
  }, [selectedKeys]);

  return (
    <div className="dpc-root">
      <header className="dpc-header">
        <div className="dpc-title-group">
          <div className="dpc-badge-icon" aria-hidden="true">
            <CatalogSvg name="platform" size={20} />
          </div>
          <div>
            <h1 className="dpc-h1">Permission Catalog</h1>
            <p className="dpc-sub">{curTab.desc}</p>
          </div>
        </div>
      </header>

      <div className="dpc-chrome">
        <div className="dpc-tabs" role="tablist" aria-label="Permission scope">
          {SCOPE_ORDER.map((tabId) => {
            const tab = PERMISSION_CATALOG_DATA[tabId];
            const perms = getTabPermissions(tabId);
            const selectedCount = perms.filter((p) => selectedKeys.has(p.key)).length;
            const isSelectedTab = activeTab === tabId;

            return (
              <button
                key={tabId}
                type="button"
                className={`dpc-tab${isSelectedTab ? " is-active" : ""}`}
                role="tab"
                aria-selected={isSelectedTab}
                tabIndex={isSelectedTab ? 0 : -1}
                onClick={() => setActiveTab(tabId)}
              >
                <CatalogSvg name={tabId} size={16} />
                <span>{tab.name.replace(" Permissions", "")}</span>
                <span className="dpc-tab-count">{perms.length}</span>
                {selectedCount > 0 ? (
                  <span className="dpc-tab-sel">{selectedCount} selected</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="dpc-controls">
          <div className="dpc-search">
            <CatalogSvg name="search" size={15} />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search permissions"
              aria-label="Search permissions"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <kbd>/</kbd>
          </div>

          <div className={`dpc-seg ${styles.filterGroup}`} role="group" aria-label="Filter by access type">
            {ACCESS_GROUPS.map((btn) => {
              const on = activeFilters.has(btn.id);
              return (
                <button
                  key={btn.id}
                  type="button"
                  className={`${styles.filterBtn}${on ? ` ${btn.filterActiveClass}` : ""}`}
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
                </button>
              );
            })}
          </div>

          <div className="dpc-tb-end">
            <span className="dpc-scope-stat">
              {activeTabSelectedCount} of {activeTabAllPerms.length} enabled
            </span>
            <button
              type="button"
              className="dpc-bulk-btn"
              disabled={allVisiblePerms.length === 0}
              onClick={handleToggleAllVisibleInTab}
            >
              {allVisibleSelected
                ? "Disable all"
                : isFiltered
                  ? `Enable ${allVisiblePerms.length} shown`
                  : `Enable all ${allVisiblePerms.length}`}
            </button>
          </div>
        </div>
      </div>

      <div role="tabpanel">
        {visibleCategories.length === 0 ? (
          <div className="dpc-empty">
            <div>No permissions match your search or filter.</div>
            <button
              type="button"
              className="dpc-empty-clear"
              onClick={() => {
                setSearchQuery("");
                setActiveFilters(new Set());
              }}
            >
              Clear search and filter
            </button>
          </div>
        ) : (
          visibleCategories.map((cat) => {
            const selectedInCat = cat.allPerms.filter((p) => selectedKeys.has(p.key)).length;
            const visibleSelectedInCat = cat.visiblePerms.filter((p) =>
              selectedKeys.has(p.key)
            ).length;
            const allVisibleCatSelected =
              cat.visiblePerms.length > 0 && visibleSelectedInCat === cat.visiblePerms.length;
            const partialVisibleCatSelected =
              visibleSelectedInCat > 0 && visibleSelectedInCat < cat.visiblePerms.length;

            return (
              <section
                key={`${activeTab}-${cat.slug}`}
                className="dpc-cat"
                id={`dpc-cat-${cat.slug}`}
                aria-labelledby={`dpc-h-${cat.slug}`}
              >
                <div className="dpc-cat-head">
                  <div className="dpc-cat-title-wrap">
                    <label
                      className="dpc-switch dpc-cat-switch"
                      title={`Toggle all permissions in ${cat.name}`}
                    >
                      <input
                        type="checkbox"
                        className="p-in-cat"
                        role="switch"
                        aria-label={`Toggle all permissions in ${cat.name}`}
                        checked={allVisibleCatSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = partialVisibleCatSelected;
                        }}
                        onChange={(e) => {
                          setPermissionsBulk(cat.visiblePerms, e.target.checked);
                          showToast(
                            `${e.target.checked ? "Enabled" : "Disabled"} ${cat.visiblePerms.length} permissions in ${cat.name}`,
                            "info"
                          );
                        }}
                      />
                      <span className="dpc-track" aria-hidden="true">
                        <span className="dpc-thumb">
                          <span className="dpc-icon-off">
                            <CatalogSvg name="x" size={10} />
                          </span>
                          <span className="dpc-icon-partial">
                            <i />
                          </span>
                          <span className="dpc-icon-on">
                            <CatalogSvg name="check" size={10} />
                          </span>
                        </span>
                      </span>
                    </label>
                    <h2 id={`dpc-h-${cat.slug}`}>{cat.name}</h2>
                    <span className={`dpc-cat-stat${selectedInCat > 0 ? " is-on" : ""}`}>
                      {selectedInCat} / {cat.allPerms.length} enabled
                    </span>
                  </div>
                </div>

                <div className="dpc-list">
                  {ACCESS_GROUPS.map((groupMeta) => {
                    const groupPerms = cat.visiblePerms.filter(
                      (p) => p.type === groupMeta.id
                    );
                    if (groupPerms.length === 0) return null;
                    const selectedInGroup = groupPerms.filter((p) =>
                      selectedKeys.has(p.key)
                    ).length;
                    const allTypeOn = selectedInGroup === groupPerms.length;
                    const partialTypeOn =
                      selectedInGroup > 0 && selectedInGroup < groupPerms.length;

                    const btnLabel = allTypeOn
                      ? `${groupMeta.label} (${groupPerms.length}/${groupPerms.length})`
                      : partialTypeOn
                        ? `${groupMeta.label} (${selectedInGroup}/${groupPerms.length})`
                        : `Select ${groupMeta.label} (${groupPerms.length})`;

                    return (
                      <div
                        key={groupMeta.id}
                        className={`${styles.typeGroup} ${groupMeta.groupClass}`}
                        role="group"
                        aria-label={`${cat.name} — ${groupMeta.label}`}
                      >
                        <div className={styles.groupLabel}>
                          <span className={styles.groupName}>{groupMeta.label}</span>
                          <span className={styles.groupCount}>{groupPerms.length}</span>
                          <button
                            type="button"
                            className={`dpc-chip-btn ${groupMeta.id}${allTypeOn ? " is-on" : ""}${partialTypeOn ? " is-partial" : ""}`}
                            title={`Toggle all ${groupMeta.label}-tagged permissions in ${cat.name}`}
                            aria-pressed={allTypeOn}
                            onClick={() => {
                              const nextOn = !allTypeOn;
                              setPermissionsBulk(groupPerms, nextOn);
                              showToast(
                                `${nextOn ? "Enabled" : "Disabled"} ${groupPerms.length} ${groupMeta.label} permissions`,
                                "info"
                              );
                            }}
                          >
                            <span className="dpc-chip-pill" aria-hidden="true">
                              <span className="dpc-chip-thumb">
                                <span className="dpc-chip-off">
                                  <CatalogSvg name="x" size={8} />
                                </span>
                                <span className="dpc-chip-dash" />
                                <span className="dpc-chip-check">
                                  <CatalogSvg name="check" size={8} />
                                </span>
                              </span>
                            </span>
                            <span className="dpc-chip-text">{btnLabel}</span>
                          </button>
                        </div>
                        {groupPerms.map((perm) => {
                          const isChecked = selectedKeys.has(perm.key);
                          const isSensitive = /sensitive$/.test(perm.key);

                          return (
                            <label
                              key={perm.key}
                              className={`${styles.permCard}${isChecked ? ` ${styles.permCardOn}` : ""}`}
                            >
                              <div className={styles.permTop}>
                                <div className={styles.permInfo}>
                                  <div className="dpc-row-head">
                                    <span className={styles.permTitle}>{perm.title}</span>
                                    {isSensitive ? (
                                      <span className="dpc-sensitive-pill">
                                        <CatalogSvg name="lock" size={11} />
                                        Sensitive
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="dpc-row-desc">{perm.description}</div>
                                </div>

                                <span className="dpc-switch">
                                  <input
                                    type="checkbox"
                                    className="dpc-p-in"
                                    role="switch"
                                    aria-label={perm.title}
                                    checked={isChecked}
                                    onChange={() => togglePermission(perm.key)}
                                  />
                                  <span className="dpc-track" aria-hidden="true">
                                    <span className="dpc-thumb">
                                      <span className="dpc-icon-off">
                                        <CatalogSvg name="x" size={10} />
                                      </span>
                                      <span className="dpc-icon-on">
                                        <CatalogSvg name="check" size={10} />
                                      </span>
                                    </span>
                                  </span>
                                </span>
                              </div>

                              <div className={styles.permMeta}>
                                <code className="dpc-key">{perm.key}</code>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Floating Discord Selection Dock */}
      <div
        className={`dpc-bar${selectedKeys.size > 0 ? " show" : ""}`}
        role="region"
        aria-label="Selection summary"
      >
        <span>
          <b>{selectedKeys.size}</b>{" "}
          <span>{selectedKeys.size === 1 ? "permission enabled" : "permissions enabled"}</span>
        </span>
        {destructiveSelectedCount > 0 ? (
          <span className="dpc-bar-danger">{destructiveSelectedCount} destructive</span>
        ) : null}
        <button type="button" className="dpc-bar-reset" onClick={handleClearAll}>
          Reset
        </button>
        <button type="button" className="dpc-bar-copy" onClick={handleCopyKeys}>
          Copy Keys
        </button>
      </div>
    </div>
  );
}
