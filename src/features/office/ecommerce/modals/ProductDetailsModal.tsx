"use client";

import React, { useState } from "react";
import { useUpdateEcommerceReviewStatus } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DescriptionList,
  EmptyState,
  Modal,
  Stack,
  Tabs,
} from "@/components/ui";
import type {
  EcommerceOrderDto,
  EcommerceProductDto,
  EcommerceReviewDto,
} from "@/contracts";
import { formatMoney } from "@/lib/money";
import {
  formatIsoDate,
  getAvailableUnits,
  getProductRatingMetrics,
} from "../ecommerce-helpers";
import { ProductThumb, RatingSummary, StockStatusBadge } from "../ecommerce-ui";
import styles from "../ecommerce.module.css";

export function ProductDetailsModal({
  open,
  officeId,
  product,
  reviews,
  orders,
  onClose,
}: {
  open: boolean;
  officeId: string;
  product: EcommerceProductDto | null;
  reviews: readonly EcommerceReviewDto[];
  orders: readonly EcommerceOrderDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const [tab, setTab] = useState("details");
  const reviewMutation = useUpdateEcommerceReviewStatus(officeId);

  if (!product) return null;

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const metrics = getProductRatingMetrics(product.id, reviews);
  const unitsSold = orders
    .filter((o) => o.status === "Shipped" || o.status === "Delivered")
    .reduce(
      (sum, o) =>
        sum +
        o.items
          .filter((item) => item.productId === product.id)
          .reduce((s, item) => s + item.quantity, 0),
      0
    );

  const handleToggleReview = async (review: EcommerceReviewDto) => {
    const nextStatus = review.status === "Published" ? "Hidden" : "Published";
    try {
      await reviewMutation.mutateAsync({ reviewId: review.id, body: { status: nextStatus } });
      showToast(`Review marked as ${nextStatus}.`, "success");
    } catch {
      showToast("Could not update review visibility.", "danger");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product.name}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <Stack gap="4">
        <Stack direction="horizontal" align="center" gap="3">
          <ProductThumb product={product} />
          <Stack gap="1">
            <span className={styles.metaText}>
              {product.category} · {product.sku}
            </span>
            <Stack direction="horizontal" align="center" gap="2">
              <StockStatusBadge product={product} />
              <RatingSummary productId={product.id} reviews={reviews} />
            </Stack>
          </Stack>
        </Stack>

        <Tabs
          activeId={tab}
          onChange={setTab}
          items={[
            { id: "details", label: "Details" },
            { id: "reviews", label: `Reviews (${productReviews.length})` },
            { id: "analytics", label: "Analytics" },
          ]}
        />

        {tab === "details" ? (
          <DescriptionList
            items={[
              { label: "Price", value: formatMoney(product.priceMinor, product.currency) },
              { label: "Available", value: String(getAvailableUnits(product)) },
              { label: "On hand", value: String(product.stock) },
              { label: "Committed", value: String(product.committed) },
              { label: "Low stock threshold", value: String(product.minimum) },
              { label: "Description", value: product.description },
            ]}
          />
        ) : null}

        {tab === "reviews" ? (
          productReviews.length ? (
            <Stack gap="3">
              {productReviews.map((review) => (
                <Card key={review.id}>
                  <CardContent>
                    <Stack gap="2">
                      <Stack direction="horizontal" justify="between" align="center">
                        <Stack gap="0-5">
                          <strong>{review.customerName}</strong>
                          <span className={styles.metaText}>
                            {review.orderCode} · {formatIsoDate(review.createdAt)} · ★{" "}
                            {review.rating}/5
                          </span>
                        </Stack>
                        <Stack direction="horizontal" align="center" gap="2">
                          <Badge variant={review.status === "Published" ? "success" : "neutral"}>
                            {review.status}
                          </Badge>
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={reviewMutation.isPending}
                            onClick={() => void handleToggleReview(review)}
                          >
                            {review.status === "Published" ? "Hide" : "Publish"}
                          </Button>
                        </Stack>
                      </Stack>
                      <p>{review.comment}</p>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          ) : (
            <EmptyState
              title="No reviews yet"
              description="Customer reviews for this product will appear here."
            />
          )
        ) : null}

        {tab === "analytics" ? (
          <DescriptionList
            items={[
              { label: "Fulfilled units sold", value: String(unitsSold) },
              {
                label: "Estimated fulfilled revenue",
                value: formatMoney(unitsSold * product.priceMinor, product.currency),
              },
              {
                label: "Published rating",
                value: metrics.publishedCount
                  ? `${metrics.average.toFixed(1)} (${metrics.publishedCount})`
                  : "No published rating",
              },
            ]}
          />
        ) : null}
      </Stack>
    </Modal>
  );
}
