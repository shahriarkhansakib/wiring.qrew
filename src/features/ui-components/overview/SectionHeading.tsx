"use client";

import React from "react";
import { Button, Tooltip } from "@/components/ui";
import styles from "./overview.module.css";

interface SectionHeadingProps {
  id: string;
  title: string;
  info?: string;
  rightSlot?: React.ReactNode;
}

export function SectionHeading({ id, title, info, rightSlot }: SectionHeadingProps) {
  return (
    <div className={styles.sectionHeadRow}>
      <div className={styles.sectionHeadLeft}>
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
        {info ? (
          <Tooltip content={info} placement="top">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              iconOnly
              className={styles.infoBtn}
              aria-label={`About ${title}`}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </Button>
          </Tooltip>
        ) : null}
      </div>
      {rightSlot}
    </div>
  );
}
