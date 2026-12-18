"use client";

import React from "react";
import Link from "next/link";
import { Button } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";

interface PlatformConfigGearButtonProps {
  href: string | null;
  className: string;
  activeLabel: string;
  comingSoonLabel: string;
}

export function PlatformConfigGearButton({
  href,
  className,
  activeLabel,
  comingSoonLabel,
}: PlatformConfigGearButtonProps) {
  if (href) {
    return (
      <Link
        href={href}
        className={`action-icon-btn ${className}`}
        title={activeLabel}
        aria-label={activeLabel}
      >
        <QrewIcon name="settings" />
      </Link>
    );
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      iconOnly
      className={`action-icon-btn ${className}`}
      title={comingSoonLabel}
      aria-label={comingSoonLabel}
      aria-disabled="true"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <QrewIcon name="settings" />
    </Button>
  );
}
