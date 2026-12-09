import type {
  EcommerceOrderDto,
  EcommerceProductDto,
  EcommerceReviewDto,
} from "@/contracts";

export const ECOMMERCE_CATEGORIES = [
  "Food & Beverage",
  "Home & Lifestyle",
  "Personal Care",
  "Apparel",
  "Accessories",
] as const;

export const ORDER_STATUS_OPTIONS = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
] as const;

export const STOCK_ADD_REASONS = [
  "New Purchase",
  "Customer Return",
  "Manual Restock",
  "Inventory Adjustment",
] as const;

export const STOCK_REDUCE_REASONS = [
  "Damaged",
  "Expired",
  "Lost / Shrinkage",
  "Manual Adjustment",
] as const;

export type StockStatusLabel = "In Stock" | "Low Stock" | "Out of Stock";

export function getAvailableUnits(product: EcommerceProductDto): number {
  return Math.max(0, product.stock - product.committed - product.unavailable);
}

export function getStockStatus(product: EcommerceProductDto): StockStatusLabel {
  const available = getAvailableUnits(product);
  if (available <= 0) return "Out of Stock";
  if (available <= product.minimum) return "Low Stock";
  return "In Stock";
}

export function getProductRatingMetrics(
  productId: string,
  reviews: readonly EcommerceReviewDto[]
): { average: number; publishedCount: number; totalCount: number } {
  const matching = reviews.filter((r) => r.productId === productId);
  const published = matching.filter((r) => r.status === "Published");
  const average = published.length
    ? published.reduce((sum, r) => sum + r.rating, 0) / published.length
    : 0;
  return { average, publishedCount: published.length, totalCount: matching.length };
}

export function sortProducts(
  products: readonly EcommerceProductDto[],
  sortBy: string,
  reviews: readonly EcommerceReviewDto[]
): EcommerceProductDto[] {
  const copy = [...products];
  copy.sort((a, b) => {
    if (sortBy === "price-asc") return a.priceMinor - b.priceMinor;
    if (sortBy === "price-desc") return b.priceMinor - a.priceMinor;
    if (sortBy === "stock-desc") return getAvailableUnits(b) - getAvailableUnits(a);
    if (sortBy === "rating-desc") {
      return (
        getProductRatingMetrics(b.id, reviews).average -
        getProductRatingMetrics(a.id, reviews).average
      );
    }
    return a.name.localeCompare(b.name);
  });
  return copy;
}

export function formatIsoDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatIsoDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function computeRevenueSummary(
  orders: readonly EcommerceOrderDto[]
): { totalRevenueMinor: number; buckets: Array<{ label: string; totalMinor: number; pct: number }> } {
  const fulfilled = orders.filter((o) => o.status === "Shipped" || o.status === "Delivered");
  const totalRevenueMinor = fulfilled.reduce((sum, o) => sum + o.totalMinor, 0);
  const byDay = new Map<string, number>();
  for (const order of fulfilled) {
    const label = formatIsoDate(order.createdAt);
    byDay.set(label, (byDay.get(label) ?? 0) + order.totalMinor);
  }
  const entries = [...byDay.entries()].slice(-5);
  const maxMinor = Math.max(1, ...entries.map(([, v]) => v));
  const buckets = entries.map(([label, totalMinor]) => ({
    label,
    totalMinor,
    pct: Math.max(8, Math.round((totalMinor / maxMinor) * 100)),
  }));
  return { totalRevenueMinor, buckets };
}
