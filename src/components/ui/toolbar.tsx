import React from "react";
import {
  resolveSpaceToken,
  resolveToolbarVariant,
  spaceTokenToVar,
  type SpaceToken,
  type ToolbarVariant,
} from "./layout-helpers";
import styles from "./toolbar.module.css";

export interface ToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  start?: React.ReactNode;
  end?: React.ReactNode;
  variant?: ToolbarVariant;
  gap?: SpaceToken;
  ariaLabel?: string;
}

const VARIANT_CLASS: Record<ToolbarVariant, string> = {
  plain: styles.plain,
  surface: styles.surface,
  attached: styles.attached,
};

export function Toolbar({
  start,
  end,
  variant,
  gap,
  ariaLabel,
  className = "",
  style,
  children,
  ...rest
}: ToolbarProps) {
  const resolvedVariant = resolveToolbarVariant(variant);
  const resolvedGap = resolveSpaceToken(gap, "3");
  const hasSlots = start !== undefined || end !== undefined;

  const classes = [styles.toolbar, VARIANT_CLASS[resolvedVariant], className]
    .filter(Boolean)
    .join(" ");

  const mergedStyle = {
    ...style,
    "--local-gap": spaceTokenToVar(resolvedGap),
  } as React.CSSProperties;

  return (
    <div
      className={classes}
      style={mergedStyle}
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      {...rest}
    >
      {hasSlots ? (
        <>
          {start !== undefined ? <div className={styles.start}>{start}</div> : null}
          {end !== undefined ? <div className={styles.end}>{end}</div> : null}
        </>
      ) : (
        children
      )}
    </div>
  );
}
