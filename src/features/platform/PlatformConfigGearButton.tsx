"use client";

import React from "react";
import Link from "next/link";
import { QrewIcon } from "@/components/ui/Icons";
import styles from "./PlatformConfigGearButton.module.css";

interface PlatformConfigGearButtonProps {
  href: string;
  /** Visible text next to the gear, for example "Office config". */
  label: string;
  /** Longer accessible name and tooltip. */
  description: string;
}

/** Labelled link from an All Tenants row to its admin config page. */
export function PlatformConfigGearButton({
  href,
  label,
  description,
}: PlatformConfigGearButtonProps) {
  return (
    <Link
      href={href}
      className={`qrew-ui-btn qrew-ui-btn--ghost qrew-ui-btn--sm ${styles.link}`}
      title={description}
      aria-label={description}
    >
      <QrewIcon name="settings" />
      <span>{label}</span>
    </Link>
  );
}
