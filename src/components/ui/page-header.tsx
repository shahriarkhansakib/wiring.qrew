import React from "react";
import Link from "next/link";
import { QrewIcon } from "./Icons";
import { resolvePageHeaderHeadingTag, type PageHeaderHeadingTag } from "./layout-helpers";
import styles from "./page-header.module.css";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderBackLink {
  label: string;
  href: string;
}

export interface PageHeaderProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  backLink?: PageHeaderBackLink;
  actions?: React.ReactNode;
  truncateTitle?: boolean;
  /** Semantic heading tag; defaults to `"h1"`. Use `"h2"` only for embedded showcase specimens. */
  headingAs?: PageHeaderHeadingTag;
}

export function PageHeader({
  title,
  description,
  badge,
  breadcrumbs,
  backLink,
  actions,
  truncateTitle = false,
  headingAs,
  className = "",
  ...rest
}: PageHeaderProps) {
  const hasBreadcrumbs = Array.isArray(breadcrumbs) && breadcrumbs.length > 0;
  const headingTag = resolvePageHeaderHeadingTag(headingAs);
  const titleClass = `${styles.title} ${truncateTitle ? styles.titleTruncate : ""}`.trim();

  return (
    <header className={`${styles.header} ${className}`.trim()} {...rest}>
      <div className={styles.titleGroup}>
        {hasBreadcrumbs ? (
          <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
            <ol className={styles.breadcrumbList}>
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <li key={`${crumb.label}-${idx}`} className={styles.breadcrumbItem}>
                    {idx > 0 ? (
                      <span className={styles.breadcrumbSep} aria-hidden="true">
                        /
                      </span>
                    ) : null}
                    {crumb.href && !isLast ? (
                      <Link href={crumb.href} className={styles.breadcrumbLink}>
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={styles.breadcrumbCurrent}
                        aria-current={isLast ? "page" : undefined}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : backLink ? (
          <Link href={backLink.href} className={styles.backLink}>
            <QrewIcon name="chevronLeft" size={14} />
            <span>{backLink.label}</span>
          </Link>
        ) : null}

        <div
          className={`${styles.titleRow} ${truncateTitle ? styles.titleRowTruncate : ""}`.trim()}
        >
          {headingTag === "h2" ? (
            <h2 className={titleClass}>{title}</h2>
          ) : (
            <h1 className={titleClass}>{title}</h1>
          )}
          {badge ? <div className={styles.badgeWrap}>{badge}</div> : null}
        </div>

        {description ? <p className={styles.description}>{description}</p> : null}
      </div>

      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
