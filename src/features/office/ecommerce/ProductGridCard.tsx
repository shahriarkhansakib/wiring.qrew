"use client";

import React from "react";
import { Button, QrewIcon, Stack } from "@/components/ui";
import type { EcommerceProductDto, EcommerceReviewDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { getAvailableUnits } from "./ecommerce-helpers";
import { RatingSummary, StockStatusBadge } from "./ecommerce-ui";
import styles from "./ecommerce.module.css";

export function ProductGridCard({
  product,
  reviews,
  onView,
  onEdit,
  onArchiveToggle,
}: {
  product: EcommerceProductDto;
  reviews: readonly EcommerceReviewDto[];
  onView: (product: EcommerceProductDto) => void;
  onEdit: (product: EcommerceProductDto) => void;
  onArchiveToggle: (product: EcommerceProductDto) => void;
}) {
  const isArchived = product.lifecycleStatus === "archived";

  return (
    <article className={styles.card}>
      <div className={styles.productMedia}>
        {product.image?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.mediaImg} src={product.image.url} alt={product.name} />
        ) : (
          <div className={styles.mediaPlaceholder}>
            <QrewIcon name="camera" size={28} />
          </div>
        )}
        <div className={styles.mediaBadge}>
          <StockStatusBadge product={product} />
        </div>
      </div>
      <div className={styles.cardBody}>
        <span className={styles.metaText}>
          {product.category} · {product.sku}
        </span>
        <h3 className={styles.cardTitle}>{product.name}</h3>
        <div className={styles.priceRow}>
          <span className={styles.priceValue}>
            {formatMoney(product.priceMinor, product.currency)}
          </span>
          <span className={styles.metaText}>{getAvailableUnits(product)} available</span>
        </div>
        <div className={styles.cardFooter}>
          <RatingSummary productId={product.id} reviews={reviews} />
          <Stack direction="horizontal" gap="1">
            <Button
              variant="secondary"
              size="sm"
              aria-label={`View ${product.name}`}
              onClick={() => onView(product)}
            >
              <QrewIcon name="eye" size={14} />
            </Button>
            {!isArchived ? (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Edit ${product.name}`}
                onClick={() => onEdit(product)}
              >
                <QrewIcon name="edit" size={14} />
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              aria-label={isArchived ? `Restore ${product.name}` : `Archive ${product.name}`}
              onClick={() => onArchiveToggle(product)}
            >
              <QrewIcon name={isArchived ? "refresh" : "archive"} size={14} />
            </Button>
          </Stack>
        </div>
      </div>
    </article>
  );
}
