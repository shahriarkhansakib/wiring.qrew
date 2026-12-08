import React, { useId } from "react";
import {
  resolveSectionHeadingLevel,
  resolveSectionVariant,
  resolveSpaceToken,
  spaceTokenToVar,
  type SectionHeadingLevel,
  type SectionVariant,
  type SpaceToken,
} from "./layout-helpers";
import styles from "./section.module.css";

export interface SectionProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  headingLevel?: SectionHeadingLevel;
  variant?: SectionVariant;
  gap?: SpaceToken;
}

export function Section({
  title,
  description,
  badge,
  actions,
  headingLevel,
  variant,
  gap,
  id,
  className = "",
  style,
  children,
  ...rest
}: SectionProps) {
  const autoId = useId();
  const resolvedLevel = resolveSectionHeadingLevel(headingLevel);
  const resolvedVariant = resolveSectionVariant(variant);
  const resolvedGap = resolveSpaceToken(gap, "4");
  const hasHeader = Boolean(title || description || badge || actions);
  const headingId = title ? (id ? `${id}-heading` : autoId) : undefined;

  const classes = [
    styles.section,
    resolvedVariant === "surface" ? styles.surface : styles.plain,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const mergedStyle = {
    ...style,
    "--local-gap": spaceTokenToVar(resolvedGap),
  } as React.CSSProperties;

  return (
    <section
      id={id}
      className={classes}
      style={mergedStyle}
      aria-labelledby={rest["aria-labelledby"] ?? headingId}
      {...rest}
    >
      {hasHeader ? (
        <div
          className={`${styles.header} ${resolvedVariant === "surface" ? styles.surfaceHeader : ""}`.trim()}
        >
          <div className={styles.headingGroup}>
            {title || badge ? (
              <div className={styles.titleRow}>
                {title ? (
                  resolvedLevel === "h3" ? (
                    <h3 id={headingId} className={styles.titleH3}>
                      {title}
                    </h3>
                  ) : (
                    <h2 id={headingId} className={styles.titleH2}>
                      {title}
                    </h2>
                  )
                ) : null}
                {badge ? <div className={styles.badgeWrap}>{badge}</div> : null}
              </div>
            ) : null}
            {description ? <p className={styles.description}>{description}</p> : null}
          </div>
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </div>
      ) : null}

      <div className={styles.body}>{children}</div>
    </section>
  );
}
