import React from "react";
import {
  resolveDescriptionListVariant,
  resolveGridColumns,
  resolveMinItemWidth,
  resolveSpaceToken,
  spaceTokenToVar,
  type DescriptionListVariant,
  type GridColumnCount,
  type GridColumns,
  type SpaceToken,
} from "./layout-helpers";
import styles from "./description-list.module.css";

export interface DescriptionListItem {
  id?: string;
  label: React.ReactNode;
  value: React.ReactNode;
}

export interface DescriptionListProps extends React.HTMLAttributes<HTMLDListElement> {
  items: DescriptionListItem[];
  columns?: GridColumns;
  minItemWidth?: string;
  gap?: SpaceToken;
  variant?: DescriptionListVariant;
}

const BASE_COL_CLASS: Record<GridColumnCount, string> = {
  1: styles.base1,
  2: styles.base2,
  3: styles.base3,
  4: styles.base4,
};

const SM_COL_CLASS: Record<GridColumnCount, string> = {
  1: styles.sm1,
  2: styles.sm2,
  3: styles.sm3,
  4: styles.sm4,
};

const MD_COL_CLASS: Record<GridColumnCount, string> = {
  1: styles.md1,
  2: styles.md2,
  3: styles.md3,
  4: styles.md4,
};

const LG_COL_CLASS: Record<GridColumnCount, string> = {
  1: styles.lg1,
  2: styles.lg2,
  3: styles.lg3,
  4: styles.lg4,
};

export function DescriptionList({
  items,
  columns = 3,
  minItemWidth,
  gap,
  variant,
  className = "",
  style,
  ...rest
}: DescriptionListProps) {
  const validMinWidth = resolveMinItemWidth(minItemWidth);
  const resolvedGap = resolveSpaceToken(gap, "4");
  const resolvedVariant = resolveDescriptionListVariant(variant);

  const colClasses: string[] = [];
  if (validMinWidth) {
    colClasses.push(styles.autoFit);
  } else {
    const resolvedCols = resolveGridColumns(columns);
    colClasses.push(BASE_COL_CLASS[resolvedCols.base]);
    if (resolvedCols.sm) colClasses.push(SM_COL_CLASS[resolvedCols.sm]);
    if (resolvedCols.md) colClasses.push(MD_COL_CLASS[resolvedCols.md]);
    if (resolvedCols.lg) colClasses.push(LG_COL_CLASS[resolvedCols.lg]);
  }

  const classes = [
    styles.list,
    resolvedVariant === "bordered" ? styles.bordered : "",
    ...colClasses,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const mergedStyle = {
    ...style,
    "--local-gap": spaceTokenToVar(resolvedGap),
    ...(validMinWidth ? { "--local-grid-min": validMinWidth } : {}),
  } as React.CSSProperties;

  return (
    <dl className={classes} style={mergedStyle} {...rest}>
      {items.map((item, idx) => (
        <div key={item.id ?? `item-${idx}`} className={styles.item}>
          <dt className={styles.term}>{item.label}</dt>
          <dd className={styles.detail}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
