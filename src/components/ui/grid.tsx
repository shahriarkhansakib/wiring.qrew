import React from "react";
import {
  resolveGridAlign,
  resolveGridAutoMode,
  resolveGridColumns,
  resolveGridElement,
  resolveMinItemWidth,
  resolveSpaceToken,
  spaceTokenToVar,
  type GridAlign,
  type GridAutoMode,
  type GridColumnCount,
  type GridColumns,
  type GridElement,
  type SpaceToken,
} from "./layout-helpers";
import styles from "./grid.module.css";

export interface GridProps extends React.HTMLAttributes<HTMLElement> {
  columns?: GridColumns;
  minItemWidth?: string;
  autoMode?: GridAutoMode;
  gap?: SpaceToken;
  align?: GridAlign;
  as?: GridElement;
}

const ALIGN_CLASS: Record<GridAlign, string> = {
  start: styles.alignStart,
  center: styles.alignCenter,
  end: styles.alignEnd,
  stretch: styles.alignStretch,
};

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

export function Grid({
  columns,
  minItemWidth,
  autoMode,
  gap,
  align,
  as,
  className = "",
  style,
  children,
  ...rest
}: GridProps) {
  const validMinWidth = resolveMinItemWidth(minItemWidth);
  const resolvedMode = resolveGridAutoMode(autoMode);
  const resolvedAlign = resolveGridAlign(align);
  const resolvedGap = resolveSpaceToken(gap, "4");
  const tag = resolveGridElement(as);

  const colClasses: string[] = [];
  if (validMinWidth) {
    colClasses.push(resolvedMode === "fill" ? styles.autoFill : styles.autoFit);
  } else {
    const resolvedCols = resolveGridColumns(columns);
    colClasses.push(BASE_COL_CLASS[resolvedCols.base]);
    if (resolvedCols.sm) colClasses.push(SM_COL_CLASS[resolvedCols.sm]);
    if (resolvedCols.md) colClasses.push(MD_COL_CLASS[resolvedCols.md]);
    if (resolvedCols.lg) colClasses.push(LG_COL_CLASS[resolvedCols.lg]);
  }

  const classes = [
    styles.grid,
    tag === "ul" || tag === "ol" ? styles.listReset : "",
    ALIGN_CLASS[resolvedAlign],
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

  switch (tag) {
    case "section":
      return (
        <section className={classes} style={mergedStyle} {...rest}>
          {children}
        </section>
      );
    case "ul":
      return (
        <ul className={classes} style={mergedStyle} {...rest}>
          {children}
        </ul>
      );
    case "ol":
      return (
        <ol className={classes} style={mergedStyle} {...rest}>
          {children}
        </ol>
      );
    default:
      return (
        <div className={classes} style={mergedStyle} {...rest}>
          {children}
        </div>
      );
  }
}
