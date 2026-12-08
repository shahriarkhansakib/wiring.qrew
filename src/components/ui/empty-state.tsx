import React from "react";
import type { IconName } from "@/lib/types";
import { QrewIcon } from "./Icons";
import {
  resolveEmptyStateSize,
  resolveEmptyStateVariant,
  type EmptyStateSize,
  type EmptyStateVariant,
} from "./layout-helpers";
import styles from "./empty-state.module.css";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: IconName | React.ReactNode | null;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  variant?: EmptyStateVariant;
  size?: EmptyStateSize;
}

const VARIANT_CLASS: Record<EmptyStateVariant, string> = {
  plain: styles.plain,
  dashed: styles.dashed,
  card: styles.card,
};

const SIZE_CLASS: Record<EmptyStateSize, string> = {
  sm: styles.sizeSm,
  md: styles.sizeMd,
};

export function EmptyState({
  icon = "info",
  title = "No records found",
  description = "There are no items matching this criteria.",
  action,
  variant,
  size,
  className = "",
  ...rest
}: EmptyStateProps) {
  const resolvedVariant = resolveEmptyStateVariant(variant);
  const resolvedSize = resolveEmptyStateSize(size);

  const classes = [
    styles.emptyState,
    VARIANT_CLASS[resolvedVariant],
    SIZE_CLASS[resolvedSize],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const iconNode =
    icon === null ? null : typeof icon === "string" ? <QrewIcon name={icon as IconName} /> : icon;

  return (
    <div className={classes} {...rest}>
      {iconNode ? (
        <div className={styles.icon} aria-hidden="true">
          {iconNode}
        </div>
      ) : null}
      <div className={styles.title}>{title}</div>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
