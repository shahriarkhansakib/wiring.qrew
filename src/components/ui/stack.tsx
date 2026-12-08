import React from "react";
import {
  resolveSpaceToken,
  resolveStackAlign,
  resolveStackDirection,
  resolveStackElement,
  resolveStackJustify,
  resolveStackWrap,
  spaceTokenToVar,
  type SpaceToken,
  type StackAlign,
  type StackDirection,
  type StackElement,
  type StackJustify,
} from "./layout-helpers";
import styles from "./stack.module.css";

export interface StackProps extends React.HTMLAttributes<HTMLElement> {
  direction?: StackDirection;
  gap?: SpaceToken;
  align?: StackAlign;
  justify?: StackJustify;
  wrap?: boolean;
  as?: StackElement;
}

const ALIGN_CLASS: Record<StackAlign, string> = {
  start: styles.alignStart,
  center: styles.alignCenter,
  end: styles.alignEnd,
  stretch: styles.alignStretch,
  baseline: styles.alignBaseline,
};

const JUSTIFY_CLASS: Record<StackJustify, string> = {
  start: styles.justifyStart,
  center: styles.justifyCenter,
  end: styles.justifyEnd,
  between: styles.justifyBetween,
  around: styles.justifyAround,
};

export function Stack({
  direction,
  gap,
  align,
  justify,
  wrap,
  as,
  className = "",
  style,
  children,
  ...rest
}: StackProps) {
  const dir = resolveStackDirection(direction);
  const resolvedAlign = resolveStackAlign(align, dir);
  const resolvedJustify = resolveStackJustify(justify);
  const resolvedWrap = resolveStackWrap(wrap, dir);
  const tag = resolveStackElement(as);
  const resolvedGap = resolveSpaceToken(gap, "4");

  const classes = [
    styles.stack,
    tag === "ul" || tag === "ol" ? styles.listReset : "",
    dir === "horizontal" ? styles.dirHorizontal : styles.dirVertical,
    resolvedWrap ? styles.wrap : styles.nowrap,
    ALIGN_CLASS[resolvedAlign],
    JUSTIFY_CLASS[resolvedJustify],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const mergedStyle = {
    ...style,
    "--local-gap": spaceTokenToVar(resolvedGap),
  } as React.CSSProperties;

  switch (tag) {
    case "section":
      return (
        <section className={classes} style={mergedStyle} {...rest}>
          {children}
        </section>
      );
    case "nav":
      return (
        <nav className={classes} style={mergedStyle} {...rest}>
          {children}
        </nav>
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
