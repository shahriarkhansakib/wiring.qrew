"use client";

import React from "react";
import { Tooltip } from "@/components/ui";

interface SectionHeadingProps {
  id: string;
  title: string;
  info?: string;
  rightSlot?: React.ReactNode;
}

export function SectionHeading({ id, title, info, rightSlot }: SectionHeadingProps) {
  return (
    <div className="design-section-head-row">
      <div className="design-section-head-left">
        <h2 id={id} className="design-ref-section-title">
          {title}
        </h2>
        {info ? (
          <Tooltip content={info} placement="top">
            <button
              type="button"
              className="design-info-btn"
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
            </button>
          </Tooltip>
        ) : null}
      </div>
      {rightSlot}
    </div>
  );
}
