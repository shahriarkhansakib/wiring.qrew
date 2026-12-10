"use client";

import React, { useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Input, QrewIcon, Section, Stack } from "@/components/ui";
import type { OfficePageConfigDto } from "@/contracts";
import styles from "./OfficeConfigShared.module.css";
import { LIST_META } from "./office-section-config-meta";

type PageUpdater = (
  updater: Partial<OfficePageConfigDto> | ((current: OfficePageConfigDto) => OfficePageConfigDto)
) => void;

interface OfficeSectionListsEditorProps {
  page: OfficePageConfigDto;
  updatePage: PageUpdater;
}

export function OfficeSectionListsEditor({ page, updatePage }: OfficeSectionListsEditorProps) {
  const { showToast } = useUiFeedback();
  const [listDrafts, setListDrafts] = useState<Record<string, string>>({});

  const listKeys = Object.keys(page.lists || {});
  if (listKeys.length === 0) return null;

  function handleListItemUpdate(listKey: string, itemIdx: number, nextValue: string) {
    updatePage((current) => {
      const items = [...(current.lists[listKey] || [])];
      items[itemIdx] = nextValue;
      return {
        ...current,
        lists: { ...current.lists, [listKey]: items },
      };
    });
  }

  function handleListItemRemove(listKey: string, itemIdx: number) {
    const items = page.lists[listKey] || [];
    if (items.length <= 1) {
      showToast("At least one option must remain in this list.", "warning");
      return;
    }
    const removed = items[itemIdx];
    updatePage((current) => ({
      ...current,
      lists: {
        ...current.lists,
        [listKey]: (current.lists[listKey] || []).filter((_, idx) => idx !== itemIdx),
      },
    }));
    showToast(`Removed "${removed}".`, "info");
  }

  function handleListItemAdd(listKey: string) {
    const value = (listDrafts[listKey] || "").trim();
    if (!value) {
      showToast("Enter an option name to add.", "warning");
      return;
    }
    const existing = page.lists[listKey] || [];
    if (existing.some((item) => item.toLowerCase() === value.toLowerCase())) {
      showToast(`"${value}" already exists.`, "warning");
      return;
    }
    updatePage((current) => ({
      ...current,
      lists: {
        ...current.lists,
        [listKey]: [...(current.lists[listKey] || []), value],
      },
    }));
    setListDrafts((prev) => ({ ...prev, [listKey]: "" }));
    showToast(`Added "${value}".`, "success");
  }

  return (
    <Section
      variant="surface"
      headingLevel="h2"
      title="Dropdowns, Statuses & Options"
      description={`Add, rename, or remove selectable options used across ${page.title}.`}
    >
      <div className={styles.listsGrid}>
        {listKeys.map((listKey) => {
          const meta = LIST_META[listKey] || {
            title: listKey,
            hint: "Manage selectable options.",
            itemPlaceholder: "New option",
          };
          const items = page.lists[listKey] || [];
          return (
            <div key={listKey} className={styles.listCard}>
              <div>
                <h3 className={styles.listCardTitle}>{meta.title}</h3>
                <p className={styles.listCardHint}>{meta.hint}</p>
              </div>
              <Stack direction="vertical" gap="1-5">
                {items.map((item, idx) => (
                  <Stack key={`${listKey}_${idx}`} direction="horizontal" gap="1-5" align="center">
                    <Input
                      size="sm"
                      containerClassName={styles.listRowInput}
                      aria-label={`${meta.title} option ${idx + 1}`}
                      value={item}
                      onChange={(e) => handleListItemUpdate(listKey, idx, e.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="danger-soft"
                      iconOnly
                      title={`Remove ${item}`}
                      aria-label={`Remove ${item}`}
                      onClick={() => handleListItemRemove(listKey, idx)}
                    >
                      <QrewIcon name="trash" />
                    </Button>
                  </Stack>
                ))}
              </Stack>
              <Stack direction="horizontal" gap="1-5" align="center">
                <Input
                  size="sm"
                  containerClassName={styles.listRowInput}
                  placeholder={meta.itemPlaceholder}
                  aria-label={`Add option to ${meta.title}`}
                  value={listDrafts[listKey] || ""}
                  onChange={(e) =>
                    setListDrafts((prev) => ({ ...prev, [listKey]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleListItemAdd(listKey);
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<QrewIcon name="plus" />}
                  onClick={() => handleListItemAdd(listKey)}
                >
                  Add
                </Button>
              </Stack>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
