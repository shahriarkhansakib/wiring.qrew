"use client";

import React from "react";
import {
  Badge,
  Button,
  QrewIcon,
  Skeleton,
  Stack,
  type BadgeVariant,
} from "@/components/ui";
import type {
  EcommerceOrderStatus,
  EcommerceProductDto,
  EcommerceReviewDto,
} from "@/contracts";
import { getProductRatingMetrics, getStockStatus } from "./ecommerce-helpers";
import styles from "./ecommerce.module.css";

export function ProductThumb({ product }: { product: EcommerceProductDto }) {
  if (product.image?.url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={styles.thumb}
        src={product.image.url}
        alt=""
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <span className={styles.thumbPlaceholder} aria-hidden="true">
      <QrewIcon name="camera" size={16} />
    </span>
  );
}

export function StockStatusBadge({ product }: { product: EcommerceProductDto }) {
  const status = getStockStatus(product);
  const variant: BadgeVariant =
    status === "In Stock" ? "success" : status === "Low Stock" ? "warning" : "danger";
  return <Badge variant={variant}>{status}</Badge>;
}

export function OrderStatusBadge({ status }: { status: EcommerceOrderStatus }) {
  const variant: BadgeVariant =
    status === "Delivered"
      ? "success"
      : status === "Cancelled"
        ? "danger"
        : status === "Processing" || status === "Shipped"
          ? "info"
          : "warning";
  return <Badge variant={variant}>{status}</Badge>;
}

export function RatingSummary({
  productId,
  reviews,
}: {
  productId: string;
  reviews: readonly EcommerceReviewDto[];
}) {
  const { average, publishedCount, totalCount } = getProductRatingMetrics(productId, reviews);
  if (!publishedCount) {
    return (
      <span className={styles.metaText}>
        {totalCount ? `No published rating (${totalCount})` : "No reviews"}
      </span>
    );
  }
  return (
    <span className={styles.ratingRow}>
      <span className={styles.starIcon} aria-hidden="true">
        ★
      </span>
      <strong>{average.toFixed(1)}</strong>
      <span className={styles.metaText}>
        ({publishedCount} {publishedCount === 1 ? "review" : "reviews"})
      </span>
    </span>
  );
}

export function LayoutToggle({
  mode,
  onChange,
}: {
  mode: "grid" | "list";
  onChange: (next: "grid" | "list") => void;
}) {
  return (
    <Stack direction="horizontal" gap="1" role="group" aria-label="Layout view">
      <Button
        variant={mode === "grid" ? "secondary" : "ghost"}
        size="sm"
        aria-label="Grid view"
        aria-pressed={mode === "grid"}
        onClick={() => onChange("grid")}
      >
        <QrewIcon name="grid" size={15} />
      </Button>
      <Button
        variant={mode === "list" ? "secondary" : "ghost"}
        size="sm"
        aria-label="List view"
        aria-pressed={mode === "list"}
        onClick={() => onChange("list")}
      >
        <QrewIcon name="list" size={15} />
      </Button>
    </Stack>
  );
}

export function EcommercePageSkeleton() {
  return (
    <Stack gap="4" aria-busy="true" aria-label="Loading workspace data">
      <Skeleton height={36} width="30%" />
      <Skeleton height={110} />
      <Skeleton height={240} />
    </Stack>
  );
}
