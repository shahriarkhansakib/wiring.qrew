"use client";

import React from "react";
import { useCommerceProducts } from "@/api";
import { imageUrlForProductName } from "./commerce-product-images-helpers";
import { CommerceProductThumb } from "./CommerceProductThumb";

/**
 * Thumbnail of an order line. Qrew's order items carry no product id or image, so the product is
 * found by name among the office's active products; no match (or no image) shows the placeholder.
 */
export function OrderItemThumb({
  tenantId,
  officeId,
  productName,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly productName: string;
}) {
  const { data } = useCommerceProducts(tenantId, officeId, { pageSize: 100, status: "active" });
  return <CommerceProductThumb url={imageUrlForProductName(data?.items ?? [], productName)} />;
}
